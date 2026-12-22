# Terrafall

A colony and logistics strategy game that runs in the browser, on phones and on desktop widescreens. Your robots land
on a dusty alien planet: gather resources, link them into supply chains with a network of roads, build more robots and
spread across the map. Roads are the heart of the game: Haulers only drive on them, so where your roads go decides
how goods move.

- **Versus:** race a rival AI colony across the planet. Capture its Command Base to win (about 20–40 minutes), or pick a
  faster **Victory** on the new-game screen: **Domination** (hold most of the land for 3 minutes) or **Uplinks** (hold
  neutral relay towers for a total of 5 minutes). A rival that's clearly beaten surrenders.
  The rival is **Settler**, **Pioneer**, **Colonist**, **Commander**, **Warlord** or **Sovereign** (easiest to hardest; `DIFFICULTY` in
  `js/defs.js`; the keys stay `easy`, `medium`, `normal`, `hard`, so old saves, settings and multiplayer setups keep
  their level, and `warlord` is the fifth: mult 1.6, grace 100 s, threshold 3, 4 sites, thinks every 1 s, 12 more of
  every good; `diffAtLeast(k)` counts it as Hard wherever the code asks for Hard or Normal and up, raids every 90 s
  in `RAID_GAP`). `sovereign`, the sixth (the owner's calls, Dec 17 2026, after beating every Warlord by turtling, and
  the turtle analysis of their own games), is the one level given advantages, and says so in the setup (**+bonuses** on
  its button, its tooltip, "(+bonuses)" in the summary, the pause menu's "Sovereign (given bonuses)"): a Warlord's
  numbers and rules (`diffAtLeast('warlord')` counts it) and `SOVEREIGN` in defs.js, only for a player with `P.boon`
  (set by newGame for computer colonies at Sovereign and by the pause menu's `rivalDifficulty`, never a person's):
  **income** 1.25 times at the start, growing evenly to twice by 40 minutes (`incomeMul(p)`, from `S.time` alone),
  counted once where goods come into being: a primary source's yield (`boonYield`: a gatherer's load, a Quarry's dig, a
  Bio Farm's crop, a Tree Nursery's Fiber, an Oil Pump, a Seam Drill, a Deep Core; the fraction banked per good in
  `P.boonAcc`), and a factory with inputs (`produce`) works `incomeMul` times as fast, its yield per input unchanged;
  a **robot limit** of 140 (`botCap(p)`: `MAX_BOTS` + `bots` 50; every limit check of a colony's own goes through it);
  **army robots** from its Bot Foundry `armyBuild` (2) times as fast for `armyCost` (0.6) of the parts (a round of
  parts takes its inputs that share of the time, `P.armyAcc`); and its **army** `fight` 1.25 times as tough and as
  hard-hitting, growing to 1.5 by 30 minutes (`armyMul(p)`: what its army robots take is divided by it in `damageBot`,
  what they deal, `XPBY` the shooter, multiplied in `damageBot` and `hitBuilding`). Buildings, research and vision are
  untouched. `P.boon`, `P.boonAcc` and `P.armyAcc` are saved and hashed (`hashState`, tag -99). Its own rules
  (`aiSovereign`, `AI_SOV` in ai.js; the Warlord bench keeps them off for its opponent): an attack or march (step 5,
  `aiMarch`, the storm) on a defended target waits for `AI_SOV.margin` (1.6) times what it takes (`aiSovMargin`); an
  Uplink jam is one band of twice the guns and foe army within 15 tiles, 10 at least, or none; its civilians stop at
  `SOVEREIGN.civ` (45, 40 from 20 minutes: `aiCivCap`) and its army wants the rest of its limit, growing twice as fast
  (`aiWantArmy`); a second Bot Foundry from 10 minutes; every march sets off with a second band at the foe's
  least-guarded building 16 tiles or more away (`aiSovFeint`); its Missiles go for Repair Stations, then Keeps and
  Barracks; in a free-for-all every Sovereign colony's rival is the one holding the most land (`rivalOf`, `S.sovLead`,
  looked at every 60 s). Against a turtle (`aiTurtled`, every 15 s: 6 or more guns, a Wall section a quarter, and few
  warbots out past its land, held 3 minutes) it also plans an Outpost to the free fields every 90 s with a site more
  (`aiSovExpand`), puts Mortar Pits (2, 4 from 20 minutes, 6 from 35, 8 from 50) on its land within 9.2 tiles of the
  turtle's guns and forts and out of reach of every gun but a Mortar Pit, pushing an Outpost up when there is no such
  spot (`aiSovPits`), and aims every Mortar Pit, as `ORDERS.focus` does, at the guns, then Walls, then forts in reach
  while no enemy army is (`aiSovAim`, `b.sovAim`). Its use of the Mandate Array (`aiMandate`, below under Megastructures)
  is written and benched but off (`MANDATE.ai`, Dec 18 2026: it cost its armies more than it won).
  Missions, Horde (`hordeLevelOn`) and Contingency stop at Warlord. Notes below that say Easy, Medium, Normal or Hard
  mean those keys: Settler, Pioneer, Colonist and Commander. The rival has a **doctrine**
  (Rival doctrine: the Steward, balanced, by default, or Random, the Warden (turtle), Salvager (raider), Herald (rusher)
  or Architect (tycoon); with three or four players one for each rival if you like; see below).
  **Players: Free-for-all · 3** adds a second rival (red and green): a round planet with the three starts 120° apart
  (player 0's third is generated and turned round onto the others, resources placed tile for tile so each third
  has as many). Capturing a Command Base hands over everything its owner built (`eliminate`); the last colony
  standing wins. Standard, Islands, Crater, Plateaus and Sky islands maps (`ffa: true` in `SHAPE_PRESETS`), and The Wheel and
  Three Mesas, which are made for three (`minPlayers: 3`); the green team's
  art is the red team's recoloured at run time (`recolorArt`), and each AI fights its nearest rival (`rivalOf`).
  Standard also takes four (`players: 4`, `std4`): like Passenger Town, the Walking Factory and The Dam, it turns into a
  four-quarter map with four (`quadMap`; a colony in each corner, plain Standard terrain, no `crossShape4`), and stays round
  with three. With four players (Crossroads, Four Isles, Twin Valleys, Standard and the other maps that take four), **Teams: 2 vs 2** puts the two western colonies
  against the two eastern ones; on **Long Haul 2v2** (made for it: picking it turns Teams on) the two southern colonies
  against the two northern ones (see Multiplayer).
  **Long haul 1 vs 2** (`v12` on Long haul, `vs12Map`): Long haul with three players (the Players choice reads **1 vs 2**)
  keeps the 1 vs 1 planet's size (Large: 38×120; Immense or Planetary: 63×200) and your landing site alone at the south
  end; `generateMap` lays it out as for two, then splits the far end (a shift of the far colony's ground left for the
  west half and right for the east, tapering off down the map), so both rivals get the far colony's full landing zone
  and fields, side by side (on planets too narrow for 26 tiles between them, or a fifth of the length, the east one lands further down). `S.teams` [0, 1, 1]:
  the two rivals are allies (the ally AI, a shared win, down-not-out); any Victory (Domination and Uplinks stay each
  colony's own). In multiplayer seat 0 is the solo side. A handicap challenge, not balanced; Random never picks it.
  **Uplinks and the Trade Post placed evenly** (owner, Dec 12 2026; until then the 120° turn of a three-colony map, which
  doesn't fit this layout and often stood them nearer one of the pair): by the walk on foot from each landing site
  (`vs12Walks`: walkFrom's steps, a breadth-first count), not straight lines. The **three Uplinks** (`placeUplinks`) stand
  across the middle band: one by the middle of the width, as near you as the nearer of the pair (`vs12Lean`), and one to
  either side, chosen together so the set is even: your walks to them, nearest first, against the pair's (to each, the
  nearer of the two), the tightest the map has (within 4 steps on nearly every map, 8 at most in the test), the side two
  as alike as a mirrored pair can be (where the walks meet only at a cliff's end, one leans your way and its fellow as far
  the pair's). The **one Trade Post** (`placePosts`) goes where you walk as far as the nearer of the pair (within 2 steps on
  nearly every map, 10 at most in the test), by the middle of the width, at the usual rules first (then `TRADE_POST.relax`
  and `near`); its pad cleared as ever, the deposits just moved off it alone (the map has no symmetry to keep). **1 vs 2
  maps from a given seed changed on Dec 12 2026** (the Uplinks, the Trade Post and the deposits moved off its pad); a saved
  1 vs 2 game keeps its map, which the save holds, and every other map is the same as before.
  Test: `node tools/long-haul-1v2-test.js` (1b: every size, five seeds).
- **Colony:** no rival. Settle the planet at your own pace, with colonization milestones and an optional ladder of
  **Colony goals** (see Colony goals, Records and achievements below). Free play has the full
  building roster, missiles and nuclear silos included, to experiment with, plus the **Research Lab**.
- **Horde** (Custom Game, Mode: Horde; alone or co-op in multiplayer, below; `HORDE` in `js/defs.js`, the Horde section of `js/sim.js`,
  `hordeTopLine`/`hordeObjective`/`showHordeOver` in `js/ui.js`): pure survival on **Long haul** (locked; Large by default).
  A Colony game underneath (`opts.horde: { level, goal }` → `S.horde`), with no nests and no nightly tunnels: at the far
  end (the absent colony's landing spot) **the Maw** (`BDEFS.maw`, armor 600, a nest for `isNestB`: guards, alarm, and
  `deepSurgeTier`'s bursts as it cracks) with four huge tunnel mouths (`burrow`s with `b.maw`, dug open again each wave).
  A countdown between waves (`hordeGap`: `levels[k].gap` [first, less each wave, least]) on the top bar ("Wave 7 in 1:40 ·
  23 up") and the Goal card (what's coming, new kinds marked). Waves are **cumulative** (`hordeWave`): each kind joins at
  its wave (`kinds`: Scuttlers 1, Brutes 4, Leeches and Spitters 7, Sappers 10) and stays, growing (`base + per × (n −
  from)`, times the level's `mult` and `1 + ramp × (n − 1)`, capped per kind by `cap`, except on Warlord, `uncapped`: its
  waves grow without end, about 330 by wave 20, 650 by 30, 1,100 by 40); every 5th is a boss wave (× 1.25, led by a
  Harrow whose health grows with the wave, `hordeHarrowHp`; two from wave 15 on Commander and Warlord). The queue
  (`S.horde.q`) comes out of the mouths a few at a time (`hordeSpawn`, every `pace` s), at most `room` (110) up at once,
  at most `queueMost` (400; a level's `queue`, Warlord's 1,500: `hordeQueueMost`) waiting, and any more held over in
  `S.horde.over` (counts by kind, `hordeHeld`) to join the next wave's queue, never dropped;
  down three lanes of waypoints (`hordeLanes`, `hordeMarch`); from wave 8 side tunnels open on the flanks partway down
  (`hordeSide`, `side.share` of each wave). The waves route through Walls, Gates, Outposts and Keeps (`routeOpts` breach)
  and bite through them (`hordeBreach`); Spitters go for guns (`murmurSpitStep` with `t.p`), Sappers dig under the first
  defences they meet, Leeches drink a Fuel Station or Generator (`hordeLeech`). A wave cleared drops salvage crates by the
  front line (`hordeSalvage`). Lost when the Murmur batter the Command Base to `fall` (it takes `baseTakes` of their
  blows; a Harrow's floor for it is `fall` too). Won by clearing wave `HORDE.waves` (Fixed) or wrecking the Maw
  (`hordeMawDown`); Endless (and Warlord, always) never ends on the count, and the best wave per level is kept on the
  device (`terrafall.hordeBest`, UI only). A computer-run colony in Horde builds guns and an army (`S.horde` in
  `js/ai.js`). `node tools/horde-test.js [level] [minutes] [seed] [fixed|endless] [--noai] [--fort] [--pair]` plays one headless.
  **Co-op Horde** (multiplayer; `mpHordeSettings` in `js/mpui.js`, the host's Waves and Goal as `settings.horde`, newGame's
  `opts.horde.pair`/`crew`): **side by side** (`pair`, the default for two): the host and the first partner each run a
  colony, allies (`S.teams` [0, 0, 1, 1]) in the south-west and south-east places of **Long Haul 2v2**, the other two
  places empty, the Maw midway across the north end; the Murmur take their own slot (`S.wildSlot`, as in Versus, player
  1 being a colony). `S.horde.ps` [0, 1], `HORDE.lanes` lanes per colony across its half (`H.laneP`: whose), the queue
  spread over all of them, a boss wave's Harrows one per colony (`hordeLaunch`), messages to both (`hordeSay`), salvage
  per colony (`hordeSalvageAt`, only to colonies standing); a Command Base battered down while its partner's stands is
  **down** (`hordeFall`, `FALLEN` below: watching, its robots idle, the waves still at it) and back once the partner's
  armed warbots hold the ruin (`hordeRetake`); lost when **both** are down (`H.lostP`, `H.falls`). Waves × `HORDE.pair.mul` (1.8; the
  kinds' caps too), `pair.room` (160) up at once, the Maw's guards × `pair.guards`. **One colony together** (the host
  taps the partner across: shared colony co-op, `S.crew`, on Long haul): waves × `1 + HORDE.crew.per` (0.3) per extra
  person, at most `crew.most`. Further people in the lobby share the host's colony. `S.horde.mul` (saved, checked) holds
  the scale (`hordeWaveNow`); `hashState` covers the waves. `node tools/horde-lockstep-test.js [pair|crew|teams|both|all] [minutes]`
  plays co-op Horde (and `teams`, a 2 vs 2 game of two people) on two headless devices through a stand-in relay, both
  giving orders, with a reload and rejoin, and checks their fingerprints every second; `pair` and `teams` also play out
  a fallen ally on a script (fall, refused orders, help command, a reload while down, the retake, own orders again; Teams:
  both fall and the team loses). `node tools/horde-test.js ... --pair [--fallonly]` checks the same headless first.
- **Fallen allies** (`FALLEN` in `js/defs.js`; the "fallen allies" section of `js/sim.js` after `eliminate`): in a game
  with teams (`fallTeams`: `S.teams`, not a mission or a Contingency battle) a colony whose Command Base falls while a
  teammate stands (`teamStands`, `canFallDown`) is **down**: `P.out` as any fallen colony plus `P.down` `{ t, by }`
  (`isDown`). `applyOrder` takes no order from an out colony (but `rivalDifficulty`). **Teams**: `eliminate` (a capture,
  not a nuke or surrender) hands everything to the captor as ever, but marks each building `b.was` (the base too, at the
  captor's already) and leaves the colony's roads, pipes, lights and overpasses its own (plans dropped); a computer
  captor keeps `FALLEN.prizeKeep` warbots in the base (`keepW`). A teammate capturing that base back (`captureBuilding`)
  calls `reinstate`: every building marked its own still standing comes back from whoever holds it, the base at
  `FALLEN.armor` of its armor, and `FALLEN.crew` robots step out (`FALLEN.hordeCrew` in Horde), with `FALLEN.goods` in its store. **Horde** (side by side): `hordeFall` (the base stays
  at `HORDE.fall`, the colony keeps everything: dispatch skips an out colony, so its robots idle; guns and warbots still
  fight), `hordeRetake` once a second: a partner's armed warbots within `FALLEN.retake.r` of the base and no Murmur that
  close fill `b.hRet` (`b.hBy` whose; `secs` s; Murmur stop it, nobody runs it back `decay` a second), drawn as a ring
  (`drawFallenBase` in `js/render.js`; in Teams a pulsing ring in the fallen colony's colour round its held base). The
  team loses only when the last stands no more (`teamFallen` clears the others' `down`; `eliminate`'s end check counts a
  down person as still in). **Help command** (`ORDERS.lend(p, q, on)`, only from p's own people): the fallen colony's
  `P.help` = the survivor's; `mpOrderCol` (`js/lockstep.js`) sends a person's orders to the colony they help, and
  `fallenTick` (`js/mpui.js`) switches that device's `ME` to it (and back when they're back or it's taken back: the
  banner's button, `fallenBanner`). A down person's device still rejoins after a drop. AI (`js/ai.js`): a fallen
  ally's base held by the enemy scores first in a rival's attack and march choice; in co-op Horde `aiRetakeRuin` sends
  armed warbots to hold the ruin. UI: the banner, the Goal card's `fallenGoalLine`, the Horde top bar, the body's
  `fallen` class (no build bar or panel buttons). `P.down`, `P.help`, `b.was`, `b.hRet`, `b.hBy` are in `hashState` and
  `checkSave`; the log's `back` event is in the end report.
- **The Murmur** in every game (the setting **The Murmur**: Off, Quiet or Active, Active by default, never on Lunar):
  native creatures, nobody's side, whose nests sit out in the wilds and whose tunnels spread toward power every night,
  packs coming up through their exits to raid every colony alike (see The Murmur below).
- **The Missions screen** (`renderMissions` in `js/ui.js`): the chapters on the left (`missionChapters`, each with a
  progress bar), the open chapter's missions as picture cards, and a mission's page with a map of its planet
  (`drawMissionMap`, the Landing scan) beside the goals and levels.
- **Missions:** the tutorial campaign (`MISSIONS` in `js/missions.js`): hand-picked planets, each with its own goals
  and Easy, Normal and Hard levels, that teach the game one idea at a time in seven chapters, in order: **First Steps**
  (a building and its road, Stone and Cement, batteries, the first Alloy), **Growing the Colony** (ending with *Rain*, an Atmosphere Engine), **Roads and
  Traffic** (including **Arterial**, an Express pair with on-ramps and Freight Truck deliveries), **Industry and Trade**, **Sea and Sky** (all Colony games, so the economy is learned in peace), then
  **First Contact** (the Murmur's nests, their cavern lair the Hollow, their craft, other forms and hunt on Active (*What Comes Up*), terraforming under an endless dust storm and in the Bloom (*Seed Vault*, *Under the Bloom*), a passive rival, stripping Passenger Town for salvage past its old sentries (*Passenger Town*), a dam to reinforce and a rival's to burst (*The Dam*), a border war, a chokepoint against a Herald, and the Sundering Ray striking the deep under a colony the tunnels have reached and holding the night the Murmur answer (*Something Keeps Time*), and the Harrow brought down by an army before it reaches the Generators (*The Harrow*)) and **War** (Ammo and
  repairs, trade convoys, escorts and convoy raids against a Salvager, Torches, Bulwarks and missiles against a Warden, the Nuclear race, the megastructures (*Aimed the Other Way*: a Shield Dome, Arrival City and its bonus, the Orbital Lift (a drop called down, a load sent up), the Lance of Corvane, one shot down a row of depots), a greened valley held against a Herald's Torches (*Landing Zone*), a Steward's Storm Front over your base broken and one sent back (*Overcast*), the Uplinks, and the final assault with Keeps and bombers). **King of the Hill**, just before **Final Descent**,
  is an Uplinks race for three on The Wheel against two rivals of random doctrine (Normal ones on Hard; `victory:
  'uplinks'`: missionOptions sets `S.victory` and calls `placeUplinks`; goals: hold an Uplink, hold two at once, win
  the race; a rival winning it loses the mission with `M.why = 'uplinks'`). All of them are open
  from the start. Missions have five of the rivals' levels, Settler to Warlord (`MISSION_DIFFS` is `DIFF_ORDER` up to Warlord; a
  mission's `diff` is its index, Colonist the default); values tuned on the old three levels stay written
  `[Settler, Colonist, Commander]` and `mPick` reads them for five (Pioneer between the first two, Warlord half a step
  past Commander, a rival level up; a five-long array sets each level), `mLimit` the clock (Pioneer has Settler's,
  Warlord Commander's), and the Command Base starts with ×1.5, 1.25, 1, 0.75 or 0.6 of its goods. Finishing one ticks it
  off at that level (saved by its `id`, so a reworked mission keeps its ticks; `loadCampaign` moves ticks from the old
  Easy, Normal and Hard onto Settler, Colonist and Commander once, marking the save `lv: 5`, and a game saved in a
  mission before then loads at the matching level, `lv5`), and the list marks the first unfinished one **Next up**. A mission is plain data: `chapter`, `brief`, `intro`
  lines for the briefing card, the planet (`seed`, `size`, `rough`, `biome`, `shape`, `players`), the rival (`rival`
  level per difficulty, `style`, `rivalBonus`, `passive`), `limit` (minutes per difficulty), switches for what
  missions otherwise leave out (`war`, `lab`, `events`, `wildlife`, `nuke`), `pressOn` (the rival's trade convoys keep to
  schedule whatever comes: Convoy's), `layout(m, W)` to edit the generated map
  (`placeField`, `placeFertile`, `mapTiles`, `mirrored`), `setup(S, diff)` and up to four `goals`. Built-in goal kinds
  count buildings, goods made, bots made or owned, road tiles, one-way tiles, lights, land, Outposts and the capture;
  any other goal counts itself with `count(P, S)` and its own `text` (bridge tiles, a Ramp up a ledge, research done,
  trades, nests cleared, minutes held, a nuclear launch). Each goal's `hint` names the real buttons and keys and its
  `ui` selector lights up the button it needs (`missionCoach` in `js/ui.js`; with `at`, a ring pulses on the building
  whose panel holds it: a type, or a function naming the very building or robot, or `{ e, ui }` with the buttons for
  that step, as Airlift's Crawler and Harbour's two Ports; a hint that says "Trade Post" rings the nearest post). Steps already taken stay dark (Build while its menu is open, the card while placing that
  building: then **Build here** lights, as Paths' **Build** does once a sketch is drawn), a lit button below the fold of
  a panel is scrolled into view once, and a `built` goal whose site is already going up (`goalSites`) says to wait for
  it, or to **Lay road** to a site with none (`siteNeedsRoad`), instead of asking for another (its own `wait` text if
  it has one). From the second mission on, setup puts down the colony the earlier missions taught:
  `kit(S, types, workers)` builds each type where the rival AI would (`aiFindSpot`), finished and road-joined (`KIT6`:
  Harvester, Quarry, Cement Works, Fuel Station, Ore Mine, Crystal Tap, Smelter, Chip Fab, Bot Foundry; `KIT7` adds a
  Bio Farm, `KIT8` a Grove Planter, from Pipe Dreams on, so the Smelter doesn't burn the Harvester's groves dry; an
  Agribot comes for each Bio Farm and Grove Planter past the one you land with), and `preBuild` puts down one building where the mission wants it; custom goals count tiles with
  `ownTiles(test)`. Goals once met stay met (`M.got`) unless they say `hold`. **Capture lock:** while any goal other
  than capturing the rival Command Base is open, that base holds at 1 armor against you (`captureLocked`, applied in
  `hitBuilding`; its panel says to finish the other goals first), so winning too soon can't lose a mission.
- **Contingency** (`js/contingency.js`, the engine; `js/contingency-ui.js`, the screens; CONTINGENCY.md, the plan): a
  replayable campaign on the globe of Ithaca I, opened by the main menu's **Contingency** button (`openContingency`, the
  one way in, for the menu's Campaigns area to take over). One turn is one year on the Arrival clock, T+1 to T+31. The
  atlas is `js/contingency-atlas.js`, written by `tools/atlas/contingency_table.py` from what `tools/atlas/atlas.py`
  leaves in `tools/atlas/out/` (run atlas.py first): 28 territories (`CONT_TERR`: id, name, region, lon, lat), the land
  borders where atlas cells touch (`CONT_LAND`), the sea crossings (`CONT_SEA`, CONTINGENCY.md's table, plus the Shoals'
  own channel), the way down to the Hollow from Violet Reach (`CONT_BELOW`), orbit from Pathfinder's Landing to Argos
  (`CONT_ORBIT`; an Orbital Lift adds its own) and a 256 × 128 territory map of the globe (`CONT_CELLS`, run-length
  rows). **The engine** keeps the whole run in one plain object (it is the save) and rolls only from its own seeded
  generator (`contRand`: mulberry32, its state `run.rng` in the run; lint treats it as a simulation file), so the same
  seed and choices replay exactly. `contNewRun(opts)` deals it: your callsign (side 0) and the other three with doctrines
  (random and different, or set), resources per region (`CONT_REGION_RES`), the fifth Uplink (four are fixed: Northcap,
  Stillwater, Lantern Reef, the Lunar Relay), four homes at least three borders apart (fortified to 2), two 1-star
  Command Groups each, the Murmur at 2 in the Bloom, 3 in the Hollow and 1 under every surface Uplink. A turn's phases
  (`run.phase`): `plan` (income in, `contBuyGroup`, `contFortify`, `contBuyRefit`, `contBuyCard`, `contUseCard`,
  `contOrder`, truce offers `contOfferTruce` / `contAnswer` / `contBreakTruce`), then `contEndTurn` (the rivals spend
  and order, `contAiPlan` by doctrine in `CONT_AI`; all moves at once, `contMoves`; a battle for every contested
  territory), `battles` (yours wait for `contAutoResolve` or `contBattleResult`), `murmur` (`contMurmurSpread`:
  spread into unguarded neighbours at `CONT.spread` × the meter, growth on unheld ground, surges from level 3 and at a
  transmitting side's Uplinks), `surges`, and `report` (`contYearEnd`: megastructures act, truces run down, the next
  year's event, the win checks `contCheckWin`, the report in the log voice `contReport`); `contAdvance` moves on until
  the person has something to do. Auto-resolve (`contOdds`) weighs each side's strength (`contPower`: kit warbots by
  rank, Heavier Kit, fortification ×(1 + 0.15 a level), home, cold or island or lunar ground, an ally next door,
  refits, supply lines, a battle card, the difficulty for rivals and `CONT.playedEdge` 0.92 for yours) to the power
  2.2. Saving: `contSave` / `contLoad` (JSON with an FNV checksum and a shape check: a corrupt save is refused), kept
  as **campaigns**: up to `CONT.slots` (5) runs on this device, each under `terrafall.contingency.slot.<id>`, with an
  index (`terrafall.contingency.slots`: the active campaign, and a line each: seed, callsign, difficulty, year,
  territories, Ironman, a battle under way, last played; `contSlots`, `contSlotInfo`). `contStore` and `contRestore`
  work on the active campaign (`contSlotUse`, `contSlotNew`, `contSlotDelete`, `contSlotRun`); the old single save
  (`terrafall.contingency`) becomes campaign 1 the first time the index is read. A battle's match carries its campaign
  (`S.contingency.slot`), and `contBattleOver` makes that campaign active again (or the one with its run's seed) before
  the result goes back. The match saves in the normal game save; when another campaign's battle would overwrite one
  there, `contPlayBattle` keeps it beside its campaign (`terrafall.contingency.slot.<id>.battle`) and puts it back when
  that campaign plays on (`contBattleWaiting` shows Resume). Files: `contFileText` / `contFromFile`
  (`{ terrafall, kind: 'contingency', save }`; an Ironman campaign is never written to or read from one). **The
  Campaigns screen** (`cgSlotsSheet`) is the first sheet `openContingency()` shows (the new-run sheet when there are
  none; `openContingency(true)`, after a battle, goes straight back to its campaign): Continue, Delete (confirmed), Save
  to file, New campaign (`cgReplace` first when every slot is taken), Load from file (`#cg-import-file`, `cgImport`);
  the globe's top bar has **Campaigns** (`#cg-camps`, `cgToCampaigns`). Headless test: `lh/cg-slots-test.js`. **The screens** draw
  Ithaca I as a planet seen from orbit (`js/contingency-draw.js`, only when something changes; turned by drag, swipe,
  wheel or the arrow keys): over the stars (`#cg-stars`), a WebGL canvas just round the globe (`#cg-gl`, `cglRender`:
  one fragment shader samples `art/globe/ithaca-2048.webp`, or `ithaca-4096.webp` once the globe is over `CGL.hdAt`
  device px across, for a soft terminator from the upper-left light, the sea's glint off the picture's land mask, the
  clouds, the haze at the limb and the halo; at `CGL.moveDpr` while it turns, sharp again when it stops); without
  WebGL, on a software renderer (`WEBGL_debug_renderer_info`: SwiftShader, llvmpipe...), when the first
  `CGL.slowChecks` full draws average over `CGL.slowMs` (50 ms), or from a page opened as a file, the globe is shaded
  per pixel instead for the rest of the session (`cgDraw2d`: the same 2048 picture and clouds read as pixels, up to
  `CGL.flatMax` px across, `CGL.flatMove` while it turns, made again only when the view or tints change). The clouds
  are a layer of their own drifting slowly east over the ground (`cglCloud`: `CGL.cloudDrift`, a lap in about 18 minutes,
  by the page's clock, still with reduce motion on): in WebGL only `#cg-gl` is drawn again, each `CGL.cloudStep` device
  px of drift (at most every `cloudMinMs`); per pixel the shaded planet is kept without them (`CGS.f2`) and they are laid
  over it again (`cglClouds2d`) every `flatCloudMs` at most, `flatCloudRows` rows a frame, so no frame takes long. Each
  owner's territories are tinted (a soft fill, stronger at the edge, painted onto a 1024 × 512 picture of the globe by
  `cglTint` when owners, the pick or the targets change) and outlined in their colour with a dark casing, the picked
  territory in white and the move or weapon targets in yellow (dashed for a weapon), and the borders on land are thin
  pale lines, a little stronger between regions (`cglLines`): all smooth lines from `js/contingency-globe.js`
  (`CONT_RINGS`, `CONT_BORDERS`, written by `tools/atlas/globe_borders.py`), and a tap picks the territory whose
  outline holds it (`cglPick`). Markers for Uplinks, homes, groups, forts and the Murmur, Argos as a little cratered
  moon beside it (`cglMoon`) with its two halves, and the orders as arcs; a group is moved by Move and a tap, or by dragging its
  pill (or its territory's marker) onto a neighbour (`cgDown` picks it up, `cgUp` gives the order); a territory card (`cgCard`), the Spend panel, the battle
  card (its odds, a battle card to play, Play or Auto-resolve), the year report, offers, the end, and the new-run
  screen (callsign, difficulty, Advanced: doctrines, Murmur, events, turn cap, Ironman, seed). **The layout** (the
  Command Deck look: ART_GUIDE.md, "Command Deck interface"; its CSS is the Contingency block of `style.css`): the top
  bar (`#cg-top`, filled by `cgSync`: callsign, Arrival clock with "ends T+31" when the turn cap is on, Reserve and its
  income a year, the Uplinks as five diamonds `#cg-uppips`, the Murmur meter as 20 segments `#cg-meter`) and the foot
  (`#cg-foot`: Spend, Report, the orders listed by group in `#cg-orders`, the year and phase `#cg-phase`, End turn) are
  glass panels; the territory card docks on the right (a sheet across the bottom under 760 px). `cgSheet` gives
  `#cg-sheet` a class per kind (`cg-sheet-spend`, `cg-sheet-battle`...); Spend and the report (`CG_DOCK`) dock on the
  left from 1000 px (`cg-dock`), and `cgResize` centres the globe between the docked panels and sets `--cg-top` and
  `--cg-foot` for the CSS; `cgFlags` marks which columns are taken (`cg-carded`, `cg-docked`) so the walkthrough and
  the weapons strip go in a free one. The battle card sits under its territory (`cgPlaceBattle` turns the globe so it
  is just above the card), ringed in red by `cgReticle`; `cgBezel` draws the orbit ring with the view's centre. The panels
  wear the player's callsign colour (`--c` on `#screen-contingency`). The campaign theme plays
  at Contingency's place in the story (`MUSIC.loreLevel`). **The bridge to battles** (`js/contingency-battle.js`):
  `contBattleSetup` (engine) turns a battle into a setup: the region's biome and a map type from `CONT_REGION_SHAPES`
  (a free-for-all one for three sides), Small or Medium (Large at a home), a 25-minute cap (35 at a home), Uplinks
  victory on an Uplink territory, the Murmur at the territory's level (Colony mode, held until dawn, `TOD_LEN`: 12 minutes,
  when the Murmur are the only enemy, a surge too; the Hollow on its own map, won by its mound), the seats (you first) with
  their warbots, rank, refits and supply lines. `contPlayBattle` starts it with newGame (`contBattleOptions`: `setup`
  lands each kit with `contKit`, builds the defender's turrets, Keep, Mortar Pits and megastructure with `preBuild` at
  `aiFindSpot`, its line of Wall (`contWalls`) and its Shield Dome site (`placeSite`), and sets `S.contingency`: the run and battle, the seats' sides, the cap, the hold, the defender's seat,
  and `look`, each seat in its callsign's colour, which `lookTick` applies); `contBattleCheck` runs from `simStep` every
  30 ticks (the cap scored on land held, a close count going to the defender; the hold; the Hollow's mound; the Harrow
  six minutes in where the Murmur are at full strength late in a run). `showGameOver` hands a Contingency battle to
  `contBattleOver`, which sends the winner, its warbots left, a megastructure it finished and the fortifications
  standing to `contBattleResult` and returns to the globe; **Withdraw** (`#p-withdraw`, `contWithdraw`) is a loss with a
  retreat. The battle saves as any game does; its battle card's Play (or Continue) resumes it (`contSavedBattle`).
  **Cards in a battle** (plan stage 4): `S.contingency.hands` (each seat's in-battle cards, `CONT_IN_BATTLE`: Orbital
  Drop, Called Ringfall, Corvane Flare, the one played on the battle card first), `used` and `pre`, validated by
  `checkSave`; played through the order `contCard` (js/orders.js → `contPlayCard`: 6 warbots on open ground round the
  spot, five `meteorImpact`s round it, or every rival robot's battery down to 20), the computer's from `contAiCards`
  (the Flare at 4 minutes, the Drop by its base at 5, the Ringfall on its foe's at 7). Road Standard lays road from the
  base toward its nearest Stone and Ore at the start (`contRoadStandard`); Foundry Surge doubles the seat's Foundries'
  work for 5 minutes (`contWork`, in `produce`); a flare year starts everyone's batteries at 40. The bar (`#cg-bar`,
  `contBarTick` from `uiTick`) shows the clock and the cards; Drop and Ringfall aim at a tapped tile (`#cg-aim-pad` over the map: a drag still pans) or at the
  crosshair in the view's middle (Here, `#cg-aim`). Sealed Research seals one Research Lab upgrade, picked when it's
  fitted (`side.sealed`, set done on the seat's player in `contKit`); Torch Doctrine makes that seat's Torches do ×1.5
  to the Murmur (`contTorch` in `torchFire`). In a battle against the Murmur alone the top bar's clock reads the time to
  dawn and the nests left, or the Deep's mound (`contTopLine`).
  On the battle's end the cards played leave the run's hand, and a battle-card one unplayed goes back.
  **Ironman** (`run.opts.ironman`, carried into the match as `S.contingency.ironman`; `contIronman`, `contIronmanSave`):
  the battle keeps only the autosave for Continue: `checkpointTick` writes no restore points, `showCheckpoints` offers
  none and `restoreCheckpoint` refuses one, `canSaveSlot` and `cloudCanSave` say no, File and Slots are hidden in the
  pause menu (which says why: `CONT_IRONMAN_NO`), `loadSlot` and `loadSaveText` refuse an Ironman battle's save, and a
  battle begun can't be auto-resolved instead (`contAutoResolve`).
  In a battle the goal card says what wins it (`contObjective`, from `objectiveText`; `objectiveStep` gives no Colony
  steps) and a battle against the Murmur shows no Colony milestones (`checkMilestones` is skipped); clearing every
  nest wins one, as does the hold.
  The first turn of a run shows a four-step walkthrough (`cgCoach`, `#cg-coach`: turning the globe, moving a group,
  Spend and the Uplinks, End turn and the battles), moved on by Next or by the first order, ended by Skip or End turn
  and remembered on the device (`terrafall.contingency.coach`). The main menu's Campaigns card reads the line of the
  campaign last played from `contingencyMenuLine()` ("Year T+7 · COBALT · 11 of 28 territories · 2 Uplinks · 3 campaigns").
  A kit's warbots come in waves (`CONT_WAVES`): 4 with the base (6 for the defender), the rest half at 3 minutes and
  half at 6 (`S.contingency.waves`, `waveN`, checked by `checkSave`), so a high rank doesn't flatten a landing in the
  first minutes. Battle length: `lh/contingency-length-test.js` plays battles through the bridge with the computer on
  every side (autoplay) and reports how long each lasts.
  **The Murmur in play** (stage 5): a surge is a Colony-mode battle with the Murmur at least Active, held until dawn
  (one turn of the day, `TOD_LEN`, the night last); the Hollow assault is played on the Hollow map, won when the
  Deep's mound falls, and when the mound's own Harrow bursts out (`harrowMound`, under `HARROW.mound` of its armor)
  `contBattleCheck` sends its twin the other way (`S.contingency.twin`); the Harrow comes up six minutes into a
  full-strength battle late in a run or with the meter at 60+ (`spawnHarrow` at the nest nearest your landing).
  Headless test: `lh/contingency-murmur-test.js`.
  **The writing** (stage 7, LORE.md's log voice; `contReport`, `contEnding`, `CONT_EVENTS[k].line` the forecast and
  `.now` the year itself): a report runs the year's event, then headed parts ('§' lines: our lines, long-range
  listening, open channels, standing), next year's forecast and the odds of contact. The ending: "Ithaca I secured for
  the Sponsor. Awaiting colonists. Arrival clock: T+n. Probability of contact: x%. Still counting." (0.2% at T+31),
  "Reserve exhausted. Carrier dark.", or the rival that speaks for Ithaca I; each beaten rival's on-defeat line (its
  doctrine's `voice.surrender`); the run's numbers. Nothing names Earth's fate (`lh/contingency-test.js` checks).
  **Megastructures on the globe** (stage 6, `contYearEnd`, `contIncomeOf`, `contFortOf`, `contPower`, `contUseCard`,
  `contMovesFrom`, `contCardCost`, `contMurmurSpread`, `contUplinks`): the Lance strikes an enemy territory two
  borders away every 3 years (−1 fortification, its groups −1 star); the Sundering Ray quakes a neighbour every 2
  (−1 Murmur, or −1 enemy fortification). Yours are aimed in the Spend phase (`contWeaponReady`, `contWeaponTargets`,
  `contAim` into `run.aims`, checked by `contValid`; `cgWeapons` and `cgPickTarget` on the globe, the range lit by
  `cgTargets`, the aim a red arc); Skip, a pick no longer in range, or a rival's weapon uses `contWeaponAuto` (the
  most fortified target; the Ray the Murmur first); the report logs the shot (", as ordered"); the Shield Dome turns enemy cards and both
  weapons away and adds a star's warbots to its defender; Arrival City +3 Reserve and fortification 3; the Orbital
  Lift launches to Argos and back and halves Orbital Drops; the Atmosphere Engine +1 here and in your neighbours,
  −1 in a rival's, and stops the Murmur spreading in; the Deep Core +3, and +1 Murmur next door each year; the Great
  Uplink counts twice. One finished in a played battle is kept (`contBattleOver` → `contSetMega`) and built at the start
  of the next battle there; taking the territory wrecks it, unless the winner seized it in a played battle
  (`contBattleOver`'s `keepMega` → `contTake`): then it carries over intact. Headless test: `lh/contingency-mega-test.js`.
  **The atlas's landmarks** (`js/landmarks.js`; LORE.md, The atlas): a battle in a territory with one (`LM_AT`,
  `contLandmark`) gets it from its setup, before the kits land (`lmSetup`): outward from the middle of the line between
  the sides (`lmMiddle`) to the first spot where its tiles are open ground clear of everything (posts, Uplinks, nests,
  roads, tides, lava, tunnels), what blocks the way on level ground with a ring of open ground round it, 7 tiles from
  every base (then 5, then a compact shape: `lmShape`'s `small`), and every tile either base reached before is still
  reachable (`lmReach`); deterministic from the map and the battle's seed. `S.landmarks` (`id`, `x`, `y`, `v`, `solid`
  rock under its art, `area` nothing built: `lmNoBuild` in `canPlace` and `canRoad`, `water`, `rock`, and a geyser's `on`,
  a wreck's `hatch`, `hold`, `got`) is saved, checked (`lmCheckSave`) and hashed. Solid tiles are drawn as the ground
  under the art (`pillarAt`). The pieces: the Pathfinder's hull (5 × 2, blocks), Passenger Town (8 houses on a street,
  or 4 in the compact one; its lawns the garden's deer graze: `lmGarden`; the welcome sign lit at night), the Ring
  Shard Spire (3 × 3, blocks; Crystal round its foot at `LM_CRYSTAL` 1.5×), the Long Falls (a 5 × 2 cliff of rock, its
  pool and stream, which can be bridged), the Stone Forest (pillars never side by side; robots among them take
  `LM_COVER` 0.75 of the damage: `lmCover` in `damageBot`), Glass Lake (ice: crossed, not built on), the Clock Geyser
  (`LM_GEYSER`: from 45 s, every 90 s for 8 its vent turns to rock, `terrainChanged`, and robots within a tile and a
  half are scalded 4 a second and pushed off the vent: `lmTick`), the Breach Fields (shafts, blocking), Silent Crater
  (Argos: a floor not built on, its peak blocks), Ledger Post and Spring Market (the Trade Post nearest the middle,
  named: `lmPostName`), and three wrecks (3 × 2, the hatch below): one of your robots within a tile of the hatch for
  `LM_WRECK_HOLD` (20) s recovers its log (`got` 1; `lmUiTick` opens it, `lmKeepLog` keeps it for the Lore guide's
  atlas page, `#lore-logs`); `contBattleOver` puts it in `run.logs` (checked by `contValid`) and the year's report,
  won or lost, and a later battle there has `got` 2. Hover or tap: `lmSheet`; the names in faded atlas lettering zoomed
  out and over the one hovered (`lmLabels`). Art: `lm-*` keys, loaded only in a battle with a landmark
  (`ensureLandmarkArt`; one-file: `dist/landmarks.js`), ART_GUIDE Batch 32. Headless test:
  `lh/contingency-landmark-test.js`.
  Browser test: `lh/contingency-bridge-test.js`. Headless test: `lh/contingency-test.js` in the test kit (50
  whole runs auto-resolved, determinism, saves).
- **Observer mode:** the computer plays every colony (two to four, each with the doctrine you pick, with Custom Game's map,
  victory, level, rules and challenge options) while you
  look on at up to 8×, with a scout report on what each is doing and a camera that follows the fighting; nothing is
  saved (see Observer mode below).
- **Replays:** every single-player game is recorded on this device (its start and your orders: well under a megabyte a
  game hour) and can be watched again from More, Replays, at up to 8×, with a timeline to jump anywhere; kept as a file
  and opened on another device (see Replays below).
- **Scout reports:** in your own games, a message now and then on what a computer rival is up to (massing for a push on
  your east Outpost, a band heading for your north road, a storm forming), once as it starts, with Go to the place.
- **Blueprints** (off by default; pause menu → Settings → Blueprints): keep a block of your buildings and the roads between them on the device, and place it again elsewhere
  with a ghost that turns; every site and road is planned at once.

Before each game, the new-game screen picks the mode, players and rival, the **map shape** (Standard, Long haul,
Chokepoint, Islands, Crater, Plateaus, Sky islands, Rift, Ring valley, Oases, Crossroads, Lakes, Tidal flats, River delta,
Volcano, Grand Canyon (two players; `grandCanyonShape` in js/world.js), The Spine (two players; `spineShape` in js/world.js), Passenger Town (two to four players; `townSetup` in js/world.js), The Walking Factory (two to four players; `walkerSetup` in js/world.js), The Dam (two to four players; `damShape` in js/world.js), The Ring (two players; `ringMap` in js/world.js), Orbital platforms (two players; `orbitalMap` in js/world.js), The Graveyard (two players; `graveMap` in js/world.js), The Void Fleet (two players; `voidMap` in js/world.js), Hollowgate (two or four players; `cavesMap` in js/world.js), The Redoubt (two to four players; the hill in `generateMap`, see below), The Hard Crossing (two to four players; rivers that freeze, see below), High Relay (two to four players; `summitShape` in js/world.js, see below) or The Hollow, and for three or four players only The Wheel, Three Mesas, Four Isles, Twin
Valleys and Long Haul 2v2: cards in groups, each with a sketch and a line on it). **Removed map types** (the owner's call, Nov 28
2026: Fault line, Canyon maze and Pinwheel, never played) keep their `SHAPE_PRESETS` slots (15, 16, 19), marked `removed`
with the map that stands in for each in `now` (Rift, Chokepoint, Crossroads), because saves, saved planets, multiplayer
settings, Observer mode's setup and the Contingency keep a map type as its index: every later index stays put. They are
offered nowhere (`shapeLive`: the map picker, Random, the Daily Planet, Survey complete); `newGame` plays a removed one's
stand-in (`liveShape`: a remembered menu choice, Observer setup or rematch on one gets it); a saved planet on one is left
out of Saved planets (`planetOk`). Their generators are gone, but a save made on one still loads and plays on (a save holds
the whole map): an old Fault line game keeps its fault and its earthquake (`S.fault`, `S.quake`, `updateQuake` in
js/sim.js, `QUAKE`). `tools/removed-maps-test.js` checks it and the **map size** (Small through
Planetary). On Standard, Huge is 60×84 tiles, Immense is 84×118, and Planetary is 120×168. Planetary supports up to
two colonies, including solo Colony play. Long and wide shapes preserve their proportions within the 20,160-tile
Planetary budget. Matches with three or four colonies can use Immense.
**Starter fields** (every map, Nov 27 2026): each colony's starter Ore field and starter Crystal field hold at least
`HOME_FIELD` (4) tiles. The plain stamp (`field` in `generateMap`, a 1.3-tile radius) comes to one to five tiles, and on maps whose
richer fields beyond lie over water, down a mesa or out of walking reach (Oases, Crossroads, Ring valley, Lakes, Passenger
Town and others) a seed could leave a home with a tile or two. `floorField` makes each up from the free tiles nearest its middle
(on the landing terrace's level, off the landing zone) once every other field is down, before the map is mirrored or turned, so
the twins match tile for tile; `homeFieldFloor` (in `newGame`) does it again for whatever a later layer cut (the
Walking Factory's yard, Passenger Town's streets), copied with the map's symmetry (three colonies on a turned map each
on their own, to the same count). Before that, it lays again just outside the town or the yard the Ore and Crystal they cut within
`HOME_CUT_R` (16) tiles of a base, as many tiles and as rich: Passenger Town's streets ran over the second fields out in front of
each base (on Small for two, seed 7, the Ore within 16 tiles went from 10 to 2). A
field that already holds 4 is left alone; the richer fields beyond are untouched. The Ring (`RING.field`, 4) and Orbital
platforms (`ORBITAL.field.home`, 5) lay their own; the Hollow's (3, `hollowMap`) and Hollowgate's inside colonies' are
their own too, and its surface colonies have no Ore or Crystal by design. `tools/map-audit.js` fails any home with fewer than 4
Ore or 4 Crystal tiles in walking reach within 16 tiles (more on The Ring and Orbital platforms).
**Fuel at home** (Nov 27 2026): each colony has an oil seep it can walk to within `HOME_OIL.r` (14) tiles of its Command
Base. On Small most map types had none: the "beyond" oil field and the middle one fell under the map's own features (the
massif, the town, the factory's yard). `homeFieldFloor` checks the ground the colony walks to (`walkFrom`:
from the base, before any road) and, short of a seep, lays one of `HOME_OIL.tiles` (3) on open ground `near` to `far` (6 to
11.5) tiles out, on ground this colony walks to and each twin on ground its own colony walks to, with the map's symmetry. Not
on the Hollow, Hollowgate, The Ring or Orbital platforms (they lay their own) nor on Sky islands, whose oil lies on the
mesas between (it never needed one). `placePosts` keeps a post's ground off each colony's nearest seep (it would move it off).
`tools/map-audit.js` fails a colony with no oil seep in walking reach within 14 tiles.
**Trade Posts and Uplinks on walked ground** (Nov 27 2026): where every colony stands on one walkable area (`S.zone`) at the
start, a map meant to be walked, `placePosts` and `placeUplinks` only use that area (no site in a pocket behind crags or
lakes that only a bridge or tunnel reaches, as Passenger Town Small four-colony corners and Oases Large seed 37 had); on
anywhere else only if the area has no room for one at all. Islands, Four Isles, Sky islands and The Ring keep their
crossings. **The Small-map gap:** past the usual distances (`TRADE_POST.minFromBase` 16, `apart` 12, 14 of 25 tiles open)
`placePosts` tries `TRADE_POST.relax` (14/10/12, then 12/9/11) for the rest, as fair as before, and with two colonies still two
short, a half-turn pair (fair as a pair). `placeUplinks` tries again with `UPLINK_CLOSE` (7 tiles from a base, not 10) when
its orbits don't fit (Four Isles for three on Small had 0 or 1 Uplink). `tools/map-audit.js` fails a site a colony can't walk
to on a walked map, a map with no Trade Post, or fewer than 3 Uplinks (as many as colonies for three or four), and counts
the maps with more than one post (one to a map since Dec 11 2026; a map with no shared spot gets a set).
With Planetary events enabled, Immense Ringfall targets up to nine sites per colony's share, and Planetary up to
eleven (six at smaller sizes). On Immense and Planetary, rivals allow extra time for long marches. With a fixed map
type and surface biome, the optional **Second biome** blends ground textures and plants along a winding transition.
The primary biome covers about 65% of the land and sets weather and world rules. Argos and the Hollow use their own
scenery (The Ring is always on Argos's, whatever the Biome setting; Hollowgate has the Biome on its surface and the Hollow's look in its caves, and no second biome). The second biome also travels with saved planets and multiplayer setups. Oases has five oases per side at
Immense and seven at Planetary. Immense Four Isles has larger home and central islands. The Hollow has richer Ore
and Oil deposits at the two largest sizes, and up to ten nest sites per side at Planetary. **More settings** (a collapsible section, its summary listing whatever isn't the default) holds the planet
number, the **biome** (named for its region of Ithaca I, `BIOMES[k].name`, with its kind of ground under it, `kind`: the
Rust (red desert), Greenreach (forest), the Polar Caps (polar snow), Emberwood, the Long Grass, Blackwater, Cinderlands, Steamwells (geothermal basin), the Shoals (tropical islands), the
Bloom and Argos, the moon; scenery only, with plants that roads and buildings clear), the
**terrain** (Flat, Gentle, Rolling, Rugged, Mountainous), the **resources** (Scarce to Abundant; Normal is
`RESOURCE_PRESETS` density 0.78, amount 0.8, which was Sparse until everything was lowered a notch: older saves,
saved planets and missions move up one, `resLevelUp`), the **rival doctrine** (one for all, or one for each rival),
and switches for the **Nuclear race** (on by default), **Megastructures** (on by default: the Lance of Corvane, the Sundering Ray, the
Shield Dome, Arrival City, the Orbital Lift, the Deep Core, the Atmosphere Engine and the Great Uplink; `S.settings.mega`, `megaOn`; missions keep their own, `mega` in a mission; a save from before it loads with them off), the **Great Uplink win** (beside Victory, off by default, Versus only: a second way to win alongside any Victory, teams too; greyed out without Megastructures or on the Hollow; `UI.menu.upwin`, `S.settings.upWin`, `gupWinOn`; carried in the lobby's and lockstep's settings and in Observer mode; a mission's `upWin`; a save from before it loads with it off), **Planetary events** (off by default), **The Murmur** (Off, Quiet or
Active, Active by default, for Versus and Colony; shown Off and greyed on Lunar; a map type's `murmur` sets it when picked),
**Day and night** (Always day isn't offered while the Murmur are on) and **Unlimited resources** (a testing switch: `unlimitedTopUp` keeps your Command Base at
`UNLIMITED_STOCK` of every good and fills whatever your buildings are waiting for, once a second). Resources come in separate
fields: your landing zone has a little of everything, and the rich fields beyond it are worth fighting for. None lie on a
Trade Post's pad (where nothing is built): a deposit the map put there is moved just off it, the same kind and amount
(`clearPadGround`; see the Trade Terminal row).

**Grand Canyon** has rocky shelves below the rims, then a canyon floor that opens into broad, fertile bends.
The river splits around two low islands and rejoins at the ends. Each rim has two single-lane natural descents,
a switchback and a side-canyon trail. Fords link the banks on foot, and Ports can use the continuous channel
(ships sail the river, but it is a heights map, not a naval one: `river`, so no Naval badge and no Shoals biome).
Players can cut additional ramps or build crossings through Paths.

**The Hard Crossing** (`SHAPE_PRESETS` `frost`, under Water, two to four players, `flat`, `std4`; the owner's pick of Dec 18
2026) splits the planet with wide rivers, a bank for each colony, and freezes them in winter. `frostMap(st)` tells it.
- **The map** (`generateMap`, laid over the finished land, step "The Hard Crossing"): an arm of river out from the middle of
  the planet between each pair of neighbouring colonies, every arm the same in its own frame: two colonies, one river
  right across (the half turn); three, three arms between the thirds of the round planet meeting in a pond; four, a
  cross along the middle lines between the corner quarters (Standard's four-corner layout, `std4`), meeting in a pond.
  An arm winds a little (`mid`) and is about 5 to 6.4 tiles wide (`wide`, a little more on a bigger planet). Each has a
  ford two tiles wide halfway out (and a second at 0.82 of the way on an arm 30 tiles long or more), with open ground at
  both ends. The river is the map's `tidal` layer (so nothing is ever built, mined, dropped or landed on it: every
  rule the Tidal flats' sandbars have), the fords its `ford` layer (open all year). With two and four colonies a tile is
  laid with its twins (exactly symmetric); with three, tile by tile round the planet. Not naval: no Ports or ships.
  Flood season never comes (a `tidal` map).
- **The seasons** (`FROST`, `S.sn` { w, next, n, warned, cl }, `updateSeason` in js/sim.js, started by
  `mapEventsStart`): summer until the first freeze, `FROST.first` (630 to 690 s) in, then winter (`FROST.winter`, 195
  to 225 s) and summer (`FROST.summer`, 400 to 440 s) by turns, each length from the seed and the change's number
  (`seasonLen`), with a message `FROST.warn` (60) s before each change. In winter the river's tiles are ground
  (`setFrozen`; the zones and routes worked out again, `terrainChanged`, and the tiles repainted), so any robot walks
  across anywhere; `FROST.closing` (20) s before the thaw routes keep off the ice (`flatsClosing`, a tile cost of 40 in
  `tileCost`) and every ground robot on the ice or on its way over it plans again (`iceClosing`). At the thaw a ground
  robot on a river tile that is open water again (not a bridge) is thrown onto the nearest bank (`nearestTile`) and
  loses `FROST.hurt` (a third) of its full health, never its last point. Saved, checked by `checkSave` and hashed.
- **Bridges** (`riverOpen`: `canRoad`, `railBlocked`, `pipeBlocked`): a road, track or pipe over the river's open water
  crosses it as over any water (a bridge); none is started on the ice. It stands through the winter (on the ice) and is a
  bridge again at the thaw.
- **Looks**: the ice is `ART.ice` (ART_GUIDE Batch 59, `drawIce`, soft-edged into the banks like the flats); the
  frost creeping in, the cracks before the thaw and the change itself are drawn each frame (`pevSeason` in
  js/planetev.js). A season card beside the clock (`updateSeasonChip`) shows summer or winter and the time to the change.
- **Rivals** (`aiFrost` in js/ai.js): at the freeze, a rival with an army of its attack threshold or more pushes
  (`P.pushOn`, until the closing), so it uses the ice; in the last 30 s of winter its rally points on the ice move to the
  nearest bank. `tools/winter-rivers-test.js` covers the map, the clock, a freeze and thaw (the throw ashore) and a save
  made in winter.

**The Redoubt** (`SHAPE_PRESETS` `fort`, under Heights and depths, two to four players, `minLevels` 3, `minSize` 1: Medium
or bigger, its sizes 1.45 times Standard's each way; the owner's ask of Dec 18 2026, "king of the hill") puts player 0 on a
raised hill in the middle of the planet and every other colony round the edges. In multiplayer player 0 is the first
place, the host's. `fortMap(st)` tells it; `layoutSeats(st)` is the number of colonies its symmetry is laid out for: the
edge sites only (2 for two or three players: the half turn, the edge sites at the two ends, the far one free with two;
3 for four: the three-way turn of a round planet, square as for three players elsewhere). `generateMap` lays the edge
sites as for that many (`bases`) and the hill (`hillB`, at the middle tile) on its own:
- **The hill** (`fortR` = 0.31 of an edge site's distance to the middle, 10 to 17 tiles, wobbling a little with the
  layout's own harmonics: `fortEdge`) is the only ground on the top level (`L - 1`), with a terrace `FORT_T` (2.5) tiles
  wide a level down round it and everything else kept below, stepping down at most a level a tile (`minE`, as round the
  Wheel's hub). Past the terrace a broken ring of crags (fbm, 1 to 3.2 tiles past it) with a gap in front of each ramp and
  on the way in from each edge site (a lane cleared from the site to the terrace).
- **Its ramps** (`fortRamps`, step 6): the cliff's ramps are cleared, then one laid at each of `fortA`: with two edge
  sites at 50° either side of the way in from each (four), with three one facing each (three). Each is every tile at the
  cliff's foot within 1.2 tiles of the line out from the middle, at least the two nearest (three where they touch only at
  a corner), so two lanes wide however the cliff runs. With three edge sites they are laid again after the turn.
- **Its fields**: nothing from the map's own fields lands on the hill or its terrace (`offHill`); once the map is done
  the hill gets player 0's starter set round its landing site, a little bigger (three Fiber groves, two Stone fields,
  fertile soil, Ore and Crystal: none of an edge site's fields just past its border lie up there) and a second Ore and
  Crystal field, a tile in from the cliff and two from a ramp's foot. The contested fields are below it,
  between the ramps (Ore and Crystal on each flank, an oil seep out toward each edge site), richer for being far from
  every base. A Trade Post for each edge site (the free one too), the same spot on each side, as near the hill's Command
  Base as that site's (`placePosts`). No Teams (`noTeams`). `homeFieldFloor` runs for the edge sites by their symmetry and for the hill on its own (`solo`).
- **Fair shares**: `fairShare`, `uplinkOrbit` and `homeFieldFloor` use the edge sites' symmetry; the Uplinks take no
  middle relay (the hill) but two sets of the edge sites' twins (four with two or three colonies, six with four). Ringfall and the drizzle seek their near-home spots round player 1's Command Base
  (`fairHome`), and a spot within `FORT_SHARE` (18) tiles of it strikes the hill too, at the same offset.
- **The rival** treats the hill as a fortress (`fortressHome`, up to 14 ramp tiles off it, player 0's only): from midgame
  it may span the cliff with a Viaduct rather than come up a ramp it holds.
- **No pile-on** (`rivalOf`, `FORT_RIVAL`; the owner's ask of Dec 18 2026, "soften the pile-on"): the hill is every edge
  site's nearest colony, so by distance alone every rival marched on it from the start (it fell in 8 of 9 benched games,
  once at 5.6 minutes). An edge site's computer weighs the hill as no nearer than its nearest foe round the rim, and
  `FORT_RIVAL.crowd` (1.4) times further while another edge site's computer is already set on it (`P.rival`,
  `P.rivalUntil`): the hill is still attacked, mostly by one at a time, and the edge sites fight each other too. A
  preference only: no bonus, no handicap, no timer, and with one rival (two colonies) it changes nothing.
- **A computer on the hill** (player 0 played by the computer: `aiHillPits`, `AI_HILL_PITS`; the owner's ask, "make the
  computer on the hill use mortar pits") puts Mortar Pits on the hilltop behind its ramp heads (`aiHillRamps`: the runs
  of ramp tiles leading off `fortressHome`), 3 to 8 tiles in (5 best) on its own land, where their shells reach down the
  ramp: the first from 4 minutes, one more every 2 minutes, up to two behind each ramp its land reaches, the ramp with
  the fewest first (the one nearest a foe on a tie). Each is a `P.defWant` (`hill`) built as a blob's Mortar Pit is
  (`blobFirst`: past the usual site cap, its Alloy delivered to the site), and ahead of the colony's savings and the
  extra sites for supply; the usual price and builders.
- tools/redoubt-test.js checks every size, three terrains, three seeds and two to four players: player 0 on the hill,
  the only high ground; the right number of ramps, each two lanes; every edge site walks up; the starter fields and an
  oil seep on the hill; the same map from the same seed. tools/map-symmetry-test.js compares the edge sites' symmetry
  outside the hill.

**High Relay** (`SHAPE_PRESETS` `summit`, under Heights and depths, two to four players, `minLevels` 5, `minSize` 1:
Medium or bigger, sizes 1.2 times Standard's each way; the owner's pick of Dec 18 2026: "a single tall peak holds the only
Uplink, with narrow switchback roads up its sides") is a prize to take, not anyone's start. Every colony lands round the
edge with a usual start, laid out as on Standard (the half turn for two, a round planet for three, a corner each and the
quarter turn for four: `quadMap`/`quadShape` take `summit` with four). `PEAK` (js/defs.js) holds its numbers.
- **The peak** (`summitShape`, laid over the finished levels after step 6): its top `pkR` tiles round (6% of the
  planet's diagonal, 5 to 9) on the top level (`L - 1`), `PEAK.climbs` (3) levels above its foot. Before step 6 the whole
  planet is kept at or below the foot's level and the peak's ground and a skirt `PK_SKIRT` (4) tiles round it all at it,
  so step 6 joins the foot to every colony. Out to `pkD` everything is rock but the top and one road facing each colony
  (`pkA`: straight at its landing site): within `pkP` (`pkR` - 1) tiles of the road's middle line the tile's distance
  out along the road gives its ledge (`PEAK.ledge`, 2, tiles deep, a level down each), past `pkM` the apron at the foot.
  Each climb is one ramp tile at the end of its ledge nearest the top, alternating ends, so a road is a switchback: a
  lane wide on its ramps, two on its ledges. Two or four colonies: player 0's road is laid and turned onto the others
  tile for tile; three: each laid by the same rule, and since the turn is rounded, the longer roads' last ramp moves
  along its ledge until every road is as long as the shortest.
- **Its fields**: nothing on the peak; an Ore and a Crystal field on the skirt midway between each two roads (each
  colony has one of each nearer it), `PEAK.rich` (1.25) times as rich on top of the usual pull toward the middle. No Trade
  Post on the peak or within 3 tiles of its foot (`placePosts`).
- **The Uplink**: `S.summit` (x, y: the top's middle tile and the Uplink's; `r`, `rm`, `rd`; `top`; `roads`: each road's
  ramp tiles, foot first) is checked by `checkSave`. `placeUplinks` puts the one Uplink there (`peak: 1`) with any
  Victory (in Versus). With Uplinks it needs 1 of 1, held `PEAK.hold` (8 minutes) in all from `UPLINK.online`
  (`upHoldFor`); with another Victory `peakFeed` runs once a second: whoever holds it, unjammed (`uplinkHolds`, shared
  with `updateUplinks`), gets `PEAK.feed.goods` (3 Alloy, 2 Chips) in its Command Base for every `PEAK.feed.every` (60) s
  held without a break (`S.peakFeed`). Picking the map sets Victory to Uplinks (`victoryDefault`, in Custom Game and
  Observer mode), which the player can change. No Teams (`noTeams`).
- **The rival** plays for it with any Victory (`aiUplinks`; the Outpost pull in `aiSearchSpot`, at 0.6 of its weight
  without Uplinks Victory): Outposts out to the foot and onto the top, guards beside the Uplink, the Bunker beside it, then
  (`aiPeakGun`, `AI_PEAK`) two Mortar Pits and a Pulse Turret on the top, each at the usual price, ahead of the plan as
  the Bunker is (`upFirst`).
- tools/high-relay-test.js checks every size, three terrains, three seeds and two to four players (Uplinks and Capture):
  one Uplink in the middle of the top, the only high ground; `PEAK.climbs` ramps a road, facing its colony, switching
  ends, and no other ramp on the peak; every colony walks up; every road as long as the others (tile for tile with two
  or four, within two steps with three); Ore and Crystal on the slopes; no Trade Post on the peak; the same map from the
  same seed. tools/map-symmetry-test.js checks it with the other maps.

**The Spine** (`SHAPE_PRESETS` `spine`, under Divided, two players, `minLevels` 4; the owner's idea from IDEAS.md) is a
range of solid rock across the middle, laid by `spineShape` (js/world.js) over the finished levels and ramps, on the
bottom half with each tile's half-turn twin: `Tb` = 7.5% of the height (3 to 9) rows each side of the middle line,
up to two more where it wobbles, `Tc` = `Tb` + 1 at the crossings. No robot crosses it on foot but by its three ways
(tools/spine-test.js walks every size, five seeds and three terrains, each way shut in turn). The half turn pairs a
crossing on the west with one on the east, so the two flank crossings are each half one kind and half the other:
- **The wide pass**, through the centre: level, `2k + 2` tiles wide (`k` = 5% of the width, 2 to 4), bending a tile
  or two in the rock; on the middle line a basin two tiles wider each side holds Ore (west) and Crystal (east), and a
  Trade Post often lands there (`placePosts`: the fairest ground on the map).
- **The high pass**, at a fifth of the width on each colony's left: a two-tile lane climbing two levels (a Ramp at each
  step) a tile across per row to the **neck**, one tile wide and two rows long on the crest, at the top level; on a
  map with room, a shelf of Crystal beside the lane on the middle level.
- **The bore**, on each colony's right (the high pass's column turned half round): rock tiles straight up from a
  portal at the foot to the middle line, where its far end meets the rival's neck. `newGame` lays a road on them
  (`S.spine.bore`: an old Accord tunnel, no one's till a colony's land takes it); the rock sits a level under the crest,
  so the tunnel's ends are within the two levels a tunnel may climb (`canStep`).
Each mouth opens onto a level apron two rows deep at the foot, at the commonest level of the ground its colony
reaches there, with a Ramp where it meets ground a level off (and, failing that, a lane to the nearest such ground,
stepping a level a tile). Rich fields lie in the foothills between the mouths: Ore toward the high pass, Crystal toward
the bore; they, the basin and the shelf hold half as much again (`spine.rich`). A Nuclear race puts Uranium in the
basin and at the high pass's foot. No Trade Post lands within 5 tiles of a flank crossing (`S.spine.flank`), where it
would block a mouth or crowd the neck with the deposits it moves off its ground. `S.spine` (`bore`, `neck`, `mouths`,
`flank`: tiles) is saved and checked by checkSave. The rival (Normal and Hard, a Warden on Easy too) shuts its own
side's flank crossings from 4 minutes in (`aiSpineWalls`, from `aiWalls`): a Wall on the inner tile of its high
pass's neck and one on its bore's portal (no Wall goes inside the tunnel), out on no-one's land too. A crossing its own
warbots were in the tunnel of in the last 3 minutes (`AI_SPINE_GATE`) gets a Gate instead, its Wall coming down; a
road or track there gets a Gate too. The wide pass it holds with its usual defences.

**Passenger Town** (`SHAPE_PRESETS` `city`, under Divided, two to four players; LORE.md's empty town in Greenreach) is
a flat map with the Pathfinder's town filling the middle. `townSetup` (js/world.js) lays a grid of blocks
(`TOWN.blockX` 4 to 6 tiles wide, `blockY` 3 to 5 deep) with 2-tile streets between, by the map's symmetry:
**two** colonies, a band across the map with a street down and across the middle, kept `TOWN.clear` rows short of each
base (the town's ground is cleared bare and a row round it levelled, its deposits kept: the starter fields can reach it), laid on the south half and turned half round onto the north, tile for tile; **four** (a square map, `quadMap`), a
square town `TOWN.ring.four` of the map's side across (`townQuad`), each colony on an edge a little left of its middle
(generateMap's `edge4`: its starter fields stay in its own quarter), the town square in the middle with the one civic
tower, laid on the south-west quarter and turned a quarter at a time, tile for tile (2 vs 2: allies side by side);
**three** (the round planet), a round town, `TOWN.ring.three` of the way to each base in front of it and
`TOWN.ring.lobe` further between them (`townEdge`), the grid clipped to that outline: as fair as a grid allows, the first
third's block roles, sentries (`TOWN.sentry.per` a third), caches and arcades matched on the others by where they turn to,
and each third's salvage scaled to the mean. **The avenues** (`S.town.av`) are old Accord roads laid at setup (`S.road`,
surface `TOWN.avenue`: 1, plain road speed, `S.wown` -1: no one's until a colony's land takes them, `wayOwner`): with
two, the middle street from end to end; with four, the street in front of each base right across the town (a #); with
three, from the middle to each colony's side (straight down the middle street, the others 120° round, two tiles wide).
No building or arcade stands on one; they wear, are torn up and are removed like any road. Each block is the civic hall
(nearest the middle, with a sentry), the civic tower (the next; with four, the one in the town square), the school, a
parking lot with car hulks (`TOWN.lots`, 10%), a plaza (5%) or split into walk-up flats, shopfronts, apartment blocks
and towers (`TOWN_KINDS`). The buildings are rock under their art (they block robots, roads, tunnels and building:
`townRuinAt` in canPlace and canRoad; drawn as street by `pillarAt`). Street segments are then closed by covered
arcades (`TOWN.close`, 40% of them tried) as long as every street tile stays reachable and the bases joined, so the
streets are a maze. A Trade Post lands in the town only on a square or a parking lot, never by a sign (`townPostOk`).
`S.town` holds it all (saved, checked by checkSave, hashed): the rectangle (and a round town's `rad`, `lobe`), the
blocks' spans, signs, plazas, avenue tiles and the buildings `{ id, x, y, w, h, k, v, hgt, g (salvage left), n0, cache,
sen, scd, by, gone }` (`townIn`: a tile in the town). Saves from before the avenues load as they were (no `av`).
**Strip for salvage** (a building's panel, key S; the `townStrip` order sets bit p of `r.by`): dispatch's step 5b
(`townRun`) sends the colony's idle Workers, up to `townCrew` (1 to `TOWN.crew` 3 by size), to open tiles beside it
that no danger covers (`hotFor`); each strips a unit every `TOWN.unit` (4) s (`townDoStrip`: Cement, then Alloy, then
Chips, the most left first) and sets every `TOWN.pile` (4) down beside it as crates that never rot (`addLoot`, keep,
`dismantled` = the colony: its Haulers get first call; idle Workers carry them too; `townRun` keeps one Worker back
while its crates wait). Salvage is `TOWN.perTile` (0.6 Cement, 0.25 Alloy, 0.06 Chips) a tile times the kind's `mult`
(0.8 shops to 1.8 the civic tower) plus a few Chips in the school, hall and tower; a car is 2 Alloy. A Medium town holds
about 200 Cement, 90 Alloy and 20 Chips a side with two colonies, 120 Cement, 55 Alloy and 15 Chips with three, 115
Cement, 50 Alloy and 13 Chips with four. Stripped bare (`townFall`) a building's tiles turn to open ground
(`terrainChanged`), a cache (`TOWN.cacheShare` 15%) spills out, and its lot is drawn cleared. Robots beside a standing
building take `TOWN.cover` (0.75) of the damage (`townCover`, in damageBot). **Sentries** (`TOWN.sentry`: the civic
hall's and one more each side) stand on the roof and shoot the nearest robot of any colony, or Murmur creature, within
`range` (3.2) of the building every second for `dmg` (2.5); every armed army robot within
`back` (3.4) shoots back, `hit` (1.2) a second off its `hp` (40), and a Murmur creature within a tile of the building
claws at it, `TOWN.murmur` (0.5) of its bite a second (`townTick`, three times a second). Its reach is in everyone's danger map
(bit 2), so robots that don't fight keep out of it; a guarded building can't be ordered stripped. A rival (`aiTown` in
js/ai.js) orders one building at a time stripped, up to `TOWN.ai.max` (2), every `TOWN.ai.every` (20) s: the unguarded
one nearest the line from its base to its enemy's within `TOWN.ai.reach` of its land, the richer the better.
The look (js/city.js; ART_GUIDE.md, Batch 33): the buildings are rendered sprites (`renderer/b/town.js`, a look for
each kind and lot size, by day, at night and stripped twice: `townState` maps the eighths of `townStep` onto them), loaded
only for this map (`ensureTownArt`: `art/town/town-art.js` and the pictures of the lots in play; one-file:
`dist/town.js`), morning and evening made from day and night; of a lot's looks the one nearest the building's `hgt`
(so `TOWN_KINDS` heights are the art's); a building whose picture covers one of your robots (or one selected) fades
(`townHides`: the robot drawn before it, a point of its body on the building's solid pixels, `townSprite` and
`artMask`, so never its neighbour); a tap picks a building by its picture too, upper floors and roof included, the
one in front where they overlap (`townAtTap`; a robot drawn in front of it first). The ground, shadows (one
layer), lamps, sentries, haze and the name are drawn in code. The mission **Passenger Town** (First Contact)
teaches it (and joining a road to the avenue). `node tools/city-test.js [--games n minutes] [--only k]` checks the
layouts for two, three and four (symmetry and fairness, joined, the avenues, the Trade Posts), stripping, sentries (and
the Murmur), the save (and an older one) and AI games with two, three and four colonies.

**The Walking Factory** (`SHAPE_PRESETS` `walker`, under Open ground, two to four players; flat) is an old Accord mobile
works dormant in a cradle at the middle of the map. `walkerSetup` (js/world.js) lays its **yard** round the middle (its
loop of radius `R`, `WALKER.ring` of the way to a base, at least `WALKER.min` and `WALKER.gap` short of a base's landing
zone, plus `WALKER.yard` tiles either side and everything inside: bare, level ground, no deposits; `walkerYard`), opens a
lane `WALKER.lane` wide from each base to it, and keeps it clear of building (`canPlace`), Trade Posts, Uplinks and Murmur
nests. Four colonies take a corner each of a square map (`quadMap`, turned 90°), three a round planet, two the usual half
turn. The rules (js/sim.js, `walkerTick`): armed robots within `WALKER.deck` (2.8) tiles of its middle are aboard
(`walkerAboard`, `walkerCrew`); from `WALKER.wake` (240) s into a game (at once in a mission: `walkerWakeAt`) one side (a colony, or a team) alone aboard claims it in `WALKER.capture` (15) s for one
robot, `WALKER.more` faster for each more (at most `WALKER.most` times), and an enemy's hold has to be taken down to
nothing first (`walkerLost`); two sides aboard: contested (`hot`), nothing changes; a claim nobody finished fades. Claimed
(`walkerTaken`), it wakes and walks out a spur toward its holder's base, then round its loop at `WALKER.speed` tiles a
second for good, turning toward each new holder (`walkerTurn`). Held and not contested, a Warbot every `WALKER.every`
(50) s (`walkerBuild`; at most `WALKER.kids` alive per holder, never past the robot limit), on its holder's riding flag.
A rally flag planted on its deck (an order to move there, a rally, its Warbots': `walkerFlag` in `sendToRally` and
`orderMove`) gets `walker` and moves with it every step, so the robots holding it ride along. Its holder's robots aboard
recharge (`WALKER.charge`) and get a round of Ammo every `WALKER.ammo` s. It can't be harmed. State: `S.walker` (see
`walkerSetup`), hashed and checked in saves (`checkSave`). The rival AI (`aiWalker`, js/ai.js) keeps guards on deck while
it holds it (`WALKER.ai.guards` by difficulty, two more per enemy aboard) and sends a band (`WALKER.ai.band` at least) to
claim or retake it. The look (js/walker.js): the yard, its worn ruts and footprints (at `WALKER_LOOK.reach`, 3.35 tiles
either side of the loop, where the art's feet come down) and the cradle with the ground; the rendered sprite (ART_GUIDE,
The Walking Factory: `art/walker`, loaded only on this map by `ensureWalkerArt`), straight down, centred on its deck
(under the robots aboard) and turned to its heading (eased round for the eye, `walkerFace`; the sim's `h` is untouched),
one of six walk frames by `od` (tiles walked; a leg cycle a 1.3 tiles) or its rest frame while dormant, for the time of
day, with its holder's parts (a white layer) tinted to the holder's colour, or dim Accord amber; the chute's foot glowing
as the next Warbot nears, its stacks' smoke sorted with the items (while the art loads, or if it fails, the old drawing
in code: legs, hull, deck, stacks, crane and a pennant); on top, the deck's ring, the claim's arc, the next
Warbot's countdown, CONTESTED, its name and state. Tapped: its panel (`walkerSheet`) with **Send warbots aboard** (`E`:
the rally order, four warbots, to its deck). The mission **The Walking Factory** (First Contact) teaches it.

**The Dam** (`SHAPE_PRESETS` `dam`, under Heights and depths, two to four players; the owner's idea from IDEAS.md) is a
flat map (`flat`) with a raised shelf and the Pathfinder's reservoirs laid over it by `damShape` (js/world.js, at the
end of `generateMap`, so the new-game preview shows it). Each colony has a frame (`damFrames`: u from the middle toward
its base, v across), the map's own turn (the half turn for two, a quarter turn for four, a third for three), so
whatever is laid out by (u, v) in every frame is the same on every side, to the bit for two and four (four colonies:
`quadMap`, each base at the middle of an edge, generateMap's `edge4`: its landing zone and starter fields straddle the
quarter's edge, so the part over it is laid at the spot in the bottom-left quarter the turn copies there, `src4`, and
no random field lands on it). In each frame: a shelf one level up from behind
the middle to `rim` (`DAM.rim` of the way to the base, at least `DAM.room` short of it), `DAM.shelf` of that way wide
each side (6 to 11 tiles), wobbling; a lake (water at level 1) on it whose throat reaches the front edge, where the dam
(`DAM.gap` each side of the middle: 5 or 6 tiles of rock under its art, `pillarAt`) closes a notch between two crags,
two more crags making a short gorge below; a two-tile ramp at each front corner; a rich Crystal field each side of the
lake. Ground the cliffs cut off becomes crag. Then each dam's flood: open low ground from the gorge down the valley by
4-way steps, within a fan (`DAM.spread` a tile), at most the dam-to-base distance less a tile, never within `DAM.keep`
of the Command Base; each tile with its distance from the dam's foot (`fd`, hundredths), and the river (`chan`: the
middle two tiles to `DAM.chan` of the way, ending in a pool). `S.dam` = `{ v, ver, d: [{ k (whose valley), hp, by, mend
(bit p: colony p's orders), hitT, hitBy, broke (-1 or when), brokeBy, fi, ri, li (flood, recede and drain progress), x0
y0 x1 y1, tiles, gap, lake (far shore first), stream, flood, fd, chan, wet }] }`: saved, checked by checkSave, hashed.
The `ford` layer is always made on this map. **Rules** (sim.js, three times a second, `damTick`): the `damOrder` order
(panel: Demolish the dam D, Reinforce the dam U; one clears the other) sets the bits. Every armed army robot of a colony with
the wreck bit within `DAM.reach` (3) of the dam's face takes `DAM.hit` (1) a second off its `DAM.hp` (400)
(rivals' times their difficulty's mult). Its colony is told when it is
first hit, everyone at half and a quarter (`damHurt`). **Blasts** (`damBlast`, the owner's call of Nov 23 2026): a
Missile (`missileImpact`) landing on a foe's dam or within `DAM.blast.on` (1) of its face takes `DAM.missile` (160, two
fifths), `DAM.blast.edge` (half) of that out to the Missile's splash (2.2); a nuclear blast within `NUKE.radius` bursts
it outright; a bomb within `BOMBER.splash`, `DAM.bomb` (12); Mortar shells don't. A colony's own blasts and its allies' never hurt the dam over its valley. A Missile aimed at a
dam tile goes for the dam, never a robot by it (`missileDamAt` in `fireMissileAt`; the aim banner says so), and its
colony is warned. **Reinforcing the dam**: dispatch's step 5b (`damRun`) sends up to `DAM.crew` (3)
free Workers of a colony with the mend bit to stand within 2 tiles of it; each mends `DAM.mend` (2.5) a second, only
once nothing has hit it for `DAM.calm` (6) s and no foe is within `CRATE_SAFE`; full, the order ends. Tiles of a dam:
no road, tunnel or building (`damAt` in canRoad and canPlace). Selected robots tapped on a dam stand within reach of it
(`ORDERS.command`). **The breach** (`damBreak`, at 0): the gap tiles become a rubble ramp at the shelf's level (a way up
from the gorge to the lakebed), the rest of the wall stands. **The flood** (`damFlood`): the front runs at `DAM.speed`
(3.5) tiles a second over `flood` (`damFloodReach`): a robot it reaches takes `DAM.botHit` (4), on the river it is
carried to the nearest dry bank the flood won't reach; a building loses `DAM.hurt` (half) of its full armour, on the
river all of it (wrecked; a Command Base kept at 1); crops and Stalks wash away; road, track, pipes and plans on the
river wash out; open ground goes under as shallows (`ford`: robots wade at FORD_SLOW; bridgeable). After `DAM.stay`
(60) s the plain goes down over `DAM.recede` (20), the far end first, `DAM.silt` of it left fertile; the river stays
as shallows. The lake drains between `DAM.drain` (3 and 30 s), the far shore first, to a muddy bed (level 1) with a
stream of shallows down its middle and `DAM.bed` of it rich Ore or Crystal. Every change goes through `damChanged`
(`terrainChanged`, routes over changed tiles dropped). **The rival** (`aiDam` in js/ai.js, every `DAM.ai.every` s):
guards its own dam (or an ally's) when foes' army robots come within `DAM.ai.watch` or a foe hit it in the last 10 s,
a band on a flag within reach of the face (`aiDamSpot`), called back after a quiet minute; shores it up when hurt and
quiet; from `DAM.ai.from` (7 min; twice that on Easy), with `DAM.ai.army` armed robots to spare and at least
`DAM.ai.worth` foe buildings in the flood's way (none of its own), orders a foe's dam wrecked and sends up to 16 to
stand at it, again after two minutes if the band is gone; with a ready Silo in range (and not held back by an ally) it
fires a Missile at the dam's middle too, one every `DAM.ai.missile` (90) s at most. The look (js/dam.js): the concrete wall drawn in code (crest,
valley face with a spillway gate and a trickle, cracks spreading as it weakens, seeping below half, chips while hit, a
strength bar while hurt, your order as a dashed outline; burst, rubble and the lake pouring through), the flood under
the robots (water spreading with a foaming front and streaks running down the valley, then wet silt), the lakebed's mud.
The mission **The Dam** (First Contact) teaches it.

**The Ring** (`SHAPE_PRESETS` `asteroids`, under Heights and depths, two players; flat, `noMurmur`; the owner's idea from IDEAS.md) is a map
in space: asteroids with nothing between them. `ringMap` (js/world.js, called first by `generateMap`, as `hollowMap` is) lays it
out whole and point-symmetric, every tile made to its twin and the outline noise read at each tile's canonical place, so both
colonies get the same to the bit (`tools/map-symmetry-test.js` checks it). The map is 1.15 × 1.45 times the size's (46 × 82 at
Medium). From the bottom: a **home asteroid** (`homeRx` a third of the width, `homeRy` a fifth, its Command Base a little below
its middle), **stepping stones** along the middle line, and the **middle rock** at the centre (its own twin; `midRx` a fifth of the
width). The space between neighbours is `RING.gap` (3½ to 6 tiles: a Viaduct spans one more), so the chain is a few stones of
half-height 3.3 to 5.5 chosen to fit the rows (none on Small, one on Medium and Large, two or three on Huge and up). A **side rock**
lies to each side of the middle rock on the middle row, the same distance from both colonies, and from 40 tiles wide a **resource
rock** beside each stone. Outlines wobble; two rocks never come nearer than `gap - 1.2` (about 2.3 tiles); specks under 14 tiles go.
Every rock is flat ground (level 0, no ramps), its rim (any ground tile beside space) clear of deposits, crags and fertile soil so a
Viaduct can start or land anywhere on it, with a few crags in from the rim (never near a base or the middle) and the middle 5 × 5 of
every stone and side rock bare (a Trade Post or an Uplink can stand there). **The space** is `T_CHASM` (the Rift's and old Sky bridge
chasm tile) that `voidTile` (defs.js: `T_CHASM` on a Ring map) makes unlike water or a canyon: `bridgeable` refuses it, `canRoad`
refuses it (so no road, Sky bridge, pipe or track over it), `computeTerritory` leaves it no one's (borders stop at an asteroid's
rim), `addLoot` lets crates that fall into it go, a plane that crashes into it only explodes (`wreckGround`) and a Viaduct
(`viaductBlocked`: no `dip` test needed beyond `T_CHASM`) or a Ropeway spans it; a robot on a span that comes down goes back to the
end it set out from, as anywhere. Airdrops, Drop Outposts, Mooring Masts and every building need ground (`T_GROUND`), so
nothing can be put into space. Nothing flies on wings out here: spacecraft from Launch Pads instead (Shuttles, Dropships, Gunships), and
Missiles (see **Space** below). There are no ships or Ferries (no water).
**Look and rules**: `newGame` sets the biome to Lunar whatever the Biome setting (and drops the second biome), so Argos's art, cliffs
(the canyon wall under each rim) and rules hold: silent (no Murmur, which `noMurmur` also says), no weather, no Arrival City or Atmosphere Engine
(`worldBan`), no Crystal from the Deep Core; the new-game Biome row reads *set by the map: The Ring* (`biomeForced` in js/ui.js,
the Observer's setup too). Planetary events run but **no dust storm** (`updateEvents`; the Endless dust storm challenge does nothing there);
Ringfall, solar flares and the Wren come. Ringfall here is the Ring shedding pieces among its own rocks (`spaceRingfall`, see Planetary
events): the usual strikes, all on solid rock clear of the edge, so its deposits can be mined; the misses burn up over the void
(drawn only). Measured over 30 seeds before and after (Nov 27 2026): every strike was already on ground and each colony got
about 17 deposit tiles an event, as on Standard, but 1 strike in 5 came down on an asteroid's edge tile; now none does. **Economy**: Argos's, with **more oil** than any other map (`RING.oil`: three fields of four
seeps on each home asteroid, two of three on the middle rock (and its twin) and one of three on every side and resource rock, at
least ten times a standard map's) so Fuel (Oil Pump, Refinery) is never short; the starter fields are the standard colony's (the same
offsets from the Command Base) and richer ones lie further out, the Ore and Crystal ones each made up to `RING.field` (4) tiles where the asteroid's
edge cut the stamp (`field` in `ringMap`, Nov 27 2026: a seed could leave one Crystal tile), each home asteroid is topped up to `RING.stone` Stone, and Ore, Crystal, Stalk and
Stone hold `RING.mul` (1.25) times the usual. **Trade Posts and Uplinks** use the usual rules (`placePosts`, `placeUplinks`) and land on
the middle rock and the two side rocks (three Posts) and on the middle rock and the stones (Uplinks), all reachable by span. **The rival**
crosses with Viaducts (`aiBridge` → `aiViaductSpot`; the void is no sea to bridge) and, Medium and up, flies warbots over in a Dropship (`aiAir` with `aiSpace`, see **Space** below); the map is laid out so every gap on the way is
short enough (the longest span the sides' chain needs is 4 to 7 tiles, `RING.gap`). **The look** (js/ring.js, display only; ART_GUIDE.md, Batch 40): the space
behind the map (`ringSpace`, drawn instead of the off-map land, `R.void`) is high orbit round Ithaca I, painted as pictures
(`art/ring/`, made by `tools/ringsky/ringsky.py`): the deep sky (the galaxy's band, faint nebulae, a grain of far stars) with two
tiles of brighter stars over it, Corvane with its glare and spikes, Ithaca I with the Ring round it (its face the Contingency
globe's, its colonies' lights the atlas's), Argos, a few of the Ring's rocks drifting by and a streak of ringfall now and then.
The backdrop follows the day (**Shadow pass**: the rocks go through the planet's shadow once a cycle): by day Corvane stands clear and
the planet is lit gibbous; at dusk the star sinks to its limb and the planet thins to a crescent; at night Corvane is behind it, a
black disc ringed with lit air and the colonies' lights, the Ring glowing with the light it lets through and the drifting rocks
dark; at dawn the star comes out on the other limb. Each time of day has its picture of the planet (`planet-<time>`), crossfaded as
the day turns (`rspDay`, from `todNow`). Cheap: the sky, stars, Corvane, planet and Argos are one far layer made again only when
the view's size or the backdrop's day changes (in 1/24 steps of a crossfade: `rspFar`), each picture scaled once to the size it
shows at (`rspFit`); a frame draws that layer once, slid a little against the pan (2 %, clamped to its margin), then the lens
streak and ghosts, up to seven rock sprites and the ringfall. The pictures (about 0.7 MB) load only for The Ring (`ensureRingArt`;
`dist/ring-art.js` in the one-file build); till they're in, a plain deep sky. The asteroids stay put. The land is clipped
(`ringClipLand`) when the day and night light is graded over it, so the space keeps its own light. A void tile is left clear in
the map's bake (`drawVoidTile`) but for the canyon-wall art of Argos under an asteroid's southern rim, two tiles of it fading into
the dark; the other sides have the canyon's crumbled lip art. Graphics Saver: no drifting rocks, lens ghosts or ringfall; reduced
motion holds everything still (the rocks, the flare, the ringfall); no planet tilt,
frost or night sky on the land (`R.void` in js/nature.js). The map picker's card is a schematic from the flags; Custom Game and Observer
list it like any map. State: none beyond the map (`S.settings.shape`). Measured (rival vs rival, Normal, Balanced both, Medium and Large, four seeds each, 45-minute cap): 5 of 8 games undecided, against 8 of 8 on Sky islands; Domination and Uplinks both play out (Domination won at 34 minutes, an Uplink held and its clock run).

**Orbital platforms** (`SHAPE_PRESETS` `orbital`, under Heights and depths, two players; flat, `noMurmur`; the owner's idea from IDEAS.md) is a map of
Accord station decks high over the planet, joined by **drawbridges** that a colony raises and lowers from **control boxes**. `orbitalMap`
(js/world.js, called first by `generateMap`) lays it out point-symmetric to the tile (`tools/map-symmetry-test.js`). The map is 1.2 × the
size's in each direction (Medium 48 × 68). **Decks**: rectangles with their corners cut, level ground, the space between them `T_CHASM` that
`voidTile` treats as on The Ring (`ringShape` is true for both maps: nothing is built on it or laid across it; a Viaduct or Ropeway still
spans it, and spacecraft and Missiles fly over). Small and Medium have **five decks** (a home deck at each end, a big middle deck, and a
side deck to each side of it, each over or under a home deck) and six bridges; Large and up have **seven** (the same homes and a tall middle
deck, and two side decks on each side) and eight bridges (`ORBITAL` in js/defs.js; `S.orb`: `plats`, `br`, `bx`, `ver`).
**Bridges**: a strip of three tiles across a gap of `g` tiles (4 to 7, by map height). Down, its tiles are ground (walkable, pathable, plated with
hazard edges); up, `T_CHASM`. The terrain is the truth for walking, so paths, zones and territory need nothing special: `orbFlip` changes the
tiles, calls `terrainChanged` and drops the paths of bots that crossed it. Nothing is built, dropped or terraformed on a strip, and no rail or pipe goes on it, and no road is laid or taken up on it by a player
(`orbTile`; `canRoad`, `canPlace`, `tfWhere`, `airdropBlocked`, `removeRoad`, `wreckRoad`). Every strip carries a **permanent road**, part of the map from the start: it
stays when the bridge is raised (drawn as faint lane lines on the void and as lane dashes on the lifted leaf), costs nothing and is destroyed by nothing but
the bridge itself. `S.road` mirrors it only while the strip is ground (`orbFlip` -> `setRoad`, which bumps `S.roadVer`, so `roadNet`, the path caches and
territory follow): a road on a void tile would read as drivable to every `S.road` reader. A raised bridge therefore cuts road networks and
haulers, a lowered one joins the two decks' roads. Every bridge starts **down**.
**The order** `bridgeSet` (last in js/orders.js; `orbSet`): the colony holding either control box of the bridge, with the bridge idle and
out of its rest, orders it up or down. **Raise**: a warning of `ORBITAL.warn` (4) s (the bridge is still walkable; lamps and the deck flash amber and the panel
counts down), then the leaf swings up over `lift` (3) s and the tiles are void from that moment. A raise is **called off** if any robot on foot
(any colony's) is on the strip at the end of the warning (and refused at the order if one is: `orbOccupied`, a robot's centre within `pad`
0.35 tiles of the strip): no robot is ever lost to a raise, and a bridge that comes up drops the route of any bot that planned to cross it.
**Lower**: the leaf swings down over `lift` s and the tiles become ground at the end of it. After any move the bridge rests `cool` (20) s (8 s
after a called-off raise). **Control boxes** (`S.orb.bx`, two per bridge, one on each deck at each end, on clear ground beside the head): held by
the colony with more armed robots (`isArmy`, on foot) within `reach` (4) tiles than any other; with none near, by the colony whose land it stands
in; a tie, or no land, leaves it as it was (`orbBoxes`, once a second). Each colony starts holding the boxes on its own home deck, the rest are no
one's. So you can always raise your own end, and the other end is yours only where you hold it. **Panel**: tap a bridge or a box: its state, who holds
each box, and Raise or Lower (disabled with the reason), and Hold a box with warbots. The minimap shows a square at each box in the holder's colour
and a red stripe on a raised bridge; a message says when a bridge moves or a box changes hands; `sfx('bridge')`.
**Look and rules**: `newGame` sets the biome to Lunar (Argos's rules: no Murmur, no weather, no Arrival City or Atmosphere Engine), no dust storm, no
plants on the decks (`S.decor` cleared). The look is js/orbital.js (display only): `orbitalSky` (Ithaca I far below, painted: art/orbital, made by
`renderer/post/orbital_sky.py` from the Contingency globe's surface; the Rust's coast, the curved limb and its blue air, the Ring in the sky;
a picture for day, dusk (mirrored at morning) and night with the colonies' lights, crossfaded by the time of day; stars above the limb, a near
cloud drifting under the decks and the decks' shadow on the air drawn in code; slow parallax as the view pans; loaded only for this map,
`ensureOrbArt`, the one-file build's `dist/orbital-art.js`; Graphics Saver and reduced motion keep it still; ART_GUIDE.md, Batch 39; till the
pictures are in, `orbSkyCode`, the sky drawn in code), `orbDeckPaint` (the Station panels art, `orb-deck`, a cell of its 4 by 4 sheet a tile with
whole 2 by 2 panels kept together, then the kerb and railing in code, baked with the ground; a bridge's tiles the Armoured ramp's deck, `orb-seg`,
`orbSegCell`), `orbVoidPaint` (the Ribbed hull, `hull-orb-<1|2>-<column>`, under a deck's southern edge, fading and tapering in code),
`orbitalBridges` (the swinging leaves of `orb-seg` cells, the hinge housing `orb-hinge`, the corner posts `orb-post` with their lamps lit in code,
the RAISING / LOWERING word) and `drawOrbBox` (the Lever console, `obox` / `obox-up`, held `@T`, its state lamp and night screen light in code);
ART_GUIDE.md, Batch 68, each drawn in code as before while its art is missing. **Economy**: as The Ring's: the standard colony's starter fields (Stalk, fertile
soil for a Bio Farm, Stone, Ore, Crystal) and three oil fields on each home deck, more fields on the other decks the bigger they are (`scatter`: Ore,
Crystal and Stone in turn, the first Ore and Crystal always placed) with an oil seep or two each (`ORBITAL.oil`), Ore, Crystal, Stalk and Stone
`ORBITAL.mul` (1.25) richer, each home deck topped up to `ORBITAL.stone` Stone. The home deck is short and its top edge carries the bridge heads, so
its Ore and Crystal fields are laid first and each is made up to `ORBITAL.field.home` (5) tiles, its fertile soil to `soil` (8), and every field on
the other decks to `deck` (4), from the free tiles nearest the field where the rim, a bridge head or a crag took part of it (`field` in
`orbitalMap`; before Nov 27 2026 a Small home deck could have one Ore tile, or none). Crags keep 13 tiles from each Command Base, and a bridge head's
clear ground is 3 tiles deep and 2 either side of the strip (the control boxes stand on it). On Small the side and middle decks are nearly all
bridge heads and the post's middle, so their fields are few. A
lowered bridge's road joins the two decks' road networks, so Haulers and trucks cross on it; Ringfall comes in past the decks
(`spaceRingfall`): never on or beside a drawbridge's strip or a control box (before Nov 27 2026, 1 strike in 15 on Small fell on a
lowered bridge and cratered its road, which no one re-laid, and now and then one hit a box), nor on a deck's edge tile, and each
strike leaves up to `ORBITAL.ringfall` (4) tiles, not 3: the decks are crowded (about 22 tiles a colony an event against
Standard's 17); raised, it is cut, and goods cross by Viaduct (which spans a raised bridge).
**The rival** (`aiBridges`, `AI_BRIDGE`, js/ai.js): lowers a raised bridge of its own once 45 to 90 s have passed (by level) and the enemy
warbots near it are fewer than 3, at once if its home deck is cut off from yours, and never shuts itself in; Medium and up raise a bridge
of theirs (nothing on it) when three or more of your warbots stand on its far deck within 16 tiles and outnumber its own on the near deck, none of its own is out there,
at most two of its bridges are up, and not before minute 4. It crosses by the bridges (they start down) and flies over them in a Dropship as on
The Ring (`aiAir` is allowed here too).

**Space: spacecraft, Point-Defence, drifting asteroids and derelict modules** (space expansion, phase 1: the owner's design and
picks, Nov 2026; `SPACE`, `GUNSHIP`, `PDT`, `DRIFT`, `DERELICT` in js/defs.js; the rules at the end of js/sim.js; the look in
js/space.js; the panels in js/space-ui.js). On the four maps out in space (`spaceMap()`: The Ring, Orbital platforms, The Graveyard and The Void Fleet, `ringShape`)
nothing flies on wings and the Flak Gun has no place: `spaceOff` (js/world.js, first in `worldBan`) refuses the Airfield, Mooring Mast
and Flak Gun there and the Launch Pad and Point-Defence Turret (`BDEFS[type].space`) anywhere else, the build menu leaves them out
(`spaceHidden`), and `spaceBotOff` (in `botBanned`) bars every aircraft (`BOTS[k].air`: Cargo Plane, Vulcan Bomber, Airship) out in
space and every spacecraft (`BOTS[k].craft`) elsewhere, so no yard builds them and no order makes one. Missiles and nukes still fly.
- **Launch Pad** (`BDEFS.launchpad`: 2 by 2, `foot: 2`; 8 Cement, 4 Alloy, 2 Chips; `store`, `pad`). Its yard (`yard: shuttle, dropship,
  gunship`; `updateYard`, `yardOpen` → `padRoom`) builds the craft, which are based on it (`u.home`), `SPACE.holds` (2) to a pad, parked
  inside it (`u.inside`, `parkCraft`: the first in the cradle's middle, the second beside it). Parked, a craft mends `SPACE.mend` a second and
  fills its tank, `SPACE.fill` (25) of it a Fuel, from the `SPACE.padFuel` (8) Fuel the pad keeps (`padKeep`, through `needsOf`: Tankers
  bring it; and what the places its Shuttles supply are short of, as an Airfield's `airKeep`).
- **Flight** (`u.sf`: `ph` 'up', 'go', 'hold', 'down', 'ground'; `craftFly`): straight up over `SPACE.climb` s (`u.alt` 0 to 1), a turn on
  the spot (`SPACE.turn` rad/s) and straight there (accelerating, braking to stop over it), straight down onto the pad or any flat, free
  ground (`craftLandable`: ground, walkable, no building, slope, drawbridge strip, deposit or craft already down; `craftLandSpot` takes the
  nearest within a few tiles). No runway. The tank drains `SPACE.burn` a second in the air. In the air (`alt` over 0.3) a craft is `aloft`
  and left out by `nearestEnemyBot`: only Point-Defence (`craftNear`) and Gunships hit it (`craftHit`; down to 0 it breaks up, and its
  passengers and promised load go with it: `craftLost`, from `killBot`). A craft that passes within a rock's size of a drifting asteroid takes
  `SPACE.bump` (2), once a `SPACE.bumpGap` (3) s (`craftBumps`).
- **Shuttle** (`BOTS.shuttle`, 4 rounds, 10 goods): the space Cargo Plane. A pad's nearest Shuttle (`airBaseNear` counts a pad with a Shuttle)
  takes `airSupplyRun` as a Cargo Plane does, for the places switched to Supply by air: it loads (`SPACE.load` s), lands beside the place
  (`craftLandSpot`, or hovers over it and lowers the goods on its winch with nowhere to land), hands the load over (`craftUnload`: `inc` to
  `stock`, `b.airIn`), and flies home. **Towing** (order `tow`, `orderTow`): to an Ore or Crystal rock, hooks it (`r.tow`), flies home at
  `SPACE.tow` (0.45) of its speed with the rock on its cable 1.3 tiles behind (`spaceTick`), and over its pad the rock is broken up
  (`rockToField`) into up to `DRIFT.tiles` (6) deposit tiles on free ground beside the pad (its Ore or Crystal shared among them; with no
  room, into the pad's stock).
- **Dropship** (`BOTS.dropship`, 5 rounds, `seats` 6): order `squad` (`orderSquad`): the robots picked (any that walk: warbots and Workers),
  or up to n Warbots from the garrisons (`rallySources`, `takeArmed`, as a march) or idle Workers. They walk to its pad and board (`doBoard`,
  `ferryWait` with `ferry` the Dropship: they ride with it), it waits for them (up to `SPACE.gather` s), flies to the spot, lands, lowers its
  stern ramp (`u.ramp`, `SPACE.ramp` s) and lets them out one every `SPACE.out` s onto the tile behind it (`rampTile`, `squadOut`): warbots
  hold the spot under a flag (on the spot ordered, so a rival's band finds it: see `aiAir`), Workers go to work; then it flies home.
  Out in space a deck or rock where your Workers or warbots stand is one you can build on (`buildZones` takes in their areas on a space
  map: `footLanded`, `footBot`: a Worker or an army robot, not inside a building nor aboard), so Workers or warbots landed past a raised
  bridge or on a rock no Viaduct reaches let an Outpost go up there (switch its site to Supply by air: a Shuttle flies it the goods), as a
  Drop Outpost gives a foothold on a planet; `BUILD_REACH` still holds, and only while they stand there. It counts for any building, not
  Outposts only (the owner's call, Nov 27 2026), and for warbots as for Workers (the owner's call, Nov 28 2026); Workers still have to get
  there to build it. A rival places its sites only where its Workers get to (`aiWorkersReach`: home, a store or fort of its, or its Workers
  standing there), not where only its warbots stand (a jam squad by the Arbiter), and its derelict grab lands Workers as before. The order
  for the AI is the Cargo Plane's (`u.mission.kind` 'warbot'). With a mouse, robots selected with a Dropship and a right-click on ground do it
  (`spaceCommand`). A Dropship parked on its pad is the one robot inside a building a click or a box picks (`parkedPick`, js/ui.js;
  Nov 29 2026): a click on the pad opens the pad and the same spot again the Dropship; Shift-click on the pad adds it to the
  selection (its panel would cover the map for a second click); a box takes it with Shift, or round the pad with nothing
  else of yours in it (a box round army and base leaves it out, or a right-click would load six aboard and leave the rest). **Fetching** (the owner, Nov 29 2026; `orderFetch`, `fetchGround`, `fetchable`): when none of the robots picked
  can walk to its pad (army robots out in the field on other ground: a band stranded on a far hulk), the same order sends it out
  for them: `u.mission.kind` 'fetch' (`ids`, `px`/`py` the landing tile beside the most of them on one piece of ground, `x`/`y`
  the spot to land them, `home` when its own pad was tapped). It flies straight there, lowers its ramp and plants a flag at its
  foot; the robots walk to it and climb aboard within 2.5 tiles (`ferryWait` with `ferry`, as a squad's), six at most, until
  all are aboard or `SPACE.gather` s pass; then the mission becomes a 'warbot' squad to the spot (landed under a flag as ever),
  or flies home, where they get out at the pad and go back to their posts (`callBack`). `P.stats.fetched` counts them (The
  Graveyard mission's last goal). On its panel, **Fetch the selected** (`#sh-sp-fetch`, `fetchSel`) starts the squad pick with
  the selected robots. No new order: it is the `squad` and `command` orders as before.
- **Gunship** (`BOTS.gunship`: `war`, 6 rounds of 2 Alloy and 2 Chips, 14 hit points). Army orders, not `army` (it is no warbot: no garrison,
  no march): the `command` order (js/orders.js) hands any craft in the selection to `spaceCommand` first: a rival building tapped → `attack`, a
  rival robot or craft → `hunt`, its own Launch Pad → home, any tile (the void too) → `hold` there (`orderGunships`; the panel's buttons and the
  `gunships` order do the same). `updateGunship`: off its pad when it has an order (and a tank and hull to fly on), it keeps `GUNSHIP.hold`
  tiles off its goal; every `GUNSHIP.reload` s it fires a laser bolt (`addFx('laser')`) at what's in `GUNSHIP.range`: enemy craft first,
  then armed robots, then other robots, then its goal, then any enemy building (`gunshipTarget`): `craft` off a craft, `bot` off a robot,
  `bld` off a building (`laserHit`, as a bomb: a Command Base or Keep is held at its `missileFloor`, anything else wrecked at 0). Its goal gone,
  it takes the nearest enemy building within 6 tiles or holds where it is. Below `SPACE.low` tank or `SPACE.hurt` of its hull it flies home.
  Parked with no order, it is **on guard**: an enemy craft or armed robot within `SPACE.guard` (8) tiles of its pad and it goes up after it.
  It can join an **Army Group** (`agUnit`, `agGuns`: see The Void Fleet below), and one built on a Flagship's deck flies as its wing.
- **Point-Defence Turret** (`BDEFS.pdturret`: `pd`, 7 tiles, Ammo; `updatePD`; in `DEFENCE_TYPES`, aimable like the other guns: `canFocus`):
  the nearest enemy craft in the air in reach, Gunships first (`craftNear`), else an enemy robot within `PDT.ground` (3); turns (`PDT.turn`),
  spins up (`PDT.spin` s), then a burst every `PDT.reload` s: `PDT.craft` (1.5) off a craft, `PDT.bot` (0.8) off a robot, `PDT.rounds` (30)
  bursts an Ammo. A Gunship lasts about 2 seconds under one.
- **Drifting asteroids** (`S.space.lanes`, the orbits, and `S.space.rocks`; `spaceSetup` in `newGame`, after the Trade Posts and Uplinks,
  from the seed's own `makeRng` stream so nothing else in the map changes). An orbit is an ellipse (`{ cx, cy, a, b, rot }`, at least
  `DRIFT.thin` across its narrow way) round a point on colony 0's side, or now and then round the map's very middle (its own twin: the two
  rocks on it go round half a turn apart). Every point of it lies on a tile at least `DRIFT.clear` (2) steps from any ground or drawbridge strip
  (a Chebyshev clearance field, tried a fifth of a tile round each point, the points never a third of a tile apart) and `DRIFT.edge` (1.5) from
  the map's edge. Where the whole ellipse fits it is a **loop** (`loop: 1`, `DRIFT.loop` 12 to 64 tiles round) the rock goes round and round;
  where only a stretch does, the longest clear **arc** of it (`a0` to `a1`, `DRIFT.len` 8 to 26 tiles) it swings along and back, easing at each
  end. Loops are preferred, then rounder ones (`spaceSetup`'s score); an Ore or Crystal orbit passes within `DRIFT.reach - 2` of some ground.
  Each orbit has its twin by the half turn (centre turned round, the same ellipse, `a0` and `a1` half a turn on; each rock its twin, in step),
  so both colonies meet the same: `DRIFT.kinds` (The Ring: Ore, Crystal and two plain; Orbital platforms: Ore, Crystal and plain, each a pair;
  Orbital's narrow gaps between decks get more arcs, The Ring's open void mostly loops). A rock's place is worked out from the time alone
  (`rockPos` → `lanePoint`, `ellPoint`: at about `DRIFT.speed` tiles a second; deterministic trig), so drifting costs nothing a tick and nothing
  is saved but each rock's `t0`, phase, `amt`, `tow` and `gone`. `lanePts` (points half a tile apart, worked out once an orbit, outside the
  state) serve `laneDist` (mining reach, the modules kept off the orbits). A save from before the orbits keeps its straight lanes (`x0 y0 x1 y1`),
  swinging as they did. Once a second (`rockTick`) a staffed Mine or Crystal Tap within `DRIFT.reach` (5) tiles of a passing Ore or Crystal rock
  mines it, `DRIFT.mine` a second, into its store (`driftReach` keeps such a gatherer from being "dry": `updateDepleted`); a rock mined out or
  towed away comes back in on its orbit `DRIFT.respawn` (240) s later, in step with its twin where it can be (`rockIn`).
- **Derelict modules** (`S.space.mods`: `DERELICT`; a pair of each kind: Solar Array, Docking Ring, Salvage Hulk). Old Accord modules adrift,
  moored off the decks and rocks: each is 2 by 2 tiles of void with ground within two tiles, off every orbit, `DERELICT.apart` from the others,
  the Trade Posts and Uplinks and `DERELICT.base` from every Command Base, outside every colony's starting land, the Solar Array nearest home and
  the Hulk furthest; its twin by the half turn. The void is no one's land (`computeTerritory`), so a module is held (`modTick`, once a second)
  by the colony whose land takes in its **shore tile** (`m.st`, `modShore`: the ground tile nearest its middle), unless an armed robot of
  another colony stands within `DERELICT.jam` + 1 tiles of its middle (`m.jam`): then no one holds it (`modHolder`). **Solar Array**: its
  holder's factories and the like (`work`, `t3pow`) within `DERELICT.solar.reach` (6) tiles are boosted as by a Generator, with no Fuel
  (`boostUntil`), and a Maglev Terminal or Mass Driver there has power (`solarNear` in `magPowered`). **Docking Ring**: its holder's
  Shuttles fly `SPACE.dock` (1.35) times as fast (`dockHeld` in `craftSpeed`). **Salvage Hulk**: the first colony to hold it gets
  `DERELICT.hulk.haul` (18 Alloy, 10 Chips) into its Command Base, once (`m.done`, `m.by`). Salvage is Alloy and Chips, no good of its own.
  Placed in Versus on a space map (`newGame`); the missions *Into the Void* and *The Graveyard* place their own.
- **The rival** (`aiSpace`, `AI_SPACE` in js/ai.js; and `aiAir`): a Launch Pad from `AI_SPACE.pad` (6 minutes, with a Bot Foundry; a second
  from `pad2` or a bigger army; `aiPads`), its yard's craft (`aiOrderCraft`): a Dropship whenever a rival lies across a gap (`aiAirFoes`), a
  Shuttle from `shuttle`, and from `gun` its level's Gunships (`AI_SPACE.guns`: none on Easy). `aiAir`, the Cargo Plane band, flies the same
  band in its Dropship on these maps (`aiPlanes` reads Dropships, `orderSquad` in place of `orderAirdrop`, six a flight, `aiAirSpot` keeps the
  landing out of Point-Defence's reach and `squadBlocked`). A band that ends (`aiAirEnd`: given up, beaten, its target lost) takes its flag
  down: the warbots under it go home if they can walk there, else they are left free and go for the nearest enemy building where they stand
  (a band given up on The Graveyard had stood in the rival's home for 40 minutes, 16 warbots to its 4). A rival's site for a building two
  tiles square (`def.foot`: a Launch Pad) counts as road sides only the tiles west and north of its corner tile, where its road joins it
  (`aiSearchSpot`). Its Shuttle supplies its places no road from home reaches (it switches their Supply by
  air on) and, short of Ore or Crystal, tows a passing rock home (once every `towGap` s). Its Gunships go after the richest building of yours
  (`AI_GUN_VALUE`) no Point-Defence covers (`aiGunTarget`), a new target every `gunEvery` s, else they wait on guard. Point-Defence: one from
  `pd` (14 minutes), at once and one more for every two of your Gunships (`aiPDs`, up to `pdMost`). **Derelicts**: its Outposts lean toward
  the modules no one holds (`aiSearchSpot`: `AI_SPACE.grabValue` and 6 more for one whose shore tile its land would take in, and a pull toward
  the nearest free one on the same ground, a chain of Outposts as toward an Uplink), and from `AI_SPACE.grab` (9 minutes), every `grabEvery` s,
  it goes after one (`aiSpaceGrab`, `P.spGrab`): `aiGrabSpot` picks a module out in no one's land with no enemy warbots by it, the Salvage Hulk
  while its haul is in it first (`grabValue`: Hulk 30, Docking Ring 20, Solar Array 16, less 0.3 a tile from home), and an Outpost spot whose
  land takes its shore tile in. Where its Workers walk to it, the site goes up as any; on a rock no one can walk to (The Ring), Medium and up, it
  orders a Dropship if it has none (`P.spWantDrop`), the site is switched to Supply by air (its Shuttle flies the goods) and the Dropship lands
  `grabWorkers` (2) idle Workers beside it (`orderSquad` 'worker'; again if none got there after 150 s). No warbots go: not while it has fewer
  than `grabArmy` of its attack threshold in its army (in a war), fewer than `AI_ENOUGH` + 2 Workers, a site slot or the Outpost's cost; one at
  a time, a site not built in `grabGive` s is called off and the next waits `grabGap` s. AI-vs-AI on Medium, Normal (12 seeds of each map):
  IDEAS.md's git history has how often derelicts are taken, before and after.
- **State, saves and lockstep.** Orders: `tow`, `squad`, `gunships`, `craftHome` (and `command`, `yard`). `S.space` is saved with the game and
  checked by `checkSave` (`spaceCheckSave`); a space map saved before it gets its asteroids and derelicts on load. `hashState` takes in the
  rocks, the modules, every craft's flight and job and every Point-Defence Turret's aim, only where `S.space` exists, so a planet map's hash is
  as it was (seeded AI-vs-AI hashes on eight planet maps checked unchanged). Tests: `tools/space-test.js` (the ban, a pad and its yard, a Shuttle
  run and a Dropship landing on Into the Void's cut-off deck, Gunships and Point-Defence, the rocks' lanes, twins and determinism, mining in
  passing, towing, a bump, the modules' effects and jamming, a save made mid-flight, two runs alike; the orbits curved, two tiles' steps
  clear, mirrored and worked out from the time alone over 8 seeds of each map; a rival's Dropship landing Workers to take a derelict; the
  space art loaded only on the space maps).
- **The look** (js/space.js, display only): the craft from the top, nose east (`craftArt`: flying, parked, the Dropship's ramp half and all the
  way down), drawn a touch up the screen and bigger the higher they fly, with a hover bob, their lift thrusters' glow pulsing in code and a
  shadow down-sun (`drawCraft`); parked ones on their pad with it (`spaceDrawBuilding`), the rest over everything after the aircraft
  (`spaceDrawAir`, from the air layer: the modules, the rocks, the craft, the lasers, the tracers). Point-Defence picks its heading of 8. The
  Gunship's laser (`drawLaserFx`) is a short bolt with a white-violet core (`#f3eeff`) and an indigo-violet glow (`#7d5cff`), its muzzle flash
  and a flare where it hits; Point-Defence's tracers (`drawPdTracerFx`) orchid-white dashes (`#fff3fd` on `#ffb8ff`); the Murmur's violet
  (`#a46cff`) is neither. Art: ART_GUIDE.md, Batch 41. **The art loads only on a space map** (`ensureSpaceArt`, from `applyBiome` when
  `spaceMap()`; `SPACE_ART`, `spaceArtKey`: the craft, the pad, Point-Defence, the rocks, the modules and the Graveyard's salvage, shards
  and relay, and since Batch 68 the station decks, hulls, drawbridges, control boxes, the Flagship's battery turret and the wreckage piles;
  of those, the ones the map is baked from, `SPACE_BAKED` / `spaceBakedKey`, count as `bakedArt` so their arriving bakes the map again), as the landmarks' and the Murmur's
  do: `loadArt` leaves those keys out, and their re-lit sets for the time of day are `SPACE_TOD_KEYS` (art/tod/tod-keys.js), joined to a set
  only once the art is in (`todSpaceAdd`, `todSpaceIn` in js/daynight.js). Until then (and with no art) everything is drawn in code. In the
  one-file build they are a bundle of their own beside the page (`dist/space-art.js`: `SPACE_DATA`, the day art and each time's set;
  `SPACE_BUNDLE`), out of `art-*.js` and `tod-*.js`: about 2.8 MB a planet map no longer fetches.

**The Graveyard** (`SHAPE_PRESETS` `graveyard`, under Heights and depths, two players; flat, `noMurmur`; space expansion phase 2, the owner's
design, Nov 2026) is a field of dead Accord ships adrift in space, from the first fights after the Accord fell. `graveMap` (js/world.js,
called first by `generateMap`, as `orbitalMap` is) lays it out point-symmetric to the tile, on colony 0's half (the bottom right) turned onto
the other; 1.45 × 1.45 the size's tiles. `ringShape`, `spaceMap` and `voidTile` are true for it as on The Ring and Orbital platforms (the void is
`T_CHASM` no one holds; nothing on wings flies; spacecraft and Point-Defence instead), the biome is forced to Lunar (`biomeForced` 'grave'), and
the backdrop is The Ring's (`R.void`: `ringSpace`). `graveShape()` tells it apart. `S.grave = { hulks, core, owner, jam, held, paid, acc }`.
- **The hulks** (`GRAVE` in js/defs.js): rectangles with their corners cut, each long hull's two ends broken off ragged (a tile or two in, from
  the canonical twin's noise), bites torn from the long edges away from the Command Base and the spans' heads, specks under 14 tiles back to void,
  a few piles of wreckage (`T_ROCK`) away from the rim and the home fields. A **home hulk** each (`GRAVE.home`: `hh` of the height, `hw` of the
  width), the **Arbiter's hulk** in the middle (`GRAVE.arb`: its own twin, whole, bare), a **bridge hulk** between each home hulk and the Arbiter
  3 to `GRAVE.gap` (5) tiles of space from both (as the map's height allows: a Viaduct each way) where the map is tall enough (Medium up), and a **far hulk** beside each
  home `GRAVE.farGap` (8) tiles away where it is wide enough. On Small the home hulk lies `gap` from the Arbiter itself. Every rim is kept clear.
- **Economy.** The home hulk has the standard colony's starter fields (as Orbital's: Ore and Crystal each at least `GRAVE.field` (5) tiles),
  Stalk, fertile soil, three oil fields and Stone topped up to `GRAVE.stone` (600, twice `HOME_STONE`: Cement comes from Stone alone, and
  a colony whose spans were knocked down late could not afford to span again); `GRAVE.mul` richer. Past home only the wrecks' spilled cargo:
  a small Ore and a small Crystal field each (`GRAVE.spill`, at least 3 tiles), Stone, oil on the far one. The rest is **salvage**: `spaceSetup`
  lays `DRIFT.kinds.graveyard` (four salvage lane pairs and three debris lane pairs, searched longer, an arc may be 2 tiles shorter and orbits 3
  apart). A Shuttle tows a `salvage` wreck (`orderTow`) to its pad, where `salvageIn` breaks it down at once for `DRIFT.salvage` (8 Alloy, 5
  Chips) into the pad's store (`P.stats.towed`); it drifts back in `DRIFT.salvageBack` (150) s later. No new good.
- **Dearer Viaducts**: `viaductCost` charges `GRAVE.via` a tile spanned here (4 Cement, 1.5 Alloy: three times the Alloy of `VIA_COST`),
  so the way to the Arbiter is paid for in salvage (AI-vs-AI games on Medium: about 19 to 34 minutes). The first home stalk grove holds at least `GRAVE.stalk` (10) tiles.
- **Debris lanes**: `junk` rocks, `DRIFT.junkN` (3) shards an orbit spread round it (each with its twin), never towed or mined, a bigger size
  (`DRIFT.r.junk`); `craftBumps` clips a craft that flies through, `SPACE.bump` (2) at most every `SPACE.bumpGap` (3) s.
- **The Arbiter** (`graveTick`, once a second): its relay stands on `S.grave.core` (`GRAVE.arb.core`, 4 by 4, one wider on an odd width), bare
  ground where nothing is built (`canPlace`), laid (`canRoad`), spanned to (`viaductBlocked`), landed on (`craftLandable`) or broken up on, and no
  Trade Post near (`placePosts`). Held like an Uplink, by land: the colony with the most `S.owner` tiles over the core (a tie keeps the holder it
  had), unless an armed robot of another colony stands within `GRAVE.arb.jam` (4) tiles of its middle (`jam`): `arbHolder()`. Held, every
  `GRAVE.arb.every` (30) s it sends `GRAVE.arb.haul` (3 Alloy, 2 Chips) into its holder's Command Base (`paid`, `P.stats.arbHauls`).
  **Hold the Arbiter**: with Victory: Uplinks, `placeUplinks` puts the one Uplink (`arb: 1`) at the relay and `updateUplinks` takes its holder
  and jam from `S.grave`: online at `UPLINK.online`, `UPLINK.hold` held in all wins (`endHow` 'uplinks'). The menu calls it *The Arbiter*
  (`GRAVE_VICTORY`), the win card and the game-over text say so.
- **A Shuttle lands a Drop Outpost** (all space maps; order `outpost`, `orderShuttleOutpost`, `shuttleOutpostBlocked`): paid from storage
  (`BDEFS.dropost.cost`), it loads, flies out and lands (`craftLandSpot`), and after `SPACE.load` s the kit unfolds beside it
  (`shuttleOutpostDown`, `shuttleOutpostSpot`: as `deploySpot`, never on the relay, a module, a Trade Post or the craft's own tile): a Drop
  Outpost, `airSupply` on, claiming its ring. Called off before take-off, the goods go back (`craftAbort`); shot down in the air, the kit is lost.
- **The rival** (`aiGrave`, `AI_GRAVE` in js/ai.js, from `aiSpace`): its first Launch Pad from `AI_GRAVE.pad` (150 s, once a Smelter stands,
  no Bot Foundry needed: `aiPads`; its Viaducts wait for the Smelter too, and its Cement Works' limit rises to the span's Cement), Shuttles at once (`shuttles`: one, a second at 9 minutes), and every idle Shuttle tows the nearest salvage no one else is after
  (every `towEvery` s). While the Arbiter isn't its own and it can't walk there, a Shuttle lands a Drop Outpost beside the relay (`aiGravePostSpot`,
  once every `postGap` s, at most `postMost`); from `wreckAt` the nearest wreck no one holds too. `aiCrossTarget` makes its Viaducts reach for the
  Arbiter first, `aiSearchSpot` leans its Outposts toward the relay, and `aiAir`'s bands and `aiGunTarget`'s Gunships go first for the forts that
  hold it for a rival (`aiArbFort`). A rival's hold is also **jammed** (`aiGraveJam`): a parked Dropship lands its spare warbots (at least
  `jamMin`) beside the relay, within `GRAVE.arb.jam`, once every `jamGap` s while no band of its own is out; once the Arbiter is its own,
  those squads stand down (home if they can walk there, else free for `aiAir` to send at the nearest enemy building there).
  **Stranded bands** (`aiStranded`, `AI_STRAND`; the owner, Nov 29 2026): every `every` (10) s, its army robots out on ground
  no walk from home reaches that are idle or under a flag that leads nowhere now (not its march's, band's, beach's, an Army
  Group's, a fresh landing's, nor a jam of a rival's Arbiter) go for the nearest enemy building there (the Command Base first
  among near ties); with none there (a home hulk still spared counts as none) and no armed foe either, `min` (2) or more
  that have stood so `wait` (45) s are fetched by a parked Dropship (`orderFetch`): to its band's flag if one is gathering
  (`P.air`, not yet gone in), else home; ones still loose twice that long with something there to fight (they can't get at
  it) are fetched too. `P.fetched` logs each trip (for audits; `late-attack-audit.js` reports them as `fetched`). For its first
  `AI_GRAVE.home` s (22 minutes) it attacks, marches on, storms and flies bands at nothing on a rival's home hulk, a human player's
  as much as another rival's (`aiGraveHomeShut` looks only at whose home hulk it is, and a player is
  never held back from theirs; the wrecks and the Arbiter are its war till then; raids, Gunships and its defence go on): the first warbots over the spans took a base still being
  built in 13 to 20 minutes before. `aiAirFoes` counts The Graveyard as a map with gaps to fly over. On The Ring and Orbital platforms the rival's Shuttle lands a Drop Outpost too (`aiSpacePost`, `AI_SPACE_POST`):
  beside a derelict module it doesn't hold, on ground it can't walk to and no one holds, from 10 minutes in, once every 2 minutes, two at most.
- **State, saves and lockstep.** `S.grave` is saved, checked (`graveCheckSave`) and hashed (`hashState`: holder, jam, held, acc, paid) only on
  this map, so every other map's hash is as it was. Tests: `tools/graveyard-test.js` (the map at every size, symmetric and fair, landing on and
  building on a wreck, the relay kept clear, salvage towed in, the Arbiter taken, its salvage, jammed, Hold the Arbiter won, a debris lane's hits,
  a save made mid-tow and two runs alike, the mission's setup); `map-audit` and `map-symmetry` take it in with every map.
- **The look** (js/grave.js, display only): a hulk's deck (`graveDeckPaint`, baked) is the renderer's plating (`ground-grave-0` the dead hulls,
  `-1` torn up, `-2` the Arbiter's Accord white: one plate of a 4 by 4 sheet picked per tile), with a torn lip of buckled plate, rib ends and now
  and then a dead running light along every edge with space beyond, and piles of wreckage for its crags (the Plate heap, `grave-wreck-1..3`, turned by a hashed quarter; ART_GUIDE Batch 68); the void beside a hulk
  (`graveVoidPaint`) shows snapped ribs, and under a southern edge the ship's flank going down (the Ribbed hull's wreck, `hull-grave-<1|2>-<column>`),
  fading out. Things adrift and the relay throw their own silhouette as a shadow (`spaceShadow`, as the craft do), not a dark oval. The Arbiter's relay
  (`drawArb`, among the buildings: `grave-arb` derelict, `grave-arb@T` held, its beacon pulsing, a ring round the relay in its holder's colour,
  flashing red while jammed); salvage and debris (`drawGraveRock`, from `drawRock`); a diamond on the minimap (`graveMinimap`); the Arbiter's
  panel (`openArbSheet`). Art: ART_GUIDE.md, Batch 44.

**The Void Fleet** (`SHAPE_PRESETS` `vfleet`, under Heights and depths, two players; flat, `noMurmur`; space expansion phase 3, the owner's
design, Nov 2026) is open void out past the Ring with almost no ground, where each colony's **Flagship**, its vanguard Carrier's tender, fights
for it. `voidMap` (js/world.js, called first by `generateMap`) lays it out point-symmetric to the tile, on colony 0's half (the bottom) turned
onto the other; 1.15 × 1.6 the size's tiles. `ringShape`, `spaceMap` and `voidTile` are true for it (spacecraft, Point-Defence, no wings), the
biome is forced to Lunar (`biomeForced` 'vfleet'), the backdrop is The Ring's, and `voidShape()` tells it apart. `S.vf = { st, rocks }`: the two
stations' boxes and the rocks. No Uplinks here (`noUplinkShape`; `newGame` drops Victory: Uplinks to Capture).
- **The map** (`VFLEET` in js/defs.js): a **home station** across each end (`VFLEET.home`: `hh` of the height, `hw` of the width, its corners
  cut, two `berth` squares standing out on its far edge), painted as Orbital platforms' decks (`orbDeckPaint`, `vfStationAt`; the hull under its
  southern edge as Orbital's, `orbVoidPaint`); a **small rock** out on each side (`VFLEET.rock`) and the **middle rock** (`VFLEET.mid`, its own
  twin), round and a little ragged, painted as The Ring's. The home station has the standard starter fields (as The Graveyard's home hulk: Ore and
  Crystal at least `VFLEET.field` tiles each, Stalk, fertile soil, three oil fields, Stone topped up to `VFLEET.stone`) and a **Crystal reserve** (`VFLEET.reserve`: at least 4
  tiles, about 50 Crystal, 10 east and 3 south of the Command Base, by the second Ore field and the other end from the second Crystal field: Chips
  to rebuild Line Ships; the owner's call, Nov 28 2026, after a rival out of Crystal never rebuilt its fleet); the small rocks a small
  Ore and Crystal field each (`spill.n`), the middle rock Ore east and west and Crystal north and south (`spill.mid`, each field its own twin).
  `spaceSetup` lays `DRIFT.kinds.vfleet` (Ore, Crystal, Ore and two plain orbits) and the derelict modules, as on The Ring.
- **The Flagship** (`BOTS.flagship`: `craft`, `capital`, `flagship`; 800 hull, `CAPITAL.flagship.sh` 400 shield). Each colony's is placed by
  `vfSetup` (in `newGame`, Versus; the mission places its own), `VFLEET.park` tiles past its station's far edge over the void, nose to the
  enemy, the two each other's twins; `S.players[p].flag`, `flagshipOf(p)`. None is built anywhere (no yard lists it). It holds where it is or
  flies where told (order `capital` 'move'; `updateFlagship`, `capFly`: `CAPITAL.turn` rad/s, making way only near its heading, easing in).
  Its **deck** (`u.yard`, `flagYard`: `CAPITAL.flagship.yard`, Line Ships first, then Gunships; a round of a craft's parts every `YARD.work` s,
  taken from the colony's stores, `flagStores`: the Command Base first, then Depots and Launch Pads; order `fyard`). A Gunship built there flies
  as its **wing** (`u.wing`, no pad: `wingHold` keeps it on a slot round the Flagship, `craftHome` brings it back there; `CAPITAL.flagship.wing`
  at most; enemy craft or armed robots within `guard` of the hull send its idle wing up after them). Its **aura** (`flagAura`, every 10 ticks):
  its colony's craft within `aura` (5.5) of its hull mend `mend` a second, refuel `fuel` of the tank a second and a Line Ship rearms `rearm`
  shells a second. Its **point-defence** (`capPD`, `CAPITAL.flagship.pd`): a burst every `reload` s at the nearest enemy craft within `range`
  of its hull, Gunships first, else a robot on the ground within `ground`. Its **main battery** (`flagBattery`, `CAPITAL.flagship.battery`,
  the owner's call, Nov 2026): two heavy turrets on its centreline (`at`: fractions of its reach fore and aft), a shell each every `reload` (5)
  s, `cap` (8) a shell, at the nearest enemy capital ship within `range` (5.5) of its hull, hull to hull (a little short of a Line Ship's 7):
  it beats a lone Line Ship, never an escorted fleet (three Line Ships destroy it alone; `tools/void-fleet-test.js`). Capital ships only; the
  rival's fires by itself. Its crews mend its hull `self` a second while nothing hits it. **Wings**: Gunships from Launch Pads join it too
  (`wingJoin`, order `wing` [ids, fid]: as many as it has room for, out of any Army Group; `fid` 0 leaves the wing for a pad): the Gunship
  panel's Join the Flagship's wing / Leave the wing, a right-click on your own Flagship (`spaceCommand` `s.flag`: Line Ships escort it). A new
  Gunship from a pad (`gunshipNew`, from `launchFromYard`) joins the wing while it has room (the wing fills first: the owner's call, Nov 28 2026), else
  the first Army Group set to Reinforce (`agReinforcing`). **Formation**: its escorts (Line Ships with no order or rearming, `inForm` in `updateLine`; its wing, `wingHold` setting
  `sf.face`) keep its heading: `capFly` and `craftFly` turn them to `sf.face` close to their slot and slide them onto it with small
  corrections; a Line Ship turns its broadside to a target only while firing and never while the Flagship is under way.
- **The Line Ship** (`BOTS.line`: `craft`, `capital`, `war`; 240 hull, 140 shield; 5 rounds of 2 Alloy, 1 Chip and 1 Fuel: `updateYard` takes
  any goods a round names, and a yard with one on order asks for Fuel too, `yardGoods`). Built at a Launch Pad (`yard`: it lists `line`; it takes
  no room, `yardOpen`, and lifts off the pad and stays up, `padLaunchCapital`) or on the Flagship's deck (`flagLaunch`: it casts off beside it);
  `CAPITAL.line.most` (4) to a colony (`lineCount`). Orders as a Gunship's (`orderCapital`: 'attack', 'hunt', 'hold', 'home' to escort its
  Flagship; `spaceCommand` hands it a right-click). With no order it escorts its Flagship on a slot of its own (`escortSpot`). It stands off
  `keep` (5.5) from its goal's hull and turns broadside on (`sf.face`). **Broadsides** (`lineFire`): `salvo` (2) shells every `reload` (3) s at
  what `lineTarget` picks within `range` (7) of its hull, measured to the target's hull (`bldRange` 8 to a building's footprint): enemy capital
  ships first, its goal, the defences that can hit it back (`capGuard`: Point-Defence, Disruptors), other defences, armed robots, other
  buildings and robots, small craft last; `cap` (9) off a capital ship, `bld` (6) off a building (`lineBld`, as a Gunship's laser:
  a Command Base or Keep held at its floor), `bot` (4) off a robot, `craft` (3) off a small craft. Its magazine (`u.mag`, `mag` 30); empty, it
  goes to rearm (`u.rearm`): by its Flagship (the aura), or with none over a Launch Pad (`padRearm` a second). Its light point-defence
  (`CAPITAL.line.pd`) barely troubles Gunships. **The siege** (`lineSiege`): on an attack or hunt order, a Point-Defence Turret or Disruptor
  whose reach (to its hull), `siege` (3) tiles more, covers it becomes its goal first, and it stands off from a building just inside its own
  `bldRange`: beyond both (7 and 4.5 to the hull), so a siege of Line Ships peels a station's guns before closing.
- **Shields** (`u.cs`, `u.csT`; `CAPITAL.wait`): every hit on a capital ship goes through `capHit` (from `craftHit`: Gunships' lasers,
  Point-Defence, a Flagship's point-defence, broadsides). The shield takes it first, the hull (`u.hp`) the rest; 0 hull and it breaks up
  (`capDown`). Once nothing has hit it for `CAPITAL.wait` (6) s it recharges, `regen` a second (`capShield`). A Disruptor Tower's pulse
  (`updateDisruptor`) reaches a capital ship's shield within its range of the hull and drains it `CAPITAL.disrupt` (3) times a Bulwark's drain
  (`BULWARK.drain` 14: 42), never its hull. Capital ships are always at flying height (`u.alt` 1, `aloft`), so ground weapons never reach them;
  everything that does measures its reach to the hull (`hullDist`, `capR`: `CAPITAL.r`).
- **The Flagship victory**: a Flagship destroyed (`capDown` → `flagshipLost`) takes its colony out (`eliminate(p, by, 'flagship')`, everything it
  had to the colony that brought it down; `S.endHow` 'flagship'), alongside Capture. The game-over screen and the menu's victory note say so.
- **Gunships in Army Groups** (every map): `agUnit` lets a Gunship into a group (`agNew`, `agAdd`, `agLeave`, the selection bar's Army group);
  `agGuns` keeps each over the group's flag on a slot of its own (a `hold` task with the flag's `rally`), so a group's Defend, Patrol, Attack
  and Raid carry its Gunships along; low on Fuel or hull one flies home (`updateGunship`) and comes back when ready; disbanded, recalled or
  taken out of the group, it goes home (`agGunOff`).
- **The rival** (`aiVoid`, `AI_VOID` in js/ai.js, from `aiThink` beside `aiSpace`): a Launch Pad from `AI_VOID.pad` once a Smelter stands
  (`aiPads`); Line Ships by the clock (`lines`: one from 7 minutes, four by 25), at a pad (its yard's hopper brings the parts) or on the
  Flagship's deck when its Command Base has them spare; a wing later (`wing`). Point-Defence Turrets and Disruptor Towers round the spot over
  its station where its Flagship holds (`aiVoidDefence`: `pd`, `dis`, one more Point-Defence once you have Line Ships). Short of Fuel from
  `fuelAt` (under `fuelLow`), its plan puts more Oil Pumps and a second Refinery first: Line Ships burn Fuel to build. Its Grove Planters go
  only where the deck still has `AI_PLANT_ROOM` (6) tiles they could plant (`aiPlantRoom`, in `aiFindSpot`, this map only): its station's
  starter groves are cut out by minute 4, and a Planter boxed in by buildings and roads left it without Fiber, so without Alloy and Chips, and
  it never rebuilt its Line Ships (seed 1, Nov 28 2026). Its home station's Crystal no Tap reaches (the far corner's field, the reserve) gets
  a Tap of its own (`aiVoidTap`: from `tapAt`, every `tapGap` s, one site past its limit) once its nearer fields are tapped (none untapped
  within `tapFar` tiles of its Command Base) and it holds under twice `tapLow`, or it is short (under `tapLow`); the spot whose reach takes in
  the most of it (a tie: its twin's spot, turned half round). Its usual planning left the far corner's 49 Crystal to the last half of the
  game or for good. On guard, its Flagship
  holds there and its Line Ships escort it, hunting any capital ship of yours within `near` of it or its Command Base; a Line Ship under
  `mend[0]` of its hull pulls back to be mended. It **strikes** (`P.vfStrike`) with `strikeLines` Line Ships and `edge` times your fleet
  (`aiFleetPower`), or past `late` (30 minutes) with whatever it has (its Flagship alone, when neither side has a Line Ship: two colonies
  short of Ore that never built one sat out a 70-minute game otherwise): its Line Ships go for your Flagship (an enemy Line Ship much nearer first), its
  Flagship follows `behind` tiles back (unless under `follow` (60 %) of its hull; with you out of Line Ships it closes to its main
  battery's reach and joins in while its hull is `duel` (45 %) or more, else a lone Line Ship could never outfight your Flagship's battery and the game would stall), its wing goes for your Line Ships. Every order is given again each
  `every` s, a strike that has not dented your Flagship in `strikeMax` s is called off and the next waits `strikeGap` s, so it never waits on
  a state that never comes (the lessons of `tools/ai-persistence-test.js`).
- **State, saves and lockstep.** Orders: `capital`, `fyard`, `wing`, `agReinf` (an Army Group's Reinforce, `g.reinf`: checked by `checkSave`,
  in `hashState`; `agPickFor` fills groups set to it first). `S.vf` is saved and checked (`vfCheckSave`); `hashState` takes in every capital
  ship's shield, magazine, deck and orders, every wing Gunship's Flagship and each colony's Flagship, only where they exist. Tests:
  `tools/void-fleet-test.js` (the map at every size and its twins, shields, recharge, the Disruptor's drain, the Flagship victory, the deck,
  the wing and aura, a pad's Line Ship and the cap, a broadside and rearming, Gunships in an Army Group, Line Ships on The Ring, the mission's
  setup, a save mid-fight and two runs alike, rivals left to it; the Flagship's battery in and out of reach and its duels, the siege's reach,
  the wing joined and left by order and right-click and by itself, the wing filled before Reinforce, escorts within 10 degrees of the Flagship's heading on a straight
  run); `map-audit` and `map-symmetry` take it in with every map.
- **The look and panels** (js/fleet.js, display only): the ships from the top, nose east (`drawCapital`: `flagship@T`, `flagship-launch@T` while
  a Gunship goes up off its rails, `line@T`, `line-fireL@T` / `line-fireR@T` for a broadside), the Flagship's battery turrets
  (`drawCapBattery`: the Twin barbette art, `flagship-gun@T`, 2.9 tiles across, turned to its aim and kicking back, its team ring lit in code at
  night; ART_GUIDE Batch 68; in code while the art is missing, housings with a team band and twin barrels; muzzle flash and smoke, `capMuzzle`; the heavier
  shells `capshell` `big`), their engines' glow in code (longer and brighter
  under way), a shadow far below (the ship's own silhouette), the broadside's flashes and smoke and its shells (`drawCapShell`), the launch rail's streak, the ship breaking
  up (`drawCapDie`); the **shield** (`drawCapShield`): the Shield Dome's pale blue (`120,200,255`) drawn round the hull, a faint fill brighter at
  the rim, a crisp rim, a hexagon lattice with a shimmer over it, a flash and a spreading ring where a shot lands (the Disruptor's drain a blue
  crackle all round), flickering under a quarter, breaking up as it fails, closing back round from the stern as it recharges, a soft blue spill
  under it at night; two bars over the ship (shield, then hull). Its panel (`capRows`, `capButtons`: the Flagship's Deck, Move, Hold here; a Line
  Ship's Attack and Escort), the Army panel's Space tab (`capArmyRows`), tapping anywhere on a hull (`capAtTap`), a bar on the minimap
  (`fleetMinimap`). Art: ART_GUIDE.md, Batch 45, in the lazy space-art bundle (`SPACE_ART`, `spaceArtKey`).

**Hollowgate** (`SHAPE_PRESETS` `caves`, under Heights and depths, two or four players, never three: `evenOnly`, see `snapPlayers`; flat; the owner's idea from IDEAS.md) is half caves
and half surface. `cavesMap` (js/world.js, called first by `generateMap`, as `ringMap` and `hollowMap` are) lays it out. The map is 1.2 × 1.5 times
the size's (49 × 84 at Medium; an odd width, so there is a middle column to mirror about, and 1.45 times wider for four colonies), mirrored west to east
(every tile made to its twin, the noise read at each tile's canonical column; `tools/map-symmetry-test.js` checks it for every size and player
count). **The wall**: a band of rock five tiles thick across the middle (`CAVES.wall`, a little wavy) that no road tunnels through (`S.cave` 2:
`canRoad` refuses it); the **entrances** cut through it, each opening into a funnel of open floor on both sides. By seed there are two or three:
a narrow middle gate (half-width `CAVES.mouth[0]`, 1: three tiles) with a wide mouth (5: eleven tiles) to each side, a wide middle mouth with a narrow gate
to each side, or two middle-sized mouths (half-width 2.5) and nothing in the middle (`S.caves.variant` 0, 1, 2; widths scale a little with the map's
width). A Ropeway over the wall (14 tiles) is the only other way for Workers, Haulers and light bots; armies and trucks have the mouths.
**The two halves** (`S.cave`: 0 surface, 1 inside, 2 wall; the Uint8Array is saved with the game, `checkSave` checks it and `S.caves`):
the caves are the north half on half the seeds and the south on the rest (`S.caves.south`, from the seed: the map is made with the caves north and then
turned over end to end, so player 0 starts inside on about half the planets and outside on the rest). The surface has the standard colony's
fields (stalk groves, fertile soil, Stone, oil seeps) and **no Ore or Crystal at all** (`CAVES.outside` has `ore` and `crystal` at 0, `KIT.out` no Ore or Crystal fields, and no Ringfall strike or Ring drizzle leaves any there: `drizzleOn` is off on this map, `meteorImpact` places no deposit on it); the caves have winding
passages, rock pillars, **plenty of Ore and Crystal** and Stone and oil (`CAVES.inside`), **no stalk groves or fertile soil**, and a small patch of Ore and Crystal just
inside each entrance and of stalks and fertile soil just outside it. **Colonies** (`S.caves.seats`: `{ x, y, inside }`): two (one outside, one inside, on the middle
line) or four (an outside and an inside colony on the west side and the same on the east: in 2 vs 2 each team has one of each). Half the colonies start inside.
**Two or four players only** (the owner's call, Nov 2026): `SHAPE_PRESETS` `evenOnly` makes the player-count buttons (Custom Game, Observer, the lobby) refuse 3 (`playersFit`),
the Random map pool leave this map out for three, and a 3 that arrives from a saved setting, a link or a lobby go through `snapPlayers`: it becomes **two** (the least surprising: the
other maps do the same clamping), or **four** when three people sit in a lobby (everyone needs a place; the fourth is a computer rival). `playerCount` applies it to every game. The
three-colony layout (an outside pair and one inside on the line) is **parked**, not removed: `cavesMap` still builds it, so an older three-player save loads and plays, and it takes one line to
bring back (drop `evenOnly`). Each
kind has its own kit of fields round its Command Base (`KIT` in `cavesMap`: stalks, fertile soil and Stone on the surface; Ore, Crystal and Stone
inside, and the oil seeps in both), alike for every colony of that kind to the bit. **Opening stock**: on top of `START_STOCK`, a colony that starts inside lands with
`CAVES.stock.inside` (+140 Fiber, +30 Fuel, +12 Stone, +20 Cement) and one that starts outside with `CAVES.stock.outside` (+130 Ore, +60 Crystal, +30 Alloy, +30 Fiber: about the first eight minutes of building, as nothing on the surface makes Ore or Crystal, so it has to send Outposts and Mines in through a mouth by then; a colony inside has no Fiber source, and Alloy, Bio Farms and nearly every building need Fiber) (`newGame`; and a Worker takes the Agribot's place inside, as in the
Hollow): enough for the first few minutes of what its side lacks, then it has to branch out through the mouths for it (Outposts claim ground across the wall's far side, and the
rival does exactly that: see below). **The look**: the caves are the Hollow's art (`BIOMES.hollow`, `art/biomes/hollow`) as a second region over the `S.cave` tiles (`applyBiome`:
`R.secondRegion` is the Hollow, `R.biomeMix` the mask; `makeDecor` gives them the Hollow's plants; no second biome can be picked on this map), the surface the Biome the game picked.
The caves are lit by their own dim light all the time (`caveGrade`, `CAVE_LIGHT`: the ground is graded for the time of day over the surface only, `caveClip`), and the sunset's tint,
the planet events' look and the weather (`drawWeather`) are clipped to the surface; the wall draws as the caves' rock, a floor tile under rock gets the cave wall's face (the Hollow's `hollowWall`).
**The roof** (`caveAt`, `caveTile`, `caveBan`): inside, **nothing grows** (`worldBan(type, t)` → `caveBan`: no Bio Farm or Grove Planter on a cave tile) and no
building meant for the sky goes up there (no Airfield, Mooring Mast, Mass Driver, Catcher, Missile Factory, Missile or Nuclear Silo, Lance, Sundering Ray, Orbital Lift,
Atmosphere Engine or Great Uplink); `canPlace` says why. Nothing that comes down from above lands: `missileBlocked`, `nukeBlocked`, `strikeBlocked` (bombs), `napalmBlocked`,
`airdropBlocked` (Cargo Plane drops and Drop Outposts), `mdAimWhy` (Mass Driver canisters), `lanceAimBlocked` and `sunderAimBlocked` refuse a target there, and a Missile, bomb,
napalm canister or nuclear missile that is already in the air and comes down on the caves bursts on the roof (`updateMissiles`); a Lance's beam passes over them (`lanceTiles`); a plane's
supply run won't go there (`airSuppliable`). Ringfall falls on the surface only (`cavesRingfall`: the usual number of strikes for each colony, each with its mirror; with four colonies, two to a side, twice as many a side), and a dust storm and a solar flare reach
no one inside (`evSpeed`, `evDrain`). Ground armies and Mortars go in as anywhere. There is no wildlife in the caves (`faunaTrySpawn`). **No Trade Posts or Uplinks** (`placePosts`; Uplinks
fall back to Capture, as in the Hollow, and there is no Great Uplink win: `noSkyShape` in js/ui.js). **The Murmur** live inside **and** outside, and only with the Murmur setting on (the map is
`murmur: 'off'` by default; with it off neither half has any): `placeCaveNests` puts an ordinary nest (level 1) on each of the sites `cavesMap` laid out in twin pairs, west and east, inside
(`S.caves.nests`: `CAVES.nests`, 2 to 9 pairs by Size) and on the surface (`S.caves.nestsOut`, optional in a save: the ordinary surface rule, `MURMUR.active.orbits` at most, one orbit a colony per
`perTiles` of ground, a pair being an orbit's two nests, which comes to 2 nests on a Small two-colony map, 4 at Medium and up, and 4 on a four-colony map at Small and Medium, 8 at Large and up; the Murmur Quiet half the pairs rounded up on both sides), with
their tunnels and exits as anywhere. The surface ones are placed like the rule's: open ground at least `MURMUR.minBase` (or a fifth of the map's span) from every Command Base, off the mouths and the ways between the colonies
(`MURMUR.offRoute`), and relaxed a little on small maps; on the surface they behave as on any map (night swarms and packs, their craft on Active, wanderers), inside as in the caves; no mound and no tremors (those are the Hollow's).
Each colony faces the nests of its own half, an outside one the surface ones and an inside one the cave ones, mirrored west to east, so neither start bears all of the pressure; `tools/map-symmetry-test.js` checks every nest has its
twin and that both halves have some. **The rival** (`aiNoCrops`, `aiBan` in js/ai.js): a colony that starts inside builds as the Hollow's
does where nothing grows (Oil Pumps for its Fuel in place of Bio Farms, the Refinery first, no Grove Planters, and nothing that flies or fires from under the roof), and expands through the mouths
(the usual `P.short` rule: short of stalks, Outposts toward them) to the Fiber it has none of; one that starts outside builds as on any surface map and expands toward the Ore and Crystal it lacks. The map picker's card
is a schematic from the flags; the Custom Game, the Observer and a multiplayer lobby list it like any map. Measured (rival vs rival, Normal, Balanced both, 2 players, Medium seeds 11 to 18 and Large seeds 21 to 24, 45-minute cap): all 12 decided, 6 won by the colony that started inside and 6 by the one outside (Medium 3 against 5, Large 3 against 1), games 6 to 23 minutes (14.6 on average at Medium, 11.8 at Large); three- and four-player games (Small and Medium) all ended in 10 to 22 minutes; with the Murmur Active two Small/Medium games ended in 7 and 8 minutes. The first stock tried (150 Fiber inside, 90 Ore outside) gave 6 inside wins in 8; the numbers above came out of three sweeps of the same seeds. Without a fight, a rival outside runs its Ore stock down by minute 18 and has Outposts and Mines in the caves from minute 12; one inside runs out of Fiber by minute 12 to 15 and has Outposts on the surface by minute 9 to 12, but stays Fiber-bound (a long haul home).

**Challenge modifiers** (the setup's Challenge section, and the host's settings in multiplayer): switches mixed freely
(`MODS`, `MOD_ORDER` in `js/defs.js`), remembered on the device with the other settings (`botfall.settings`, `mods`) and
kept in the game's settings (`S.settings.mods`, cleaned by `modList`; newGame leaves out Rival head start in Colony), so
every device plays them alike and saves keep them. **Half Fuel**: Refineries and energy crops make Fuel at
`MODS.fuel.rate` speed (`modFuelRate`, in `produce` and `growStalks`). **Endless dust storm**: the planetary events run
(`S.events`) with the first one a dust storm `MODS.dust.at` seconds in that never ends (`S.event.endless`, `t1` =
`DUST_ENDLESS`), so no other event comes. **Rival head start**: each computer colony lands with `START_STOCK` again and
4 Workers, 2 Haulers and 2 warbots more (`modsSetup`, from newGame). **Scarce Crystal**: Crystal clusters and every
Command Base's Crystal halved at the landing. **Fragile robots**: `damageBot` multiplies by `MODS.fragile.takes` (1.5).
**No turrets**: the `place` order refuses Pulse Turrets, Minigun Nests, Mortar Pits and Disruptor Towers to people
(`modNoBuild`; the Build menu leaves them out), while the computer places its own. The ones on show on the setup's
planet card (`syncPvMods`, ◆ on each with a badge), the summary under Start, one line of the briefing (`modsBriefing`,
`MODS[k].brief`), the pause menu (`#p-mods`) and the lobby's summary.

Terrafall is an original game in the colony-logistics genre. It contains no code, art, sound or data from
any other game.

## Play it

- **Hosted:** the game lives at https://terrafall.app (and www.terrafall.app), served by GitHub Pages under a custom
  domain; the old https://tadellsworth.github.io/RoboticPlanet/ forwards there. (A fork without a domain is at
  `https://<your-user>.github.io/<repo>/` once Pages is enabled, see below.) Saves are kept per address, so a save made
  on the old address moves over by Download save file and Load a save file. Link previews (`og:` and `twitter:` tags,
  `icons/og-image.jpg`), `robots.txt` and `sitemap.xml` point at the domain. On a phone, open it and use **Add to Home Screen**: it runs
  full-screen like an app and works offline. The service worker (`sw.js`) asks the server for a newer copy of every file
  each time the game is opened; art already checked since then comes straight from its cache (the day-and-night sets
  are let go and loaded again every few minutes), and cached art waits at most `ART_WAIT` (3 s) for a slow server.
- **Locally:** from this folder run a static server and open the address it prints:

  ```bash
  python3 -m http.server 8000
  ```

- **Single file:** `node tools/build-single.js` writes `dist/terrafall.html`, the whole game in one file you
  can open directly or send to someone.

In a game with computer colonies, use **Rival difficulty** in the pause menu. Settler, Pioneer, Colonist, Commander, Warlord and
Sovereign (with its bonuses, `P.boon`, from then on) apply to all computer colonies from that point in the match (`rivalDifficultyTargets` in `js/orders.js`). In multiplayer only the
host can send the `rivalDifficulty` order (the row is hidden for everyone else), which takes effect on the same turn for
everyone, and every player gets a message naming who changed it. Changing the setting updates `S.difficulty` (which `aiLevel`
and the rest of the AI read) and each computer colony's `mult` and think time, without changing stock already on the
map. `S.diffLow` keeps the easiest level the rivals were at this game (hashed and saved): records and achievements go by
it, so switching to Hard for the last minute of a win earns no Hard win. Hidden and refused where the level is fixed
(`rivalDifficultyFixed`): Missions (the level picked in the mission list), Contingency battles (Ironman or not) and
Observer mode.

Solo games keep up to five minute-by-minute restore points on this device. Pick a point under **Restore points** in the pause menu (each listed by its game time and how long ago it was kept) and choose **Restore** to confirm. The same history is available after defeat or from the main menu. **Continue** also saves when you leave.
Besides the autosave there are five named **save slots** (pause menu **Save → Slots**, main menu **Saved games**), and
the main menu's **Continue** card names what it will resume: the newest of them all.

## How to play

The full illustrated guide is **[how-to-play.html](how-to-play.html)** (open it in a browser; once GitHub
Pages is on it is at `…/how-to-play.html` next to the game; the in-game How to play links to it, except in the
single-file build, which has no page beside it). In the game, **How to play** (main menu and pause menu)
opens on its contents; tapping a topic shows that one section, with a bar above it that stays put (Contents, a picker
for any section, ‹ ›) and Previous / Next at its end (`helpPage` in `js/ui.js`). The short version:

| Building | Does |
|---|---|
| Harvester | A worker cuts teal stalk groves into **Fiber** |
| Quarry | A worker breaks boulders into **Stone**; with none left it cuts Stone from a rock face in reach, or digs it (never runs out) |
| Ore Mine | A worker digs **Ore** from dark veins, two at a time (`dig`) |
| Crystal Tap | A worker taps violet clusters for **Crystal** |
| Grove Planter | A worker plants new stalk groves |
| Smelter | 2 Ore + 2 Fiber → 3 **Alloy** (15 s; it keeps 6 of each on hand, `hopper`) |
| Chip Fab | Crystal + Alloy → **Chip** |
| Bot Foundry | Alloy + Chip → a new **Worker**, **Warbot**, **Bulwark**, **Torch**, **Skirmisher**, **Arc Caster** or **Railgunner** (and the vehicles) |
| Outpost | Holds a wide ring of land (buildings inside it can't be cut off; defences can go there) and garrisons Warbots |
| Pulse Turret | Turns to aim and shoots enemy bots, 5 tiles out, 5 a shot every 1.3 s, armor 20 (12 and 4 a shot before the November 2026 balance pass); uses Crystal as ammo (3 Cement, 3 Alloy) |
| Bunker | A pillbox for 2 warbots who fire out (3½ tiles) with their own Ammo; armor 40 (was 32); claims no land; wrecked, not captured |
| Disruptor Tower | 4 Cement, 3 Alloy (no Crystal since the November 2026 balance pass). A pulse every 2½ s jams enemy robots' guns within 4½ tiles for 2 s (`jam`) and drains 10 battery; kills nothing itself; 1 Fuel per 4 pulses |
| Minigun Nest | 2 Cement, 2 Alloy (1 Alloy before the November 2026 balance pass: six of them were the cheapest wall of fire in the game). Spins up and hoses the nearest enemy robot within 3½ tiles, twelve rounds a second, pinning what it hits; Ammo, 60 rounds each |
| Mortar Pit | Shells where enemies bunch up, 3–10 tiles out: 6 damage, 3 within 1½ tiles, up to 6 robots a shell (`most`); 3 shells per Ammo |
| Keep | 14 Cement, 6 Alloy, 2 Chips: a fortified base with a roof cannon (Crystal, 6 tiles) that houses 25 warbots, 6 of them firing from cover (`slots`, 4 tiles); claims land; roads pass through it like an Outpost (`passTile`); captured, not wrecked. Within 7 tiles (`KEEP.aura`) Walls/Gates take damage ÷1.5 and mend after 8 s quiet, and defences get +1 range and ×0.8 reload (`auraRange`, `auraRate`); 16 tiles apart. AI: one (a Warden up to three) |
| Barracks | 6 Cement, 2 Fiber, 10 s: room for 25 warbots (and the rest of the army), who recharge and reload inside; a vehicle bay for 3 Troop Carriers (3 rounds of parts each); a little Ammo (2 a warbot, up to 8; supply orders up to 30); no guns, no aura, claims no land (anywhere inside your border); armor 20; wrecked, not captured, the robots inside walk out |
| Bulwark (Foundry, 3 rounds of parts) | Shield robot (`BULWARK`, `shieldBlock`, `bulwarkTick`): a frontal shield (±1.0 rad) soaks 40 damage from shots at it or at the 6 of its owner's robots nearest it within 2.1 tiles behind its line (`BULWARK.coverMax`, `shieldCovers`: by distance, then id, rebuilt each step with `SHIELDS` into `w.covIds`; the rest behind it get no cover; selected, it rings them faintly), regenerates 4/s after 2.5 s without a hit, fails for 8 s when worn out (back at 35%; it was 50, 6 s and 2.6 rad/s before the Skirmisher, Arc Caster and Railgunner); shells, bombs, Missiles and blasts from above, and fire from the side or behind, get past; a Disruptor pulse drains 14. Turns (1.8 rad/s) to face the robot it fights, else the nearest armed enemy: two coming from different sides get round it. Twin blasters, 1 a shot every 0.9 s, no Ammo. Leads its group (`escortMove`, `formPlace`, `FORM`): warbots and Torches on the same attack or flag each take a place in its lee (Torches at its back, warbots in rows of 3, 0.6 tiles apart, 1.05 tiles behind and 0.6 more a row, square to its heading) and keep pace with it (no faster than it goes, a little faster the further off their place), until it's within 2.6 tiles of the goal, they can already shoot the target, it's fighting a robot, or it hasn't got a tile nearer in 4 s (held up): then they fight as usual. (They used to stop dead whenever they got ahead of it: the squad stuttered, bunched to 0.1 tiles apart, and stood idle while it fought.) 30 health |
| Torch (Foundry, 2 rounds of parts) | Flamethrower robot (`TORCH`, `torchFire`): every 0.2 s a cone (±0.5 rad, 1.9 tiles) does 0.35 to each enemy robot in it (a facing shield stops only half of it, `shieldPass` 0.5, and that half burns the shield twice as fast, `shieldMul` 2) and 0.8 to the building it burns, ×1.6 to defences, Walls and Gates (a Wall in about 6 s); a 12 s tank, one Fuel a fill (`reloadArmy`, `fuelPoint`, task `refill`); explodes with fuel aboard (`BLAST.torch`). **Scorch the earth** (its panel, X; the selection bar with Torches selected; the `scorch` order, `orderScorch`): with its tank at least `scorchMin` (90%) full it walks to a patch of fertile soil (`scorchTileWhy`), stops within `scorchReach` (1.3) tiles, sprays its whole tank into it over `scorch` (3) s (task `scorch`, `doScorch`) and the soil burns for good (`scorchSoil`); then it refills (`scorchDone`). A group takes a patch each, nearest Torch first, within `scorchSpread` (3) tiles of the one tapped. 18 health |
| Skirmisher (Foundry, 1 round) | Fast flanker (`SKIRM`, `skirmFlank`, `skirmShoot`): speed 1.55, 9 health (10 before the November 2026 balance pass), reach 1.3. A foe behind an enemy Bulwark's shield (`shieldAt`) it runs round to a spot 0.8 of its reach off the foe, 0.6 rad past the edge of the shield's arc (the side it's on; a pack splits by id), shooting anything open on the way. 2 a shot every 0.75 s (Ammo, as a warbot), ×2 on a Bulwark, ×1.5 on a Railgunner or Arc Caster, ×1.5 on robots that aren't army. It hunts those kinds within 4.5 tiles first (`armyPick`). Dash (`u.dashT`, `speedMul`): ×2.2 speed for 0.9 s, every 6 s, setting off round a shield or closing on a foe over 2.5 tiles off |
| Arc Caster (Foundry, 2 rounds) | Chain lightning (`ARC`, `arcFire`, `arcHit`): 12 health, speed 0.85, reach 2. Every 1.7 s a bolt: 2.6 to its target, then to the nearest enemy robot within 1.7 tiles of the last one hit, up to 3 jumps, ×0.75 each. A Bulwark's shield in the way takes ×3 the bolt; what's left once it fails gets through. Buildings 1.5 (×1.2 defences). Capacitors (`u.gel`, `botTank`): 10 bolts, refilled 5 a Crystal at storage (`fuelPoint`, `reloadArmy`, the Torch's refill). Picks the foe with most others packed round it |
| Railgunner (Foundry, 3 rounds) | Piercing long gun (`RAIL`, `railAct`, `railFire`): 16 health, speed 0.7, reach 5. Charges 0.8 s (`u.rc`, aim kept in `u.rcX/rcY`: it fires where the target was, so a quick robot can dodge), then a slug along that line out to its reach: 10 to the first enemy robot within 0.4 of it, ×0.6 each after, up to 4; a Bulwark's shield in the way takes the slug and passes 80% of it on, and a Bulwark takes ×1.7. Reload 5 s. Closer than 1.6 tiles: a sidearm, 1 every 1.1 s. Buildings from 5.5 tiles (`RAIL.bldReach`; was 4.5), out of a Pulse Turret's 5: 4 (×1.5 defences). Ammo: 4 slugs, 2 an Ammo (`botMag`, `botAmmoShots`). Picks Bulwarks, then the toughest in reach |
| Depot | Extra storage, shortens hauling trips; give it supply orders to stock it as a forward base, and **Hold at most** caps on goods so it doesn't hoard them; its panel shows its line traffic |
| Maglev Terminal | 8 Cement, 6 Alloy, 3 Chips, one tile: storage at the end of a **Maglev line**, or a hub of up to three (Paths → Maglev: see Maglev lines below); its Pod bay builds Maglev Pods; a Generator within 4 tiles powers it |
| Maglev Pylon | Not built by hand: one every 3 tiles along a Maglev line (over a road or track too, its feet at the side: the way stays open), 24 armour like a Wall; shot down it cuts the line until a Worker rebuilds it |
| Mass Driver | 12 Cement, 10 Alloy, 5 Chips, two tiles (east-west or north-south, R turns it as you place it): storage at one end of a line, aimed at another of your **Mass Drivers** or at a **Catcher** 12–50 tiles away (nothing else): two Drivers aimed at each other are a pair, canisters of 16 goods flying both ways over anything, every 8 s from each across a gap (10 s when a robot could walk between the ends); to a Catcher it is one way; a Driver is in one line at most; supplied automatically; a Driver fires only with a Generator within 4 tiles, half a Fuel a shot; it can throw a **Catcher kit** (the Catcher's cost) to open ground 12–50 tiles away, which assembles itself in 20 s and claims 3 tiles of land (see Mass Drivers below) |
| Catcher | 8 Cement, 5 Alloy, 3 Chips, one tile: storage at the far end of a Mass Driver's one-way line: it only catches (never fires, needs no power); up to 2 Drivers deliver to it; out on an island it stocks what the buildings round it need; nothing goes back from it by canister |
| Mooring Mast | 6 Cement, 3 Alloy, one tile: storage at one end of an **Airship line** (Link two: see Airships and Mooring Masts below); keeps 8 Fuel for its Airships, by Tanker or pipeline |
| Trade Terminal | A standing trade route, docked 2 tiles from the centre of the neutral Trade Post (`S.posts`, `TRADE_POST`, `placePosts`: **one to a map** since Dec 11 2026, the owner's call, placed as fairly as the map allows, as near every colony as can be, in Colony about 24 tiles out, on ground every colony walks to where they walk to one another; only a map with no shared spot at all, home islands across open sea or a narrow valley in Teams, gets a set with its own symmetry; `nearPost`), one per post per colony, out past the usual reach; a rival's land round a post keeps you out. 8 Cement, 3 Alloy. **Only the colony holding the post trades** (`postHolder`, `postTrades`, `terminalOpen`: and its allies; with no war on, Colony mode, anyone): no one holds it at first; armed army robots of one side within `MEGA.reach` (3) tiles of its pad (`postReach`) for `MEGA.cap` (40) s with no foe's armed robots there take it (`postSeize`, every 5 ticks, the clock `post.cap` by `post.by`, the scan `seizeSide` shared with `megaSeize`: a foe's there too stops the clock, none runs it back at `MEGA.decay`; `postTaken`: `post.hold`, `P.stats.posts`, messages to the taker and the loser, and to the holder when a clock starts), and it stays theirs until a foe does the same. A Terminal at a post its colony doesn't hold asks for no run and makes none (`syncTerminalOrders`, `terminalReady`; its status says who holds it). Drawn: the dashed ring its takers stand in, in the holder's colour with their flag, filling in the taker's colour with a bar over the pad (`drawPostHold`); the minimap's diamond ringed in the holder's colour; the post's panel shows the holder, the capture bar, who has docked and the market board. The post itself is no building and can't be harmed; Terminals and convoys round it are ordinary targets. One route per Terminal (`b.route` `{ give, get }`, the `tradeRoute` order, `setTradeRoute`): send one good, bring back another, until changed. The post's ledger takes one run per Terminal every `TERMINAL.every` (120 s: `b.tnext`, its window); the Terminal asks for its run (`syncTerminalOrders`: a supply order of `routeLot`) a trip ahead of the window (`terminalLead`: `TERMINAL.lead`, 60 s, at first, then the last trip's time and 15 s, `b.lead`). A convoy (a Road Train from storage holding the whole run, or a Freight Train where track runs beside it; never Haulers or Freight Trucks) brings `TERMINAL.lot` (15) of the good, waits at the dock if early (task `dock`, inside the Terminal), and the run is made (`terminalRun`): it takes home what was bought, and anything else spare there, in a mixed load (`convoyHome`; `convoyAtDock`). Bought Fuel or Crude goes by Tanker (logistics step 4e) or Fuel by pipeline to storage (`updatePipes`). The **market board**, one for every colony (`S.market`, `market()`: `sat`, `dem`, `log`; `sellPrice`, `buyPrice` over `sellBase`, `buyBase`): a good sells for its worth (`TRADE_VALUE`) × `TERMINAL.sell` and costs its worth × `TERMINAL.buy`, raw goods (`TRADE_RAW`: Stone, Fiber, Ore, Crystal, Crude) 0.35 and 0.75, made goods 0.575 and 1, Fuel `fuelMarkup` (1.5) dearer; a run's size (`routeLot`) is worked out on a quiet board; a run brings back lot × sell(give) × `terminalBonus` (+1.5%/tile beyond 16 from the Command Base, max +25%) ÷ buy(get), its fraction carried to the next run (`b.tfrac`). 15 Stone → 2.4 Alloy, 15 Cement → 2 Alloy, 15 Alloy → 16.9 Crystal; a rich good goes out in fewer so a run brings back at most `carryBack` (30). No raw good for a raw good, no made good for its ingredients (`TRADE_MADE_FROM`), Cement only for made goods (`TRADE_MADE`), Crude and Fuel only bought (`tradePairWhy`). Each run any colony sells of a good knocks `TERMINAL.sat` (0.1) off its sell price for every colony (`S.market.sat`, down to `satMin` 0.5), each run any colony buys of a good puts `buyUp` (0.04) on what it costs for every colony (`S.market.dem`, up to `buyMax` 1.3), and each second both get back `recover` (0.3%) of the gap (`marketRecover`: about half in four minutes): one route on a good settles near 0.7, two colonies selling the same good drive it to the floor. The last `TERMINAL.log` (8) runs are on the board (`S.market.log`: `{ t, p, give, n, get, pay }`), and the panel (`renderBoard`, on the Terminal's panel and the post's) shows each price with its trend (▼ sold or bought in the last 30 s, ▲ coming back) and the last four runs ("Rival sold 15 Cement, bought 2 Chips"). The board and the posts' holders are in `hashState` and the save (`checkSave`); a save from before the shared board moves each colony's old `P.trade.sat` onto it, the lowest for each good (`marketFromColonies`), and keeps the posts it had (each taken and held on its own; none held at first). Tests: `node tools/market-test.js` (one post, taking it, holder-only runs, the shared board both ways, save and load, an older save), `node tools/market-e2e.js OUTDIR` (the Terminal's and the post's panels in the browser). Its goods can't be spent until a convoy takes them home (`terminalSpare`, never `supplyOf`). A convoy flies a gold pennant (`u.trade`, the Terminal's id, while it carries for it; `drawTradeFlag`), its lane is kept (`b.lane`, the path out) and drawn on the minimap with the convoys as gold dots, its owner is alerted when it's hit (`convoyHit`, every 20 s at most) and told when it's lost (`convoyLost`: the cargo spills as crates, `dropCarried`). Warbots holding a rally flag go after an enemy convoy passing within `TERMINAL.hunt` (6) tiles of it, wherever it is (`convoyNear`), not only in their own land as with other civilians, and raiders leave a rival's convoy lane be (`convoyLanes`: no road torn up there) to lie in wait for its convoys. A convoy with its escort near (`escorted`) doesn't give way to enemy warbots (`gunShy`); an unescorted one turns back like any hauler. (In a mission with `pressOn`, Convoy, the rival's Road Trains press on: `convoysPress` takes them off `gunShy`, so they never turn back and set out from a besieged Command Base, its run taken from storage enemy warbots are at.) **Escort** (`b.escort`, the `tradeEscort` order): `TERMINAL.escort` (2) armed warbots from the nearest garrisons within `escortReach` (24) tiles (the Command Base keeps its last) ride along with each convoy (task `escort`, `doEscort`: kept beside it as it drives), get off to fight armed enemies near it (the convoy holds back while they do, and at the start of a trip waits half a minute at most for them to get on: `convoyHolds`), wait beside the Terminal at the dock, and walk back once it's home. A Terminal holds no land round itself (`civClaims`: every other finished civilian building holds `CIV_CLAIM` tiles), so the post's ground stays open to everyone's roads; it still reaches out for building like one (`reachMap`). **No no-fire zone** (until Dec 11 2026, `calmAt` and `TRADE_POST.calm` kept 3 tiles round each post safe from all fire, with only a Terminal built there; the owner's call: the post is fought over now). Only the **pad** (`padAt`, `TRADE_POST.pad`: the post's tile and the 8 round it) stays bare: nothing is built there (`canPlace`) and **no deposit lies there**, where nothing could ever mine it (`clearPadGround`, at the start of a game once the posts, Uplinks and a mission's setup are in, and as a save loads, moves each one, the same kind and amount, to the nearest open tile just off the pad, `padSpill`/`padSpillOk`, on the same land if it can, the rest of a post's field of that kind gathering round where its first deposit went (`toward`); on a new Versus planet made from the seed the map's own symmetry is kept (`uplinkOrbit`): a deposit moves with its twins on every other colony's side, to a tile and its twins, one on a line of symmetry staying on it (Long haul 1 vs 2 has none to keep: each moves alone); an Energy crop just goes; no dice, the same on every device and on a rejoin), Ringfall's pieces that would land there lie just off it (`meteorImpact`), the drizzle keeps off it (`drizzleOk`), and Grove Planters and Bio Farms plant nothing there (`findPlantSpot`, `findCropSpot`). The rival takes the post once its own Terminal stands docked there (`aiPostHold`, `AI_POST`: when it doesn't hold it, or a foe's clock runs there or a foe's armed robots stand within 8 tiles, a band of 3, or twice the foes there and 2 more, under a flag by the pad, none against more than 2 of the foe's nor to a spot its guns cover; called home once the post is its own and quiet for 45 s, or after 240 s if it can't take it or its band is beaten off, then resting 240 s; never while starved and breaking out. A band of 8 from 7 minutes in, before any Terminal, cost a Warlord its first attack on the bench), docks a Terminal from `AI_TRADE_AT` (8 minutes; an Architect 7) and runs a route with Escort on (`aiTrade`, on the same board under the same rules: a route waits while its post is held by a foe without counting as stalled; a good sold below `AI_TRADE_FLOOR`, 60% of its price, isn't sent unless what comes back is wanted outright, and a route on one stops till the price comes back), stood down for ten minutes once two of its convoys are lost within ten (Pioneer and up: `AI_TRADE_LOSS`, `b.lostN`); the *Wren* keeps its one-off deals. |
| Ramp | Planned in Paths: cuts a slope into a one-level cliff so bots can climb it; counts as road |
| Fuel Station | Recharges bots' batteries, four at a time (sharing the slots and what charge is left; a rival short of Fuel charges its Fuel makers' crews first: `crewFirst`, `fuelCrew`, `b.chCrew`); burns **Fuel** |
| Bio Farm | A worker plants energy crops on fertile soil and harvests them into **Fuel** |
| Oil Pump | Built on an oil seep; a worker pumps **Crude** until it runs dry (no stock limit unless you set one) |
| Refinery | Crude → **Fuel**, one for one (stops at 30 unless you change its stock limit); explodes when destroyed |
| Fuel Tank | Gather tab (T), 5 Cement + 2 Alloy: storage for **Crude and Fuel only**, up to 120 together (`tank`); **Keep at least** N Fuel / Crude (its supply orders, `b.keep`, shown on tanks since Nov 21 2026); the hub of an oil bloc: feeds up to 4 neighbours, a pipeline with one on it moves twice as much; a far bigger blast when destroyed full |
| Generator | Burns a Fuel every 40 s to make factories, Refineries, Oil Pumps and the Foundry within 4 tiles work a third faster |
| Cement Works | 1 Stone → 2 **Cement**, the main building material (stops at 40 unless you change its stock limit) |
| Asphalt Plant | Crude + Cement → 2 **Asphalt** |
| Roadworks | Takes two Pavers. They lay planned road first (twice a Worker's rate, outside the road crew limit), then pave and maintain the roads you mark for asphalt (or every joined road), nearest first (1 Asphalt covers 4 tiles), and lay Express lanes (1 Asphalt and a quarter Alloy a tile) |
| Ammo Plant | Alloy + Cement → 3 **Ammo**; warbots reload it in the Command Base and Outposts, 5 shots per Ammo (Versus) |
| Missile Factory | 2 Alloy + Chip + Fuel → **Missile** (20 s each; Versus) |
| Missile Silo | Fires Missiles at rival buildings, ground or units (locks on) up to 22 tiles away; holds 2, reloads in 60 s (Versus; 25 s until Nov 2026, the owner's call) |
| Repair Station | Fixes damaged bots three at a time; 1 **Alloy** repairs 12 health (Versus) |
| Nuclear Reactor | 2 Uranium → 1 **Enriched Uranium** (Nuclear race) |
| Nuclear Silo | 6 Enriched Uranium + 4 Alloy + 2 Chips → one nuclear missile; fires 40 tiles (Nuclear race) |
| Lance of Corvane | 40 Cement, 30 Alloy, 15 Chips, 10 Crystal, 3 × 3 tiles, one per colony (Megastructures): aimed at any spot, it charges 90 s (45 s on a Reactor, `LANCE.reactorCharge`; reload 4 min, 3 on a Reactor, `reactorReload`) and fires a beam across the whole map: a 2-tile core (`LANCE.width`) that destroys everything it touches, and a 1-tile scorched edge either side (`LANCE.edge`) that takes half the armor or health (`edgeDmg`) of what's there and destroys nothing; needs 2 Generators with Fuel or a Reactor within 4 tiles (see Megastructures below); with both, the Generators unless Use Reactor is on (`b.lUseR`, the order `lanceReactor`; a rival switches it on once it has chosen the Lance over the nukes); the charge's source and length are kept (`b.lSrc`, `b.lTime`; an older save's charge takes 90 s) |
| Sundering Ray | 50 Cement, 30 Alloy, 12 Chips, 8 Crystal, 3 × 3 tiles, armor 90, one per colony (Megastructures), from 18 minutes in, everywhere (on Argos a Quake weapon only): winds up 60 s (40 on a Reactor; reload 5 min, 4) on 2 Generators with Fuel within 4 tiles or a Reactor with 1 Uranium a blow, then a ripple through the ground: Strike the Deep (anywhere, with the Murmur on) caves in every tunnel in a 16-tile circle, seals its exits for 2 nights, takes a third off its nests and stops their next raid; a Quake (within 30 tiles) takes 40% of full armor off every building in a 5-tile circle (never below 10%; a Command Base or Keep 20%), cracks their foundations (half speed until repaired), roads, track and Walls, stuns robots; a Shield Dome doesn't stop it; the Murmur come for it the next night (see Megastructures below) |
| Shield Dome | 30 Cement, 24 Alloy, 12 Chips, 20 Crystal, 2 × 2 tiles, one per colony (Megastructures): a dome 9 tiles round it that stops Missiles, bombs, shells, Ringfall, canisters and a Lance shot from outside, and a nuke (the Dome itself is destroyed by it, everything under it saved: `domeHit`); 100 strength; a Crystal every 20 s and a Generator within 4 tiles; can be turned off (30 s to come back up) |
| Arrival City | 60 Cement, 30 Alloy, 15 Chips, 24 Fiber, 4 × 4 tiles, one per colony (Megastructures), from 12 minutes in, not on Argos: +20% work for factories, gatherers and builders within 8 tiles; holds 6 tiles of land that count twice in Domination; never destroyed (knocked out at 0, then seized by warbots at its walls for 40 s, as any megastructure: see Megastructures below); a Fuel a minute at night for its lights (see Megastructures below) |
| Great Uplink | 50 Cement, 40 Alloy, 30 Chips, 24 Crystal, 3 × 3 tiles, armor 120, one per colony, only with the Great Uplink win on (and Megastructures), not in Colony or the Hollow: Begin transmission from 25 minutes in, with 3 Generators with Fuel within 4 tiles (a Fuel every 30 s each while it transmits), or a Nuclear Reactor and 1 Generator (a Uranium every 4 minutes); Stand down loses the transmission; 8 minutes of transmission make contact and win the game for its colony and team; an enemy warbot within 3 tiles jams it, and jammed or unpowered its clock runs back at half speed (see Megastructures below) |
| Mandate Array | 60 Cement, 50 Alloy, 40 Chips, 30 Crystal, 3 × 3 tiles, armor 110, one per colony (Megastructures), from 20 minutes: locks onto a rival colony's command channel in 3½ minutes (2 Generators with Fuel within 4 tiles, a Fuel every 30 s each, and 3 Crystal and 1 Chip a minute from storage; an enemy warbot within 3 tiles jams it; the target's Disruptor Towers by its Command Base slow it), then holds it on its side, its army yours to command, for 4 Crystal and 2 Chips a minute (a quarter more every 5 minutes held, up to triple); 30 s without power or upkeep, or the Array lost, and it breaks free; every rival held for 2 minutes wins, 5 with a person's colony among them (see Megastructures below) |
| Deep Core | 60 Cement, 40 Alloy, 20 Chips, 10 Crystal, 3 × 3 tiles, armor 100, one per colony (Megastructures), from 20 minutes in: a winding tower over a shaft that goes deeper while it has power (a Generator within 4 tiles, a Fuel a minute, or a Reactor, no Uranium): 6 Ore a minute; after 6 minutes 8 Ore and 3 Crystal; 10 minutes later 10 Ore, 4 Crystal and a Uranium every 4 minutes; never runs dry; 30 of each in its hoppers for Haulers; the Murmur raid it the night after each stage, and its open shaft is their exit once it's destroyed (see Megastructures below) |
| Atmosphere Engine | 50 Cement, 40 Alloy, 24 Chips, 30 Crystal, 20 Fiber, 4 × 4 tiles, armor 100, one per colony (Megastructures), from 20 minutes in, not on Argos or in the Hollow: a cooling-tower shell venting a plume that changes the land round it while it has power (2 Generators within 4 tiles, a Fuel a minute from each, or a Reactor, a Uranium every 6 minutes): Calm at once (8 tiles, no dust storm), Rain after 6 minutes (12 tiles, the ground fertile, the Bloom held), Green 10 minutes later (16 tiles, crops a quarter faster, the Bloom withering), Garden 12 minutes after that (20 tiles, groves, no Bloom, no Murmur exit). The land changes for everyone in its circle, but the calm and the faster crops are its owner's (and allies'); from Rain enemy robots in it wade through mud at half speed, and while it has power enemy Torches can't burn there. From Rain its **Storm Front** (panel, F): a 5-tile storm set anywhere clear of its own circle and of other Engines' (moved a minute after), while it has power: enemy robots 60% speed, sites 60%, guns 75% reach under it; from Green their crops stop and wither after 3 minutes; at the Garden lightning on one of their buildings about once a minute (15% armor, never below 30%). No storm in any Engine's circle; it ends when its Engine falls. The Murmur go for it first; Sappers the night after each stage. Destroyed, the land stays changed; its hold fades over 10 minutes |
| Orbital Lift | 60 Cement, 44 Alloy, 26 Chips, 20 Crystal, 3 × 3 tiles, one per colony (Megastructures), not in the Hollow: calls a climber down from the Carrier (6 Warbots and 2 Bulwarks, 6 Workers and 2 Freight Trucks, 30 Alloy or 18 Chips; 45 s; then 6 minutes), 6 drops in the Carrier's reserve; 30 goods sent up put a drop back and make the next drop half again bigger (up to double); 2 Fuel a climb from a Generator within 4 tiles; destroyed by an enemy, its cable falls along the fall line set with R when placing (see Megastructures below) |
| Research Lab | Researches colony-wide upgrades with Chips, Crystal and Alloy (Colony) |
| Ropeway | Placed in Paths: two stations joined by a cable straight across cliffs, water or rock; light bots ride it |
| Viaduct | Placed in Paths: a level bridge straight across a valley between two clifftops; every bot crosses it |

**Aiming a defence** (focus fire: the `focus` order, `ORDERS.focus` in `js/orders.js`; `focusWhy`, `setFocus`,
`updateFocus`, `focusTarget` in `js/sim.js`). A Pulse Turret, Minigun Nest, Mortar Pit, Flak Gun, Bunker or Keep
(`canFocus`) can be locked onto one enemy in its reach (`focusReach`: a Keep's the further of its cannon's and its gun
slots'; a Mortar's 3-tile blind zone counts): its panel's **Aim** (`T`, then tap the enemy), or with a mouse a
right-click on the enemy while its panel is open (Shift+right-click: every defence of yours that reaches it, in one
order: the order takes a list of up to 64 ids). `b.focus` is the enemy's id; while it's in reach the defence fires at
it and nothing else (the Keep's cannon and its slots alike, a Bunker's warbots). Out of reach (walked off, indoors, a
plane landed) the defence picks its own targets and `b.focusOut` holds when it lost it: back within `FOCUS_GRACE` (4 s)
the lock picks up again, otherwise it's dropped; dead, captured or no longer a foe, it's dropped at once (and a captured
defence loses its old owner's aim). Turrets, Nests, Bunkers and Keeps aim at robots and vehicles on the ground, a Flak
Gun only at aircraft in the air, a Mortar Pit at a robot or an enemy building (each shell does `mortar.bld`, 3, to it,
through `shellBuilding`, on top of its usual splash on robots). A Disruptor Tower pulses at everything: it has no aim. A
pick out of reach or of the wrong kind is refused with a reason (the order gives back `{ n, why }`). Both fields are in
`hashState`, saves and `checkSave`. Drawn by `drawFocusAim`: a red reticle on each enemy one of yours is locked onto
(faint while it's out of reach), a dashed line from the defence whose panel is open, and while aiming its reach and a
ring round every enemy it can take. The rivals don't use it: their defences pick their own targets as before.
Selecting several buildings at once isn't a thing in the game; Shift+right-click stands in for it. The armored
Freight Train's guns pick their own targets (a train isn't a building and passes by too fast to aim).

- **Cement builds the colony.** Nearly every building costs Cement, and so does every road. Only the Quarry (2 Fiber)
  and the Cement Works (4 Stone, 2 Fiber) are built from raw materials, so you can always restart. Stone goes into
  Cement (2 per Stone) and new Cement Works. You land with 24 Cement, 8 Stone, 16 Fiber, 8 Alloy, 4 Chips, 4 Crystal and 10 Fuel.
- **Stock limits:** tap a production building and set when it stops: once you have that much of its product it takes
  no more inputs and its worker goes off to other jobs until it's needed again. By default the Cement Works stops at
  40, the Refinery and Oil Pump at 30, the Ammo Plant at 24, the Asphalt Plant at 20, the Chip Fab at 10 and the Missile
  Factory at 4 (so Chips and Ammo don't swallow the Foundry's Alloy); the rest have no limit until you set one.
  Gatherers and Bio Farms have none (they make no recipe): pause them if their goods pile up.

- **Workers and Haulers:** Workers run buildings (one inside each production building), go out to cut, dig and mine
  (the nearest node in reach, unless the walk there is over `NODE_DETOUR` (1.75) times the straight line: then the
  shortest walk of the four nearest, `findNode`, `routeCost`),
  and build construction sites. They can go anywhere, but off the road they move at 40% speed, except while out
  gathering for their building. **Haulers** move every good between buildings (except Crude and Fuel: see Tankers),
  two at a time, and **only drive on roads**. A factory less than a Hauler's load short of an input, with more than
  its next batch in hand or on the way, waits to be topped up (`dispatch`), so Haulers carry full loads instead of one
  unit after every batch. If every Hauler is lost, workers carry goods slowly until the Foundry
  makes more. **Agribots** run Bio Farms and Grove Planters, **Pavers** run the Roadworks (two each: they lay planned road and asphalt), **Graders** do Terraform plans and **Warbots** fight. You
  start with 10 Workers, 5 Haulers, a Tanker and an Agribot (plus 4 Warbots in Versus).
- **Who gets a worker** (`dispatch` step 2, the same for rivals): player priority (`prioRank`) first; then a building
  that can work now before one that would only sit waiting (`stallWhy`: short of an input counting what's on its way,
  output or store full with no pickup booked, a Quarry resting on plenty of Stone, a Foundry stopped or at the bot
  limit); then by what the economy needs (`goodsWanted`, `needRank`): a good under `WANT_LOW` (12) in hand that a
  factory (staffed or not) or a site is held up for makes its producers (`madeGoods`: what a factory makes, what a
  gatherer gathers) first, by how many wait for it, ahead of the Foundry, so the chain is walked back by itself (Foundry
  waits for Chips → Chips wanted → the Chip Fab waits for Crystal → Crystal wanted → the Crystal Tap is staffed first);
  a producer only of goods held at `RICH_STOCK` (150) or more goes last; then `staffPriority` (Foundry first) and age.
  While wanted-good producers outnumber the workers left to run buildings, a worker leaves a building that only makes
  rich goods (not one set to High) for them. **Stalled operators:** a worker that has sat `STALL_FREE` (25) s inside a
  building that can't work (`b.stallSince`, `noteStall`), with nothing on the way to change that, is sent off (the
  longest stuck first) while a site or repair waits for a builder with nobody idle, or a building that could work has
  nobody to run it within the `MIN_FREE_WORKERS` kept free. Its building is `benched`: nobody is sent back while
  `stallWhy` still holds (`benchHolds`); its panel reads e.g. *Waiting for Chip (its worker went to help elsewhere; one
  comes back once it can work)*. Call a worker clears it. A site with its goods in and no builder has **Call a builder**
  (`callBuilder`, through the same `callWorker` order). `siteReady` decides whether a site draws a builder: more than 1%
  beyond what's built, or all its goods in and not finished (a Maglev Terminal at 99% with everything delivered once
  never did). Measured on a player's save (27 min, 12 Workers for ~60
  staffed buildings, 7 of them parked in stalled buildings for up to 11 minutes; no Crystal Tap staffed, so the Chip
  Fab waited on Crystal for 7 minutes), the next 10 minutes made 41 Crystal (was 0), 33 Chips (was 7), 81 Alloy (78)
  and 22 Cement (28), and 28 Fiber instead of 93 more on top of 318 in store; the same sites finished.
- **The Workforce panel** (`js/workforce.js`; Shift+K, the top bar's Workers count, or Workforce in Your robots): your
  Workers counted by activity (building, running, stuck/waiting, carrying, paving, charging, free: `wfWhat`, which also
  words each one, *In the Chip Fab, waiting for Crystal for 3:20*), tap a count to list them a page at a time and a line
  to jump to that Worker; **Problems** (`wfProblems`): sites with goods in and no builder, buildings that want a Worker
  and why not, goods short (`goodsWanted`) with their makers; and the **priority ladder** of job types (`WF_ROWS` in
  defs.js: Building sites, Repairs (mend, magfix, capshaft, dammend too), Bot Foundries, Crystal Taps, Ore Mines,
  Harvesters, Quarries, Smelters, Chip Fabs, Cement Works, Oil and Fuel, Asphalt Plants, Ammo and Missiles, Research
  Labs, Other buildings, Paving and clearing). While it's open `drawWorkerView` draws each Worker's line to its job in its
  activity's colour and `wfDrawWants` a slashed worker over each building wanting one. Settings live in
  `P.wf = { order?, rows?: { row: { min?, cap?, pin? } } }` (saved, checked by `checkSave`, in `hashState` only when set)
  and change only by orders: `wfOrder` (a list: Manual; null: Back to Auto), `wfPreset` (`WF_PRESETS`: economy, war,
  build), `wfRow` (min, cap, pin), `wfRebalance`, and `keepStaff` (a building's Keep staffed). The player's own three
  presets (Save as preset 1/2/3, named, `WF_MINE_KEY` in localStorage: device only, never in the game) hold
  `wfSettings(p)` (order or null, rows); loading one sends `wfPresetOrders(p, preset)`, the same `wfOrder`/`wfRow`
  orders as by hand (anything odd in a stored preset reads as no setting), so lockstep games agree; `hashState` hashes
  the rows in `WF_KEYS` order whatever order they were set in. With no `P.wf` (every
  rival, and any player who never touched it) `dispatch` runs exactly as before (seeded AI games hash the same).
  With it, `wfSetup` gives the pass the row counts (`wfCounts`, by each Worker's job: `wfJob`): **Manual** runs steps 1
  (sites), 1a–1d (repairs), 2 (staff, one row at a time, the usual `staffQueue` order within) and 6 (paving,
  `stepPave`) in the player's row order; **kept free for building** (`wfKeepFree`): `minFree` is at most Building
  sites' cap (0: none), and 1 on a Manual ladder without Building sites on top; **caps** stop new jobs and release a
  staffed row's extra Workers (least useful first, never Keep staffed); **minimums** come first each pass (they run even
  with nobody idle), a free Worker per missing job, or up to `WF_MIN_TAKE` (2) a pass moved off donor buildings (one in
  it or on its way; stalled, then plenty, then a lower row; never a pinned row, a row at its minimum, Keep staffed or a
  triage last link); **pins** and Keep staffed are left alone by the free-for-building release, the stalled-operator
  release, the plenty release and Rebalance (`wfHolds`); a stock limit's release still lets their Worker go (it can't
  work) but marks the building `wfBack`, and dispatch gives it a Worker first (before minimums and sites, only its
  row's cap holding it) once it has room; the plenty release on Manual only
  takes from rows no higher than the top waiting one. `wfAutoOrder` gives the panel the order Auto uses (sites, repairs,
  rows by their best building's `prioRank`, `needRank`, `staffPriority`, paving) with why; `wfRebalance(p, dry)` frees
  Workers (stalled first, `benched`; then plenty; Manual: rows below the top waiting row) until there's one free per
  waiting job past the kept-free few, the dry run telling the panel how many it would move. Tests:
  `tools/workforce-test.js` and `tools/workforce-lockstep-test.js`.
- **Work under fire** (the owner, Dec 2 2026, in Horde: "there needs to be a way to force a worker to collect goods or
  build or repair stuff even when enemies are around"). Civilians keep clear of enemy guns and warbots (`shunned`,
  `dangerSweep`, `foeSweep`, `safeRoute`, a rival's `P.danger`). Two orders override it: `uf` (building or site, `b.uf`,
  its panel's **Work under fire**, key U while the panel is open) and `ufAll` (`P.uf`, the Workforce panel's **Work under
  fire: everywhere**). `braveB(b)` (either) makes `shunned(b)` false, so dispatch hands out its jobs and Haulers deliver
  to or fetch from it; `dangerSweep` leaves its worker and its jobs alone; `braveTask(u)` (a job at such a building, a
  crate job with crates under fire, or any job with everywhere on: not charging, cover or going home) skips `foeSweep`'s
  turn-back and `safeRoute`'s refusal (routes still pay `DANGER_COST` to go round); a site's builder waits for goods
  under fire (`siteWaitFoes`); gatherers pick nodes in danger; the AI's `dangerAt` memory doesn't hold it back.
  Workers sheltering in storage with foes outside (or just turned back) aren't idle (`isIdleWorker`); for a `b.uf` site or
  repair they are (`isIdleWorker(u, true)`: dispatch's `braveIdle` pass sends the nearest to it), and with `P.uf` they
  always are. Robots with no job still take cover. A civilian killed on such a job counts in `P.ufLost` and its owner
  hears once a minute at most (`ufDown`). **Collect crates under fire** (`ufCrates`, `P.ufc`, `braveCrates`; the Workforce
  panel or a rally flag's panel; the owner's addition the same day: "the murmur drop lots of nice goods but I can't ever
  get them in the fire zone"): Haulers (and Workers) take crate jobs with foes within `CRATE_SAFE` and don't turn back;
  a player's warbots holding a flag run `flagLoot` mid-fight too (every 30 ticks, up to half the squad, one crate each),
  and one carrying a crate doesn't stop to fight on the way home. Rendering: a hard-hat badge (`drawUfMark`) on a `b.uf`
  building (and, with everywhere on, on one under a gun). The rival, Commander and Warlord (`aiUnderFire` in ai.js,
  `AI_UF`): with 5 Workers or more, its Command Base or a fort/gun within 12 tiles of it below 60% armor with enemies
  within 8 tiles is put up for repair at once (Cement allowing) and, with its defence sites there whose goods are in,
  set to `b.uf` with `b.aiUf`, two at a time, Command Base first, never under an enemy gun (but the Command Base);
  cleared when the enemy has gone. Its flags don't use crates under fire (its own loot rules stand). `b.uf`, `b.aiUf`,
  `P.uf`, `P.ufc`, `P.ufLost` are saved, checked by `checkSave` and in `hashState` only when set (older saves load and
  play on the same). Test: `tools/under-fire-test.js`. Measured in Horde (Hard, from minute 14, three defence sites 7 to
  13 tiles toward the Maw, two seeds): without it 27 s to 2¼ min and one site destroyed or left half-built; with it 19 to
  43 s, no robot lost.
- **Workers based at a Depot** (the owner's ask, Dec 1 2026: on huge maps Workers trekked from the main base to every
  far job and back; on a Port too since Dec 4 2026, the owner's call: an island foothold's crew, `crewHome`; on a Rail
  Station since Dec 7 2026, the owner's ask: stations used as depots along a line, one Worker each). A Depot's, Port's
  or Rail Station's panel, **Workers based here**: **Keep N Workers here** with − / + (`ORDERS.keepWk`,
  `b.keepWk`, 0 to `crewMost(b)`: `DEPOT_CREW.most` = 12, a Rail Station `DEPOT_CREW.station` = 1, the stepper reading
  **Keep a Worker here (0 or 1)** there; the order clamps to it and `checkSave` rejects more; not the Maglev Terminal;
  the rival doesn't use it on stations; 0, the default, changes nothing). `crewDepots(p)` runs at the start of each
  `dispatch`: a Worker's base is `u.base` (the Depot's id; cleared when the Depot is lost, taken, unbuilt or set to 0,
  `baseOf`); a Depot short of N gets the nearest idle unbased Worker on its ground (it walks out: `goHome`, and
  `parkingFor` is its Depot), one over N lets the extras go (idle first, then the farthest out). A based Worker takes
  only jobs within `DEPOT_CREW.reach` = 16 tiles of its Depot (`baseLets`: dispatch's `take` for sites, repairs and
  staffing, carrying by hand, crates, `stepRoads` and `stepClear`); the one exception, in `take`: an **urgent** job (a
  repair, or a High-priority site or building) with every Worker on its ground based somewhere (`basedOnly`) goes to
  the nearest based one. Free based Workers wait in their Depot (the idle loop sends one waiting elsewhere back) and
  `findCharger` looks first at chargers within reach of the Depot (while the Worker is within twice the reach of it),
  then anywhere. Based Workers don't count in dispatch's `free` (the ones kept free for building at home). The panel
  (`refreshDepotCrew`) shows N, how many are based and what they're doing (working, free here, charging, walking out),
  and **No Fuel Station near: build one** (`depotCharger`); the Workforce panel's total counts the based ones and each
  one's line says so (`wfWhatBased`). Moving the Depot keeps its number and its Workers (`MOVE_KEEPS`, `finishMove`).
  Saved and hashed (`u.base`, `b.keepWk`, the rival's `b.aiCrew`); older saves load with none. The rival
  (`aiDepotCrew`, Commander and Warlord): each of its Depots `AI_DEPOT_CREW.far` = 22 tiles or more from its Command
  Base on the same ground with work within reach (a site or a staffed building) keeps 2, 3 while 3 or more sites wait
  there, at most a third of its Workers in all and none with fewer than 7; only Depots it set itself (`b.aiCrew`).
  `aiCrewDepotSite`: every 30 s, a Depot site by its busiest far Outpost (22+ tiles out, 2+ sites or staffed buildings
  within reach, no Depot there), beside a road if it can, at most 3 such far Depots, one site at a time, within its
  site limit and goods. Its based Workers are never scrapped (`aiScrap`), nor counted spare (`spareBots`), and the
  Depots' numbers count in `workersWanted`.
  Tests: `tools/depot-workers-test.js`; AI-vs-AI far-site waits: `tools/depot-workers-audit.js`.
- **Haulers based at a Depot or Rail Station** (the owner's ask, Dec 9 2026: a forward base planted by rail). Its
  panel, **Haulers based here**: **Keep N Haulers here** with − / + (`ORDERS.keepHl`, `b.keepHl`, 0 to
  `HAUL_BASE.most` = 4; `haulHome(b)`: a Depot or a Rail Station; the order clamps and `checkSave` rejects more; hashed
  when set). `crewDepots` keeps it like the Workers (`crewTo`): the nearest idle unbased Hauler on its ground whose roads
  reach it (`botLinked`) drives out, or one that can ride a Troop Car there (`haulerOut`, see Train cars); `u.base` is
  its id (`baseOf` checks the kind: a Worker's `keepWk`, a Hauler's `keepHl`). A based Hauler takes only runs whose
  pickup and drop are both within `HAUL_BASE.reach` = 12 tiles (`baseLets`/`baseReach`, in dispatch's `take` and
  `salvageRun`), waits in its building (`parkingFor`) and charges near it (`findCharger`); the panel warns **No Fuel
  Station near: build one** (`depotCharger(b, HAUL_BASE.reach)`). Test: `tools/rail-forward-test.js` 1.
  An idle Freight Truck takes a short run (and a factory's output to storage) when no idle Hauler is free for it:
  `haulerFree` in dispatch counts only Haulers whose base lets them take that run (Dec 10 2026, the owner's game: all
  six Haulers based out along the line, and the Smelters beside a Command Base full of Ore sat waiting while the idle
  trucks there left the run to them). Test: `tools/based-haulers-home-test.js`.
  **Too few to go round** (`haulShares(p)`, the owner's ask, Dec 10 2026, for sprawling maps): `HAUL_BASE.home` = 2
  Haulers stay unbased (or `HAUL_BASE.homeShare` = a quarter of all, if more; with fewer than 4, half), and the rest are
  dealt out one at a time, round and round, to the bases nearest the Command Base first (then by id), each up to its
  `keepHl`. `crewDepots` lets a base over its share release first (idle ones, then the farthest out), then fills the
  short ones. Not saved: worked out each dispatch from the Haulers and orders. The panel says **Only N for now**. The
  rival never bases Haulers. Test: `tools/haul-shares-test.js`. Haulers ride Airship lines on any run
  the line shortens (findPath): `tools/hauler-airship-test.js`.
  **Freight Trucks / Tankers based here** (Dec 9 2026, the owner's ask): the same order with a kind,
  `ORDERS.keepHl(id, n, 'truck' | 'tanker')`, sets `b.keepTk` / `b.keepTn` (0 to `HAUL_BASE.vans` = 2; `BASE_KEEP` maps
  a bot type to its field; `checkSave` rejects more; hashed when set, tag -75). `roadBase(u)`: Hauler, Freight Truck or
  Tanker (never a Road Train). A based truck takes runs within `HAUL_BASE.vanReach` = 20 tiles (they do the 12+ tile
  runs), waits in its base (`parkingFor` puts a based bot's home first, before the trucks' spreading out) and refuels
  near it; one whose roads don't reach rides out by Troop Car (`haulerOut`). Panel: `refreshDepotVans`. Test:
  `tools/rail-forward-test.js` 7.
  **The Command Base's home crew** (the owner's ask, Dec 18 2026: "command bases can also force hold some workers and
  haulers and trucks in reserve like a train depot"): `crewHome` and `haulHome` take in the `lander`, so its panel has
  Workers, Haulers, Freight Trucks and Tankers based here, the same orders, numbers and reach (16, 12, 20 tiles). In
  `haulShares` it is nearest the Command Base, so dealt its Haulers first. Old saves have none set. Test:
  `tools/home-crew-salvage-test.js` A.
- **Construction sites** are built only as far as the goods delivered so far (`siteFrac`); a free Worker comes once
  some are in (`dispatch` step 1, `roadToSites`). A builder that runs out **waits at the site** if a carrier is bringing
  goods it still needs and is due within `SITE_WAIT.eta` (35 s: `siteInbound`, the rest of a Hauler's, truck's, train's,
  ship's, crate-carrying Worker's or supply plane's route at its road speed), and builds on when they're in (task
  phase `wait`, `t.waitT`, `t.via`; the site reads *Waiting for goods (a Hauler on its way)*). It gives up after
  `SITE_WAIT.max` (45 s), when nothing it needs is due soon any more (the carrier lost or sent elsewhere), or with
  enemies within `SITE_WAIT.foes` (8) tiles or on the danger map; any order of yours takes it off too. Otherwise it goes
  to other jobs and a builder is sent when more arrive, as before. (Before, a builder always walked off and came back:
  in `worker-wait-test.js`, a Bunker 18 road tiles from home with one Hauler went up in 51 s instead of 60.)
- **Interrupted deliveries.** Dispatch considers alternate suppliers and checks the carrier's network against both
  endpoints. Trains and ships pick up on a platform or dock that reaches the delivery point. The dispatcher reserves
  stock once the pickup route is found, and the carrier checks the delivery route before loading. A blocked route
  releases the incoming reservation and lets the carrier take its existing load to reachable storage or wait for an
  opening. Freight Trains check for removed track and use a detour if one is available. Workers, Haulers, trucks and
  ships use reachable charging or fuel stops when deciding whether to wait for a top-up.
- **Every building needs a road to storage.** Your Command Base starts with a ring of road around it; join each building and construction
  site to that network (or to a Depot on it), or Haulers can't bring it materials or collect its goods. A red road badge
  marks buildings with no road (the Goal card's red line counts only those with no road planned to them either:
  `cutOffUnplanned`, `roadOnItsWay` in `js/ui.js`): tap one and press **Lay road** to plan the shortest route (shown dashed; of the
  routes as short, the one with fewest bends: `roadSearch` pays `ROAD_TURN` 0.05 a turn, as the rival's roads do), or plan your
  own. Placement keeps a side of every building open for a road.
- **Planning roads:** in Paths, dragging and tapping only sketch a road (and tapping a road marks it to take up; a
  drag that starts on planned road or track of yours and goes on along it calls the plan off tile by tile instead,
  `planErasable` / `eraseTile`: sketched tiles drop out, waiting ones are marked to call off at Build, cost back; one
  that leaves it for open ground draws on from there, and built road is never touched by a drag);
  the banner, at the top of the screen, shows the cost, with **Undo**, **Clear** and **Build**. On an upright phone the
  banner (and every mode's banner) is docked across the bottom in place of the tools: the line is up to three lines,
  the tools are behind one button, **Tool: Roads ▾** (the tool in use; it drops the word Tool where Route to leaves
  it too narrow, `toolFit`), that opens all of them at once as a grid over the map, the one in use lit, and shuts when
  one is picked (`toolPicker`; a touch elsewhere shuts it too, and one on the map does nothing more), with Route to,
  Traffic and Done beside it and Undo, Clear, Build and Done in the row below; a mission goal that lights a Paths
  tool lights the Tool button while that tool isn't the one in use (`coachTarget`). On a phone on its side the tools
  are one row to swipe along (an end with more tools beyond it fades out, `segEdges`). **How it works** is a tab on
  the banner's edge that opens as a card over the map. Sketching up to the edge
  of the map scrolls it on under the finger (`paintScroll`), and a tap just above the docked banner glides the map up
  so the banner's new row doesn't cover it (`planInView`). Nothing is spent until
  Build. Building closes Paths, straight back to the map; leaving Paths any other way drops an unbuilt sketch.
  Arrows and Junctions still act at once. **Ramps** are planned in Paths too (tap the foot or top of a one-level
  cliff, or just drag a road or track up it: `dragCliff`) and count as road once built.
- **Roads through Outposts:** an Outpost can stand on a road, and its tile joins the road network. Like a Gate it only
  lets its owner's bots through (`passTile`); an armed enemy warbot breaks in (`breachable`), which captures it.
  So connectivity is worked out per player (`roadNet(who)`, `roadLikeFor`): an Outpost, Keep, Gate or Ropeway station
  joins roads only for its owner, and a building anyone can't pass blocks the road under it, exactly as `findPath` has
  it; `buildingNets`, `botNets`/`botGroups`, `pileNets`, `onHomeNet`, `roadRouteTo` and `roadReach` all use the
  owner's view, so nothing counts as linked that a hauler can't drive. An overpass is two straight roads in all of
  them (`tileNets`, `laneComp`: see Junctions below), as in `findPath`. Each player's networks are numbered from
  `(who + 1) * RN_SPAN`, so ferry-line groups (`netGroups`) never mix players up; `roadNet()` (everyone's at once) is
  for drawing roads and junctions. A capture (or a colony knocked out) bumps `S.roadVer`.
  Bots follow roads round corners (no diagonal shortcuts on or off a road).
- **Your robots:** tap the robot counter in the top bar for every robot by type and what they're doing, and the
  spare Workers (`workersWanted`, `spareBots`) with **Recycle spare Workers**.
- **Recycling** (`js/sim.js`, the recycling section; `RECYCLE_SHARE` and `RECYCLE_KEEP` in `js/defs.js`): a robot's
  panel has **Recycle this unit** (**Delete**), a selection of warbots **Recycle these N units** on the selection bar
  (a second tap to confirm; Undo), and Your robots **Recycle spare Workers** (orders `recycle`, `unrecycle`,
  `recycleSpare`). The robot drops what it was doing (a load goes down in crates), heads for the nearest finished Bot
  Foundry it can reach (road vehicles need a connected road route: `recycleFoundry`) with task `recycle`, and there stands
  at the Foundry while it is taken apart: `RECYCLE_TIME` (2 s) for each round of parts (`recycleTime`; `task.t` counts
  them, `recyclingNow`; a Worker or Warbot 2 s, a Crawler 12 s), sparks flying and the robot fading as it goes, the
  Foundry carrying on with its own work and taking apart any number at once. It can be shot meanwhile, and a damaged
  robot gives back as much as a sound one. Then `recycleBot`: `RECYCLE_SHARE` (half) of its parts, 1 Alloy and 1 Chip a round, rounded down, Alloy
  first (`recycleYield`: a Worker or Warbot 1 Alloy, a Freight Truck, Tanker or Torch 1 Alloy and 1 Chip, a Crawler 3
  and 3, its goods left in crates), goes into that Foundry's stock, and its place under the robot limit is free; a
  ring, sparks, the goods floating up and a clank. Its status reads *Going to be recycled*, then *Being taken apart at
  the Bot Foundry (n s)*; **Keep this unit**
  (`stopRecycle`) or any other order calls it off; its Foundry wrecked, captured or dismantled on the way, it stops
  where it is (`releaseBotsFrom`). A Worker or Hauler that takes cover from enemy warbots on the way (`takeCover`) sets
  off again once they've gone (`u.recycleTo`), and isn't given other work meanwhile. Robots on their way don't count in
  `dispatch` (free workers, Haulers, Tankers) and `callWorker` passes them over. Planes, ships, Freight Trains, Maglev Pods and the Murmur can't be recycled
  (`recyclable`). The refund can be used at the Foundry or carried to the rest of the colony. Spare Workers: past
  one for each building that takes a Worker (sites too) and
  `MIN_FREE_WORKERS` + `RECYCLE_KEEP` (4) free for building; picked idle first, never one running a building.
- **Bot Foundry build order:** its panel lists every bot type with ▲ ▼ arrows to move it up or down (`b.order`,
  `foundryList`, `moveFoundryOrder`), and a choice of **Take turns** (one of each ordered type in turn, in the list's
  order) or **Top of the list first** (`b.omode = 'first'`: every bot of the top ordered type before the next). The
  type being built is highlighted. The AI keeps the default order, taking turns.
- **Terraforming, stage 1** (Nov 2026; `TERRA` in `js/defs.js`, the rules and the work in `js/sim.js`: `tfWhere`,
  `tfJob`, `tfPlace`, `graderDispatch`, `tfApproach`, `completeEarthwork`; the tab, the plan mode and the drawing in
  `js/terraform.js`). **Build → Terraform** (key 6, `BUILD_KEYS.terra`): **Raise** (R) and **Lower** (L) a tile a
  level, **Flatten** (F: a dragged rectangle to the level of its first tile), **Fill shallows** (H: water beside land
  becomes land, level with the ground it's built out from: new ground planned beside it, else the shore its owner's
  robots stand on) and **Dig channel** (C: land at the waterline beside water becomes water). The plan mode
  (`R.mode 'terra'`, `UI.tf`) previews each tile with the order's own rules (`tfJob`, given the tiles planned before it,
  so a bridge or canal drags out tile by tile), totals the Stone and the Grader time, and sends one order
  (`ORDERS.terraform(tool, tiles, target)`, at most `TERRA.most` = 48 tiles). Each tile becomes an **Earthworks** site
  (`BDEFS.earthwork`, `b.tf = { k: 'up'|'down'|'fill'|'dig', to, n }`, its own `b.cost` and `b.buildTime`), outside the
  site limit. Only **Graders** (`BOTS.grader`: a Foundry robot, 3 rounds of parts, 0.6 of a Worker's speed, `offSlow` 0.6 off road
  where a Worker keeps `OFFROAD_SLOW` 0.4, working at `rate` 1.1) build them:
  `siteReady` says no to Workers, so no Worker step, the Workforce rows or Call a builder touch them; `graderDispatch`
  (from `dispatch`) sends each free Grader to the nearest one it can stand beside (`tfReady`, `tfApproach`), and
  `doBuild` works it (`graderWork`: it faces the tile and throws dust). On the map (looks only, `js/terraform.js`):
  each site in the road plans' language (`tfPlanTile`: a dashed amber outline, faint red for a rival's, the job's
  glyph, a sparser orange dash and a Stone pip while `tfReady` says no, a grey bar and a rising tint as `b.progress`
  grows), the ground being worked drawn with the ground before the time-of-day grading (`tfGround`), and the Grader's
  rendered frames by `graderPose` (idle, driving, cutting, pushing, filling, finishing; ART_GUIDE Batch 35). While
  planning, `tfDrawPointer` marks the tile under the mouse (or a finger down, not yet dragging: `tfPointer`) with the job
  the tool would plan there (`tfJob`, every tool, the earthworks too), crossed in red where refused. Numbers: a level of earth is `TERRA.time` (24) s;
  raising costs `TERRA.stone` (4) Stone a level, lowering yields `TERRA.dug` (2) a level (about 5 Stone a minute a Grader,
  so it's no better a Quarry); Fill costs `TERRA.fill` (8) Stone, 40 s; Dig yields `TERRA.dig` (3) Stone, 36 s. Stone
  supply (the owner's split): a Raise site's comes by Hauler where a road reaches it, and from storage as the goods come
  in where `dispatch` finds it unlinked (`fromStore`, as a Wall); a Fill site's always comes from storage. Fill reaches
  only `TERRA.reach` (6) tiles from the shore as the map was made (`tfInReach`: an originally dry tile within 6, 8-way;
  `tfDry0` reads `S.tfTiles`, which records what each changed tile was before the Graders first changed it, 1 dry or
  2 water, so new land never moves the shore and a save keeps it; a tidal flat counts as shore). Graders run on
  batteries and charge at a Fuel Station, draining `BATTERY.graderMove` (0.25/s) driving and `graderWork` (0.55/s) at work
  (a Worker: 0.52 and 1.2). `graderDispatch` sends one only where its charge does the drive (`u.path`), the work and the
  way back to the nearest Fuel Station (`graderNeed`, `graderBack`, a path; the way back goes in `task.back`, so
  `headBack` sends it to charge in time instead of crawling home flat): a Grader below `BATTERY.low` still takes the
  jobs within 6 tiles first, and a job out of reach even on a full charge is skipped for a minute (`b.walkFar`, shown on
  its panel) instead of the old endless set-off-and-turn-back. It also builds **Ramp** sites (Paths → Ramps) with
  their goods in within `GRADER_RAMP` (24) tiles, before the Workers are dispatched (not a rival's). Audit (tools/grader-test.js,
  a Fuel Station 15 tiles from a line of 8 raised, a 2-tile channel and a Ramp broken): 29.9 min, 82% driving, before;
  about 12 min, 55% driving, after; with a 5x5 flatten too it never finished before, 20 min after. Yields are crates of Stone (`addLoot`, its owner's priority) where the
  Grader stood. Refused: a rival's land, buildings (sites too), roads and planned roads, Ramps, track, pipes, resources,
  Trade Posts, Uplinks, landmarks, the dam, Passenger Town's ruins, the Walking Factory's yard, runways, rock, chasms,
  lava, tidal flats, the fault, fallen Lift cable, near a Murmur nest, and anywhere no robot of its owner's could get
  beside; and no cliff steeper than a level (or than it already was). Done (`completeEarthwork`): the terrain and
  `S.elev` change, a Ramp left leading nowhere is cleared, the tile and the two rings round it are repainted, and
  `terrainChanged` redoes the zones, territory, the sea (`seaNet`, `shoreDist`), road and plan versions and the minimap;
  robots on the tile step off (ships to water: `moveOff`), routes over it are dropped. The tiles changed are kept in
  `S.tfTiles` (1 or 2, see above) and hashed (`hashState`: their terrain, level and ramp; with each site's job), so a game with none hashes
  as before. Rivals don't terraform yet (but they break and mend Ramps: below). Later stages (IDEAS.md): blasting cliffs, landslides, flooding. The mission
  **Cut and Fill** (Sea and Sky) teaches it: a Grader, then Flatten, Fill shallows, Dig channel and Break Ramp, and last
  a Grader sent by hand (`P.stats.grHand`). Stage 2 adds the Grader's Spread soil (O) and Reclaim (E): see the next entry.
  - **Graders by hand** (`GRADER_HAND` in `js/sim.js`; the owner's ask, Dec 10 2026, for micro-managing): Graders are
    `selectable` (a click; `Shift+J`/`nextGrader` in `js/ui.js` goes to each in turn, centring on the building one rests
    in, selects it and opens its panel; **Your robots** lists each with where it rests and a Show button). A box round the
    army leaves them out, as it does Workers. Right-click (`onMapCommand` sends the Graders in the selection
    `ORDERS.grader`, the rest the usual `command`): open ground, `orderGrader` sets `u.gPost` {i, j} and task `'gpark'`
    (`doGraderPark`): it drives there and waits (`graderToPost` from the idle branch of `updateWorker` brings it back
    after charging or taking cover), and `graderDispatch` skips it. One of your unbuilt Earthworks or Ramp sites
    (`graderSite`): the nearest selected Grader gets `u.gJob` and `graderHandJob` (each dispatch) assigns it, cancelling
    an automatic Grader (or Worker) already on it, but never one sent there by hand; it sets off only when
    `bat - BATTERY.critical` covers the drive and `graderBack` (else it charges first; a site out of reach even on a full
    charge is given up with a message), carries `task.back` so `headBack` sends it to charge mid-job, and with the site
    built or gone `gJob` is dropped: back on the automatic pick. `{ auto: 1 }` (**Back to automatic** on its panel) drops
    both. `gPost`, `gJob` and the `'gpark'` task's tile are hashed (`hashState`, marker -71) and checked by `checkSave`.
    Tests: tools/grader-hand-test.js (orders, waiting, a job worked, release, take-over, charging first, save/load,
    the fingerprint, two devices over the lockstep).
  - **Break Ramp** (Dec 2026; tool `unramp`, key **Y**: `rampBreakJob`, `rampBreak`, `rampBreakAt` in `js/sim.js`;
    `aiRamps`, `aiRampMend`, `aiRampBreak` in `js/ai.js`). A Grader digs a Ramp out (a map's or one built in Paths;
    the player's own anywhere, a foe's in its land too) in `TERRA.time` (24) s for `TERRA.dug` (2) Stone, nothing paid:
    `S.ramp[t] = 0`, the tile into `S.tfTiles` (so the hash and the save cover it), the road on it (a built Ramp is road,
    `wreckRoad`) and a foe's track on it (`wreckRail`) torn up, then `terrainChanged` (zones, territory, seas, `roadVer`,
    `planVer`) and `railVer`; robots on it step off, routes over it are dropped. The job is an Earthworks site with
    `b.tf.k 'unramp'` kept **off the building layer** (`S.bAt` stays 0, and `deserializeGame` leaves it so; found by
    `rampBreakAt`, and by a tap: `buildingAtTap`): a plan must not close the Ramp before it's dug out (no remote
    removal), nor be lost to the foe's land it stands in (`computeTerritory` skips it). On a foe's Ramp the site is set to
    Work under fire (`b.uf`). Refused: no Ramp, one planned already, an ally's, your own track or planned track over it
    (take it up first), a building on it, a Trade Post's ground, neutral sites, and where no robot of yours can get
    beside it. Drawn as a slope snapped in two (`tfPlanTile`, `TF_COL.unramp`), the work as Lower's cut. Rivals:
    `P.rampLost` ({ t, after, until }, hashed) lists Ramps dug out that a rival builds again (its own, one in its land or
    within `RAMP_MEND.near` of its buildings, one it broke itself after `RAMP_MEND.after` s), on the tile or the one up
    or down the step, when no enemy gun covers it and no armed enemy is within `RAMP_MEND.foe`, for `RAMP_MEND.give` s;
    Commander and Warlord (`AI_UNRAMP`) break the Ramp `cross`+ of `army`+ enemy warbots near its base are routed over
    (their `u.path`), within `home` tiles of its base, not in a foe's land, no enemy within `clear`, with its Grader
    (only one it already has: it orders none for this, the owner's call of Dec 6 2026), the site under fire and an escort of up to
    `escort` (`sendToRally`); one at a time (`P.unramp`, hashed), called off after `give` s unbegun. Tests:
    `node tools/break-ramp-test.js`.
- **Terraforming, stage 2: soil, plants and water** (Nov 2026; `SOIL`, `GROVE`, `IRR`, `SHIFT` in `js/defs.js`; the rules
  in the stage 2 block of `js/sim.js`: `updateComposter`, `soilAdd`, the Nursery's Agribot in `doStaff` (`groveNode`,
  `grovePlant`), `t2Groves`, `groveSlow`, `groveBurn`, `t2Water`, `t2Shift`, `t2Earthwork`; the cards, panels, rings and
  drawing in `js/terraform2.js`). The player's alone: no rival builds these or plans the Grader's stage 2 jobs, and a
  game without any of it has none of the layers and hashes as before (seeded AI-vs-AI games keep their hashes). Per-tile
  layers, made the first time they're needed (`t2Layer`), saved as sparse layers (`SPARSE_LAYERS`) and hashed when
  present (`T2_LAYERS`): `S.soil` (0..`SOIL.max` 200), `S.grove` (growth 1..`GROVE.mature`), `S.grvF` (a mature grove's
  Fiber coming), `S.grvO` (who planted it, owner + 1), `S.wet` (1 wet, 2 under a sprinkler), `S.tform` (toward the next
  biome step) and `S.shift` (steps taken); `S.burnt` is hashed too once any of them exists. On the **Terraform tab**
  (`BUILD_KEYS.terra`, `t2Cards`) beside the Grader's tools; `BDEFS[].t2`, banned on Argos, in the Hollow and under the
  caves' roof (`worldBan`), and the Water Pump on lava (the Cinderlands).
  - **Composter** (`BDEFS.composter`, concept A "Drum", accent `#d6a04a`; 2 Cement, 2 Fiber; key M): Haulers fill its
    hopper (`SOIL.hopper` 4) with `SOIL.batch` (1 Fiber, 1 Stone); it burns a batch every `SOIL.every` (15) s, and each
    open tile within `SOIL.reach` (4) of it (`soilOpen`: ground, nothing built or laid, not a rival's) gains `SOIL.gain`
    (10): barren below `SOIL.improving` (64), improving below `SOIL.rich` (160), rich from there; under two minutes to
    improving, about four to rich. Rich soil becomes farmland (`S.fert`, not on scorched ground). `soilLv`: crops grow
    `SOIL.crop` [1, 1.25, 1.5] as fast (`cropRate`, in `growStalks`) and give `SOIL.yield` [1, 1, 2] Fuel (the farm's
    harvest), drawn 12% bigger a level (`drawResource`); a Grove Planter's stalk groves hold `SOIL.stalk` [3, 4, 5] Fiber.
    Its panel counts the rich, improving and barren tiles in reach; placing it shows the ring and each tile's level.
  - **Tree Nursery** (`BDEFS.nursery`, concept C "Pivot"; 3 Fiber, 2 Cement; key N; crew: an Agribot): its Agribot gathers
    ripe groves first, then plants (`groveNode`) open ground within `GROVE.reach` (4), up to `GROVE.most` (18), never on
    a lane (`groveLane`: every third row and column from the Nursery), farmland, scorched ground, roads, plans, pipes,
    track, resources or a rival's land, `GROVE.plantTime` (4) s a grove. Every `GROVE.step` (2) s each grove grows a
    step (`t2Groves`; half as fast again (`GROVE.forest` 1.5) on ground shifted to Greenreach): saplings below `GROVE.young`
    (40 steps, 80 s), young below `GROVE.mature` (120, 4 minutes), then mature; a mature grove bears a Fiber every
    `GROVE.fiberEvery` (45 steps, 90 s: `S.grvF`), which the Agribot gathers (`GROVE.gatherTime` 3 s) into the Nursery's
    stock (`out.fiber` 6) for Haulers. A foe's ground robot in a grove moves at `GROVE.slow` [0.85, 0.7, 0.55] of its
    speed by stage (`groveSlow`, in `speedMul`; the owner's and allies' at full speed; leaves swirl round it:
    `t2SlowTell`). A rival's robots (`P.ai`; not the player's nor its allies') plan their routes round a foe's groves:
    `routeOpts` sets `opts.grove` (only while `S.grove` exists) and `findPath` adds `GROVE.path` [0, 1, 2] a step by the
    grove's stage (`groveCost` in `js/path.js`: saplings nothing, young 1, mature 2), so they go round where the way round
    is short and through where there is none; with no groves on the map nothing changes (seeded AI-vs-AI games hash as
    before). Building, a road, track or pipe on a grove clears it (`clearDecor`), and a Grader's earthworks there too.
    Napalm and a foe's Torch flame burn it (`groveBurn`): gone, the tile scorched (`S.burnt`). Napalm and Scorch the
    earth burn rich soil as any farmland (`scorchSoil`); Reclaim brings it back: the scorch cleared, rich soil under it
    (`S.soil` kept) is farmland again (`t2Earthwork`).
  - **Water Pump** (`BDEFS.wpump`, concept B "Screw Lift"; art key `wpump`, as the Oil Pump has `pump`; 3 Cement, 1 Alloy;
    key P): only right beside water (`canPlace`), never lava. Every `IRR.every` (4) s (`t2Water`) each working pump
    sends its water along its owner's pipe joined to it (`S.pipe`, the same network as Crude and Fuel: `pipeEnd` joins it)
    and along canals a Grader dug (water tiles in `S.tfTiles`), up to `IRR.reach` (60) tiles: the ground within
    `IRR.fringe` (1) of them is wet, within `IRR.spray` (2) of the pump or of a pipe's open end (`pipeSprinkler`: a
    sprinkler, drawn with its spray) wetter. `S.wet` is made again each time (cut the pipe and it dries). Bio Farms plant
    on wet ground (`cropSoil`, in `findCropSpot` and `fertileIn`), and crops there grow `IRR.crop` (1.2) as fast.
    An Atmosphere Engine's rain counts as wet too (`rainWetAt`, in `wetAt`, `cropRate` and `t2Score`): the circle
    (`atmosReach`) of a standing Engine at Rain or later with power (`b.working`), worked out once a tick from the
    Engines (`rainHolds`), nothing stored or hashed.
  - **The Grader's jobs:** Spread soil (`tfJob` tool 'soil', job `k: 'soil'`; key O): `SOIL.spread` (2 Fiber, 1 Stone),
    `SOIL.spreadTime` (16) s, `SOIL.spreadGain` (64) soil; Reclaim (tool 'reclaim', `k: 'clear'`; key E): clears a crater,
    ash, scorched soil or a grove (`t2Scarred`), `SOIL.reclaimTime` (20) s, a mature grove's Fiber out as a crate
    (`t2Earthwork`: neither changes the ground's level, so no `terrainChanged`). An irrigation ditch is Dig channel.
  - **The biome shift** (`t2Shift`, every `SHIFT.every` 10 s): each ground tile scores a point for improving soil, one
    for rich, one if wet and one with `SHIFT.cover` (2) young or mature groves on and round it (`t2Score`); with
    `SHIFT.need` (2) or more its `S.tform` rises by the score, and at `SHIFT.full` (240) it takes a step along
    `SHIFT.chain` from its own biome (`t2BaseBiome`: the map's, or the second biome's where they blend): the Rust,
    Cinderlands, the Bloom and Steamwells to the Long Grass, then Greenreach; the Long Grass to Greenreach; the Polar Caps
    to the Long Grass, then Greenreach (forests, Emberwood, swamps and the Shoals don't shift). About 10 minutes a step with all four points, 20 with two. Drawn with the two-biome blend's look
    (`t2PaintTile`: the next biome's ground texture blended in through noise, by `tform` and `shift`), its scenery taking
    root (a decor plant drawn with the new biome's art: `t2ArtBiome` in `drawPlant`); Long Grass ground counts as improving
    soil (`soilLv`), ground shifted to Greenreach grows groves half as fast again (`t2TileBiome`, whatever step of its chain).
  - Drawn (looks only, `js/terraform2.js`): humus darkening the ground and wet ground greening (with a damp edge) baked
    with the map; the groves (`grove-<stage>-<variant>`, rendered 1-tile pieces) and sprinklers drawn with the ground and
    graded with it (`t2Ground`); the minimap's groves, irrigated and shifted land (`t2MiniColor`); the Nursery's loop at
    4 frames a second (`WORK_FPS`). Missions: **Topsoil** (Sea and Sky, after Cut and Fill). Tests:
    `node tools/terraform2-test.js`.
- **Terraforming, stage 3: resources from the ground** (Nov 2026; `SEAM`, `SEED`, `THERMAL` in `js/defs.js`; the rules in
  the stage 3 block of `js/sim.js`: `t3SeamsMake`, `seamSurvey`, `seamOf`, `updateSeamDrill`, `updateSeedMast`,
  `bedsOf`, `bedSpotOk`, `thermalHotTile`, `thermalHeat`; the cards, panels, rings and drawing in `js/terraform3.js`).
  The player's alone, like stage 2: no rival builds these (rivals only cope with them existing), and a game without any
  has no seams, no bed layers and nothing new hashed (seeded AI-vs-AI games keep their hashes). On the Terraform tab
  after stage 2's (`BDEFS[].t3`, `t3Cards`, `BUILD_KEYS.terra` I, G, T). Power (`BDEFS[].t3pow`): the Seam Drill and the
  Seed Mast ask for it (`b.t3want`), a Generator (burning its Fuel) or a Thermal Plant in its reach counts them as busy
  (`updateGenerator`) and boosts them, and they work while boosted (`t3Powered`: `b.boostUntil`, not cut by the Murmur).
  - **Seam Drill** (`BDEFS.seamdrill`, concept A "Derrick", accent orchid `#d94dff`; 6 Cement, 4 Alloy, 2 Chips; key I).
    Hidden seams (`S.seams`) don't exist until a drill first surveys: then `t3SeamsMake` makes them once from the map's
    seed (`hash2`, no use of the game's random numbers): in each `SEAM.cell` (12) square, with chance `SEAM.chance`
    (0.6), a seam of `SEAM.size` (3 to 6) ground tiles round a point, Crystal `SEAM.crystalShare` (0.4) of them (never
    on Argos), holding `SEAM.ore` (60) or `SEAM.crystal` (30), up to a fifth more. Each is `{ id, x, y, g, t, n, m, f }`
    (`f`: a bit per colony that found it), saved as is, checked by `checkSave` (ids in order, on the map, Ore or Crystal,
    tiles, amounts, bits) and hashed (`id`, `n`, `f`). A drill surveys `SEAM.survey[0]` (4) tiles the moment it stands
    (`b.svR`), a tile further every `SEAM.surveyEvery` (30) s of power out to `SEAM.survey[1]` (8) (`seamSurvey`: a ring
    effect, the seams in reach found for its colony, a message), and works the nearest found unspent seam in its survey
    (`seamOf`, `b.seam`) at `SEAM.rate` (2 Ore or 1 Crystal a minute), into its stock (`SEAM.cap` 12 of each) for
    Haulers. A seam at 0 is worked out for good (it never refills: the owner, Nov 27 2026): grey, its mark crossed out, its owner told; the drill moves on. Slower than a
    Mine or Tap on a deposit (the economy audit measured 3.7 Ore and 2.2 Crystal a minute), and a Generator alone
    spends 1.5 Fuel a minute on it. Drawn (yours only: `seamFound(s, ME)`): cracks, orange or violet, inside a dashed
    outline, baked with the map (`t3PaintTile`) and glowing at night (`t3Glow`); the survey mark, the goods' icon and
    five pips (`seamPips`), and a drill's dashed line to its seam, over the ground after the night's grade (`t3Marks`).
    Murmur: none of its own. Its loop: the top drive's stroke over `seamdrill-base`.
  - **Seed Mast** (`BDEFS.seedmast`, concept B "Charge Mast", accent rose `#f78fc0`; 5 Cement, 3 Alloy, 4 Crystal; key
    G). Grows a Crystal Seedbed within `SEED.reach` (2): with power it prepares a bed every `SEED.prepEvery` (10) s up
    to `SEED.most` (6) (`bedNext`, `bedSpotOk`: open ground, not farmland, groves, roads, plans, pipes, track, a rival's
    or a Trade Post's), seeds a prepared bed with `SEED.seed` (1) Crystal from its hopper (`SEED.hopper` 3, by
    Hauler: `inp`), and grows its seeded beds a step every `SEED.step` (5) s: seeded, sprouting from `SEED.sprout`
    (24 steps, 2 minutes), ripe after `SEED.ripe` (84, 7 minutes), when the tile holds `SEED.yield` (3) Crystal as an
    ordinary Crystal cluster (`S.res`), which a Crystal Tap in reach gathers; gathered, the bed is prepared again and
    seeded. Anyone's Tap in reach gathers it, a rival's too (the owner, Nov 27 2026: grown Crystal is Crystal on the
    ground; players defend their beds). Six beds net about 1.6 Crystal a minute, below one Tap on a deposit, so the late Chip and Crystal balance
    stays the deposits' (IDEAS, the economy audit). Without power its beds starve (`S.sbS`, grey) and stop. Layers
    (`T3_LAYERS`, sparse in saves, hashed when present): `S.sbed` (1 prepared, 2.. growing, `SEED.ripe` + 1 ripe),
    `S.sbO` (owner + 1), `S.sbS` (starved). A bed built, paved or grown over, or hit by Ring Crystal while growing, is
    gone (`bedStands`); groves, stalks and humus keep off beds. Masts keep `SEED.apart` (5) tiles apart (`canPlace`);
    none on Argos (`worldBan`). Murmur (`murmurPower`): a growing field adds `SEED.murmur` (1) charge, as a Refinery;
    `chargeWorth` 3, as a power plant. Drawn: the bed tile for its look (`seedbed-<look>-<v>`, prepared, seeded,
    sprouting, ripe, starved; 3 variants) baked with the map in place of the cluster's sprite, its pins and tips lit at
    night (`seedbed-<look>-glow` in the glow map); the Mast's rings light in turn (`WORK_FPS` 4).
  - **Thermal Plant** (`BDEFS.thermal`, concept A "Cooling Tower", accent pale sulfur `#c9ef8f`; 6 Cement, 3 Alloy, 1
    Chip; key T): a Generator (`burner`, `heat: true`) that burns no Fuel, within `THERMAL.radius` (3, a Generator's 4),
    placed only where a hot tile touches its tile (`thermalHeat`; `thermalHotTile`: lava, `S.lava`, or water in the
    Cinderlands or the Steamwells (`t2BaseBiome`), or a Steamwells steam vent, decor 4 or 6); gone cold (the lava
    filled), it says so and stops. It powers factories (the third faster), Seam Drills, Seed Masts, Maglev Terminals and
    Mass Drivers (`thermalNear` in `magPowered`; a shot on it costs no Fuel, `mdShotPower`), but **never the
    megastructures** (the owner, Nov 27 2026: a Fuel-free Deep Core on volcanic maps would be too strong): they read only
    a Generator's Fuel (`megaGens`, `atmosGens`, `deepPower`), and `updateGenerator` leaves them out of a Thermal
    Plant's reach (`!G.heat`). Rivals don't build it. Its reach and cost stay as they are until play-testing. The Murmur count it as a
    Generator (`murmurPower`, `chargeWorth`, `murmurCutPower`). Its plume is the shipped steam (`BUILDING_EMITTERS.thermal`).
  - Art (ART_GUIDE Batch 37): `renderer/b/seamdrill.js`, `seedmast.js`, `thermal.js`, `seedbed.js` (shared `t3kit.js`),
    `renderer/tools/render_t3.sh` then `install_t3.py`. Mission: **Deep Ground** (Sea and Sky, after Topsoil; the
    Cinderlands' lava lakes). Tests: `node tools/terraform3-test.js`.
- **Terraforming, stage 4: military earthworks** (Nov 2026; `EW`, `SLUICE`, `CAVE`, `SAP` in `js/defs.js`; the rules in
  the stage 4 block of `js/sim.js`: `t4Job`, `t4Earthwork`, `ewAt`, `ewCover`, `ewHit`, `ewBlast`, `ewBreachHit`,
  `t4Slow`, `t4Blocks`, `t4CaveIn`, `sluiceWhy`, `sluiceFloodPlan`, `sluiceOrder`, `sluiceTick`, `sluiceReach`,
  `sapPlan`, `updateSapHead`, `sapTremor`, `sapBreakOut`, `sapLink`, `sapRide`; the cards, panels, the sap planner and the
  drawing in `js/terraform4.js`). The player's alone: no rival builds or plans any of it, and a game without it has no
  layers, nothing new saved or hashed and none of it run (seeded AI-vs-AI games keep their hashes). Layers (`T4_LAYERS`,
  sparse in saves, hashed when present): `S.ewK` (1 Earth Bank, 2 Fire Trench, 3 Dragon's Teeth), `S.ewO` (owner + 1),
  `S.ewH` (strength, 0 breached), `S.fld` (a flood's stage, 1..5), `S.caveIn` (a caved-in groove).
  - **Earthworks** (Grader jobs: `TF_TOOLS` `bank`, `trench`, `teeth`; keys K, X, Z; dragged like Walls, `tfPlace`;
    each an Earthworks site, `b.tf.k` the kind, Workers never take them). Costs and times `EW.kinds` (bank 3 Stone 18 s,
    trench 1 Stone 16 s, teeth 1 Cement 1 Alloy 14 s); strength 60, 40, 90. Done (`t4Earthwork`), the tile keeps it in
    the layers and stands for everyone (an earthwork is terrain): `EW.heavy` (trucks, Tankers, Road Trains, Crawlers,
    Troop Carriers, Bulwarks, Graders, Brutes) can't cross a bank or teeth (`findPath` with `opts.ew` from `routeOpts`: 1
    light, 2 heavy, 3 a heavy army robot that may plan through a foe's at `BREACH_COST` plus its strength; no diagonal
    slip between two; `blockedStep` / `t4Blocks` for routes planned before it stood), everyone else is slowed
    (`EW.slow` bank 0.4, trench 0.6, teeth 0.85, `t4Slow` in `speedMul`) and routes count `EW.path` more a step. Cover
    (`ewCover` in `damageBot`): in your side's trench `EW.cover.trench` (0.5) of any fire; within `EW.coverR` (1.6) of
    your side's bank lying toward a shooter more than a tile and a half away, `EW.cover.bank` (0.6). Damage: blasts
    (`ewBlast` from `scarBlast`, `EW.blast` 14 per tile of blast reach, falling off), a foe's heavy army robot shooting
    one in its way (`ewBreachHit`, `EW.breach` 2 a shot); below `EW.worn` (60%) worn, at 0 breached (kept, a gap,
    `ewAt` 0; its owner told). Repair: the same tool over a worn or breached one plans `ewfix` (`EW.fix` half the cost,
    `EW.fixTime` 10 s). Your own bank and teeth stop your own heavy robots too (decided by the owner, Nov 27 2026: leave
    a gap, or a Wall and Gate). **Attack an earthwork** (`ORDERS.command` with `ew`, `orderEwShoot`, `ewShoot`,
    `ewSpot`): with warbots selected, a right-click (or tap) on a foe's (or no one's) tile (`ewOrderAt` in
    `js/terraform4.js`; your own or an ally's with Ctrl, Alt or Cmd held, or under a finger after **Breach** on the selection
    bar: `#sel-breach`, `t4BreachOffered`, `UI.breachArm`, `t4BreachTap` sets `INPUT.force` for that order, the own and
    allied earthworks in view outlined in coral in `t4Marks`) gives them the task
    `{ type: 'ewshoot', tile, go, acc }`: they go to the nearest tile they can stand on within `armyBldReach` (`ewSpot`)
    and shoot it, a heavy robot at `EW.breach` (2) a shot, a light warbot at `EW.light` (0.25) of that, the fractions
    added up on the task and taken off a whole point at a time (`ewHit`). Breached, the order ends (`ewShootDone`): a
    group's unit goes back to its flag (`agJoin`), the rest stand free. Foes that come are fought first. In saves and
    `checkSave`; a coral reticle on the tile with the strength left as a ring (`t4Marks`). Rivals never give it. Nothing is built or paved on one (`canPlace`, `canRoad`, `tfWhere`); groves, beds and humus keep
    off. Drawn baked with the ground (`t4PaintTile`, `ewDraw`): the rendered pieces `ew-<kind>-<piece>-<look>` (arms
    n/e/s/w for every team, the post with the team's stake, lamp or cat's-eye for both, layered as the Walls are), at
    three looks (`ewLook`), their night lights in the glow map (`t4Glow`, `ew-<kind>-glow-<look>`); drawn in code the
    same way while the art loads. A re-bake only when a tile crosses a look (`markDirty` of that tile).
  - **Cave in** (`TF_TOOLS` `cave`, key V, `CAVE.time` 14 s, no goods): on a Murmur tunnel tile, or beside a tunnel
    exit or a foe's Sap Exit (`t4CaveTarget`). Done (`t4CaveIn`): the tunnel caves in `CAVE.len` (3) tiles each way
    (`S.tun` cleared, `S.caveIn` set: `tunnelable` refuses it, so the Murmur never dig through again), and the exits of
    that nest no longer joined to it (`t4TunReach`) collapse (`collapseExit`); an exit beside the tile collapses.
  - **Sluice** (`BDEFS.sluice`, Sluice Dam concept A "Radial Gates", accent spillway mint `#b8ffe8`; 6 Cement, 2 Alloy;
    key U; two tiles, `long`, R turns it). Placed (`sluiceWhy` in `canPlace`) with water along one long side
    (`sluiceSides`) and open ground no higher than it along the other. Open (`ORDERS.sluice`, `sluiceOrder`): the flood
    plan (`sluiceFloodPlan`) runs breadth-first from the dry side over ground of its level or lower, never uphill, up to
    `SLUICE.most` (90) or `SLUICE.perWater` (1.5) a tile of the water behind it (`sluiceWater`, up to 600). It is kept on
    the Sluice (`b.fl`: `t0`, the tiles `ts`, their distances `d`, `top`, `n`, the recede start `rs`, each tile's stage
    `st`); each tile's stage is worked out from the clock (`sluiceStage`: the front at `SLUICE.speed` 1.6 tiles a second;
    pouring `pour` 3 s, spreading `spread` 8 s, under water until `stay` 45 s after opening, then going down the far end
    first over `recede` 30 s, wet mud `mud` 40 s, dried silt `silt` 60 s, gone; `SLUICE.fert` of it fertile).
    `sluiceTick` (every `SLUICE.every` 10 ticks, only a flood's own tiles) writes `S.fld`; where the front arrives
    (`sluiceReach`) robots take `botHit` (3), buildings lose `hurt` (35%) of their armour (a Command Base kept at 1) and
    are knocked out (`b.fldT`: `updateBuilding` skips them) until the water goes down, crops and Stalks wash away. Under
    water nobody routes (`findPath` closes `S.fld` 3; a route already through it is dropped), a robot there wades at
    `slow.water` (0.3), mud `slow.mud` (0.6), the front `slow.pour` (0.5). It shuts by itself once its flood is out (or
    when shut: the front stops), then refills `SLUICE.refill` (120 s). No terrain changes, no `terrainChanged`: the
    flood is drawn over the ground each frame from its own tile list (`t4Overlay`), never baked.
  - **Sap Head** (`BDEFS.saphead`; left the build menu on Dec 12 2026 for the Tunneler, below: an old save's Sap Head
    and its sap still dig, break out and work as before; nothing migrates them). Tunnel Bore concept A, accent tunnel-lamp salmon `#ffa38c`; 4 Cement, 3 Alloy, 1
    Chip; key Q. Its panel's Plan sap (T) opens the Terraform mode with the tool `sap` (`sapStart`, `sapPaint`: a
    four-way route out from it), Dig sends `ORDERS.sap` (`sapPlan`, `sapWhy`: a tile at a time, `tunnelable`, up to
    `SAP.most` 30 tiles and `SAP.reach` 30 out, its end open ground: `sapEndWhy`). `b.sap` (`route`, `dug`, `acc`,
    `exit`, `heard`): it digs a tile every `SAP.dig` (8) s (`updateSapHead`); a foe with a building within `SAP.hear` (1)
    of the head feels a tremor (`sapTremor`: a message and rings near it, fuzzed `SAP.tremorFuzz` 2 tiles, once per
    `tremorEvery` 20 s a foe; a rival's `P.raided` set, so its forts send a guard, `garrisonDefense`). At the end it
    breaks out (`sapBreakOut`): a `sapexit` of its owner's (`SAP.exitArmor` 20, `e.head`). Its owner's robots go through
    (`sapLink` in `findPath`, `sapLen` x `SAP.cost` a step; `passTile` lets them onto both ends; in `moveAlong`
    `sapRide`: down at one end, `u.sapT` out of sight and out of reach (`aloft`), up at the other, or back where it went
    down if the far end is lost). The route is its owner's alone (`sapSeen`; drawn in `t4Marks`). The exit shot down or
    caved in (`sapExitLost`): the sap is dead; plan it again.
  - Rivals don't terraform; they cope: their routes go round earthworks and floods, their heavy army robots shoot a way
    through a foe's earthworks in their way, their forts answer a tremor. Saves: `checkSave` checks `b.fl` and `b.sap`;
    the layers are sparse; a warbot's `ewshoot` task (its tile, `go`, `acc` below 1, `miss`). Art (ART_GUIDE Batch 38): `renderer/walls/b/earthwork.js` (the pieces), `renderer/b/sluice.js`
    and `tunnel.js` (the Sluice and the Sap Head, the Sap Exit), `renderer/tools/render_t4.sh` then `install_t4.py`.
    Mission: **Ground War** (First Contact, after The Murmur; its goals: heap a bank, breach an old no one's bank
    with the three warbots in the Command Base, cave in a tunnel, open a Sluice, bore a tunnel with the Tunneler; an old save's sap counts). Tests: `node tools/terraform4-test.js`.
- **The Tunneler and tunnels** (Dec 12 2026, the owner's spec; `TUNNEL` in `js/defs.js`; the rules in the TUNNEL block
  of `js/sim.js`; the interface and drawing in `js/tunnel.js`; the rival's in `aiTunnel`, `js/ai.js`). It replaced the
  Sap Head.
  - **The Tunneler** (`BOTS.tunneler`, Bot Foundry, `parts` 12: 12 Alloy and 12 Chips, as the Foundry takes one of each a
    round; speed 0.42 of a Worker's, hp 40, heavy for earthworks). No battery: it burns Fuel as it cuts. Its panel's
    **Bore** (B, `boreStart`: the mode `bore`, the Underground view on while it lasts) takes clicks: the entrance, each
    bend, the exit, joined by straight runs (`boreLine`, diagonals too); Backspace or right-click takes one back, Enter
    sends `ORDERS.bore` (`orderBore`, `boreWhy`: a route a tile at a time, at least one tile underground, at most
    `TUNNEL.most` tiles, not under a chasm or lava, `tunEndWhy` for both ends, the entrance on its land or no-one's and
    in its zone). One portal tile clicked first (`boreResumable`) goes on with a tunnel left unfinished (its entrance)
    or caved in (either end). A mouse click selects it (as a Grader); right-click ground with it selected, or with its
    panel open: `orderPark` drives it there (task `park`), through its open tunnels too (`tunRide` takes it once it's
    not at a face, `u.tnF`). **Back through tunnel** (`ORDERS.tunBack`, `tunBackOrder`): through the open tunnel whose
    portal is within `TUNNEL.backNear` (6) tiles (`tunNearest`), to stand by the other portal (`tunStand`: the open tile
    beside it away from the bore). `boreStop` calls it off.
  - **Digging** (`boreStep`): ph 0 drives to the entrance; ph 1 puts the entrance portal up (`TUNNEL.entry` 6 s); ph 2
    at the face (`u.tnF`, `u.under`: out of reach, `aloft`): each tile `tunDigTime` (`soil` 20 s, `rock` 35 s for
    `T_ROCK`, water or a ford), its `fuel` (1) taken from storage first (`takeGood`; none: it waits). No `mult`: the
    rival digs at the same pace. Each tile's spoil: `stone` Stone in the entrance portal's stock (to `spoilCap` 12,
    Haulers carry it: the portal has `out`), `T.sp` for the heap. The last tile breaks through (`tunBoreDone`): the
    exit portal, `T.op`, the Tunneler up at the exit, foes near told; when the exit was on a foe's land (before its
    portal went up), it is given `park` beside the entrance at once and drives back through (its owner told; any order
    replaces it). The entrance lost: it stops and comes up there.
  - **The tunnel** (`S.tunnels`, `S.tunN`): `{ id, o, p, d, acc, fu, a, b, op, rd, rl, lay, lw, cv, u, sp, h }`, a layer
    of its own (nothing in the surface arrays). `tunOpen`: broken through, no cave-in, both portals built. `tunAt`,
    `tunLink`: the far end, for its owner. Routes: `findPath` links the portals (its owner's, `tunLen` times road cost
    with road laid, else `offMul`; road-bound ones only through road), `walkTimes` too; `zoneFill` joins the zones;
    `roadNet` joins road networks through a tunnel with road (`passTile` for a portal: its owner's, the network's when
    roaded); rail: `railThruSet` takes a portal with track beside it, `railNbrs` the link (`tunRailLink`), `railRoute`
    costs it by length; `moveAlong` runs a train across the link at `straight / tunLen` of its pace, `u.tnR` and
    `u.under` meanwhile. Robots: `tunRide` (down at a portal whose link is next on their route: `u.tnI`, `u.tnS`,
    `u.tnT`, `u.tnK`, `u.under`; time by length at their pace, road or off road), `tunSurface` (simStep, its time up: at
    the far end, or back where it went down if that end shut). `tunChanged` bumps `roadVer`, `railVer`, `planVer` and
    the zones.
  - **Road and rail inside** (`ORDERS.tunLay`, `tunLayOrder`, `tunLayCost`: a road tile's `PAVE[1].cost` or `RAIL_COST`
    a tile, paid at once): `tunLayJobs`, with the building sites in dispatch (`stepSites`, the Workforce's Sites row;
    before Dec 16 2026 it came last, after all the hauling and paving, and a busy colony never got to it), sends a free
    Worker to a portal, the safest first (the entrance before the exit, a foe's land or guns' reach last; the best three
    pairs tried if a way fails), task `tunlay` (`doTunLay`), `lay` (3) s a tile, `T.rd` / `T.rl`. The portal's panel
    (`tunPanel`) shows the buttons' cost, *Laying road: 4 of 20 tiles* and who is on it (`tunLayState`: at it, on the
    way, awaited, or no Worker can reach a portal); `tunMarks` draws the laid stretch solid from the entrance, with a mark
    where it has got to; done, its owner is told.
  - **Portals** (`BDEFS.portal`, armor 30; 6 Cement, 2 Alloy as a site): shot down (`tunPortalLost`) that end is
    sealed; a Tunnel Portal goes only on a sealed end of your own tunnel (`portalWhy`, `tunSealedAt`; no land rule), and
    joins it when built (`tunPortalBuilt`). A built portal needs no road (`needsRoad`).
  - **Cave-ins** (`tunCaveIn`): `CAVE.len` (3) tiles each way of the bore cut so far (`T.cv`, merged); robots inside the
    stretch (`tunRiderIdx`) and a Tunneler at the face there are lost; the tunnel shut until bored out. A Grader's Cave
    in on or by a tunnel tile, or within `TUNNEL.mark` (4) of a drilling mark heard (`tunCaveOk`, `t4Job`, `t4CaveIn` →
    `tunCaveAt`); a Missile (`missileImpact`) or a bomb (`bombImpact`) within `blast` (1.2) of a tile (`tunBlast`).
  - **Drilling heard** (`tunHear`): each tile cut, a foe with a building within `hear` (6) tiles gets a message and a
    mark `fuzz` (3) tiles off (`S.drills`, faded after `markFor`; a rival's `P.raided`), once per `alertEvery` (40) s a
    tunnel (`T.h`).
  - **Views** (`js/tunnel.js`): `tunMarks` (your tunnels faint and dashed, the traffic as dots, the face; the drilling
    marks), `tunUnderView` (U or the minimap's UNDER, `R.under`: the screen greyed by a `saturation` fill and darkened
    to a third, building outlines, your tunnels lit with road or track, cave-ins, portals, traffic, the Tunneler's face;
    the Bore being planned), `tunSealedEnds`, `tunDrawPortal`, `tunDrawSpoil`, `drawTunneler`. Your robots moved to
    Shift+B (U was theirs). Terrain routes (`rtWalk`) take your open tunnels for Ground.
  - **The rival** (`AI_TUNNEL`, `aiTunnel` from `aiThink`): from 25 minutes, with 10 Fuel and its army
    at 60% of its want (cutting only above 2 Fuel, for its chargers; setting off only with the whole tunnel's Fuel in hand; stuck 3 minutes for Fuel, it stops and goes on later), and only with a tunnel to bore then, one Tunneler at a time from its Foundry, at most 2 tunnels a game: one supply tunnel
    (`aiTunnelSupply`: a far mine, Tap, Depot, Outpost or Terminal whose way on foot runs under a foe's guns
    (`detour` 0: none for a long way round alone, after the bench); road laid through it) or one raid (its army at 90% of its want; `aiTunnelRaid`: out 9 tiles short of the rival's Command
    Base; on breaking through, `sendAttack` of 8 at the nearest building). It hunts foe portals within 14 tiles of its
    buildings (`aiPortalHunt`), guards where it hears drilling (`P.raided`), and has no Grader to cave anything in. The
    Warlord bench keeps it off for the turtler.
  - Saves: `checkSave` checks `S.tunnels`, `S.tunN`, `S.drills`, the robots' `tn*` and the tasks `bore` and `tunlay`, the
    portals' `tun` and `end`; `hashState` hashes them. Art (ART_GUIDE, the Tunneler): `renderer/tools/render_tunneler.sh`
    then `install_tunneler.py`. Mission: Ground War's last goal. Tests: `node tools/tunneler-test.js` (the rules),
    `node tools/tunneler-breakthrough-test.js` (breaking through on enemy land under a Mortar Pit, orders after it, Lay
    road and rail and what goes through),
    `node tools/tunneler-ai-test.js` (the rival in whole games), `node tools/tunneler-e2e.js` (the interface).
- **Terraforming, stage 5: big projects and greening** (Nov 2026, the owner's picks from the stage 5 canvas; `RSV`,
  `LVL`, `GREEN` in `js/defs.js`; the rules in the stage 5 block of `js/sim.js`: `rsvBasin`, `t5Blocked`, `t5Power`,
  `t5Feeds`, `updateReservoir`, `rsvStage`, `rsvBanks`, `rsvSoil`, `lvlHill`, `lvlCuttable`, `lvlPick`, `setLevelAim`,
  `levelStop`, `updateLeveller`, `lvlCommit`, `ridgeOk`, `ridgePlan`, `setLevelRidge`, `ridgePick`, `updateRidge`,
  `ridgeCommit`, `greenOpen`, `greenKind`, `greenOwner`, `greenRain`, `greenTick`,
  `greenShare`; the panels, the aim, the drawing, the meter, the Greening panel and the minimap layer in
  `js/terraform5.js`). The player's alone: rivals never build them and only meet the lakes and the levelled ground (their
  routes, zones and the sea follow `terrainChanged`). Seeded AI-vs-AI games keep their hashes.
  - **Reservoir** (`BDEFS.reservoir`, `rsv`, a megastructure on the Mega tab, key V; concept A "Dew Towers":
    condensation, never ice from orbit; accent basin teal `#0ad5d8`; 3 x 3; 50 Cement, 30 Alloy, 14 Chips, 16 Crystal;
    300 s; armor 100; opens `RSV.at` 20 minutes in, `rsvOpen`; one per colony; not on Argos or in the Hollow,
    `worldBan`). Placed (`footPlace`) on the rim of a dry basin: `rsvBasin` takes each stretch of lower ground beside its
    square (4-way) with all the ground at its level joined to it, and keeps the biggest that is closed in (no lower
    ground beyond it), `RSV.min` 20 to `RSV.max` 120 tiles, clear (`t5Blocked`: no building, road, track, pipe, ramp,
    earthwork or neutral ground) and none of it a rival's; its tiles ordered by how far they are from the basin's edge
    (the deepest first). The basin is left out of `footBlocks` (it will be water). Power (`t5Power`): `RSV.gens` (2)
    Generators with Fuel within `RSV.reach` (4), a Fuel every `RSV.genFuel` (60) s from each (`b.rsvFuel`,
    `b.rsvGens`; the Generators run while they feed it, `t5Feeds`; never a Thermal Plant's). `b.rsvT` s of power: at
    `RSV.fill` (120, 300, 480) the basin reaches stage 1 puddling, 2 half, 3 full (`b.rv.st`), and the deepest
    `RSV.frac` (25%, 60%, all) of its tiles become `T_WATER` all at once (`rsvStage`: one `terrainChanged` a stage;
    tiles built on since are left dry), marked in `S.tfTiles` as the Graders' (1: dry before), so they are hashed and
    saved with the ground and a Water Pump's water runs along them like a canal. Robots on the new water step ashore
    (`moveOff`), routes over it are dropped, crates float ashore. `S.rsvLake` then lets Ports and ships use any map
    (`navalOk`, used by `canPlace`, the build menu, the Foundry's list, `ferryLines` and routes; rivals keep to
    `navalMap`). The banks (`rsvBanks`, `S.rsvBank` its owner + 1, a sparse layer, `T5_LAYERS`): ground within
    `RSV.bank` (2) tiles of its water, none of it a rival's: wet (`wetAt`, so crops grow faster and the biome shift
    scores it; drawn as watered ground) and every `RSV.soilEvery` (15) s `RSV.soilGain` (16) soil richer (`rsvSoil`,
    to rich farmland). Destroyed, the lake stays. In the basin before it is built: `b.rvNo`, why not.
  - **Leveller** (`BDEFS.leveller`, `lvl`, key G; concept A "Bucket Wheel"; accent cut-stone tan `#d8b18c`; 3 x 3; 50
    Cement, 40 Alloy, 12 Chips; 240 s; armor 100; `out: { stone: 60 }` for the Haulers; opens `LVL.at` 15 minutes in).
    Aimed (`ORDERS.levelAim`, `setLevelAim`) at a tile within `LVL.reach` (8) of its square higher than its own: the
    hill (`lvlHill`, `b.lvTs`) is all the ground joined to it, higher than the Leveller, within reach. With power (a
    Generator with Fuel within `LVL.powReach` 4, a Fuel a minute) a level every `LVL.every` (6) s (`b.lvAcc`, `b.lvN`);
    every `LVL.batch` (4) levels `lvlCommit` cuts them, each the next `lvlPick` (the highest of the hill, the nearest of
    those) that `lvlCuttable` allows (open, its own or no one's, no step steeper than a level or than it already was:
    stage 1's rule; a ramp left leading nowhere goes), one `terrainChanged` a batch, `LVL.stone` (2) Stone a level into
    its hopper, `LVL.cap` (60) at most (full, it waits; `out` makes it a Haulers' pickup). `S.tfTiles` marks the cut
    ground. Done: `b.lvDone`. `ORDERS.levelStop` (either mode; what is cut or piled stays).
    **Raise a ridge** (Nov 2026, its second mode; `ORDERS.levelRidge`, `setLevelRidge`; panel button `#sh-ridge`, key H:
    R is Lay road on the same panel): a line of 2 to `LVL.ridgeMost` (12) tiles, each beside the last (dragged straight
    or tapped end to end in the Terraform mode, tool `ridge`), within `LVL.reach` of its square. `ridgePlan` leaves out
    a line tile it can't raise (`ridgeOk`: water, rock, lava, tide or a fault, out of reach, `t5Blocked`, resources, a
    rival's land, already `TERRA.top`); each unbroken run wants `LVL.ridgeH` (2) levels above its own ground in its
    middle and a level less toward its ends; the ground it may raise is that and the open ground up to `LVL.ridgeSide`
    (2) tiles out. The crest is capped by the ground round it that it can't raise (stage 1's rule: no step steeper than
    a level, or than it was; an upper bound relaxed over the tiles), then the shoulders rise only as far as the crest
    needs; a line tile left level says `no room for its slopes`. `b.rgLine`, `b.rgTs`/`b.rgTo` (the tiles and their
    levels, the line's first). Each level's `LVL.ridgeStone` (2) Stone is taken from storage before it is piled
    (`canPay`/`takeGood`, a Wall's way; `b.rgPaid`; with none to spare it waits, `b.rgWait`, looking three times a second,
    burning no Fuel). With power a level every `LVL.ridgeEvery` (4) s; every `LVL.batch` levels `ridgeCommit` raises
    them, each the next `ridgePick` (the lowest ground of the ridge, the most to go of those) that `ridgeRaisable`
    allows, one `terrainChanged` a batch; robots on a rising tile step aside off the ridge (`moveOff`), routes over it
    are dropped. Done (`b.rgDone`) when nothing more can be raised; Stone taken for a level with nowhere to go goes into
    its hopper. `P.stats.ridged`. A 12-tile ridge on flat ground: 38 levels, 76 Stone, about 2.5 minutes.
  - **The greening meter** (`greenTick`, every `GREEN.every` 30 ticks while anything green or graded is in the game, or
    in Colony): `S.gm` { `of` open land, `n` green tiles a colony, `k` the player's by kind, `h` its share a minute,
    the last 60 }. Open land (`greenOpen`): ground with no building, road, track or ramp, no lava or tidal flat, and no
    deposit to dig (`GREEN_DEPOSIT`). Green (`greenKind`): 4 a grove, 3 shifted (`S.shift`, or an Engine's Green,
    `S.green` 3+), 2 wet (`S.wet`, the banks, an Engine's rain: `greenRain` once a pass), 1 improving soil or graded
    (`S.tfTiles`); scorched ground isn't. Whose (`greenOwner`): the land's holder, else the grove's planter, else the
    banks' Reservoir's; in Colony all of it the player's. A pass over the map once a second (as Domination's): about
    0.1 ms on a Medium map. Not hashed (worked out from what is); kept in saves (`checkSave`).
  - **Made ready** (Colony; `settings.greenWin`, the setup's Goal row, `UI.menu.cgoal`, `ready` by default, or `free`;
    `newGame` only sets it when asked, so older games and the tests read as before): at `GREEN.goal` (60%) of the open
    land `S.winner` 0, `S.endHow` `green` (not in missions, Contingency battles, Horde, or after Keep playing). In
    **co-op Colony** the host's Goal goes round with the lobby's settings (`mpMenuSettings` `greenWin`, read back by
    `mpGameOpts` on every device, so it is part of the game each device makes; a host from before it sent none: Free
    play); the shared colony is colony 0, so its green land counts as one colony's (whoever greened it), and every
    device runs colony 0 and sees the same VICTORY. Tested headless by `tools/coop-green-test.js` (two devices over the
    lockstep, a reload, the win on both; Free play never ends). The end: `NARRATOR.madeReady`, the kicker "Ithaca I made ready", `overFlare` with tone `green`
    (the TERRAFALL flare in leaf green `#7be05a`, `.o-flare.green`, `#screen-over.won-green`). A scripted focused game
    (Composters and Tree Nurseries across the land from 10 minutes, the Atmosphere Engine at 20) gets there in 32 to 48
    minutes on Medium, Large and Huge maps.
  - Interface (`js/terraform5.js`): the placing banner's line and the basin outlined teal (or what's in the way red,
    `t5Ranges`); the Reservoir's panel (three teal stage lamps, the banks, power) and the Leveller's (Level a hill `F`,
    the aim mode `startAim`/`t5AimBanner`/`t5AimFire`, drawn by `t5Ranges` from `drawAim`: its reach, and the hill under the
    pointer dashed tan, tapped solid, a spot it can't cut red; Raise a ridge `H`, `ridgeStart`,
    `ridgePaint`/`ridgeTap`/`ridgeBanner`/`ridgeConfirm`: the preview tints each tile tan by its rise with its new level,
    the line dashed, what's left out crossed in red; Stop `C`; its hopper, the ridge's levels and Stone); the hill, the
    ridge (outlined tan, each tile's level when selected) and the dust at the work, and the spoil falling onto a ridge
    (`t5Marks`, `t5Dust`); the buildings (`t5DrawBuilding`, `t5DrawSite`, `MEGA_LAMPS`). The Leveller's boom slews to
    the quarter its work tile lies in (`t5Heading`: `leveller` or `leveller-h1..3`, their own beacon in `MEGA_LAMPS`).
    The meter: a ring in the top bar's land chip (`t5Chip`; tap it), the Greening panel (`openGreening`, Shift+G,
    sheet `green`), the minimap's Green layer (`R.greenMap`, `t5MiniGreen`; the GREEN tag at its foot, `t5MiniTag`;
    on while the panel is open), the win card in a Made ready game (`t5WinCard`).
  - Art (ART_GUIDE Batch 42): `renderer/b/reservoir.js`, `leveller.js` and `t5kit.js`; `renderer/tools/render_t5.sh`
    then `install_t5.py` (each without its moving parts at every time of day, the moving parts in 4 frames, two build
    stages); the Leveller's other three headings `render_t5_slew.sh` then `install_t5_slew.py`. Mission: **Made Ready**
    (Sea and Sky, after Deep Ground: build a Reservoir, fill its basin, cut levels off a mesa with a Leveller, raise
    levels of ridge, make a share of the land ready). Tests: `node tools/terraform5-test.js`.
- **Roads** cost Cement (1 Cement paves 5 tiles), paid when you build the plan. Planned tiles show dashed
  until free workers pave them: 1.5 s a tile (3 s through resources), so long highways take planning and spare workers.
  **Road crew** (`ROAD_CREW`, `ROAD_CREWS`, `roadCrew`, `PAVER_LAY`, `PAVE_LEAVE` in `js/defs.js` and `js/sim.js`; Nov
  2026): no more than a colony's road crew of Workers lay planned road at once, 3 unless set (`P.roadCrew`: 2, 3, 5 or
  0 for no limit, the Roads and Bridges tools' **Road crew** row in Paths, order `roadCrew`; in `hashState` and saves,
  an older save loading with 3), so a long road no longer takes twenty Workers off building to crawl along behind its
  end in a blob. A Worker laying road goes to a construction site within `PAVE_LEAVE` (10) tiles that waits for a
  builder, its materials in, unless a free Worker is as near (`roadToSites`): building beats roads. A Roadworks takes
  two **Pavers** (`BDEFS.roadworks.crews`), and they lay planned road too, `PAVER_LAY` (2) times a Worker's rate (0.75 s
  a tile, bridges and tunnels at half their time), outside the limit: from inside their Roadworks they take the tile
  the paving order gives them (`nextPaveTile`), carry on along it while the next tile is within 12 and their charge
  lasts (`paverGo`, `paverNext`, `paverLay`), and only then lay or resurface asphalt and Express lanes. New road comes
  first because it's paid for already and no use until it's down, where asphalt only makes a working road faster; a
  Paver's tile is never taken over by a Worker. Measured on a 30-tile road from home with 28 Workers (18 free), after
  30 s: before, 18 Workers on it and 10 tiles down; with a crew of 3, 12 tiles down and 25 Workers free; with the
  crew and a Roadworks' two Pavers, 23. Rivals have the same setting and build no Roadworks; they choose **No limit**
  (`aiRoadCrew`): every road a rival plans is to a site waiting on it, and building-beats-roads still takes its Workers
  to sites first. Held to 3 (or 5 while it had Workers to spare), a rival's planned road on Long haul stood two to five
  times as long (an average 15 tiles waiting against 6) and Hollow games that used to end ran to 75 minutes.
- **Plans never block another colony** (the owner, Nov 28 2026; `PLAN_X`, `planBy`, `wayPlanBy`, `addWayPlan`,
  `dropWayPlan`, `cancelPlan(t, owner)`, `layRoad(t, by)` in `js/world.js` and `js/sim.js`). A rival's planned road,
  track or pipe used to refuse your plan on the same tile (the drag skipped it, and `ORDERS.paths` and `buildRoad`
  dropped it silently) and your buildings ("A road is planned here."). Now only what is built blocks: road, track, pipe,
  buildings and building sites. Two colonies may plan the same tile: `S.plan` (`S.railPlan`, `S.pipePlan`) keeps the
  first, owner + 1, so "anything planned here?" reads as before; the others are bits (`1 << owner`) in sparse layers made
  the first time two plans meet, `S.planX` (with `S.oweX`, which of those road plans wait for goods), `S.railPlanX` and
  `S.pipePlanX` (in saves as `SPARSE_LAYERS`, and in `hashState`). When the first plan goes the next colony's moves up.
  Whoever builds the tile first has it: the first Worker (or Paver) to pave it makes it its colony's road, and every
  other plan there is called off and refunded as any called-off plan is (nothing back for one still waiting for its
  goods); track or pipe paid for first goes down and drops the others' (nothing was paid for them); a building placed
  on the tile calls off every road plan there, refunded. Paving reservations (`paveBusy(t, p)`) are per colony, so one
  colony's Worker never cancels another's. Every check for a colony's own plan reads `planBy(t, p)` (routes, costs,
  `canPlace`, terraforming, Clear ground, the Paths drag and tap, the draft's cost); road searches cost another colony's
  plan as new road (`roadWeight(t, owner)`, `roadTileMul(t, owner)`), so a rival's route over yours is its own plan and
  not a wait on yours, and `aiRoads` re-plans round a tile taken by a building (cut tile not pathable) or rides the
  road you paved there. Rivals plan no track or pipe. Your plans are drawn over a rival's on a shared tile. Tests:
  `node tools/plan-overlap-test.js`.
- **Clear ground** (`CLEAR`, `clearWhy`, `setClr`, `clrJobs`, `assignClear`, `doClear`, `clearTile` in `js/defs.js` and
  `js/sim.js`; Nov 2026): Paths → **Clear ground** (**Shift+C**, beside Ramps; every plain letter was taken) marks resource tiles
  for free Workers to clear, so a Wall or a building can go where Fiber stalks, a boulder, Ore, Crystal, an oil seep,
  Uranium or a Bloom vein lay (before, the only way was to plan a road over it, then take the road up). Drag to mark
  the resource tiles along the drag; **Box** on the banner (or Shift held as the drag starts) marks every one in a box;
  a tap marks one, or on ground already marked calls it off. The banner previews what it costs (nothing) and what it
  destroys, good by good, with Ore, Crystal, Crude and Uranium in red (*destroys 48 Ore*), and the sketched tiles are
  tinted (red over those four, `clearPrecious`). Only on the colony's land or no-one's: never a rival's, a Trade Post's
  ground or a neutral site (an Uplink, a landmark, the dam, Passenger Town, the Walking Factory's yard, a drawbridge),
  never under a building, road or track, and not a Bio Farm's crops or a Seed Mast's beds. The plan goes with the rest
  of Paths in the lockstep order `paths` (`clear`, `clearDel`: at most `CLEAR.most`, 600, tiles a plan). Marked tiles
  (`S.clr`, owner + 1, a sparse layer in saves; `S.clrN` of them; both in `hashState`, the marks in tile order) show
  as a dashed amber outline with a small cross, and a bar while a Worker works one. Dispatch hands the jobs out after
  planned road (`stepClear`, inside `stepPave`): the Workforce row is **Paving and clearing**, within the Road crew
  (`roadCrewOn` counts clearing), and building beats clearing as it beats roads (`roadToSites`). A Worker walks onto
  the tile and works it as a gatherer would (scythe, drill, hammer or cutting beam: `clearKind`, `harvestPose`) for
  `CLEAR.time` (3) s, then the resource is gone and it carries on to the next marked tile within 4. **Nothing comes
  back**, not even a boulder's Stone: a Worker doesn't gather, and clearing must never be quicker than mining. A tile
  no Worker finds a way to is left for `CLEAR.retry` (15) s (`P.clrSkip`), as crates are (`CRATE_RETRY`); a mark whose
  resource went another way (mined out, a road over it, a rival's land now) is dropped. Clearing a tile marks only that
  tile dirty: no full-map rebuild, and the list of marks is rebuilt from the layer only when it changes. Rivals never
  clear (their games never make `S.clr`), so seeded AI-vs-AI games are unchanged. Tests: `node tools/clear-test.js`.
  **Sketches and plans** (`drawWaySketch`, js/render.js): a drag in Paths, a plan waiting to be laid and a Lay road
  preview are drawn as the road or track they will be, bends and junctions and all, see-through with lit edges (cyan and
  amber for a sketch, amber or orange for a plan, red for a rival's), not as squares. `R.sketch` names the tiles to count
  as laid while they are drawn; nothing in `S` changes. **Robots on bends** (`roadGlide`): a robot is drawn round the
  curve of a road's bend, a junction's turn or a diagonal, though it still moves from tile centre to tile centre.
  **Paving order** (`paveMap`, `nextPaveTile`): a planned road grows out from the network its workers belong to (home's,
  the roads joined to a Command Base on their ground; or, for workers posted on a foothold, the roads joined to its
  stores and garrisons), one joined tile after another, so each stretch is usable as soon as it's down. A tile joins
  beside road on that network (or on a road leaving a finished building on it) or beside such a building; a site at
  the far end doesn't count. A stretch whose far end touches the player's road or a finished building of its (off the
  network too: paveMap's `tail`) grows from that end as well, so a crew works a long road from both ends, each end usable
  as it grows. A bridge or tunnel is built from the road beside it on that network: the home side. The tile goes to the free worker nearest it, and a worker still walking out from far
  off hands its tile over to one `PAVE_TAKE` (8) tiles nearer. A tile being paved counts as down already, so a second
  worker takes the next tile just past it (still growing outward, never past a bridge or tunnel going up), or another
  end or another road up to `PAVE_QUEUE` (8) tiles further off, so a crew spreads out rather than queue behind one tile. Before it sets off, a worker reckons up the walk there (its route, by road and off-road speeds), the paving and
  the walk back to the nearest charger it can reach (`paveShort`); if that would take it below `BATTERY.critical`
  (+2), it charges first (unless it's charged to 95% already, or there's nowhere to charge). A stretch of plan that
  joins nothing (laid out on its own) is still built: from its end nearest home (an end of the stretch, or a tile
  beside road or a building), inward, after a joined tile up to `PAVE_ALONE` (12) tiles further off; a bridge or tunnel
  out from bare ground (the rival's bridges) as soon as a joined tile would be. Measured on roads of 30 to 34 tiles
  from home to a far site on four maps (two with a bridge), one to three workers starting at home, by the far end or
  spread along it (36 runs): workers ran flat 58 times before and never since; the first 10 tiles from home were down
  in 57 s on average (98 s before) and the whole road in 141 s (193 s; sooner in 25 of the 36). Slower: three workers
  spread from home to the far end (112 s against 92), who used to pave from both ends at once. A worker that just found no way somewhere (walled in on the Wall it built,
  say: `u.failUntil`) sits out the next building and paving rounds, and isn't counted as soon free (`nearSoon`), so
  the others still come; a tile nobody can reach is skipped for a while (`paveSkip`). Calling off a planned tile refunds it. Roads double a bot's speed. Dragging
  plans roads round resources; tap a boulder, grove, ore or crystal tile to clear it for a road at 3× the Cement. A Roadworks' Pavers
  upgrade roads to asphalt (2.75×) with Asphalt, driving out along the roads joined to its Roadworks, however far.
- **Paving and road wear:** Paths → **Pave** (E): drag along roads to mark them for asphalt (drag over marked road to
  clear it; a rival's road on your land or on no-one's can be marked too, which makes it yours: `roadClaimable`). Roadworks pave the marked roads joined to them (or, set to *Every joined road*, everything; the AI builds no Roadworks). Every bot driving onto asphalt wears it (`WEAR_BOT`, Freight Trucks `WEAR_TRUCK`, three times as much): past
  half worn it slows bots (to 2.3× when nearly through), at `REPAVE_AT` a Paver resurfaces marked road, and worn
  through it drops back to plain road. On a busy trunk road that's every 8–10 minutes. Tap any of your roads to see its
  wear and mark it. Removing a road refunds its Cement.
- **Express highways** (`PAVE[3]`, `EXPRESS`, `laneSpeed` in `js/defs.js`; built Nov 2026 from the design sheet's
  direction A, the Expressway, on B's mechanics): a road tier above asphalt, `S.pave` 3, a one-way motorway lane a tile
  wide (always one-way: `setRoadDir` refuses two-way on it). Paths → **Express** (Shift+E, beside Pave): a drag lays a
  **pair** (the routed lane the drag's way, the lane on its left back, the outer lane filling a 2×2 bend:
  `expressLanes` in `js/ui.js`; the way itself is routed, see **Routing** below), Shift-drag or the banner's **Single
  lane** one lane. Over your own roads it upgrades in
  place; elsewhere the base is a planned road (Cement) with the lane's direction noted in `S.xdir` until Workers lay it
  (`layRoad`), when it turns one-way and marked `S.paveMark` 2 (1 is the asphalt mark; `paveWant`). The Roadworks'
  Pavers then surface it exactly as it paves asphalt, nearest first (`findPaveSpot`, `needsPaving`), paid from the
  Roadworks' stock as it reaches each tile: 1 Asphalt, and a quarter Alloy when it first goes up (`expressShort`,
  `expressPay`; Haulers bring the Roadworks Alloy once any lane is marked, `expressMarked`). Speeds (`expressSpeed`):
  Road Trains 5.5× (2× asphalt), Freight Trucks, Tankers and Troop Carriers 4.5×, warbots and the Paver at asphalt speed.
  **Service path** (the owner, Dec 21 2026: "so I don't have to build regular roads alongside the express roads"; before,
  barred bots could only cross a lane, and a pair laid over the only road north left the Workers walking the open
  ground): Haulers, Workers, Agribots and Crawlers (`laneSpeed` 0) keep out of the lane and travel along a lane tile on
  its shoulder walkway, either way, at asphalt speed (`onShoulder`/`laneShoulder` in js/world.js). `findPath` (`opts.lane`
  0, from `routeOpts`) and `walkTimes` let them along a lane (`tileCost`: asphalt, no one-way penalty); in `moveAlong`
  such a bot has no wrong-way, oncoming, junction-crawl or junction-wait slowdown, doesn't queue (`queueRoom`) and counts
  no traffic delay (`trafficCost`); `countTraffic` leaves it out of the lane's traffic (so trucks never queue behind or
  slow for it) and its wear. It is drawn `SHOULDER_OFFSET` off the lane's middle toward the outer edge (`R.shoulder`,
  eased), on a walkway of pale slabs baked over the lane art's outer kerb (`drawServicePath`, straight pieces only). The
  lane's panel and the message when the colony's first lane is surfaced (`expressFootLine` in js/ui.js; `S.lore`, so
  not in `hashState`) say so. Old saves: nothing stored changes; their bots take the service path at once.
  **Routing** (the owner, Dec 21 2026: lanes were hard to lay on "super mountainy and rough terrain maps"; before, a
  drag laid straight lines, silently skipped cliff tiles and planned no Ramps): `expressDrag` drops a waypoint every
  `XR.anchor` (8) tiles on open ground (`UI.xanch`) and `expressRoute` finds the lane's way between them: Dijkstra with a
  distance guess over (tile, direction, pair or single) within `XR.pad` tiles of the two, the pair's partner lane
  checked beside each tile (`xlMateOk`: layable, the same level) and round each bend (the 2×2 corner), a single lane
  costing `XR.single` a tile more and a switch `XR.swap` (so it narrows only where a pair can't pass, and widens after),
  weights as Route to's (`xlWeight`: a lane of yours that way next to nothing, your roads little, resources and
  bridges dear), a Ramp at each one-level step (`xlRamps`: on the same side for both lanes of a pair, `canPlace`), no
  bend on a Ramp, bridges and tunnels as roads go (`xlWhy`). The routes between waypoints are kept (`UI.xsegs`), the
  last found again as the finger moves (`expressLay`). Where there is no way between two waypoints it lays the
  straight line as one lane; whatever can't be laid goes in `UI.xbad` (tile → reason), drawn red (`drawDraft`) and
  named in the banner. A Ramp planned for a lane carries its direction (`b.xd`, from the paths order's express list:
  saved, checked on load, in `hashState`): `completeRamp` makes the ramp road one-way that way and marks it for the
  Paver, as `layRoad` does with `S.xdir`. Such a Ramp may stand out past `BUILD_REACH` on the lane's own planned road
  (`RAMP_PLAN` in js/world.js: the paths order places those Ramps again once the plan's road is down; the tool asks
  with `RAMP_PLAN.any`). `tools/express-service-test.js` checks the service path (trip times, trucks not slowed,
  lockstep-safe) and the lane going up its Ramps.
  Wear as asphalt (same counters, slows past half, resurfaced at `REPAVE_AT`, 1 Asphalt); worn through it drops to
  asphalt, lights out (`wearRoad`). The step across between a pair's two carriageways (two one-way tiles side by side, same axis) is no junction
  (`sideLane` in `js/world.js`, Nov 21 2026: before, every tile of a two-way lane slowed traffic as a junction). An
  ordinary road touching a lane's side is a ramp (a junction: give way); where a
  road crosses a lane (four roads on a lane tile) an overpass is planned for its owner (`expressJoins`, from `layRoad`
  and the paths order; the sketches count them, `draftOverpasses`); lanes never cross each other, nor a lane only planned (`S.xdir`: the paths order refuses the crossing
  tile, and the Express tool's route goes round it or shows it red, `xlWhy` 'cross'). A lane runs under a Maglev pylon as a road does. The art is rendered
  (ART_GUIDE Batch 67: `xl-<piece>-<q>`, picked by `xlPiece` in `js/render.js`: pair, lone lane, ramp, an end narrowing
  onto a road, a stop where nothing lies beyond, bends in and out of a pair's corner, a tee where a lane runs into
  another's side and a junction of four; `laneMate` finds the partner lane; `drawExpress`'s code drawing is the fallback:
  median, barrier, amber and white lines, cat's-eyes, hazard aprons); at night the cat's-eyes, studs and a strip in the
  owner's colour along the median shine from the night glow map (`roadGlowTile`; `drawRoadGlow` while the art is not
  in), and `streetLamps` puts the asphalt lamps on the median. Sign gantries (render-only, `expressGantries`/`drawGantry` in
  js/render.js): one every `GANTRY_GAP` (14) tiles along a straight stretch of a pair, never over an overpass or a bend, a
  galvanised box truss across both carriageways with a blank green board over each lane on its oncoming side
  (`gantry-<ew|ns>-<a|b>`, lifted, its shadow down-sun), its lamps lighting the boards at night. Under
  `EXPRESS.minLen` (8) tiles the tool says it's too short to pay. Rivals build none yet; raiders tear lanes up like roads.
  Allowed in the Hollow. **Arterial** in Roads and Traffic has two prepared strips, a stocked Roadworks and a survey
  Depot. Mark the pair, close both side gaps, let the Paver surface it, then use the Depot’s Cement supply order.
  The mission counts completed Freight Truck deliveries that actually travelled along Express. `hashState` covers
  `S.pave`, `S.paveMark`, `S.xdir` and Arterial’s delivery progress.
- **Bridges and tunnels:** a road dragged out over water (or a canyon) in Roads carries on as a bridge, and through
  rocky crags as a tunnel, so there's no need to switch tools. The **Bridges** tool in Paths plans them too:
  a bridge costs 2 Cement and half an Alloy a tile (cheaper than a Viaduct span: Islands live on bridges), a tunnel 3 Cement and 1 Alloy (`CROSS` in `js/defs.js`;
  `bridgeable`; a Sky bridge over the old `T_CHASM` canyons, 3 Cement and half an Alloy, survives for old saves). Workers build them out from the shore or rock face (6–9 s a tile), and
  they join land on any level. A bridge is drawn as one level span at the height of the highest clifftop it lands on
  (`deckLevel` in `js/render.js`), ramping down at a lower end; its piers, end towers and suspension cables reach past
  the tile, so `drawBridgeRigging` draws them each frame over the map. Lay road routes use them only when going round is much longer.
  A bridge can be pushed out over water past your border, a tile at a time from your land or a bridge (`bridgeHead`).
  A road or rail **tunnel** can go through rock on no-one's land too (never a rival's), a tile at a time from your land,
  your road, track or plan, a tunnel, or open ground your bots reach (`tunnelHead` in `canRoad` and `railBlocked`; Route to's search
  carries a tunnel on from the tile before it, and `ORDERS.paths` retries tunnel tiles sketched from the far end in).
  Paid as the goods come in, like any planned road or track. Pipe across rock still needs your own land.
  Like a Viaduct's far end, where a bridge comes ashore on no-one's land the ground within `VIA_CLAIM` (3) tiles of the
  landing is claimed for whoever's land the bridge runs out from (`computeTerritory` traces each bridge from its owner's
  border or shore; land only, never water or anyone's land), so an Outpost can go on the new island, even right at the
  end of the bridge. Territory is recomputed whenever a bridge tile is built or removed.
- **Plans that wait for goods** (`settlePlans`, `S.planQ` in `js/sim.js`): anything you plan in Paths (road, bridge and
  tunnel tiles, track, Walls, Gates, Ramps, traffic lights and overpasses) and Viaducts can be planned without the goods.
  Planning the same thing again moves it to the back of the queue, once (`queuePlan`). Each joins a queue, oldest
  first, and `settlePlans` (once a second, and right after you plan) pays for what it can from storage; a good an
  older plan is still waiting for isn't spent on a newer one. Road tiles waiting for their goods are flagged in
  `S.owe` (workers pave only paid tiles: `planList` vs `planAll`), track waiting to go down in `S.railPlan`, and
  store-paid sites (`prepaid` Walls, Gates and Viaducts, and every Ramp planned in Paths, `b.fromStore`) take their goods a
  unit at a time (`payInto`) and are built as far as their goods go. Calling off an unpaid tile gives nothing back; a
  half-paid site gives back what it holds. The computer still pays up front (`canPlace` keeps its check for AI players).
  Dragging a road or track across a one-level cliff plans a Ramp there (`dragCliff`, by `cliffRamp` in world.js: on whichever side can take one,
  preferring a tile with no road or track yet; two levels or more, or no room, says so in the banner).
  **Route to** (`Z`; `routeSearch` / `pathRoute` / `routeTree` / `routeFromTree` in world.js) only steps a level where a Ramp
  could go (`ROUTE_RAMP`, a Ramp's worth of tiles) and plans each one with `cliffRamp` as a drag does; its mouse preview
  (`routeHover` → `UI.routeGhost`, `drawRouteGhost`) draws what `routeWorks` says the tap will add: each Ramp as the
  plan's yellow chevron tile, counted by the end ring ("+2 Ramps"), and each bridge or tunnel tile in blue. (The search
  from your whole network, `routeTreeNow`, is kept while roads, track, plans, land and the standing buildings are as they
  were; the hover's preview keeps one up to `ROUTE_HOVER_KEEP` (4 s) old while only the world moved on, since on a big
  map in a war it changes every second or two and a search takes a good part of one. A click always looks afresh.) A route to a
  building (or from one, a Command Base or Rail Station) ends (starts) only on a side robots can step into it from
  (`stepPlan`), never at the foot or top of its cliff; one walled off by cliffs on every side says so.
  `tools/route-to-test.js` builds hundreds of random routes on cliffy maps and walks each one as robots and trains step.
  **Lay track to…** on a Rail Station's panel (`#sh-trackto`, **T**; `startTrackTo` in js/ui.js) opens Paths on Rail with
  Route to on from that station (`UI.trackFrom`, ended by leaving Paths or picking a tool); clicking another of your Rail
  Stations plans `trackBetween` (`pathRoute` from the station to the station, so it starts and ends beside each on a
  side trains can use), previewed on hover (only over a station) and planned on click exactly as a Route to tap
  (`paintRoute`, Ramps by `cliffRamp`, resources marked to clear), then **Build** sends it as one `ORDERS.paths` like any
  plan. No way: the banner says why (a station walled in on every side gets its own line). route-to-test builds one on
  Plateaus by Workers through that order and checks a Freight Train's `railRoute` runs between the two stations. The Ramp is the
  road on its tile, and the track over one waits in the queue until it's finished. Ramps don't count against
  `MAX_SITES` (they're part of a path), so a plan never quietly loses its Ramp when six buildings are going up.
- **Junctions, traffic lights and overpasses:** where three or four roads meet, bots slow down and give way to traffic
  already crossing. Switch the Paths banner to **Junctions** and tap a junction to put up a traffic light (1 Alloy): it
  lets one direction through at a time, switching when traffic waits the other way. On a busy crossing a light moves
  half as many goods again or more, while on a quiet one it costs a few percent (a light switches as soon as nobody is
  coming on green; `LIGHT_MIN_GREEN` only holds while green traffic is still coming). Tap the light again for an **overpass** (4 Cement,
  3 Alloy), only on a crossing of four roads (`isCrossing`: `roadNet().junc` holds 3 or 4): the east-west road passes over
  the north-south one and nobody slows or waits, but **nobody turns there**. `findPath` only steps onto an overpass
  straight on, as one move from the tile before it to the tile after it (across overpasses in a row, every step paid
  for, the overpass tiles kept in the path); a route may still start or end on one. `roadNet` gives the tile two
  labels, `comp` for its east-west road and `compV` for its north-south one (see `tileNets`, `laneComp`), so roads that
  only meet at an overpass are separate networks, and `roadSearch`, Route to (`routeSearch`) and the zones
  (`computeZones`) go straight across too. A route planned before the overpass went up and turning on it is planned
  again (`routeCheck`). On a T-junction the second tap clears the light and says why (`OVER_T_WHY`); an overpass left on
  one (a crossing that lost a road, or an older save) becomes a traffic light (`overToLight`, the rest of its cost
  refunded) and a planned one a planned light. Tap again to clear it. Short of goods, a tap
  plans the light or overpass instead (`S.junPlan`, a `'j'` entry in `S.planQ`): it's paid all at once when the goods
  are in (oldest plans first) and goes up then; a light already standing keeps working while its overpass waits, and its
  Alloy counts toward it (`junPlanCost`). Calling a plan off gives nothing back; the AI pays up front.
- **Traffic map:** **Traffic map** in the Paths banner (or **T**) tints each road green to red by the driving time
  traffic costs there (`S.tdel`, below; red at `TDELAY.red` s a minute a tile), fainter where little passes, rings the
  spots where bots stand waiting, and tags your worst `TDELAY.labels` spots "−N s/min" (`trafficWorst`, js/render.js;
  a spot is a road tile and the road tiles round it, `tdelSpot`). How busy each road has been (`HEAT.flow`, `countTraffic`)
  is kept in the save (`S.heat`): the AI picks its raids by it (`aiRaid`), and a loaded game must raid the same.
- **What traffic costs (`TDELAY`, `trafficCost` in js/sim.js):** each tick `moveAlong` compares how far a road robot
  went with how far it would have gone in free flow (no junction crawl, no oncoming slowdown, no waiting) and puts the
  time lost, in whole milliseconds, on the tile: `S.tdel` holds four numbers a tile (all, junction crawl, waits to cross,
  charged to the junction waited for, oncoming), and each colony's `P.trf` its road time, time lost, Hauler trips and
  their time (from `task.t0`). All fade by 1/`TDELAY.fade` a second (`trafficCostFade`; a time constant of about two
  minutes). Simulation state, meant to feed route costs later: kept in the save (sparse), checked by `checkSave`, in
  `hashState` through `S.tdelSum` and `P.trf`; a save from before starts at 0. **Logistics** (`logisticsLine`, in the
  Traffic map's banner and the Economy panel's Whole economy tab): the Haulers' average trip and the share of road time
  lost. **Traffic advisor** (`trafficAdvise`): every `TDELAY.scan` s, a person's worst spot costing `TDELAY.advise` s a
  minute or more gets a warning, at most once every `TDELAY.every` s (`P.tAdv`); clicking it goes there and opens the
  road's panel. **One-click fixes** (the road panel's Traffic section, `roadTrafficHTML`/`roadFix` in js/ui.js; open
  from a tag, a road clicked with the Traffic map on, or any road of yours): Add light and Overpass (the Junctions
  order), Make one-way / one-way pair (the straight stretch, `roadStretch`, and a parallel road 2 to 4 tiles off,
  `roadPairOf`, both in js/world.js for any colony p since Dec 11 2026, so the rival's think can ask too; `roadDir`), Pave to asphalt (with a Roadworks; `paveMark`). Estimates: a light saves the junction
  crawl, an overpass the crawl and the waits, one-way the oncoming loss, asphalt the stretch's flow × (1 − 2/2.75).
- **Rail network map:** **Rail network** in the Paths banner (`#banner-railnet`, **Shift+L**; shown on the Rail and
  Signals tools, or once you have a Rail Station; one of the three maps at a time, `setRoadMap('rail')`, `R.railMap`):
  `drawRailNet` (js/render.js) colours your track by network (`railNet().comp`, the stretches trains run on, from
  `railNetInfo`, kept a second at most and rebuilt when the track or the buildings change), others' track grey, and rings
  each of your Rail Stations in the colour of each stretch at its platforms (`railComps`; two rings when it touches two),
  red and dashed when no track reaches its platform. The banner's key (`railNetKey`, js/ui.js) counts the stations each
  network joins and the ones alone or with no track. Looks only. To join two networks' stations: **Lay track to…** (T)
  on one's panel, then click the other (see Route to).
- **Goods flow map:** **Goods flow** beside it in the Paths banner (or **Shift+T**; one of the two maps at a time,
  `setRoadMap`) draws what each road and track tile has carried over about the last minute: a line along the road,
  wider the more goods went over it (five widths, `GFLOW_STEPS`: past 2, 5, 12 and 25 goods a minute), coloured by the
  good most of them were (`GOOD[g].color`), on a dark edge, red where bots stand in a jam (`HEAT.jam`, only read). A
  dashed ring in a good's colour marks a factory of yours idle for want of it (`flowStarved`), and the banner's key
  (`goodsFlowKey`) lists the goods on the move and how many factories wait. It is display only and outside `S`
  (`R.gf`, not saved, never read by a rule): `sampleGoodsFlow` (in `render`, every few frames, while a game is on) adds
  the goods aboard each of your moving robots times the distance it went since the last look to its tile's count for
  each good (a `Float32Array`, tiles × goods), and twice a second `fadeGoodsFlow` lets them fade with a time constant of
  a minute of game time (`GFLOW_FADE`) and works out each tile's total and main good. Only tiles in view are drawn, one
  stroke per good and width.
- **Highlight a resource** (`js/reshl.js`; the owner's request, Dec 20 2026: find where a resource lies on a big map, for
  planning; **Shift+X** from the map, `SHIFT_KEYS.x`, `rhlCycle`, or the **FIND** tag at the minimap's lower left, `#mm-res`,
  over the camera spots' pips): the picker (`#rhl-pick`, under the minimap; `rhlPicker`) lists every kind of deposit the
  map has (`RHL_KINDS`: Ore, Crystal, Stone, Fiber, Bloom veins, Oil seeps, Uranium, Fertile soil, Scrap) with what's left
  (`rhlTotals`: `S.amt` summed; found seams, `seamFound(s, ME)`, add to Ore and Crystal; fertile soil counts open tiles;
  scrap its Alloy). Picking one (`rhlSet`; picking it again, or **Esc** via `rhlEsc` in `escapeKey`, turns it off) groups
  that kind's tiles into fields (`rhlGroup`: tiles within 2 of each other; whose land, `foes(owner, ME)`), regrouped at
  most once a second while it shows (`rhlData`, `RHL_EVERY`; under 1 ms on an Immense map). The minimap (`rhlMini`, at
  the end of `minimapOverlay`): a dark veil over everything, the kind's tiles bright and enlarged, each field ringed (red
  on a rival's land); hovering a field shows what it holds (`#rhl-tip`), and a click near one centres on its middle. The
  map (`rhlOver`, before the command view): each deposit in view outlined with a pulsing glow (dashed red on a rival's
  land), each field tagged with what's left (zoomed out, or tilted by `natureTiltAt`, a ring instead of outlines), and
  up to `RHL_ARROWS` (4) arrows at the screen's edge to the nearest fields off it, with their distance, kept clear of the
  bars and the minimap (`RHL.mmRect`); a click on one (`rhlGrab`, from `mapGrab`) centres on the field. No fog of war, so
  nothing hidden is shown. Display only: it reads `S` and writes nothing (`hashState` untouched; each player's own in
  multiplayer and co-op). Mission: Frontier's second goal (`findres`, counted from `RHL.found`). Test:
  `node tools/reshl-e2e.js OUTDIR` (an Immense map in the browser: the picker, the minimap, the outlines, the arrows and
  their clicks, Shift+X and Esc, the state hash untouched, and the frame cost on and off).
- **Terrain routes** (`js/routes.js`; **Shift+R** from the map, or the **ROUTES** tag on the minimap, `#mm-routes`;
  `SHIFT_KEYS.r`, which gives Shift+R back to turning an Orbital Lift while one is being placed): an overlay of the
  terrain with a card (`#rt-card`, bottom left; above the selection and group bars while they show, `rtDodge`) to switch the mover between **Ground**, **Aircraft** (**Spacecraft** on a
  map with `asteroids`, `orbital` or `space`, `rtSpace`) and **Ships**. Display only: it reads `S` and writes nothing
  (`hashState` is unchanged).
  - **Ground** (owner, Dec 12 2026: a plain "can robots walk from my base to there" check): walkable ground shaded
    green, the rest dark; cliff edges between walkable tiles that `canStep` refuses, orange at one level, red at two or
    more; Ramps striped, fords dotted, bridges and tunnels outlined. **Pointing:** while it is open on Ground in the
    normal view (`rtPointing`), a left click on the map that isn't a drag sets the target tile (`rtPoint`, from
    `onPointerUp` in `js/input.js`; it selects, deselects and orders nothing, a left drag pans instead of boxing);
    right-click or Esc clears it (`rtClearTarget`). `rtWalk(me, goal)` is a plain breadth-first search from the tile of
    your Command Base over `rtStep` (`walkable` and `canStep`, the four orthogonal neighbours): existing Ramps, fords,
    bridges and tunnels count, nothing is added or assumed, buildings are ignored, and any way found is shown (not the
    best one). No `findPath` and no army options. The way is a dashed yellow line with its length in tiles; no way, a red
    × on the target and "No way on foot from your base" on the card. Worked out again only when the target, your base's
    tile or the terrain (`rtTerrainKey`, a hash of terrain, levels, ramps, roads and fords; looked at once a second)
    changes. There are no approach routes, gates, links or back doors on Ground any more.
  - **Aircraft and Ships** (`rtAnalyse(me, mover)`, `rtOrigins`, `rtTargets`): Aircraft, straight lines from rival
    Airfields and bases to your Command Base and (from the nearest origin) your Bot Foundry, Keep and megastructures (3
    targets at most), covered only by a Flak Gun. Ships: from rival Ports' docks over open water (`rtSeaRoute`) to the
    nearest water beside your land. **Back doors** (`rtEntry`): the first tile of a route in your land, and the
    `RT_DEPTH` (6) tiles from 2 before it: covered by a defence in reach (`rtCoverMap`: for ships Pulse Turret, Keep,
    Minigun Nest, Mortar Pit, Disruptor Tower, a manned Bunker; an amber warning if they have no ammo, `gunReach`), or a
    manned garrison other than the Command Base within `RT_GARRISON_R` (5). Otherwise a red warning; **Show** on the card
    steps through them (`rtShowNext`). Worked out at once on opening or switching, then at most every `RT_EVERY` (3)
    seconds of render time when `rtSig` (terrain, roads, land, buildings standing and built, garrisons) has changed, or
    every 15 s regardless.
  - The shading and edges are baked into one canvas (`RT.layer`, up to 12 px a tile) when the terrain changes and drawn
    scaled each frame (`routesGround` under the buildings); the way, routes and warnings are drawn live (`routesOver`).
    `node tools/routes-test.js` checks it headless: a way found, none up a cliff with no Ramp, one up an existing Ramp,
    buildings ignored, `hashState` unchanged, and the Aircraft and Ships routes.
- **Logistics gaps (Nov 28 2026; `tools/logistics-gaps-test.js`):**
  - *Priority is delivery order.* `dispatch` already sorted its requests by `prioRank`; now a far Rail Station or Depot
    stocking itself for a High building it serves (`c.railBy`, `servesHigh`) asks as urgently as that building, and a
    Cargo Plane's next run (`airSupplyRun`) scores a High place 60 more, a Low one 60 less.
  - *Hold at most* (`b.cap`, `ORDERS.cap`, `setCap`): any store but the Command Base, a Fuel Tank and a Trade Terminal
    (`cappable`) can cap each good at one of `CAP_STEPS` (5–150; none by default). `storeCap` is never under the store's
    own supply order; `storeTakes` needs room under it (`capRoom`; `storeWants` is the old test without it), `assignHaul`
    never loads past it, `keepOf` keeps what a far store stocks automatically under it, and `dispatch` step 5 sends what
    is over on to other storage.
  - *Garrison supply orders* (`GARRISON_KEEP`, `garrisonKeep`, `garKeep`): an Outpost (20 Ammo), Bunker (12) or Keep (40
    Ammo, 15 Crystal) takes `ORDERS.keep` for those goods only (`setKeep` refuses others); `needsOf` asks for the order
    on top of what its warbots ask for. A Fuel Tank already had *Keep at least*.
  - *Why short?* (`whyShort`, `whyConsumer`, `starvedGood` in `js/insight.js`): a building that uses goods up (garrison,
    gun, Fuel or Repair Station, Roadworks, Silo, a store with supply orders) says why it has none, down the supply chain
    like *Why idle?*; with every reachable store capped, `outWhy` says so; where the carriers are busy, it suggests High.
  - *Shortage warnings* (`starveAlertTick`, `STARVE_ALERT`): 45 s without a needed good, nothing on the way: a warning
    with why, one a good every 5 minutes, one every 30 s. A message with a place is clickable all over with a mouse
    (`goToAlert`: camera there, the panel of your building there open); so are Messages' Go and J.
  - *Line traffic* (`b.ln`, `LINE`, `lineNote` in `doHaul`, `lineTick` once a second, `lineStats`): each Rail Station and
    Depot counts goods unloaded or loaded there by a Freight Train, Road Train, Freight Truck or Tanker, a minute at a
    time over 5 minutes, and the seconds the store waited (short of a good it keeps, `needsOf`'s keep entries, with none
    on the way). A Depot counts the seconds a vehicle was on a trip to or from it (`L.w`, `busy`). A Rail Station counts
    its line's Freight Trains (Dec 6 2026; before, any vehicle's trip counted, and the owner's front station read 100%
    busy from Tankers while its trains stood parked half the time): each second the trains that can reach it (`L.c`),
    those with a task (`L.t`) and those of them at a red signal (`u.rwaitT`, `L.s`), so `busy` is the share of the
    trains' time at work less red signals and `sig` the share at red; a truck's or Tanker's trip there counts apart
    (`L.v`, `road`). The arrays are made the first time (an older record keeps `L.w`, read as before until it rolls out).
    Shown in its panel (`lineText`: "another Freight Train would carry more" at 85% busy, "a passing loop or double track"
    at 25% at red) and the Economy panel's **Lines** tab (`ecLinesHTML`: trains busy, at red, trucks).
  - *The rival* (`aiLogistics`): while it has Ammo to spare (`AI_AMMO_RICH`: 30 or more held, until under 12;
    `P.ammoRich`, hashed) its Keeps keep 16 Ammo and its Bunkers 6, and the orders go again once it is short (set from
    its first Ammo Plant on, they lost a Settler rival on Standard 21 a won game); no order on a Fuel Tank (20 Crude was tried:
    its Tankers shuttled Crude to and fro and a won game ended 15 minutes later); a Depot 12+ tiles out holds at most 20 Ammo; a Keep or Bunker with warbots
    in it, under 4 Ammo held and coming, with an enemy within 8 tiles, goes High (`b.aiHot`) until no enemy is near.
  - New state (`b.cap`, `b.ln`, `b.aiHot`; and `b.keep`, `b.prio`) is hashed (`hashState`) and checked on load
    (`checkSave`); saves without it load as before.
- **The Barracks (Nov 29 2026; `tools/barracks-test.js`):** `BDEFS.barracks`: 6 Cement, 2 Fiber, built in 10 s, armor 20,
  `garrison` 25, `ammoStock` 8, `terr` 0, `mil` and `barracks`, Defend tab key C. A garrison everywhere a garrison
  counts (Station here, Keep here, When enemies come near, the rally point `rallyPostOf`, an Army Group's home
  `agHome`, supply orders up to 30 Ammo in `GARRISON_KEEP`, recharging and reloading, attack and rally sources, Repair
  trips, Move building, Dismantle, the Army and Your robots views), and nowhere a land-holder or a defence:
  `landFort(def)` (`mil` and `terr` > 0: the Command Base, Outposts, Keeps, Drop Outposts, a Crawler) is what claims a
  ring (`computeTerritory`), keeps 4 tiles from other forts (`canPlace`), can't be moved (`movable`), isn't cut off
  and is captured; the Bunker and Barracks are `wrecksFalling`: `captureBuilding` wrecks them and the robots inside
  walk out. It goes only inside your border (`landRule`), and isn't a pass-through tile like an Outpost. Its art is the
  Rack Yard (`barracks@T`, B3D, with morning, evening and night sets; ART_GUIDE Batch 47, `renderer/b/barracks.js` v=c).
  - *The rival* (`aiBarracks`, Medium and up, every 15 s; `AI_BARRACKS`): the army it means to gather (`P.massFor.need`
    while it masses, or its whole army once that is twice its attack threshold) against the room of every garrison
    within 12 tiles of its front fort (its land fort nearest the enemy Command Base on its home ground). More than 4 past
    it, it wants a Barracks there (`P.barWant`, hashed; up to 2, one site at a time), placed 4 tiles from that fort on the
    side away from the enemy (`aiSearchSpot`); its warbots fill the garrisons nearest the front first (`goGarrison`), so
    the army gathers in it, and a march draws on it (`aiSpare`). It stocks one with 10 Ammo while it has Ammo to spare
    (`AI_GARRISON_KEEP`). It doesn't march on a Barracks (no land to take).
- **Troop Carriers (Dec 1 2026; the owner's design; sim.js "Troop Carriers"; `tools/troop-carrier-test.js`,
  `tools/troop-carrier-audit.js`):** `BOTS.carrier` (`troop`, `truck`, `offroad`, `offSlow` 0.55; speed
  `WORKER_SPEED` × 1.75, hp 22, 3 rounds of parts, 8 `seats`, army robots and Workers: `carrierRider`), built in a Barracks'
  **vehicle bay** (`BDEFS.barracks.yard` ['carrier'], `yardOpen`: `bayOf(b)` under `TROOP.bay` 3; the shared yard,
  `updateYard`, Haulers bring the parts; never at a Bot Foundry, `FOUNDRY_ORDER`). Its home is the Barracks (`u.home`;
  lost, the nearest with room). Parked inside it mends `TROOP.mend` hp/s and fills up from the `TROOP.fuel` (4) Fuel
  the Barracks keeps for it (`needsOf`; none there and the tank low: off to the nearest Fuel, `findFuel`). It burns
  Fuel like a truck (`TRUCK_BURN`) but is light: no `TRUCK_ROAD` on plain road, so about twice a warbot's pace on any
  road, `EXPRESS.truck` on Express lanes (`laneSpeed`), `offSlow` across open ground (1.16 t/s against a warbot's 1);
  heavy for earthworks (`EW.heavy`); no Ferry, no Ropeway. Its own update (`updateCarrier`), out of `foeSweep` and
  `safeHaul` (it keeps out of danger its own way).
  - *Rides* (`S.rides`, saved, hashed, checked by `checkSave`): `{ id, owner, g, b, cs, us, px, py, dx, dy, tx, ty, ph
    ('meet', 'go', 'man'), t, t0, tl, est, tw, tr, man, why }`. A carrier on one has `u.trip`, `u.tripAt` (at the
    pick-up), `u.tripGo` (its place in the convoy); its riders are aboard like a Ferry's (`u.aboard`; their `ferryWait`
    `{ ferry, car: 1, manual: 1 }`, `inside` its Barracks, out of sight and reach; `ferryPassenger` moves them with it and
    kills them with it) and keep their task as `{ type: 'carry', ride, keep }` (`keep`: the task they had: a group's
    flag, a garrison, an attack), back to it once out (`unCarry`; one no longer valid: home, `callBack`); `u.rode` keeps
    a robot out of rides for `TROOP.again` s. `cancelTask` cancels a carry's `keep` too; `rallyMembers` and
    `cleanRallies` count riders on their flag.
  - *The decision* (`rideOffer(owner, us, tx, ty, gid, least)`): the robots round the one with most others within 10
    tiles; their walk `W` (their own route, `squadRoute`) and its time at the slowest one's pace (`walkTime`, plus the
    column's length in single file); the drop: the last tile of `W` with nothing within `TROOP.pad` (2) on the danger map
    (`rideHot`: an enemy gun's reach with `DANGER_PAD`, enemy warbots, the Murmur; a rival's own danger spots) and no
    enemy building in the way, 2 tiles back, `TROOP.short` (4) before the end; the pick-up: the first road tile of the
    first 8 of `W`; the nearest Barracks with a free carrier (`carrierFree`: parked, `TROOP.go` Fuel, half health) whose
    carrier can drive there and on to the drop by `carrierRoute` (`opts.safe`: closed to every gun's reach; `avoidFor`:
    dear near enemy warbots). Ride time: the carriers there (or the robots, if later), `TROOP.board`, the drive
    (`carrierTime`, by surface), `TROOP.unload`, the walk from the drop. It rides only if that is at most
    `TROOP.ratio` (0.8) of the walk and saves `TROOP.gain` (12) s; the nearest to the pick-up, as many as the free
    carriers seat. `TROOP.min` (28) tiles at least.
  - *The ride* (`rideTick` every 10 ticks, `rideStep`; `updateCarrier`, `carryWalk`): carriers drive to the pick-up,
    robots walk to the nearest carrier with a seat and board within 3.5 tiles (`boardCarrier`); off once all are aboard,
    or `TROOP.wait` (20) s after the first carrier got there (stragglers walk), staggered 0.8 s apart. A robot hurt, or
    with an armed enemy within 5, gives up the ride. The convoy's watch (`carrierDanger`): an armed enemy within
    `TROOP.foe` (8) or danger where it stands, or danger within `TROOP.look` (12) tiles of its route ahead (padded),
    and every carrier lets its riders out where it is (`rideShort`, `P.stats.tcShort`) and drives home; at the
    pick-up, danger calls the ride off. A group's flag moved nearer the convoy than the drop: out there. At the drop
    each carrier lets its riders out round it (`carrierUnload`, `carrierSpots`) and goes home (`carrierOff`). Lost
    (`carrierLost` from `killBot`): its riders go down with it (`P.stats.tcLost`, `tcRiders`; a message, once in 20 s).
  - *Who asks*: an Army Group (`agRide` in `agTick`, every `TROOP.check` s, 3 times that after a no; any order but a
    Raid, not with `g.walk`: its panel's **Ride carriers**, order `agRide`): its units holding its flag, free, not
    fighting, `TROOP.min` or more from it (so a far order, a Follow of a group that rode, and recruits from the Reserve
    marching out alike); a group recalled (`agRecall`: its rides end, its units ride home to their garrisons if quicker,
    `rideHome`), and by hand Recall all, C on selected warbots, a flag called back and a right-click on a garrison
    (`rideHome`) or on far ground (`farRide`), as for the Troop Car below; a rival's marches (`sendToRally` with `rear`, 3 at least) and its robots heading for a far garrison
    (`aiCarriers`). `agDoing` says **Boarding** / **Riding Troop Carriers**.
  - *Workers* (Dec 7 2026, the owner's ask): `workerRide`, for a Worker setting off on a `RIDE_JOBS` job (a site, a
    building to staff or mend, back out to its far Depot) `TROOP.min` or more off, tries the train first
    (`railRideOffer`, with a Troop Car about) and then the carriers (`rideOffer`, only with a free carrier about:
    `carriersFree`, cached a tick; after a no, again in 30 s: `t.rcT`). `rideOffer` times a Worker's walk by its own
    way and pace (`riderRoute`, `riderTime`: slow off the road; no column). A Worker keeps its task (its job stays
    claimed) and has `u.tcr` (the ride's id; saved, hashed, checked by `checkSave`; not `isIdleWorker`): the tick loop
    walks it to the pick-up (`carryWalk`; it gives up with its job gone, hurt or an armed enemy near), it boards and
    rides as the army does (`P.stats.tcWk`), and once let out (`unCarry`) `riderResume` sets it off for the job. Rivals'
    Workers ride by the same rule.
  - *By hand* (orders `command` with `carrier`, `tcDrive`, `tcHome`, `tcWorkers`): robots picked and a right-click on a
    carrier out on the map board it (`orderBoardCarrier`, Workers among the ids too; a ride with `man`, waiting loaded
    at `ph` 'man'); its panel's **Take Workers aboard** (`#sh-tcwk`, **E**; `orderCarrierWorkers`): your Workers within
    `TROOP.reach` (10) tiles of it, free ones first, then the nearest, off their jobs. Its panel open, a right-click (or
    **Drive somewhere**, mode `tcgo`) drives it there (`orderDrive`, the same watch): army robots get out and hold there
    (a flag), Workers are free there for work, and it goes home; empty, it waits there (`task` 'wait'). **Home to its
    Barracks** (`orderCarrierHome`).
  - *Interface*: the Barracks panel's **Vehicle bay** (the yard rows, `renderBay`: each carrier, what it's doing, its
    Fuel, Open); a carrier's panel (`carrierDoing`: parked, driving out, taking on riders, carrying N, driving home;
    Aboard N of 8); a Worker's line says **Walking to / Riding a Troop Carrier** (`botActivity`, `wfWhat`); the group panel's **Ride carriers** On/Off (`#ag-rides`). Drawn from its art (`drawCarrier`; ART_GUIDE,
    The Troop Carrier, the owner's B "Drover"): `carrier@<team>-f0..3` driving with the canvas cover shut,
    `carrier-open@…` empty with it rolled up (`carrierFrame`, by `u.aboard`), brake/boost overlays, `carrier-headlights`;
    one amber lamp lit on the cover a rider (`drawCarrierLamps`, `CARRIER_LAMPS` = the scene's `lamp0..7` marks); parked
    ones across their Barracks' front at 0.62 size; `drawCarrierCode` stands in while the art loads.
  - *The rival* (`aiRides`, `aiCarriers` in ai.js; Commander and Warlord; Settler to Colonist never): with its foe's
    Command Base `TROOP.aiFar` (50) tiles or more off, from `AI_DEFENCE_AT`, every 10 s (`P.tcT`, hashed): no Barracks
    and an army of its threshold, it wants one by its front fort (`P.barWant`); `TROOP.aiPer` (2) carriers at each
    Barracks; its robots on their way to a far garrison ride (`rideHome`, 3 at least); its marches ride (`sendToRally`).
- **Train cars (Dec 4 2026; the owner's design of Dec 1; sim.js "Train cars"; `TRAIN_CARS` in `js/defs.js`;
  `tools/train-cars-test.js`):** a Freight Train takes a **Troop Car** and a **Tank Car**, one of each, fitted like armor:
  ordered on its panel (order `trainCar`, `orderTrainCar`: **Fit a Troop Car** `#sh-ttroop`, **P**, 6 Alloy 4 Chips; **Fit
  a Tank Car** `#sh-ttank`, **K**, 5 Alloy 4 Cement; one on order at a time, `u.carOrder`), paid from storage (on credit when short: see below) and
  coupled on at the next Rail Station it stops in with nothing aboard (`fitTrainCar`, `fit` 12 s; a train with an order
  and no job runs to the nearest station, `trainToFit`). `u.cars` `{ troop, tank }`. Each takes a goods wagon's place:
  `botCarry` less `share` (14) a car, 56 → 42 → 28 (boxes 7 → 5 → 4). Drawn from 3D art (`drawTrainCarArt`, `trainCarAt`:
  the Troop Car right behind the locomotive, an olive coach with a team band and a window lit for every two riders,
  `TROOP_WINDOWS`; the Tank Car last, a silver tank with a dome ringed in team light, hoops, a hazard band and a gauge in
  its load's colour drawn in code; ART_GUIDE Batch 49; `drawTrainCar` draws them in code while the art isn't in). The panel's **Cars** section (`refreshTrainCars`) and rows (`trainCarRows`: seats taken, what the tank holds).
  - *The Track Layer* (Dec 9 2026, the owner's design: plant a forward base by rail; sim.js "Track Layer";
    `TRAIN_CARS.layer`: 6 Alloy 6 Cement, `rate` 1.5 s a tile, hopper `hold` 30 Cement 8 Alloy 4 Fiber, `ramp` 5 s to put up a Ramp; `CAR_KINDS`, `CAR_NAME`,
    `TRAIN_UP_KS`). A third car, **Fit a Track Layer** `#sh-tlayer` **J** (a train can take all three: 14 goods), wagon 2
    (`trainCarAt`; rendered in 3D, ART_GUIDE Batch 51: `drawTrainCarArt` picks its art by its hopper's Cement (`layerFill`: sleepers full, half, gone), lays its rails over while it has Alloy and swings its gantry while it lays (`layerSwing`); `drawTrainCar` draws it in code while the art isn't in). Planned track (`S.railPlan`, Paths → Rail) joined
    side to side to a line a Track Layer runs on (`layerPlans`: from `S.planQ`, cached a tick, the comps of `layComps`) is
    left for it: `settlePlans` keeps it queued, unpaid (`layerClaims`; bridge tiles too, unless `layFits` says the span costs more than the hopper holds), and so is an unbuilt Ramp site on it (`layerRamp`: `ORDERS.paths` holds `settlePlans` with `settleHold` while it places the drag's Ramps, so they aren't paid from storage before the track is planned). The train runs task `lay`
    (`doLay`): `load` (to its home station, `hopFill` from that station's stock then storage; Fiber only up to what the Ramps on its plans still owe, `layerRampNeed`), `go` (to the track tile
    beside the nearest planned tile, `layFront`), `lay` (`rate` s, `railBlocked` checked, `railCost` paid from `u.hop`,
    `setRail`), `ramp` (`layRampUp`: the Ramp site ahead, `site`: `stillOwed` paid from `u.hop` into it, `b.deploy` set, `progress` over `ramp` s, `completeBuilding`; then it lays on over it), `wait` (only spans too dear for the hopper left: `layWait` tells its owner once), `home` (all laid). It starts by
    itself when free (`layAuto`, once a second) unless **Stop laying** (`u.layOff`); **Lay track** `#sh-tlay` **G**
    (`ORDERS.trainLay`, `orderLay`, `layWhy`; the Trains panel's `trains` takes `lay` too). A refit or removal ends the job
    (it goes to the yard); removed, its hopper goes back to storage (`layerEmpty`). Saved (`u.hop`, `u.layOff`, the task),
    checked by `checkSave`, hashed (-95). Stats `laid`. Test: `tools/rail-forward-test.js` 3, and 6 (a line up a one-level cliff with a drag-planned Ramp and over a three-tile water gap, laid end to end by the train alone; a Ramp off its plans is paid from storage).
    *Deploy station*: **Deploy station** `#sh-tdeploy` **H** picks a tile on the map (mode `deploy`, `startDeployPick`,
    `deployPickAt`) for `ORDERS.trainDeploy` (`orderDeploy`, `deployWhy`): track on its line (the spot beside it is
    `stationSpot`: straight on past the end of the track first, then its sides, `canPlace`) or a tile beside it. Task
    `lay` ph `build` (`doDeploy`): loads `BDEFS.station.cost` from its station if its hopper is short, runs to the track
    tile, `placeSite`s the station with its goods in (`b.deploy`: no road needed, `needsRoad`), and builds it itself
    (`progress` over `buildTime`, then `completeBuilding`: it joins the line, `railThru`). Stats `deployed`. Test:
    `tools/rail-forward-test.js` 4, and 5 end to end (27 tiles laid into empty ground, a station deployed, a Worker and
    a Hauler based there ride up by Troop Car, lay its road and build a Depot from goods carried out of the station).
  - *Haulers ride too* (Dec 9 2026, the owner's ask): `trainRider` takes an empty Hauler, two seats (`trideSeat`,
    `trideSeats`: joining a ride, filling the band and boarding count seats, not riders). `haulerRide` (from
    `updateWorker`, like `workerRide`) offers a ride to a Hauler setting off empty for its base or a far pickup
    (`railRideOffer`, the same rule). A Hauler's doors are road tiles (`stationDoor(s, z, road)`), it is let out onto the
    road round the drop (`trainUnload`), and with no road from it to where it's going its drive counts as endless
    (`tw` Infinity: every ride pays). `haulerOut`: a Hauler based at a station whose roads aren't joined to its own
    (`crewTo` bases it only if a Troop Car line joins the two; `goHome` asks again while it waits). Stats `trHl`,
    `trHlRode`. A rider walking to its station isn't idle for dispatch (`isIdleWorker`: `u.trr`). Test:
    `tools/rail-forward-test.js` 2. Freight Trucks and Tankers ride the same way, empty, four seats each
    (`trideSeat`; `roadBase`, never a Road Train; stat `trTkRode`): `tools/rail-forward-test.js` 7.
  - *The Tank Car* (`hold` 24, one liquid at a time): a liquid fits only in the tank (`carryOf`, `assignHaul`: the main
    good or one of a mixed load's, `trainTank`, `trainLiquid`), pumped (no handling time, never boxed: `handleTime`,
    `u.bx`). A line with a tank train (`tankLine`, per tick `carsNow`) stocks Crude and Fuel like any good: `railPlan`
    keeps them at the far station for the buildings it serves and at the home station for it; `dispatch` sends a tank
    train (`take(…, 'tank')`) with the liquid and the station's other wants, or adds the liquid to a dry run; spare Crude
    and Fuel go home (`trunkRuns`, `trainBackhaul`), and Tankers leave those runs to the train (`lineTakesHome`: a
    Tanker's `backhaul` too). On such a line Fuel Stations and Generators touching a station are joined by conveyor
    (`stationLinks`) and the conveyors pass liquids (`stationStep`), and a station's **hose** takes the Crude or Fuel of
    a maker (an Oil Pump, a Bio Farm) up to `STATION_PIPE` (2) tiles off (`pipeStation`: the nearest such station, the
    lowest id on a tie; `stationStep` a unit a second, as the conveyor; the output step sends no Tanker for it, nor for
    a touching maker's). On the owner's Long haul save (minute 70, 8 minutes on) its 3 Tankers spent 97% of their time
    on the road, half of it empty, hopping 2 tiles from a pump to the far station from up to 58 tiles away; with the
    hose 36%. A station holding Fuel refills trucks and Fuel Stations round it as any store. Destroyed with a load
    (`killBot`): `fuelBlast` `BLAST.tankcar` (0.9 + 1.1 × how full; 6 to robots, 4 to buildings), its goods still spill;
    a loaded Tank Car in another blast goes up after (`blowAt`). `P.stats.tankMoved`.
  - *The Troop Car* (`seats` 24, army robots that walk, Workers, Agribots, Pavers, Graders, and empty Haulers, Freight
    Trucks and Tankers: `trainRider`; seats `trideSeat`: a Hauler or Paver 2, a Freight Truck, Tanker or Grader 4, others 1). `railRideOffer(owner, us, tx, ty, gid,
    least)`: the robots round the one with most others near (as `rideOffer`); their walk (`riderRoute`, `riderTime`: a
    Worker at `OFFROAD_SLOW` off the road; an army column's length on top); stations: the two nearest them and the two
    nearest where they're going, joined by track, the walks to and from them under 0.6 of the straight way; each pair
    with its waiting tiles (`stationDoor`), no danger at either (`rideHot`, mask 5, the drop padded) nor on the line
    (`railRoute`, every tile); a train: a ride from there to there still boarding with seats (joined), or a free train
    with a Troop Car (`trainFree`: nothing aboard, no job or a pick-up not yet made, which is called off), the nearest
    three, its time to the station by `railTime`, or a train with a Troop Car on a freight run from there to there
    (`R.hl`: its haul kept; its time: to the station, there now, or on to the drop and back), which waits in the station
    for riders on their way (`trideHolds`, from `doHaul`, `TROOP.wait` s at most), sets off with its run and lets them
    out at the next station it stops in (`trideHaulStep`; it leaves with nobody: they walk). No way on foot at all: the
    train if one goes. Ride time: the later of the train and the walk there, `TROOP.board`,
    the rail time, `TROOP.unload`, the walk on; the train's times count the waits behind other trains (`railWait`,
    `RAIL_WAIT`: `per` s for each other train out on the route, plus its time at a red signal up to `red`, and the
    stations' red-signal share, `lineStats` sig up to `sig`, on the line's time; nothing on an idle line); it rides only by `TROOP.ratio` and `TROOP.gain`, `TROOP.min` tiles at least.
    Rides are `S.trides` (saved, hashed, `checkSave`): `{ id, owner, g, tr, a, b, us, tx, ty, ph ('meet', 'go'), t0, tl,
    est, tw, tt, why, hl }`; a rider has `u.trr` and keeps its task: it walks to the station (`railRider`, from the main loop),
    boards when the train is in (`boardTrain`, aboard as on a Ferry: `ferryWait.car`, out of sight, dies with the train),
    and once let out (`trainUnload`, round the station on the target's ground) carries on (`riderResume`: a Worker sets
    off for its job again). The train runs task `pass` (`doPass`, `trideStep` three times a second): to the station,
    waits for riders (`TROOP.wait` s after it got there; stragglers walk), runs to the drop. Its watch (`trainDanger`):
    an armed enemy within `TROOP.foe` or danger where it stands, or danger `TROOP.look` tiles ahead, and it stops and lets
    them out (`trideShort`). Lost with riders (`trainLost`): they go down with it, its owner told. Who asks: an Army Group
    (`agRide`, now `anyRide`: the train first, then Troop Carriers; its **Ride carriers** Off keeps it walking by train too),
    army robots sent to a garrison (`rideHome`: a group recalled, **Recall all**, **C** on selected warbots
    (`recallBots`), a rally flag called back, a right-click on a garrison or the Command Base (`orderStation`)), army
    robots right-clicked to far ground (`farRide` from order `command`: the order's new holders `TROOP.min` or more from
    it; not a Follow), a rival's marches (`sendToRally`), a Worker setting off for a far job (`workerRide` in
    `updateWorker`: `build`, `staff`, `fix`, or a based Worker going `home` to its Depot, checked once in 10 s a job; the
    job still goes to the nearest Worker by walk), an **Agribot, Paver or Grader** setting off far for its job (`crewRide`,
    `CREW_RIDE`, the owner's ask of Dec 10 2026: a `staff` task going to or back to its building, a Paver's lay trip
    `t.lay`, a Grader's `build` (by hand too, `gJob`) or `gpark`; looked at again at once on a new leg, `t.rrK`; let out,
    `crewResume` routes it on to the tile its job is worked from; `orderGrader` takes one off a ride it was walking to,
    `graderOff`; a rider burns no charge, so a ride never costs a Grader more than the walk `graderNeed` counted;
    `riderTime` uses a Grader's `offSlow` and a Paver's full pace out laying road; stat `trCrew`; `tools/crew-ride-test.js`). A new order lets a rider off (`readyForOrder`). Stats: `trRides`,
    `trArmy`, `trWk`, `trRiders`, `trShort`, `trLost`, `trLostRiders`. `agDoing` says **Walking to the train** /
    **Riding the train**.
  - *The rival* (`aiTrainCars`, `AI_CARS` in `js/ai.js`; Pioneer and up, once its line `P.rail` runs): every 20 s, a Troop
    Car on one train once `would` (3) rides would have paid (`railRideOffer` checks, at most every 20 s, as if a train
    with one were 30 s off: `P.trWould`, hashed), and a Tank Car on another (the same if it has
    one) while `users` (2) or more of the buildings the far station serves burn or refine Crude or Fuel, or a load of either waits there, each with its cost
    and `spare` to spare; its robots going to a far garrison ride (`rideHome`), and its Workers and marches by the rules above.
  - *Containers*: the cars are outside them: riders are not cargo, and the Tank Car is pumped (no handling time, no boxes);
    the goods wagons left box and handle as before.
- **Supplied by rail or Airship (Dec 9 2026; `byRail`, `byAir`, `onFedG` in the dispatch's unlinked check; `tools/air-supplied-test.js`, `tools/rail-forward-test.js`):** a built Rail Station on a railway with a station joined to home by road, and a Mooring Mast on an Airship-served line (`airLines`) whose far Mast is joined to home, are not `unlinked`; nor is any building in the road group of either. They also count as hubs for carrying by hand.
- **Train upgrades ordered short of goods (Dec 7 2026, the owner's ask; sim.js "Train upgrades on order before the goods are
  there"; `tools/train-upgrade-owe-test.js`):** armor, a car or the Streamliner refit is taken with storage short of its cost.
  `trainUpBuy`: all at once when storage has it; else the order gets `owe` `{ good: n }` (the whole cost), queues in
  `S.planQ` as kind `'u'` (the train's id) and `settlePlans` pays it in turn with plans waiting for goods (`trainUpPay`,
  a good an older plan is short of isn't spent on it; `plansWaiting(..).trainUps`). Until `owe` is gone the train works as
  usual (`trainRefit` false: not parked by `canWork`, no `trainToFit`, the fit functions skip it, `trainFree` still lets a
  Troop Car pick up); then it's fitted as before. `orderTrainStrip` on an upgrade still on order (`trainOrderOf`) calls it
  off (`trainUpCancel`): all that was paid back to the storage nearest the train. Panels: `trainOweText`,
  `trainShortText`, the Remove buttons read **Cancel the … order**, the Trains panel tags **waiting for …** and its bulk
  counts no longer refuse for short storage. `owe` is hashed (-86) and checked by `checkSave`. Rivals still order only
  what they can pay at once.
- **The Long Train (Dec 9 2026; the owner's ask; sim.js "Long Train"; `TRAIN_LONG` in `js/defs.js`;
  `tools/long-train-test.js`):** an optional, dear refit that doubles a Freight Train: **Refit as Long Train** `#sh-tlong`,
  **N** (order `trainLong`, `orderTrainLong`; 12 Alloy 6 Chips 6 Crystal 10 Cement, about twice armor), paid like the
  others (`trainUpBuy`/`trainUpPay`, on credit when short), fitted at the next Rail Station with its load off
  (`fitTrainLong`, 16 s; `u.longOrder` `{ t }`, then `u.long` 1), removed for half back (`orderTrainStrip` 'long').
  `TRAIN_LONG.mul` 2 times everything it carries: `botCarry` (112 goods; boxes follow, `boxSlots`), `trainSeats` (Troop
  Car 48: seats as before, Worker/warbot 1, Hauler 2, truck/Tanker 4), `trainTank` (48), `trainHopper` (Track Layer).
  Length: its wagons hold `TRAIN_LONG.tail` 6 tiles of track (`trainTailN`: `u.rtail`, so section claims, level
  crossings' `RS.eta`, a junction-to-junction section's fit in `trainAhead`) and `railRefuge` backs it `tail + 1` tiles
  clear; `trainBt` gives it 0.8× accel and brake, same top speed. Drawn with eight wagons (`trainWagonsN`; a car coupled
  double, `trainCarAt`). Exclusive with the Streamliner both ways; armor and cars allowed. Trains panel: **Make Long
  Trains** N (`tr-b-long`), tag, Remove. Hashed (-96), `checkSave`d; old saves load unchanged.
- **The Streamliner (Dec 5 2026; the owner's design; sim.js "Streamliner"; `TRAIN_STREAM`, `TRAIN_STRIP` in `js/defs.js`;
  `tools/train-cars-test.js` 10–14):** a Freight Train refitted for speed, like armor: **Refit as Streamliner**
  `#sh-tstream`, **L** (order `trainStream`, `orderTrainStream`; 6 Alloy 6 Chips), paid from storage (on credit when short), done at the next Rail Station
  it stops in with its load off (`fitTrainStream`, `fit` 12 s; `u.streamOrder` `{ t }`, then `u.stream` 1). Top speed
  `speed` (1.95) times a Freight Train's (about 8 tiles/s; a Maglev Pod 12.2), acceleration `accel` (2.2×) and braking
  `brake` (2×) (`trainBt`: moveAlong and `trainAhead` drive with it; a Ramp still `RAIL_GRADE`); `wagons` (2) goods
  wagons off (`trainWagonsOff`, `botCarry`: 28, 14 with a car), `hp` (10) off its health (`trainMaxHp` keeps the share),
  no armor (`orderTrainArmor` refuses, and the reverse), `cars` (1) car at most. Drawn from 3D art, the owner's pick "Needle"
  (`drawStreamlinerArt`: a graphite armoured dart with a knife-point nose tipped in hazard yellow and a team light spine,
  its goods cars and its own Troop Car and Tank Car 0.62 tiles apart, its headlights and brake lights; ART_GUIDE Batch
  50; `drawStreamliner` draws it in code while the art isn't in). Rides are timed at each train's own speed (`railTime(p, v)`, `trainSpeed`),
  and a train ride needs `TROOP.ratio` and `TROOP.gain` s saved, or a fifth of the walk on a trip under a minute
  (scripted, 12 warbots off the road: a Streamliner's Troop Car from about 36 tiles, a plain one's from about 56;
  Workers from `TROOP.min` either way). **Removing upgrades** (**Remove** on its panel: `#sh-toff-stream`, `#sh-toff-armor` **U**,
  `#sh-toff-troop`, `#sh-toff-tank`; order `trainStrip`, `orderTrainStrip`): `u.strip` `{ k, t }`, done at a Rail Station
  with nothing aboard and no ride (`stripTrain`, `TRAIN_STRIP.t` 8 s), `TRAIN_STRIP.back` (half) of its cost, whole goods,
  to the storage nearest; a Troop Car's pick-ups not yet made are called off. All saved, hashed and checked (`checkSave`).
  *The rival* (`aiTrainCars`): `railRideOffer`'s check also counts rides that would pay only with a Streamliner's Troop
  Car (`P.trWouldS`, hashed); once `AI_CARS.would` (3), it refits one train (not an armored one nor its Tank Car train) as
  a Streamliner, then fits it the Troop Car; `aiArmorTrains` leaves Streamliners be.
- **The assault run (Dec 7 2026; the owner's design; sim.js "Assault run"; `ASSAULT` in `js/defs.js`; tests
  `node tools/assault-run-test.js`):** an armored Freight Train with a Troop Car (not a Streamliner) takes warbots to a
  drop on the track. Its panel's **Assault run** (Q, `#sh-tassault`; `refreshTrainAssault`) or its row's button in the
  Trains panel starts `startAssaultPick` (mode `assault`): the army robots selected then (`assaultRiders`) ride, the next
  click on a track tile is the drop (`assaultPickAt`), right-click or Esc cancels. One lockstep order,
  `ORDERS.trainAssault(p, uid, i, j, ids)` → `orderAssault` (refusals: `assaultWhy`, also `trainActWhy(.., 'assault')`
  for the greyed button: "Needs armor and a Troop Car first." and the like; `assaultDropWhy`: the drop is track that is
  its owner's, on land it holds, or a foe's, joined to the train's line by `railRoute` with no danger map); the same
  button calls it off (`ORDERS.trainAssaultOff`, `assaultOff`: it backs out). The train runs task `{ type: 'assault', ph,
  x, y, home, us, at, dt, n0, quiet, cut, tg }` (`doAssault`): **gather** at its home station (`assaultHome`), the riders
  (`u.asr`, walked there by `assaultRider` in the main loop) boarding as on a Troop Car ride (`boardTrain`), `ASSAULT.gather`
  s at most, or straight on with whoever is aboard; **run** along `railRoute(.., null)` (`assaultGo`: no danger map, so
  past guns and onto a foe's track; `trainRouteCheck` skips its danger check for a run and calls `assaultCut` when the
  track ahead changes: another way, else on to the end of the track it still has, `cut`), up to `ASSAULT.guns` riders
  firing from the Troop Car's windows (`assaultGuns`: at enemy robots within `KEEP.fire` (4) tiles, like a Keep's slots, each its own Ammo and a warbot's shot, from
  `assaultCoach`, muzzle flashes); **drop**: stopped on the track, riders out over `ASSAULT.drop` s (`assaultLetOut`),
  each given an Army attack order (`orderAttack`) on the enemy building nearest the drop within `ASSAULT.aim`, else
  `orderHunt` on the nearest enemy robot, else `orderMove` where it lands; **hold** till its health is under
  `ASSAULT.back` of its most or no enemy within `ASSAULT.near` for `ASSAULT.quiet` s; **back** to its home station (or the
  nearest it reaches), where `assaultEnd` lets anyone left out and it returns to freight. Cancelling the task
  (`cancelTask` case 'assault') ends it the same way. Riders aboard die with the train (`ferryPassenger`). A red pennant
  and a blinking red lamp mark it (`drawTrainArmor`). Track ownership: trains already ran on any track (`railNet` ignores
  owners; only the danger map kept them out of a foe's base), and track inside a captured military ring already becomes
  the captor's with its roads (`computeTerritory`'s `wown` pass), so neither needed changing. *Rivals*: a Commander or
  Warlord on the march (`P.march`, `P.siegeAt`) with an armored Troop Car train of its own, idle or between runs, whose
  track joins a foe's within 8 tiles of the march's target, sends 3 to 8 of its warbots near the train's station on a run
  (`aiAssault`, every 15 s at most; it buys nothing for it). A rival meets a run with its guns and warbots; it never
  tears up track for it (its rail raids and `aiRailMend` are as before). Saved whole, hashed (`hashState`) and checked (`checkSave`).
- **The Trains panel** (Shift+U, `toggleTrainsSheet`; **Trains** in Your robots, `#pop-trains`; **All your trains** on a
  train's and a Rail Station's panel, `#sh-alltrains`; sheet kind `trains`, `openTrainsSheet`, `refreshTrainsSheet`;
  help topic `hs-trains`): every Freight Train of yours (Streamliners too; Road Trains and Maglev Pods take no upgrades,
  so they aren't listed), oldest first as **Train 1, 2…** (`myTrains`, `trainNo`). Each row: its line (the network of
  track it runs on, numbered and coloured as on the Rail network map: `trainLine` over `railNetInfo`), where it is (in
  the station so many tiles from the Command Base, between two stations, on the line to one: `trainWhere`), a state tag
  (`trainState`: Running, Loading/Unloading, Carrying riders, Assault run, Idle, Refit on order, Being refitted, Removal on order,
  Upgrade being removed) and `botActivity` in words, its load and riders (`trainLoad`), its upgrades (`trainUpTags`:
  fitted, on order dashed, being removed struck through); **Show** (the view to it, the panel stays) and **Panel ›**; and
  each order it can still take (Streamliner, Long Train, Armor, + Troop Car, + Tank Car, Assault run: `startAssaultPick`, Remove …), faded with the reason as its
  reason written under the row's buttons where it would refuse now (`trainActWhy`: the order functions' own checks with `dry`, changing nothing; a train's own panel shows the same under each greyed-out Armor, car, Streamliner or Remove button: `trainWhyLine`, `#sh-tarmor-why`, `#sh-tcars-why`, `#sh-tstream-why`, `#sh-toff-why`). Tick
  rows (**Select all** V, **Clear** X; `UI.trSel`, per viewer) and one button orders them all: **Make Streamliners** L, **Make Long Trains** N,
  **Armor** R, **Fit Troop Cars** P, **Fit Tank Cars** K, **Remove** the Streamliner refit / armor / a car (`tr-b-*`), each
  showing how many of the ticked would take it now (`trainsWould`: the dry checks, counting what the ones before would
  spend). Every action is one lockstep order, `ORDERS.trains(p, ids, what, k)`, which runs `trainStream` / `trainArmor` /
  `trainCar` / `trainStrip` for each train in the order given (duplicates once, at most 256): the same costs, paid train
  by train, and the same refusals; it gives `{ n, why: [[id, reason]] }`, and the panel says how many took it and why the
  others didn't, grouped by reason with the trains' numbers (toast, and kept under the buttons as **Last order**). An
  order that some train took counts `P.stats.trainsAll` (Iron Road's goal). Live: the rows' shape is rebuilt when a
  train, a button or a tick changes (a signature), the words (where, state, doing, load) in place every refresh.
  `tools/trains-panel-test.js`.
- **Long hauls:** tap a Depot and set **supply orders** (how much of each good to keep there). Goods come from your other
  storage, and anything nearby then draws on the Depot. A garrison that is storage too (the Command Base, a Drop Outpost,
  a Crawler) holds its own `ammoStock` back from supply orders and from other such garrisons (`ammoHeld`, `keepSupply`);
  the Command Base only what its **Keep Ammo here** asks (`landerAmmoKeep`: `b.ammoKeep`, `ORDERS.ammoKeep`, hashed; 0 by
  default since Dec 1 2026, the owner: "command bases don't need to stockpile ammo unless I choose to"; the rival sets
  `AI_LANDER_AMMO`, 10, from the start, as every Command Base kept before). Its guards reload from whatever is there; with
  guards inside under half a load (`guardsLow`) it asks for 2 a guard, up to 10 (`landerAmmoWant`), and while what it
  holds and has coming is less, and its Keep Ammo here doesn't cover them (`guardsShort`; so never for the rival's 10),
  that comes first in dispatch, like an empty Fuel Station's
  (`tools/guard-ammo-test.js`). Who carries what (see the comment above `TRUCK_MIN_DIST` in
  `js/defs.js` and `dispatch` in `js/sim.js`): **Haulers** (2) do runs under `TRUCK_MIN_DIST` (12) tiles. **Freight
  Trucks** (8; 2 Alloy and 2 Chips at the Foundry) do the long runs from any building, with a full load (a far
  factory gets up to `LONG_BUFFER` of each input), and storage to storage. With trucks around, Haulers take a long run
  only when the far building is about to run dry, and a far producer waits for a truck until its output is nearly
  full. Only what a truck can carry waits for one: a long supply run of Fuel or Crude (an Airfield's, a Fuel Tank's)
  goes by Hauler, one at a time, when no Tanker can make it (with one there Haulers stay off liquids: `take`); holding
  them back stranded an Airfield 12 tiles out at 1 Fuel for good while the Command Base had 80 (Nov 29 2026,
  `tools/bomber-supply-test.js`). A truck takes a supply order only for `TRUCK_KEEP_LOAD` (4) goods or more (or half the order, if smaller),
  unless the store has run dry. "Long" means 12+ tiles across plus down (`farApart`), as roads follow the grid. **Trunk runs** (`trunkRuns`): a store 12+ tiles from the Command Base sends home, in bulk, the goods nothing
  nearer to it uses (beyond its supply orders and `EXPORT_RESERVE`), by truck or Road Train only. **Road Trains**
  (30; 4 Alloy and 4 Chips) only do storage-to-storage runs 12+ tiles long, with `TRAIN_MIN_LOAD` (18) or more (any load
  without trucks). Trucks leave those loads to a Road Train that can get there (`roadTrainFor`): trunk loads build up
  to `TRAIN_MIN_LOAD`, and a supply order of twice that or more waits for a train load until the Depot is down to a
  third. **Backhauls** (`backhaul`): a truck or Road Train that delivers to far storage takes home what's waiting there
  (the trunk-run goods) instead of driving back empty, except from far storage whose line takes them home
  (`lineTakesHome`, the same rule `trunkRuns` follows: a far Rail Station a Freight Train has served in the last 30 s,
  for Crude and Fuel only with a Tank Car on the line; a far Mooring Mast an Airship serves; a far Maglev Terminal with
  pods). Before Dec 6 2026 a backhaul didn't ask: every truck or Tanker that dropped off at a far station drove its spare
  home by road before a train load built up; on the owner's Long haul save, 8 minutes on, 19 loads went home along the
  track by road (3030 vehicle-tiles of long trips) and rail carried 19.4 goods a minute, against none, 1354 and 28–30. Measured on a 30-tile asphalt run with 2 trucks and a Road Train:
  missed supply at the far Depot fell from 63 to 11 uses in 10 minutes; trucks alone brought home 178 goods instead of 24. On plain road a Road Train runs at `TRAIN_ROAD` (35%); it takes corners slowly, holds `TRAIN_LEN` of
  queue behind it and wears the road by `WEAR_TRAIN`.
  On a straight asphalt trunk road one Road Train moves 1.5–1.75× what two trucks do; on plain road about the same or less.
  Idle trucks spread out: each store keeps one waiting, and spare trucks park at the nearest Depot (or Command Base)
  with none. Trucks are slower than Haulers on concrete (80%) and slow to accelerate, but fastest of all on asphalt.
  An audit of 35-minute autopilot games: trucks were busy 18–60% before these rules and 76–92% after, Haulers made
  about half as many long trips, and about a quarter more goods moved.
- **Containers, phase 1** (`CONTAINER` in `js/defs.js`; `boxVeh`, `yardOn`, `boxSlots`, `handleTime`, `holdToHandle`,
  `orderYard` in `js/sim.js`; order `yardAdd`; `tools/containers-test.js`; design in `docs/containers-design.md`).
  **Handling time**: Freight Trucks, Road Trains and Freight Trains (`CONTAINER.veh`) stop to load and to unload,
  `loose` (0.06) s a good loose: a full Freight Train 3.4 s at each end, a Road Train 1.8 s, a truck half a second.
  Haulers, Tankers and the rest stay instant. While it handles, a vehicle stands in the store (off the road and the
  track: `enterBuilding`), or at a factory's door; the stop is `task.hT` (seconds left) and `task.hAt` (`src` or `dst`),
  the task's phase already `toDst` (goods are aboard from the moment it starts loading, and land when unloading ends).
  **Yards**: an upgrade on a Depot, a Rail Station or a Command Base (`CONTAINER.on`), one each, bought for `cost`
  (4 Cement, 3 Alloy, from storage at once) and working `build` (20) s later (`b.cy`, `b.cyAt`); the crane stands on
  the building's own footprint. A load picked up at a working yard is packed in boxes (`task.box`, then `u.bx` boxes
  aboard): 8 of one good to a box, the last of a good a part box that takes a slot and a lift like a full one; a
  vehicle takes `boxSlots` boxes, its carry / 8 rounded (Freight Truck 1, Road Train 4 = 32 goods, a small bump over
  30 loose, Freight Train 7; with the Cargo tech 1, 5, 8); a mixed load leaves out a kind no box is left for
  (`assignHaul`). Its crane lifts a box in `lift` (0.09; 0.18 until Dec 17 2026, halved by the owner so yards pay) s, on or off; boxes reaching an end with no yard are unpacked
  by hand at the loose rate, and loose goods reaching a yard are handled loose. All automatic supply (supply orders,
  Rail Station and Depot auto supply, mixed loads, backhauls, trunk runs, Trade Terminal convoys) goes through
  `assignHaul`, so a run boxes whenever its pickup has a yard (`vehCap`: a yard's box capacity for the load). Measured
  on a 50-tile line, shuttling flat out (`tools/containers-test.js` §4): a Freight Train turns round 5.3× faster at
  two yards than at two plain ends (handling 1.3 s a round trip against 6.7), 101 goods a minute against 90 (+12.5%;
  before handling time: 105); a Road Train 4.9× (0.7 s against 3.6), 64 a minute against 54 (+18.5%; before: 60, its
  four boxes taking 32 to the loose 30); a yard at the
  pickup alone gives part of that. Without yards, rail carries about 14% less flat out on a 50-tile line (26% on 25
  tiles), Road Trains 10%, trucks 6%. Not yet (phases 2 and 3): Ports, Airfields and ships, aircraft; more cranes, a
  yard's stack and queues, raids on boxes; the rival building yards.
  **What the player sees and uses** (job 2): the building's panel has a **Container yard** section (`yardSection`,
  `refreshYardSection` in `js/ui.js`): **Add container yard** (`#sh-cyard`, key **Y**; its cost, what it does, greyed
  with what's short) until it has one, then *Going up: its crane works in N s* or *Working: N boxes handled so far*
  (`b.cyN`, counted in `holdToHandle` as boxes are craned on or off there; a count only, hashed and saved) and a line on
  what it does. A vehicle stopped to handle says so on its panel (`handlingText`: *Loading 7 boxes by crane at the Rail
  Station (0.4 s left)*, *Unloading by hand*, *Unpacking 4 boxes by hand at the Depot: no yard here*; a truck's panel
  stays open while it handles inside the store), with a **Boxes aboard** row. Line traffic counts goods that came
  through boxed again in `b.ln.x` (made the first time any do; `lineStats().boxed`): a station's or Depot's panel says
  the share boxed (or, on a busy line without a yard, suggests one), and the Economy panel's **Lines** tab marks each
  line's yard and share boxed, with the share for all lines on top. **Its art** (ART_GUIDE.md, Batch 48;
  `renderer/b/yard.js`; `drawYard`, `drawYardArt`, `yardTint`, `YARD_ART`, `drawBoxes`, `boxGoodsOf`, `yardWork`,
  `yardStack`, `yardCycle`, `yardCrane`, `yardPark`, `yardSlotBack`, `drawYardVehicle`, `yardTouches` in `js/render.js`): on the building's own tile, overlays in the buildings' frame: a stained concrete slab
  with the crane's shadow, a stack of up to 8 boxes (one white box sprite coloured per good, its name stencilled on the
  side; one per 30 goods held, 60 at the Command Base), a yellow gantry crane over it whose boom reaches over the
  building, its trolley and spreader moved in code, lamps at night. **Loading and unloading are shown box by box**
  (drawing only, no sim state): the vehicle, inside the building in the sim, is drawn standing on the track or road
  beside it (`yardPark`: the right side first, then left, front, back; facing on from where it came), and the crane
  runs one real cycle for every `yardPer()` boxes (`yardCycle`: one a cycle while a lift takes `YARD_CYCLE`, 0.18 s, or
  more, else two or more, stacked on the spreader, so the motion stays legible at 0.09 s a box), paced so all its boxes go
  across in its handling time (`task.hT`, `CONTAINER.lift` a box; `yardWork` runs the time on smoothly between sim steps): down onto the stack's top box, up,
  out over the vehicle's slot, down, let go, back (unloading the other way round, its last box first). The boxes on the
  vehicle and on the stack change one at a time as each is lifted or set down (`boxGoodsOf` with `bxShow`; the load's
  boxes stand on top of the store's stack). A Freight Train (Long Trains too) or Road Train draws up a car at a time so
  the slot being worked is under the hook (`yardSlotBack`); when the vehicle stands beyond the girder's ends a yellow
  lattice arm runs out of the girder to over it. An amber lamp blinks on the trolley while it works, a puff of dust and
  a flash show where a box lands, and a quiet clank sounds when zoomed in close (`yardTouches`). Loose goods, and boxes
  unpacked by hand where there is no yard, show none of this (the vehicle stays inside); boxes on Freight Trucks (1), Road Train trailers (half each)
  and Freight Train wagons (two each) from the same box seen from above, in their goods' colours, crates when loose.
  Re-lit for morning, evening and night. Without the images it is all drawn in code as before. With 25 busy yards on
  screen (1440×900, zoom 30) the crane, stack, arm and touches cost what they did (yards over none: about 1 ms a frame
  by day and night); the 25 vehicles now drawn at them (12 of them Freight Trains), hidden inside before, add about
  1.5 ms more, what they cost on the road. Taught in the
  Iron Road mission (add a yard to both stations, crane 14–28 boxes).
- **Ropeways** (`ROPE_*` in `js/defs.js`; `ropeLink`, `placeRopeway`, `ropewayAcross`): two stations 3–14 tiles apart
  joined straight across anything. Placed from Paths, not the Build menu: the **Ropeways** tool (**Shift+Y**), two taps
  (`ropewayTap`, the `link` order), like the Viaducts tool below. The near station is the construction site (it takes the whole cost); when it's built
  the far one goes up (`b.link` both ways). To the pathfinder a ride is an extra edge between the station tiles
  (`ROPE_COST` × a paved road of that length); zones and the road network join across it (`roadNet().comp`), but not for
  trucks (`compT`, `truckLinked`, `routeOpts.noRope`). Riders move at `ROPE_SPEED` (`u.ride`) and are drawn in gondolas.
- **Viaducts** (`VIA_*` in `js/defs.js`; `viaductBlocked`, `placeViaduct`, `viaductAcross` in `js/sim.js`; `viaLink` in
  `js/world.js`): two abutment buildings joined straight across lower ground, like a Ropeway's stations but level and
  open to every bot. Placed from Paths, not the Build menu: the **Viaducts** tool (**Shift+V**) starts the same two-tap
  placement a building card does (`enterPlaceMode`, `viaductTap`, the `link` order: `R.mode` is `'place'`), with the
  Paths tools kept on show (`crossingTools`, `pathsSeg`) and a road plan sketched in Paths kept meanwhile
  (`setMode(mode, keepPlan)`, `UI.planKept`): Cancel or the Viaduct placed goes back to it. (Their `BDEFS` stay: old
  saves and the AI build Viaducts through the sim; the AI never builds a Ropeway.) Paid up front (`prepaid`, its cost per site in `b.cost`, read with `siteCost`), built in
  `VIA_TIME` seconds a tile spanned (`b.buildTime`). To the pathfinder it's an edge between the abutment tiles at
  plain-road cost; zones, both road networks (`comp` and `compT`) and the railway (`railNbrs`) join across it. A bot
  out on the deck drives as if on the abutment it left (`moveAlong`), so the ground below is untouched and its traffic
  passes underneath. The deck, piers and girders are drawn each frame (`drawViaductDeck`). On Sky islands both ends must be
  mesa tops (level 3+), so a Viaduct never reaches the floor or its low rises. A far end may land on
  no-one's land or in a rival's (a bridgehead); `computeTerritory` keeps a Viaduct while either end stands in its
  owner's land (or the abutment is on no-one's), and takes it down once neither does. When one comes down, `offDeck`
  moves any bot on its deck to the nearer end (a civilian bot drops its order there, its load put down in crates; a
  warbot plans its way again), and a bot whose route jumps a Viaduct or Ropeway that's gone drops the
  route and its order (`moveAlong`). `roadSearch` crosses Viaducts, so roads (and the AI's) reach sites on far mesas,
  and `wouldBlock` / `canPlace` treat Outposts and Viaduct ends as walkable. A far end claims the no-one's ground
  within `VIA_CLAIM` (3) tiles, never anyone's land, so a new mesa can take an Outpost. A bot out on a deck keeps
  `u.deck` (the two ends) until it reaches one, so a new order or a chase starts from the deck, not the ground below.
- **Air: Airfields, the Cargo Plane and air drops** (every map). An **Airfield** (10 Cement, 4 Alloy; Build → Move) is
  a hangar with a runway `RUNWAY_LEN` (5) tiles long running straight out from it (`runwayDir`: the first of east, west,
  south, north with open, level ground of yours; kept in `b.rwy`, and nothing else goes on it: `runwayAt`). It is storage
  like a Depot. A **Cargo Plane** (6 rounds, built in the Airfield's hangar: `BDEFS.airfield.yard`, `updateYard`; `AIRFIELD_HOLDS`: one per Airfield, two Vulcan Bombers; orders past that wait as spares, built when one is lost, and the hangar builds the next type ordered meanwhile (`nextYardKind`; spare Cargo Planes used to hold up every bomber ordered there); the panel shows `hangarCount`) is based there (`u.home`, parked at the runway head). One load a flight (`u.mission`), dropped by parachute
  (`S.drops`, `AIR_DROP_FALL` s to come down): a **Drop Outpost** kit (6 Cement, 3 Alloy, paid from storage: a small
  outpost on any open ground nobody else holds; `terr` 4, garrison 2, `ammoStock` 4, storage, a 2-slot Fuel charger),
  two robots (Warbots from garrisons as for a march, or idle Workers, who board at the Airfield: the `board` task and
  `ferryWait`, as for a Ferry) anywhere, the enemy's land too, or up to 8 goods (`u.cargo`) for a place **supplied by
  air** (`b.airSupply`: any building with needs, construction sites too; a Drop Outpost and sites in its land have it
  on). Its supply orders then come by plane only, once one is based at an Airfield, not by Hauler (`dispatch`), until a
  road from home reaches the place (`onHomeNet`: a road, not a ferry line, the sea or a Rail Station's conveyor): then
  it switches itself off in `dispatch`, Drop Outposts and sites in their land too, and Haulers supply it (a finished
  building's owner is told; a site goes over quietly). Where a road from home already reaches, the `airSupply` order
  can't switch it on (its On button is greyed out, `airSupplyRoad`). A building that changes hands loses it (it was its
  old owner's choice), a Drop Outpost apart. Only the places switched to it are looked at. The
  places take turns (`airSupplyRun`: the one served longest ago, `c.airAt`, or run dry of something, first; `c.airIn`
  is when crates last landed there). A
  supply drop comes down as a crate for every few goods (`d.crates`), swaying under team parachutes, and lands in front of
  the building with a puff of dust, its parachute collapsing out flat beside it, before it's taken in (`crateland`;
  art from `renderer/b/airdrop.js`: chute-fall, chute, crate-drop, chute-flat). Each place is served from its nearest
  Airfield with a plane (`airBaseNear`); that Airfield keeps what they're
  short of (`airWant`, up to `AIR_KEEP` of each) plus `AIRFIELD_FUEL` (12) Fuel for its planes, or what the planes waiting there need for their
  flights if more (`airKeep`, `planeFuelWait`), and haulers (Tankers, for the Fuel) bring it, or a pipeline: an Airfield is
  a Fuel user to the pipes like a Mooring Mast (`fuelUser`, a burner in `updatePipes`, not a source in `fuelSources`;
  **Pipe Fuel to it** on its panel). What it keeps (`planeHeld`: also a Launch Pad's `padKeep` and a Mast's
  `mastFuelKeep`) is no one else's supply: not a supply order's (`keepSupply`), nor a Fuel Station's or a garrison's
  (`freeSupply`, `ammoSpare` in dispatch); before Dec 1 2026 Tankers carried an Airfield's Fuel back out to the Fuel
  Stations as fast as it came. With a plane waiting on the ground for Fuel or Ammo (`planeWaitsFor`) its request is as
  urgent as a Bot Foundry's parts, and a long run of its Ammo doesn't wait for a Freight Truck. A factory's stock limit
  (`atLimit`) counts `limitTotal`: the player's total but the Ammo storage keeps for its guards (`ammoHeld`: a Command
  Base's Keep Ammo here, a Drop Outpost's or Crawler's 4) and what
  Airfields keep for their planes (on the owner's save three Command Bases held 30 Ammo, past the Ammo Factory's limit
  of 24, and it never ran again).
  A flight (`flyStep`): it rolls down the runway from its head gathering speed (`ROLL_ACCEL`), lifts off at the far end,
  climbs (`PLANE_CLIMB` s) and turns at up to `PLANE_TURN` (never circling a spot it can't turn onto: `steerPlane`), drops
  over the spot, flies a circuit round to line up with the runway (`headHome`), comes down on final, touches down at the
  far end and brakes (`ROLL_BRAKE`) back to the head. It burns `PLANE_BURN` of its tank a second (a full tank is about
  45 s of flight; `sortieFuel`, `planeReach`: it checks its range before it takes off); one Fuel at the Airfield puts
  back `PLANE_FILL[type]` of it (`planeFill`, `fuelPlane`): 20 for a Cargo Plane, whose long round trip so takes 4 to 6
  Fuel, 40 for a bomber. Short of the Fuel for a flight it waits at the Airfield and says so (`M.noFuel`: what the flight
  takes; the panel's `airFuelWhy` says what it waits on: how much is there of it, and whether it is coming by pipe, a
  Tanker is bringing some, every Tanker is busy, there is none, or there is no Fuel in storage). Each of your planes shows a fuel gauge over it (`drawPlane`) and in its panel; the Airfield's panel shows its
  Fuel against `AIRFIELD_FUEL` and about how many flights that covers (`airFuelText`, `typicalFlight`: a round trip of
  `AIR_TYPICAL` (30) tiles each way, a bomber's charge on top). With no Airfield left it comes down in the field and
  flies to the next one built. Only Flak Guns hurt aircraft in the air (`damageBot` passes them by). Off the road network, within `FOOT_CARRY` (12) tiles,
  Workers carry goods by hand between buildings no Hauler reaches (a Drop Outpost's goods to a site beside it).
  Warbots posted to a cut-off post (`secluded`: supplied by air, or where they can't walk to the Command Base) stay with
  it: they recharge and reload there, go for repairs, rally flags and attacks only within `SECLUDED_REACH` (16) of it,
  and dropped beside a garrison of yours they're posted to it.
  On The Ring and Sky islands the rival flies Cargo Planes (Medium and up; see *The rival's aircraft* under the AI); it builds no Airships and Mooring Masts, and drops no Outposts or supplies.
- **Airships and Mooring Masts** (every map but the Hollow; `BOTS.airship`, `BDEFS.mast`, `AIRSHIP`). A **Mooring Mast**
  (6 Cement, 3 Alloy; Build → Move, key T) is a one-tile store. Two make a **line**: the `mastLine` order
  (`setMastLine`, `mastLineWhy`: both built, at least `AIRSHIP.minDist` (8) tiles apart, a Mast on one line at most;
  `b.line` on both ends, `mastPartner`) from a Mast's panel, **Link to another Mast** (key L, then a tap on the other:
  the `mastlink` mode) or **Unlink**; the line is drawn dashed between the mooring cups while either Mast or one of its
  Airships is selected (`drawMastLine`). An **Airship** (9 rounds of Alloy and Chips, built in an Airfield's hangar: no
  hangar spot, `airfieldRoom`) serves the line its home Mast (`u.home`) is on: with exactly one line a new one goes there
  by itself (`shipFindLine`), otherwise its panel's **Line** buttons (`shipLine` order, `setShipLine`); `AIRSHIP.perLine`
  (2) to a line. Unarmed, 40 hit points, at half a Cargo Plane's speed, 24 goods and 6 seats.
  Moored, it is inside its Mast, its nose at the mooring cup and its body back along the line (`shipMooring`,
  `AIRSHIP.nose`); it swings round when its Mast is linked anew. A crossing (`flyShip`): it rises off over `climb` (5) s,
  turning about at `turn`, flies straight over anything, slows and settles onto the other Mast over the last `settle` tiles
  (`u.alt`, so flak and the air layer treat it as any aircraft: `u.flight` is `{ ph: 'air', to, from }`), swings round to
  lie along the line and moors (`shipArrive`). Its tank drains `burn` (0.9) a second in the air; one Fuel puts back
  `PLANE_FILL.airship` (20); it fills up at either Mast (`fuelPlane`), and waits for Fuel there (`u.noFuel`, a message)
  before a crossing it can't make (`shipLegFuel`). Each Mast of a line with an Airship keeps `mastFuel` (8) Fuel
  (`mastFuelKeep`, in `needsOf` and kept back by `keepSupply`): Tankers bring it, or a pipeline. A Mast is a Fuel user to
  the pipes (`fuelUser`; a burner in `updatePipes`, not a source in `fuelSources`): **Pipe Fuel to it** runs pipe to the
  nearest Refinery, Bio Farm, storage or Fuel pipe (`pipeToFuel`); piped Fuel fills it up to what it keeps, it never hands
  its own out, and Fuel is relayed on through it like any Fuel user's (`fuelPipes`), and Tankers leave it be meanwhile
  (`fuelByPipe`).
  **Goods** reuse the rail plan (`railPlan`): a line's two Masts are its stations (`bulkLinked`), the one nearer the
  Command Base its home (`b.home`, `farStation`), and while an Airship serves the line (`airLines`) the far Mast stocks what
  the buildings within `STATION_REACH` of it need (`b.auto`; by road, touching it, or off the roads within `FOOT_CARRY` on
  the same ground, `footNear`; Fuel too, for a far side's chargers), the home Mast keeps that for it, and a far Mast's keep
  comes by Airship only (Haulers and trucks leave it, `dispatch`; nor do trunk runs truck its spare goods home). A trip's
  mixed load (`shipLoad`): what the other Mast keeps and is short of, from what this one can spare (all it holds when it
  is the nearer to the Command Base), and from a far Mast its spare goods for home (`spareForHome`, the backhaul: dry
  goods first, then Crude and Fuel; Fuel and Crude both fly, the owner's call, but never the Fuel a Mast keeps). It
  sets out once that fills `fill` (half) of the hold, with anything once the other side is down to a third of something
  it keeps, with `least` (4) after `wait` (75) s, or with riders aboard; otherwise it crosses empty to fetch a load or
  riders waiting at the other Mast, unless another of the line's Airships is there or on its way. Goods in the air count
  in the Mast's `inc` (`u.cargo`, `u.cargoTo`) and are lost if it is (`shipLost`). Off the roads, a building's output is
  carried by hand to a Mast on a line close by (`storeFor`).
  **A far base by air (Dec 9 2026, `tools/air-base-test.js`):** a trip carries at most `AIRSHIP.tank` (10) Fuel and Crude
  in all; the home Mast sends Fuel beyond its own `mastFuel` (so a far Generator, Fuel Station or Missile Factory stays
  fuelled), and a Drop Outpost by a far Mast counts among the buildings it serves (`railPlan`: its charger's Fuel, its
  Ammo), the Mast handing over what it keeps for it (the dispatch's `sup` for a `railBy` keep). Haulers ride lines too
  (`routeOpts`, and path.js lets a road-only route step onto a Mast that starts a line), two of the six seats each
  (`trideSeat`); one based at a Mast or Depot its roads don't reach rides out (`airHaulOut`, from `haulerOut`). A Mooring
  Mast is a home for based Workers and Haulers (`crewHome`, `haulHome`), a Drop Outpost for Workers; they go out by air
  (their routes take the line). With no Worker within `FOOT_CARRY` of a far Mast on a line, any Worker on its ground may
  take its carry-by-hand jobs (`handless` in the dispatch): it rides out and stays. Freight Trucks and Tankers never fly.
  The Cargo Plane's reach (68 tiles from its Airfield, out and back on a tank) bounds where the Outpost can go.
  **Deploy a Mooring Mast (Dec 10 2026, `tools/mast-drop-test.js`):** an Airship takes a Mast out as a Cargo Plane drops
  an Outpost. Its panel's **Deploy a Mooring Mast** (key T; or **Deploy Mast** on its row in the Army panel's Air tab)
  starts the `airdrop` mode with kind `'mast'` (tap the spot, tap again or **Deploy**); the `airdrop` order with that
  kind goes to `orderMastDrop` (`airdropBlocked` and `orderAirdrop` hand it on), which checks `mastDropWhy` and pays the
  Mast's own cost from storage (`payRoad`, as a Drop Outpost). The spot is any where `canPlace` would take a Mast (own
  ground, or no-one's in `BUILD_REACH`: a Drop Outpost's ring counts), out of the caves, within a tank's leg of where it
  sets out (`shipLegFuel` + 6 ≤ 100: some 200 tiles), and there must be a free Mast to link it to (`dropLinkMast`: built,
  on no line, not promised to another drop, `AIRSHIP.minDist` off and a tank across; joined to home by road first, then
  the one it sets out from, then nearest the Command Base). `u.mastDrop` is `{ x, y, link, since }`; it sets out from the
  Mast or Airfield it is moored at (`shipDropFrom`: or the one it is flying to; `updateAirship` hands it to
  `mastDropStep`) after `PLANE_LOAD` s, its riders off, its tank filled for the leg (waiting for Fuel like a crossing),
  its mooring at the new Mast worked out (`px`, `py`, `pf`) and `u.flight.drop` set. `flyShip` flies it there and
  `mastDropLand` puts the Mast up finished (`addBuilding`, beside the spot within 2 tiles if it was taken meanwhile; the
  goods back with a message if nowhere), links it (`setMastLine`), makes it the Airship's home and moors it: the line is
  served at once, so `byAir`/`onFedG` count the buildings round it as connected. **Call off** (the `mastDropOff` order,
  key T again) refunds until it sets out; an Airship lost before that refunds too (`shipLost`), one lost on the way
  loses the kit. In `hashState` and `checkSave`; `P.stats.mastDrops` counts them (Mooring Lines' last goal). The rival
  doesn't use it (it builds no Masts).
  **Riders**: Workers, Warbots, Haulers, Agribots, Pavers and Graders take a line in their routes (`airLink`, `airLines`; `findPath` joins a line's Masts at
  `routeCost` × the straight distance plus `routeBoard` tiles; `computeZones` joins their areas; `routeOpts.noAir` keeps
  vehicles off), wait at the Mast (`ferryWait` with `air`), board (six seats, `trideSeat` each: a Hauler or Paver 2, a
  Grader 4; it waits `boardWait` s for
  more) and get off at the other Mast to carry on (`unloadFerry`). Flak shoots it down through `hitAircraft`; its riders
  go down with it. Drawn by `drawAirship` (from `drawPlane`, from a falling wreck's stand-in too): `AIRSHIP_ART`, 3 tiles
  across, a touch bigger as it climbs, hanging at the cup moored (the sim moors it there, `AIRSHIP.lift` up the screen
  from the Mast's tile, so it rises off and settles in place), its fans spinning in code, its shadow
  (`airship-shadow`) down-sun, a pool of team light under it at night. The rival AI builds no Masts or Airships (its flak
  shoots at them). The mission **Mooring Lines** (Sea and Sky; its last goal deploys a Mast by Airship) and the colony goal *Mooring lines* teach it.
- **Maglev lines** (every map, the Hollow too; `BDEFS.magterm`, `BDEFS.magpylon`, `BOTS.magpod`, `MAGLEV`). A **Maglev
  Terminal** (8 Cement, 6 Alloy, 3 Chips; Build → Move, key G) is a one-tile store whose conveyors join the buildings
  touching it (as a Rail Station's: `stationLinks`, `feedPreview`). The **line** is a Paths tool, **Maglev** (**Shift+M**,
  or **Plan a line from here** / **Add a line from here (hub)** on a Terminal's panel): two taps (`maglevTap`, the
  `magLine` order, `placeMagLine`), a finished Terminal of yours with a line to spare and then the far end, `MAGLEV.min`
  (6) to `max` (40) tiles away in any direction: a clear spot where the far Terminal goes up, a Terminal site of yours
  (the line's cost goes onto it) or a finished Terminal (then the line's site is a pylon site on the first spot,
  `s.magFar`). The far end is previewed on hover and tap (`maglevPreview`, `R.ropeEnd`, `drawMaglevPreview`): the band
  (red and dashed past the first blocked spot) and every pylon spot ringed in its colour (`MAG_SPOT`: green a pylon, blue
  one over a road or track, yellow one shifted a tile with a tick back to its spot, white dashed a gap spanned, red with a
  cross where nothing can stand), the first blocked spot's reason written beside it (`magLabel`) and in the banner ("No
  line this way: a Depot stands where a pylon must go (9 tiles out)."). A far end tapped on a road or building snaps to a
  good tile beside it. **Bends** (`MAGLEV.bends` 4, the `magLine` order's `bends`, `b.magBends` on the line's key end,
  in order from it; `magPathOf`, `magSpotsPath`, `magBendsWhy`, `magBendTry`): tap a spot on the way and **Bend here** in
  the banner (`maglevBendButtons`, `UI.ropeBends`; **Undo bend**); each straight stretch `seg` (3) to `max` tiles,
  `maxBent` (60) in all, turning at most `turn` (120°) at a bend; a bend is a pylon spot of its own on the bend tile
  (never shifted: blocked there, the line can't bend there); the line's cost and build time go by its length along the
  bends. **Edit bends** on a built line (a Terminal's panel, by each line: `openMagEdit`, `UI.magEdit`, `maglevEditTap`,
  `maglevEditShow`; the `magRebend` order, `placeMagRebend`): pick a bend and put it elsewhere, Remove bend, add one by
  tapping near the line (it goes on the stretch passing nearest), Straighten; checked as a new line is (`magEditCheck`,
  the same messages). With a mouse a bend's diamond can also be dragged (`magBendGrab` via `mapGrab`/input.js `onGrab`,
  `UI.bendDrag`; the hand cursor over a diamond, `cursorTick`): the preview follows tile by tile, `magEditCheck` run only
  when the pointer reaches a new tile (about 0.02 ms, 1.3 ms with the banner); letting go on a good tile puts the bend
  there as a second tap would, on a bad one or with Esc (`maglevDragCancel`) it goes back, and a drag that never leaves
  the tile is a tap. A finger keeps tap-to-pick and tap-to-place (its drags pan). UI only: Build sends the same order. It's a construction job: a pylon site on the first new pylon spot (`s.magEdit`, `s.magFrom` the
  key end, `s.magFar`, the new `s.magBends`/`s.magLayout`; the key end's `b.magEditSite`), built by a Worker at the key
  Terminal, costing only the length added and each new pylon's footing (`MAGLEV.cost` a tile, and once a pylon); the
  old guideway runs meanwhile (the new path drawn dashed with its progress). From 90% no pod sets out on the line or
  passes through onto it (`magEditHold`) and the switch-over waits until none runs on it (`magEditBusy`), so no pod is
  ever on a guideway that moves. At the switch-over (`magEditDone`, `magEditApply`) the pylons on the new path stay
  (renumbered), new ones go up, the rest come down (`p.magGone`: not a cut), and they and any length taken off come
  back as crates by the key Terminal, as a dismantled building's goods do; a repair under way is called off; a lost
  Terminal at either end calls the job off. With no new pylon needed (a bend taken out, say) it's done at once.
  **Route with bends** (`magRouteBend`): a bend beside the straight way, or a jog of two, the shortest that
  works, offered first when a straight line can't go (blocked, or 40 to 60 tiles). **Route via a hub** (`magRouteVia`, `magRouteWhy`, `placeMagRoute`; the `magLine` order with the
  hub's tile): where a straight line can't go (a blocked stretch, or more than `max` tiles, up to twice that), the tool
  looks along and beside the straight line for the shortest pair of lines through a new hub Terminal and offers it; the
  order plans the first line to the hub, and the hub's site carries the far end (`s.magNext`), planned from the hub by
  `magLineDone` once it stands. Pylon spots (`magSpotsAt`, `magSpotsChecked`): every `spacing` (3) tiles from the line's
  **key end**, none within 2 of the other; a spot over a road or track is kept there (`sp.road`, `magOverWay`: drawn as a portal over the
  way, `drawMagPortal`, two legs on the kerb, `magPylonOffset`, either side of the deck and a striped crossbeam under
  it; `passTile` lets every road user through, so the road works under it), and a blocked one shifts to a free shoulder tile (`sp.moved`). Its footing can't occupy a building,
  another line's pylon, slope, oil seep, runway, Trade Post or Uplink, scorched ground or a rival's land (`magSpotWhy`);
  a boulder or grove there is cleared when the pylon goes up (`magClearSpot`); a chasm or rock under a spot is `skip`
  (the span goes over) unless the spot before it was skipped too, so a line crosses a gap of at most `gap` (6) tiles.
  The far Terminal's tile must be clear ground, not a road or track (`magFarBlocked`). It costs `MAGLEV.cost` a tile (1
  Alloy, ½ Chip, 1 Cement, Chips rounded up: `magLineCost`), prepaid from storage like a Viaduct (`fromStore`,
  `queuePlan`); the Worker builds the site standing at the Terminal it was planned from (`siteWorkAt`, `assignBuild`),
  `time` (3) s a tile plus the Terminal's own build time, and the pylons go up one by one as it gets along
  (`magBuildStep`, buildings of type `magpylon` with `b.k` and `b.line` the key Terminal's id); `completeBuilding` opens
  the line (`magLineDone`, `magJoin`).
  **Hubs and networks.** A Terminal is on up to `MAGLEV.hub` (3) lines: `b.line`, then `b.magMore` (`magLinkIds`,
  `magLinked`, `magPartners`; `magPartner` is the first). Each line has a **key end** (`magKey`: `b.magNear` on it, the
  line's other end in its `b.line`) that numbers the pylons, carries their id (`p.line`), holds their layout
  (`b.magLayout`) and the repair job (`b.magFix`; `magKeyPartner`, `magLines`). A Terminal keys one line at most
  (`magKeyBusy`), so a pylon's `p.line` names its line: a line planned from a Terminal that keys one already is keyed at
  its far end (`s.magKey`: the pylons are counted from there, and still go up from the near end as the Worker gets
  along), and two finished Terminals that both key a line can't be joined ("join them through a new Terminal"). Lines
  joined at hubs make a **network** (`magNet`). Its pods serve all of it (`linePods`: their home is any of its
  Terminals; `magPodCap`: `perLine` for each line), built at any of its Terminals; a pod at a hub picks the line with
  the biggest load worth taking (the first in the hub's order on a tie: `podAtTerminal`), so goods cross the network
  in one run: nearing a hub (`u.thruTo`, planned 4 tiles out: `podThroughPlan`) a pod that holds goods a Terminal
  beyond it is short of (by the rail plan's tree), or, heading home, goods the hub doesn't keep, passes through without
  stopping (`podThrough`, at `corner` of its top speed): those stay aboard, the rest is unloaded there, it tops up with
  what the hub holds for the next line, and `b.magThrough` counts it; with nothing to carry on it docks as before. It
  never waits at a hub for a line. The rail plan makes each network (and Terminals of two lines touching: a conveyor,
  `b.magRelay`, `magRelaySwap`) a tree from its Terminal nearest the Command Base (`magRelayPlan`): every other
  Terminal's home is the one before it, so `shipLoad` lends a parent's goods to its child and sends a child's spare goods
  home to its parent, and each Terminal's demand rolls up to its parent (`railPlan`), so a hub keeps what the Terminals
  beyond it want. Cancelling a new line site takes its pylons down (`magLineCancel`). Pylons claim no land (`civClaims`).
  **Pods** (`BOTS.magpod`: 16 goods, mixed, no riders; speed 3 × a Freight Train's, 4 × its acceleration and braking)
  are built at a Terminal's **Pod bay** (its yard: two rounds of `BOTS.magpod.round`, 2 Alloy and 1 Chip, so 4 and
  2 each), up to the network's cap (`magPodRoom`, `yardOpen`). Docked, a pod is inside its Terminal (`u.home`); running,
  `u.magFrom` and `u.magTo` are the two ends of the line it's on, `u.magS` how far along the line's path it is from
  `magFrom` and `u.x, u.y` its place there (`movePod`, `magLinePts`, `magPathAt`: accelerating and braking hard, slowing
  to 0.6 of its top speed round a bend of 30° or more and to `corner` (0.35) round one of 75° or more, arriving
  `podArrive`; a save from before `magS` places it by its position, `magPathProject`). Loads reuse the rail plan exactly as
  the Airship's do (`railPlan` counts the Terminals as a line's stations, `bulkLinked`; the far Terminal stocks what the
  buildings round it need, `magRunning` standing in for a train on the line; `shipLoad` picks the mixed load,
  `spareForHome` the backhaul; a pod sets out at `fill` (half) of its hold, with anything once the far side runs low,
  with `least` (2) after `wait` (60) s, or crosses empty to fetch a load waiting at the other end unless another pod is
  there or on its way: `podAtTerminal`, dwelling `dwell` (2.5) s). Goods on a pod count in the destination's `inc`
  (`u.cargo`, `u.cargoTo`) and are lost with it (`podLost`); `b.magGot` counts what arrived (the mission and the colony
  goal). Pods are never haulers (`isIdleWorker`).
  **Power** (`magPowered`): a Generator of the owner's within its radius (4) of the Terminal with Fuel in it (or energy
  left), not turned off nor cut by the Murmur, or a Thermal Plant within its reach (3) on hot ground (`thermalNear`: no
  Fuel; stage 3); a line runs at speed with both its ends powered and no solar flare
  (`magPairPowered`, `flareOn`; `magLinePowered`: every line of a Terminal). A Terminal on a line counts as something in
  reach working to its Generator (`updateGenerator`; `b.working` while a pod runs to or from it), so the Generator burns
  Fuel for the line. Without power the pods run at `WORKER_SPEED` (`u.crawl`) and the guideway's night glow dims. The
  Murmur: a running Terminal is worth a Generator to their tunnels (`chargeWorth`) and is on their cut list
  (`murmurPlan`); a cut Terminal is unpowered.
  **Shot down**: a pylon is a building with a Wall's armour (24), so warbots, bombers, Missiles and the
  rival's guns hit it as any building; the guideway can't be shot. `destroyBuilding` → `magPylonDown`: pods on its line
  (`podOnLine`) within `spacing` tiles of the pylon (the two spans it carried) are lost with their loads (a small blast),
  pods heading across the break turn back (`podReverse`: their load goes back into the Terminal they left), and the cut
  (`magCut`: standing spots with no pylon; `magPairCut`, `magLineCut`) stops the pods using that line (the Terminals'
  status and panel say so). **Repair**: the key Terminal's `b.magFix` (`updateMagTerm`): once `spacing` tiles' worth of
  goods is paid from storage, a Worker from the end nearer the break (`magFixEnd`, `assignMagFix`, task `magfix`) walks
  there, rides out of sight (`doMagFix`) and the pylon stands again after `repair` (20) s.
  **A Terminal lost** (`destroyBuilding` → `magTermDown`): each of its lines is **suspended**, not lost: the guideway and
  pylons stand, and the Terminal at the other end keeps it (`b.magMissing`, then `b.magMissMore`; `magMiss`): the lost
  one's tile, whether it was the key (`near`), and then its id (`key`: the pylons keep carrying it) and their layout.
  Pods heading for it turn back with their loads (`podReverse`), pods docked in it go to a Terminal it was joined to,
  and none set out on a suspended line; a line whose other end was lost already comes down with it. It's drawn broken
  (an amber dashed stripe down the deck, the lost Terminal's outline pulsing on its tile, no glow) and the survivor's
  panel says so, with **Rebuild the missing Terminal**: the `magLine` order to the lost tile plans a Terminal site there
  (`magRebuildSite`), at a Terminal's ordinary cost (on its old foundation at half a Terminal's cost, rounded up:
  `magRebuildCost`, the owner's call; the guideway is free; a Terminal built there by hand costs the whole price), and when it stands every line that ended on that tile joins it
  again (`magRebuilt`, `magReconnect`: if the lost end was the key, the new Terminal takes the pylons and layout over).
  A Terminal built there by hand does the same. A Terminal with a suspended line may still start another (it counts
  among its three). A save from before kept the lost key's pylons on the survivor (`near` with no `key`): still read so.
  **Drawn** by `drawMaglevShadows` (the bands' shadows on the ground, `MAG_SHADOW` of the deck height down-sun, before
  the buildings) and `drawMaglevs` (after the buildings and robots, under the air): the pylon sprites (`magpylon@T`, a
  `B3D` building with no pad; squashed or stretched so its head stays under the band, `MAG_LEVEL` 0.3 a level of ground
  against the line's ends), the fallen pylon (`magpylon-cut@T`) in each cut, a straight band of the guideway tile
  (`magdeck@T`, one tile running east, repeated: `magBand`) from dock to dock `MAGLEV.head` (0.464) tiles up the screen
  (the Terminal art's `head` mark; a pylon's head is `MAGLEV.deck`, 0.343, over its foot), split at every cut
  (`magSpans`), its night glow in the team colour (`magGlow`, dim unpowered), the pods (`magpod@T` loaded, `magpod-empty@T`
  with the hatch shut) turned along their line at deck height with a shadow below (`drawMagPod`), one docked at each
  Terminal, a repair pod riding out, a suspended line broken, a line going up as far as it's got with the rest dashed,
  and the placement preview (`drawMaglevPreview`, both lines of a Route via a hub with the hub labelled). Everything is
  in `S` and hashed (`hashState`: the lines and hubs, keys, pods, sites, repairs and suspended lines) and checked on
  load (`checkSave`); nothing is baked. The Architect (`aiMaglev`, `AI_MAGLEV`) builds one line from its twelfth minute on Normal and up: from a Terminal by
  its Command Base to its far working cluster (a Depot or Outpost 24 tiles out or more with three working buildings round
  it, no Rail Station there), straight or with bends, once it holds the line's goods and 30 Alloy and 15 Chips besides
  (rare: it spends them as it makes them), then a Generator by each end and two pods; the other doctrines build none
  (the measurements are in IDEAS.md's git history). The mission **Phase 2** (Industry and
  Trade: its last goal a hub) and the colony goal *Phase 2* teach it.
- **Mass Drivers** (every map but the Hollow; `BDEFS.mdriver`, `BDEFS.catcher`, `MASSDRIVER`; the owner's look A, "Coil
  Ramp"; automatic, 50 tiles and 16-good canisters since Nov 26 2026; Driver to Driver both ways, Driver to Catcher one
  way, no forts, since the owner's rules of Nov 28 2026). A **Mass Driver** (12 Cement, 10 Alloy, 5 Chips; Build → Move,
  key V) and a **Catcher** (8 Cement, 5 Alloy, 3 Chips; key C) are stores, and both are **ends** of a line (`mdEnd`): a
  Driver fires and catches, a Catcher **only catches** (it never fires, so needs no power). The Driver is **two tiles** (`def.long`): its own tile and the one east
  (`b.mdAxis` 'ew') or south ('ns') of it (`longTile`), set as it's placed (R or the banner's Turn: `UI.mdAxis`,
  `mdTurn`; the `place` and `moveBuilding` orders take the axis); `S.bAt` holds it on both (`longClaim`, `longRelease`,
  `setLongAxis`), so the second tile blocks the way and building and a tap there picks it; `canPlace` checks both tiles
  (level, the same rules each); `touching` looks round both, so conveyors join buildings at either; its door is its own
  tile; it's drawn over the middle of the two (`bCentre`); a save from before the two tiles lays it east-west. On the
  Driver's panel **Aim** (`startMdAim`, mode `mdaim`, `mdAimTap`, the `mdAim` order, `setMdAim`, `mdAimWhy`) sets
  `b.mdTo`: another Driver of yours (built) or a Catcher of yours `min` (12) to `max` (50) tiles away, nothing else
  (`mdTarget` gives it; an Outpost or Keep, once supplied one way, is refused, and a save with a Driver aimed at one
  loads with it stood down). Aimed at a Driver, the two are **paired**: `setMdAim` aims that one back, and each fires to
  the other (`mdLinks`: a Driver's other end, when it is aimed back or the Catcher takes it; a Catcher's Drivers;
  `mdPartners`: the ends one fires to, none for a Catcher). A Driver is in one line at most: `mdAimWhy` refuses a Driver
  already in a line with another end (`mdBusy`: "already in a line") or still going up; standing down either end, or
  aiming one elsewhere, stands down the Driver that was paired with it. A Catcher takes `drivers` (2) Drivers at most
  (`mdDriversOf`: the first two built; `mdAimWhy` refuses a third, "That Catcher already takes 2 Mass Drivers"), all
  delivering to it. **The plan** (`mdPlan`, from `dispatch` every 2 s, nothing for a player with no ends): the end
  farther from the Command Base is the far end (`mdIsFar`, `b.mdFar`; a tie: the Catcher, or the higher id); where goods
  fly to it (`mdFed`) it keeps what the buildings round it need
  (`b.auto`, worked out as a far Rail Station's in `railPlan`: within `STATION_REACH`, nearer it than the Command Base
  by `STATION_NEARER`, touching it, by road or on foot (`footNear`); twice a working building's fill, a site's lack;
  Fuel too, never Crude), and Haulers leave its keep to the canisters (`dispatch`). Each Driver ships to its other end
  (`b.mdAuto`: {partner id: {good: n}}) what that end lacks (`mdLack`: its keep, its supply orders, less what's in
  flight, `mdFlying`); a far Driver adds what it can spare going home (`spareForHome`, not what the other end sends it:
  `mdSends`). A Catcher ships nothing. **Goods list** (`b.mdSend`, on a Driver only; `mdSend`/`mdReserve`/`mdAuto` orders:
  up to `goods` (3), no Crude, each with the reserve kept home, `reserve` 20, ±`reserveStep` 10; automatic shipments
  keep `reserve` too, but `fuelReserve` (6) of Fuel and, for a rival, `aiReserve` (6) of everything: `mdReserveOf`) overrides a Driver's plan.
  The near end's goods to send (`mdSendGoods`) are a standing supply order (`needsOf` → `mdWant`):
  Haulers bring what the colony holds beyond the reserve (`tickTotal` less `mdHeld`), up to `hopper` (32) (or what it
  ships); that stock is for its canisters (`supplyOf` less `mdHold`). A far end ships what it holds (`mdAvail`:
  `keepSupply`). Conveyors (`mdConveyor`, every `feed` s): the near end takes the goods it sends from a Command Base or
  Depot touching it and from the factories touching it that make them; every end feeds the factories and sites touching
  it (Fuel to a Generator); a far Driver takes the output of the factories touching it. **Firing** (`updateMassDriver`, a Driver's; a Catcher's only says what it catches):
  with power and a partner, once it has `load` (16) goods for one (or `partMin` 4, or the whole of a smaller need, after
  `partWait` 20 s) it charges (`b.mdFire`, `b.mdAt`, `charge` 1.6 s; `b.working`, so its Generator burns Fuel) and fires
  (`mdLaunch`: a unit of each good in turn), a shot every `reload` (8) s from each Driver, or `reloadLand` (10) s when a robot could walk from one end to the other (`mdOverland`: the two ends in one area of `walkZones`, the walking areas of `zoneFill` without the Ropeway, Viaduct, ferry and Airship links; `mdReload`; the owner, Nov 26 2026: then it is a shortcut over land, not a crossing; each end's panel shows its Rate and why) (6 s and 10/8/4 and 6/4/2 costs before the Nov 26 2026 balance pass, when a line out-carried a 4-pod Maglev line for a quarter of its cost). **Power**: a
  Driver fires only with a Generator in reach, or a Thermal Plant's (`magPowered`, `thermalNear`), and waits loaded
  without one (it still catches); each shot takes `shot` (20) s of that Generator's work, half a Fuel, none when a
  Thermal Plant is in reach, which comes first (`mdShotPower`, from the Generator in reach with the most; the
  economy audit of Nov 26 2026, owner-approved: a line's Generators had burned 0.2 Fuel a minute, now about 3 at each
  end at full rate, against about 2 for a 4-pod Maglev line's and 1 to 2 for four Freight Trucks). **Canisters**
  (`S.cans`: id, owner, from, to, goods, t, dur, ends, hp): fly `flightMin` (2) to `flight` (4) s by range in an arc
  `arc` (6) tiles high at full range (`canPos`, `canAlt`); land in their end (`updateCans`: its stock, `mdGot`,
  `mdCaught`), or, that gone, as crates on its tile (`canDown`, `addLoot`). **Flak**: an enemy Flak Gun with no aircraft
  in reach targets the nearest canister in the air (`canNear`, leading it; not in the first and last `low` of its
  flight), and its bursts take `hp` (4) off canisters in the splash (`canFlak`): a canister burst falls as crates where it
  was. Saves keep `S.cans` and the ends' fields (`checkSave`); `hashState` hashes both; a save from before (a Driver
  with a goods list, its Catcher) loads as a one-way line, its list kept as the Driver's override; a Catcher that fired
  back in it loads stood still (no `mdFire`, no goods list), and a Driver aimed at an Outpost or Keep stood down. **Catcher kit**
  (Nov 26 2026): the Driver's panel **Throw a Catcher kit** (`startMdAim(b, true)`, `UI.mdKit`, the `mdKit` order,
  `setMdKit`, `mdKitWhy`) sets `b.mdKit` (the tile); the Driver asks Haulers for the Catcher's cost (`needsOf`, as
  urgently as a factory's inputs, not a supply order: a rival's Alloy never sits in storage) and holds it for the kit
  (`mdKitHold` in `mdHold`, `mdAvail`); called off, what was loaded stays in its storage. Loaded (`mdKitLoaded`), it
  charges for the kit before anything else (`b.mdAt` 0) and throws it
  (`mdLaunchKit`: a canister with `kit` 1, no end, `to` 0) to open, empty ground `min`–`max` tiles off that no one else
  holds, not within `kitClaim` + 1 of a Trade Post, whose ring cuts no rival off (`mdKitGround`, `ringOverRival`). It
  lands (`mdKitLand`) as a Catcher site on its tile (or the nearest that will take it within 2; none, its goods fall as
  crates) holding its cost, `b.kitT` 1: it assembles itself over `kitBuild` (20) s, no Worker needed (`updateBuilding`),
  then claims `kitClaim` (3) tiles of land (`b.claim`, a military claim as a Port founded by sea has); the Driver is
  aimed at it, unless it is in a line already (a pair stays a pair). Flak bursts a kit as any canister (`canDown`: "A Catcher kit was shot down"). **Far end full**: what a
  far end has room for (`mdRoom`: `full` (64) of a good, or its keep if more, less what it holds and what's in flight)
  caps every load toward it (`mdAvail`), so a goods list to a far end nothing collects from stops; it counts each good on
  its own (the owner's question, decided Nov 26 2026: a cap on the whole stock would let 64 Cement nobody uses stop the
  Fuel its Generator burns); the near end's status
  and panel say "Far end full" (`mdFullGoods`). **The rival** (`aiMassDriver`, `AI_MDRIVER`; Medium and up, one line,
  the Architect from 600 s, the others from 900 s, every 20 s): on a map of islands, mesas or canyons (`aiMdMap`:
  Islands, Sky islands, Four Isles, Grand Canyon) to its nearest fort or store 16–52 tiles out on ground its
  robots can't walk to (another `walkZones` area: over a Viaduct, a landing's), elsewhere only to one no link or road
  reaches; with Cement in hand, a usual site free, a Bot Foundry and Chip Fab of its own and Fuel to spare (12, and a
  Refinery or two Bio Farms: the Driver fires by a Generator), not the Alloy and Chips (they never sit in its storage:
  the sites ask for them), a Driver site 3–9 tiles from its Command Base facing it, a Generator by it, and, when its
  Workers and Haulers get to the foothold (the same `S.zone`), a second Driver site by it (`aiMdFarDriver`,
  `aiMdFarSpots`) if mines or the like (an output, no input: `aiMdTwoWay`, `mines` 1) stand round it, goods both ways,
  else a Catcher site; where they can't, a Catcher kit once the Driver stands; the sites and the kit's load are High priority (`sitePrio`, `b.kitPrio`) and count as owed
  like a seized megastructure's fee (`megaFeeOwed`: its conveyors don't hand on what they need, its Ammo Plant and then
  its Foundry rest), and its usual 120 s give-up waits 420 s for them as for a Silo; then it aims the Driver (pairing the
  two), puts a Generator by a far Driver, and `mdPlan` runs the line. A line to a Catcher its Workers reach is upgraded
  once mines stand round the Catcher: a Driver site beside it (`pair.up`), and once built the home Driver pairs with it
  (the Catcher stays, as storage). Lost, it tries again after 300 s. Not in the Hollow (`worldBan`). **Drawn**: the Driver's art points along its tiles toward its far end
  (`mdriver-<dir>@T`, e/w lying east-west, n/s north-south, `mdDir`; framed wide, `MD_FRAME`), the Catcher's arms swing
  in as one lands (`catcher-closed@T`, `mdArmsIn`); `drawMassDrivers` (in the air layer) lights the coils in sequence
  while it charges, with arcs crackling up the rail from the breech, the shot's flash, a faint guidance beam while a
  canister flies (from a muzzle to the cradle or the other Driver's muzzle: `mdPort`), the canister (a
  stubby gunmetal cargo container, ribbed, with corner castings, a team-colour band and an amber running light, holding
  its heading) with its streak and shadow, the coils' faint glow after dark, and the aiming preview (the reach, your
  Catchers and other Drivers ringed, the arc to the one under the pointer); a Driver catching one flashes at its muzzle
  and brakes it down the rail (a Catcher never fires: its arms swinging in are all it does); `MD_ART` holds
  the renders' marks. Sounds: `mdcharge`, `mdlaunch` (the crack and the whistle), `mdcatch`, `mdburst`, `mdthud`. The
  mission **The Schedule** (Industry and Trade) teaches it: a Driver at home and one at the camp, paired, power at both,
  Auto and a goods list, the camp's spare coming home, then a Catcher (one way) and a Catcher kit.
  `node tools/massdriver-test.js` checks a pair both ways, a Catcher one way (it never fires), pairing (a third refused,
  stand down and re-aiming breaking a pair), an Outpost or Keep refused, Auto, 50 tiles over the sea on Islands, Flak,
  old saves, the Catcher kit (refusals, a save in flight, self-assembly, its land, Flak), Far end full and a rival's
  line and its upgrade to a pair. Measured over 30 tiles (kept loaded): about 96 goods a minute each way over land,
  about 118 across the sea.
- **Vulcan Bombers** (Versus; `BOTS.bomber`, `BOMBER`): built in an Airfield's hangar, two to a hangar. A sortie
  (`orderStrike`, `strikeBlocked`: parked, in reach of a full tank) loads `BOMBER.ammo` (6) Ammo at its Airfield (which
  keeps that much a bomber, `airKeep`) and `BOMBER.fuel` (3) Fuel on top of what its tank needs (`tankFuel`; it takes
  off only with all of it there, none taken till then, and says what it waits for; till it takes off the `strikeCancel` order,
  `cancelStrike`, calls the strike off from the Airfield's or the Army panel, the Ammo it loaded going back), flies out like a Cargo Plane and over the target drops one bomb
  (`bombDrop`; a vehicle on the move is led, and a target that's gone sends it home): `damage` 14 to the building aimed at
  (a Command Base or Keep held at `missileFloor`, see `captureOnly`), `splashBld` 4 to others and `botDamage` 8 to robots within `splash` 1.3, double on a
  vehicle hit squarely (a Tanker explodes). Home again it rearms for `rearm` 25 s (`bomberOnGround`); a bomb it didn't
  drop goes back into Ammo (the sortie's Fuel is spent). What it still lacks to take off from its Airfield's unclaimed stock
  (stock less `res`), and what's on its way there, is `sortieShort` (the check `bomberOnGround` takes off by). The
  interface's automatic pick (`readyBomber`, `readyNapalm`, and **Strike: tap a target**, which re-picks for the target
  tapped: `autoRepick`) goes through `bestBomber`: the first free bomber whose Airfield can launch it now, else the one
  least short once what's on its way arrives, and the order's message says what it waits for (`sortieWait`); a bomber
  picked by hand is never swapped. Waiting for Ammo while the colony's storing garrisons hold only their own
  (`ammoHeld`: a Command Base's Keep Ammo here, which no supply order draws on), the message and its panel say so
  (`ammoReserveNote`). Flak Guns shoot it down. The AI (not a Warden) builds an Airfield from 22 minutes with its Ammo
  Plant running, one bomber, and a sortie at most every `AI_BOMB_GAP` (240) s at the most valuable building or loaded
  Tanker no Flak covers (`aiBomber`, `AI_BOMB_VALUE`). With the Airfield it puts up one more Fuel maker, decided once
  (`P.airFuel`): a Refinery while its Oil Pumps outnumber its Refineries, else a Bio Farm where there's soil its farms
  don't work, else a Refinery (and a pump) on oil; it goes up even with Fuel in stock.
  A Viaduct's deck can be bombed: a tap on a deck tile (`crossingAtTap` / `viaductOver`, which also make a tap on a deck
  or a Ropeway's cable select its nearer end) sends the `strike` order with that tile; the mission keeps it
  (`u.mission.deck`), the bomber flies there (`strikeAim`) and the bomb (`m.deck`) falls on it. It counts against the
  span: `damage` off the end nearer it, or the other end if that's the weaker (`deckBombEnd`), so two bombs anywhere on
  a deck bring it down (an end's `armor` is 24, and one end falling takes the other). The check that holds a bomb when
  those already falling will finish the target reckons a Viaduct as a span (`spanDoomed`).
- **Napalm** (`NAPALM`, the bomber's other payload): picking a bomber's target the strike banner's **Payload** switch
  (`strikeSeg`, keys B and N, `UI.strikeKind`) chooses Bomb or Napalm; a building's panel has **Drop napalm** beside **Drop
  bomb**, and any fertile soil or crop tile **Drop napalm** (`napalmSection`, `refreshNapalmSection`: whenever you have a
  Vulcan Bomber, whoever farms it; on your own (`soilHolder`) it reads **Drop napalm on your own farmland**, and greyed out
  the hint says why: rearming, out on sorties, out of reach) (`napalmFromPanel`). The `napalm` order (`orderNapalm`,
  `napalmBlocked`: parked, any `T_GROUND` tile in reach) makes a `strike` mission with `napalm: 1` and the tile (`x`,
  `y`, no target). On the ground it takes no Ammo but `NAPALM.fuel` (3) Fuel on top of `BOMBER.fuel` and its tank
  (`bomberOnGround`: it waits, saying so, until all of it is there; `u.napalmLoad` goes back into the Airfield if it
  lands with it). Over the tile it drops a canister (`napalmDrop`, a `bomb` missile with `napalm`), and where it lands
  (`napalmImpact`) every tile within `radius` 1.5 (`napalmTiles`: the tile and the eight round it) has its crops and
  stalk groves burned and its fertile soil scorched for good (`scorchSoil`), and a fire (`S.fires`, `updateFires`,
  `napalmBurn`, every `tick` 0.5 s, saved with the game) burns for `burn` 6 s: `bot` 0.6 a second to enemy robots on
  those tiles and `bld` 0.6 a second to enemy buildings (`bombHit`, so forts stop at their floor). The aiming overlay
  (`drawNapalmPick`) shows the bomber's reach and the soil it would burn (`napalmSoil`). The AI (`aiNapalmSpot`, in
  `aiBomber`) napalms an enemy that gets its Fuel from Bio Farms (`AI_NAPALM_FARMS` (2) or more at work, no Oil Pump that
  isn't dry) while its own Fuel is at least `AI_NAPALM_FUEL` (12), at most every `AI_NAPALM_GAP` (480) s, on the tile
  round one of its farms (no Flak covering it) where it scorches the most soil, `AI_NAPALM_SOIL` (3) patches at least.
- **Scorched earth** (`scorchSoil`): fertile soil burned by napalm or a Torch loses `S.fert` for good and is marked in
  `S.burnt` (tile → 1, saved; `burntSoil`), drawn as charred black earth (`drawBurnt`, a dark tile on the minimap) and
  repainted at once (`markDirty`); a crop on it burns; soil under a building is spared. The burner's tally:
  `stats.scorched`, and `stats.scorchedFoe` when the soil was a foe's (`soilHolder`: the owner of the nearest Bio Farm
  whose fields reach it, else the land's). A Bio Farm with no soil left says its fields were burned (`burntIn`).
  `hashState` covers `S.fert` and the fires.
- **Forts taken out** (`fortTaken`, `stats.forts`: Siege Breakers' "Take out {n} Walls or turrets"): a foe's built
  defence (`DEFENCE_TYPES` but the Silos) counts for whoever took it out, by any means: robots shooting, burning or
  capturing it (`captureBuilding`), or a Missile (direct or its blast), a nuclear one, a bomb or napalm
  wrecking it. Missiles and bombs used not to count. Played headless with the AI on your side plus the hints'
  steps (three starts each), every game is still won, and the goal comes a little sooner where it came last: on
  average 15:02 to 13:06 on Easy, 24:40 to 23:44 on Normal, 27:00 to 25:02 on Hard, the mission 20.8 to 18.9, 27.0 to
  26.1 and 30.1 to 28.4 minutes. The hints alone (no AI) play the same as before.
- **Flak Guns** (4 Cement, 3 Alloy; Build → Defend; Versus): a twin anti-aircraft gun (`def.flak`, `updateFlak`). It
  tracks the nearest enemy aircraft in the air within 7 tiles (`aircraftNear`; never one on the ground, never a robot)
  and every `reload` s fires a salvo of `salvo` shells, each led to where the plane will be when it gets there (shell
  `speed`) give or take `scatter` tiles (`S.flak`, `updateFlakShells`); a burst hurts every enemy aircraft within
  `splash` (`hitAircraft`, `damage` at the middle). One Ammo is `shells` (8) shells. A Cargo Plane gets through one
  quick pass over a gun hurt and is mended at its Airfield; a few guns bring it down (what it carried is lost) and it
  falls burning and crashes, leaving its wreck (see **Aircraft shot down**). Bursts are drawn in the air layer
  (`drawFlakBurst`: a flash and fragments, then a ragged black puff that drifts and fades). The AI puts up two Flak
  Guns by its Command Base once a rival has an Airfield or aircraft.
- **Aircraft shot down** (`hitAircraft`, `AIR_CRASH` in `js/defs.js`, keyed by type; a type with no entry falls as
  `plane`): the wreck falls (`S.drops` kind `wreck`, `dur` = `fall`: Cargo Plane 7.5 s, Vulcan Bomber 6.5, Airship 11)
  along `crashPath`: on the way it was flying, its heading turning through `turn` radians (`d.spin`'s way, from
  `hash2`) and `glide` tiles of ground covered in all (Cargo Plane 7, bomber 8.5 in a tighter turn, Airship 2.4),
  slowing as it drops; worked out in `CRASH_STEPS` (24) even steps with the game's own trig (`dcos`, `dsin`), so every
  device brings it down on the same spot, kept inside the map. `crashLand` (from `landDrop`): a fireball where it hits
  (`blast`) and two more as its tanks go up, the wreck skidding on `skid` tiles and slewing round (`slew`), fires along
  the hull burning `fire` s (45, 35, 75), long scorch marks; the `aircrash` sound, heard far off by its owner, whoever
  shot it down and the land's owner (`aircrashnear`, on screen only, for anyone else). Harmless, as before: nothing is
  damaged. On open ground (`wreckGround`: ground, no building or site, road, track, pipe, lava, Trade Post or Uplink)
  the wreck stays for the rest of the game in **`S.wrecks`** (`{ id, type, owner, x, y, a (heading), t (when),
  tiles }`: the tiles its hull lies across, `len` tiles long), saved and hashed
  (`hashState`), at most `WRECK_MAX` (32), the oldest going first. Into water, lava or a chasm it's gone. It blocks
  nothing (paths, building and placing never look at it); `clearWrecks` (every 10 steps) lets a wreck go once a
  building or site, road, track or pipe is on one of its tiles, or the ground there changes (the tide in: `setTide`).
  `checkSave` checks a save's wrecks. Drawn: the fall by `drawCrashUnder` (first in the air layer: the fire's light
  on the ground, the shadow, every smoke trail, a crashed one's for `trail` s after) and `drawWreck` (`crashNow`: its
  height, a plane losing it slowly then diving, the Airship settling; its roll and pitch as squeezes, the Airship's
  back breaking; the body drawn by `drawPlane` into its own canvas, charred, `crashBody`; flames from `CRASH_LOOK`'s
  places as they catch, smoke rolling off them, `CRASH_LOOK` `pieces` breaking away, tumbling down on their own
  smoke), with the `planefall` or `blimpfall` sound (`falling` in `js/audio.js`: engines failing and the wind rising,
  or the Airship's groan, lasting to the crash: `sfx`'s `dur`). The wreck on the ground is drawn with the remains
  (`js/ambient.js`: see **Cloud shadows, remains and beacons**).
- **Ships and Ports** (naval maps only: Islands and Lakes, `naval` in `SHAPE_PRESETS`, `navalMap`; `NAVAL_ON` switches them
  off everywhere): a **Port** (8 Cement, 3 Alloy; Build → Move) is storage on land beside water at least `SEA_MIN` (20)
  tiles big (`portDocks`; `seaNet` labels the bodies of water). Building on other islands: `buildZones` lets you build in the Command Base's zone and any where you hold a built store
  or garrison (a Drop Outpost, an Outpost, a Port). A Ferry founds a Port (`orderFoundPort`, `PORT_FOUND`: 12 Cement, 4 Alloy
  loaded at its Port, up to 4 Workers) on an empty shore nobody holds; it claims `claim` 4 tiles (`b.claim`, read by
  `computeTerritory`), and the Ferry heads home running a ferry line to it. A Ferry under your orders (`f.manual`:
  `orderSail`, `embarkWarbots`, `orderBoardFerry` with `v.embarkOn`, `disembark`, then `ferryBack`) sails anywhere, takes
  warbots aboard off a beach within `FERRY_REACH` and puts them ashore beside it; meanwhile it doesn't serve its line
  (`ferryLines`), and a line with no Ferry or no far Port puts its waiting passengers off again (`unloadFerry`). Warbots
  aboard stay aboard when the Port or Airfield they left from is lost (`releaseBotsFrom`, `aboardHold`).
  Ships are built at a Port's shipyard (`BDEFS.port.yard`, `updateYard`,
  `YARD`: a round of 1 Alloy + 1 Chip every 8 s, haulers bring `YARD.hopper` of each, asked for like a factory's inputs and
  as urgently as a Bot Foundry's, and held there for it: `yardHeld`, which `supplyOf` keeps every other request off;
  until Nov 23 2026 a supply order, which a colony feeding its Foundry by conveyor never filled, and the Foundry's
  Haulers took the parts back out, so a rival's bomber was almost never finished) and put to sea there (`launchFromYard`); they sail open water by `seaRoute` (8-way A*, never cutting a corner of land, under
  bridges) and move like trains. They burn Fuel under way (`SHIP_BURN`, a tank of 100 like a truck's) and fill up from a
  Port's Fuel when they tie up below `SHIP_REFUEL` (each Port with ships keeps `PORT_FUEL`, 4, which haulers bring;
  running low, an idle ship sails to a Port with Fuel, `findFuel`; empty, it crawls at half speed); they're mended
  while tied up (`SHIP_MEND`). **Container Ships** (40
  goods) and **Tanker Ships** (40 Crude or Fuel) take the dispatch role `'sea'` (`shipAt`): a Port's supply orders are
  filled by ship from another Port on its water, and a far Port sends its spare goods home to the Port nearest the
  Command Base, `SHIP_MIN_LOAD` (8) or more. A sunk ship's load goes down with it; a Tanker Ship explodes like a Tanker.
  A **Ferry** serves a ferry line (`b.ferryTo` on both Ports, `setFerryLine`): `ferryLink` makes the line a link in its
  owner's routes (`findPath`, at `FERRY_COST` times the distance plus `FERRY_BOARD`) and joins the zones at its ends. A
  bot whose route crosses waits in the Port (`u.ferryWait`, `ferryPassenger`), boards (six seats, `seatsFor`: a truck
  two, a Road Train three), sails and carries on from the far Port (`updateFerry`, `unloadFerry`); it gives up after
  `FERRY_GIVEUP` s. One Ferry works a line (`lineFerry`: the oldest free one based at either end); any others based
  there wait tied up at their Port as spares, for beach landings and founding Ports (the Port panel offers a spare
  first, `portFerry`), and take the line over if its Ferry is sent off. (Every Ferry based there used to work it, so a
  second one bought was never free.) **Beach landings** (`orderLanding`, `doLanding`): a Ferry tied up at a Port takes up to six armed
  warbots (free ones first, then stationed ones) and lands them on any shore tile it can reach, where they hold a rally
  flag; `LANDING_GATHER` s after the order it sails with whoever is aboard. A Ferry sunk with bots aboard takes them
  down. Turrets, Bunkers, Mortar Pits, Missiles, Destroyers and Coastal Batteries hit ships (see Warships); warbots don't chase them (`nearestEnemyBot` with `land`).
  The rival builds a Port once its Foundry runs, a Ferry with a fair army, and every few minutes lands six warbots
  beside whichever enemy building it can reach that's least guarded (`aiNaval`). An island colony that has
  run out of working Mines can use a single reachable Ore deposit. When its home island is short on Ore and its
  enemies are across the water, the first Port can use an extra build slot and its first Ferry gets priority for
  parts before the rival starts a bomber Airfield. Against a rival across the water
  (Medium and up, in missions too), once it has a decisive lead (half as many warbots again and four more) or a landing
  is held back by the guns over the beach, it lands a band instead (`aiBeach`, `P.beach`, `AI_BEACH`): it picks the
  rival's Command Base if it has the warbots to take it, or else the fort it takes fewest to take, and a beach out of
  the guns' reach near it (off the rival's land where it can be: warbots standing about there run their batteries
  down), orders a second Ferry, and brings load after load until the band is strong enough, then goes in at the gun
  covering the target first; it goes with seven tenths of that after four minutes or when its batteries run low, and
  calls the band off after seven minutes, or once it has lost two in five of what it sent. Later (after 15 minutes) it builds a
  second Port out toward the enemy, gives it supply orders (Cement and Ammo) and orders a Container Ship to keep it stocked
  (not while its Ferry is on order: a yard builds a Container Ship first, and short of Alloy the Ferry waited half an
  hour). **The rival's aircraft** (`aiAir`, `AI_AIR`, `AI_AIR_STYLE`, js/ai.js; Medium, Normal and Hard, only on The Ring and
  Sky islands, where every way across is a Viaduct, a Ropeway or a flight: the Viaducts of a Ring chain were measured to
  join both home asteroids by minute 10, yet 5 of 8 Ring games and all 8 Sky islands games were still undecided at 45
  minutes: the armies met at the Viaduct and neither got through; no other map is touched, so a connected map plays
  exactly as before). From a few minutes before its doctrine's start time and an army of `AI_AIR.first` (5) it puts up an Airfield
  (`aiAirFields`: the Airfield goes into its build plan; with a gap in the world the Vulcan Bomber waits until a Cargo
  Plane is flying, so the Chips go to the plane first) and orders a Cargo Plane in its hangar; from an army of 10 it keeps
  its doctrine's count of planes (a second Airfield each), one more from 18 (`aiAirPlanes`). From its doctrine's start
  (`AI_AIR_STYLE.at`) and with the lead over a rival that doctrine wants (`lead`: a multiple of that rival's army, and
  `more` over it), a plane ready and warbots to spare, it flies a band across like a beach landing (`aiBeach`): the target
  is the rival's Command Base (or, for a Salvager, the fort it takes fewest to take) and the landing spot (`aiAirSpot`) a
  ground tile of its area within `AI_AIR.reach` (22) tiles of it that a plane can drop on, out of every gun's reach and of
  the sortie of the forts round it, and a plane's way there kept `Flak Gun range + 3` tiles clear of enemy Flak Guns
  (`aiAirFlak`: the first test flew both planes into the Flak), off the rival's land where it can be. Each plane brings two
  warbots a flight (`orderAirdrop`, `AI_AIR.flight`); the band gathers under the flag the drop leaves them at until it
  has `need` (what the target takes, `aiAirNeed`: `aiTakeNeed` and `AI_AIR.more` over, times the doctrine's `need`; 24
  at most; against a crushed rival, twice its army and two), then the flag moves beside the target and the band goes in
  at the gun covering it first, as a beach landing does. It goes with seven tenths of its need after five minutes, is called off after nine
  (`AI_AIR.give`) or once it has lost two in five of what it flew in (`P.beaten`, five minutes' peace for that place), and
  the next band waits a minute (`AI_AIR.gap`). Warbots left idle in another area attack the nearest enemy building there.
  Doctrines (`AI_AIR_STYLE`): the Herald starts first (8 minutes, with a lead of nine tenths and a band of seven tenths: a
  rush), the Salvager from 9 with an even army and four fifths of a band, taking the fort that is cheapest to take rather
  than the base (a raid), the Steward from 10 with a lead of 15 in 100, the Architect from 11 with a lead of a fifth, the
  biggest band (115 in 100) and a second plane, the Warden from 13 and only with a decisive lead (half as many again), a band a fifth
  bigger and its Flak Guns (the usual: Flak once a rival has an Airfield). Easy never flies. Not in the Hollow (`worldBan`). A rival
  with next to nothing in the way of planes or an Airfield flies nothing; a Viaduct chain keeps coming (`aiBridge`). The art is top-down like the trucks
  (`renderer/b/ship.js`, `renderer/b/port.js`), drawn two tiles wide with a wake under way (`drawShip`: two arms and a band of foam along the path its stern came by, `shipWake` / `drawShipWake`, a short trail of points kept per ship in `R.wakes` by the game's clock, tapering and fading over `WAKE.life` 5 s; churned foam and a bow wave at the hull); a ship tied
  up is drawn at its Port's dock. On naval maps a bridge tile costs more the further it is from shore (`bridgeMul`:
  `BRIDGE_NEAR` 2 tiles at the usual price, then `BRIDGE_STEP` 1.5 times more for each tile further).
- **Warships** (the owner's naval war, Nov 28 2026; `DESTROYER` and `BDEFS.coastal.coast` in `js/defs.js`, sim.js
  "Warships", `aiNavy` in `js/ai.js`). The **Destroyer** (`BOTS.destroyer`: 60 hit points, `WORKER_SPEED` × 2.6; six
  yard rounds of 2 Alloy, 1 Chip, 1 Fuel, `round`, so `yardGoods` asks for Fuel too) is a sea unit commanded like warbots:
  `selectable` takes it, `ORDERS.command` hands it to `navalCommand` (an enemy tapped: attack; one of your ships: escort;
  one of your Ports: home; water: move and hold) and `ORDERS.navy` gives `orderNavy`'s move, hold, attack, escort,
  patrol and home. Its task (`nmove`, `nhold`, `nattack`, `escort`, `patrol`, `nhome` with the order to `re`sume) is
  run by `updateDestroyer` / `navalOrder`, routing by `seaRoute` to a water tile picked by `navalSpot` (within gun range of
  a target, at its charge's side) no oftener than `DESTROYER.repath`. Its main gun (`destroyerGun`, `DESTROYER.gun`:
  7 tiles, a shell every 2.4 s, 7 to a ship, 5 to a robot on the shore and 2 round it, 4 to a building through
  `shellBuilding`) turns (`u.aim`) and picks targets with `navalPick` (warships, ships, armed robots, robots, then
  buildings, Coastal Batteries first); a magazine of `mag` 30 shells, refilled at a Port (`perAmmo` 5 an Ammo; a Port keeps
  `portAmmo` 4 Ammo and `PORT_FUEL` Fuel once its owner has Destroyers, held for them as an Airfield's for its planes:
  `navyHeld` through `planeHeld`, so no other delivery carries it back out; with a Destroyer tied up there (or on its way there)
  to rearm and no Ammo in or on the way, its Ammo is asked for first, `portShipsDry`; a shipyard with a Destroyer on order holds its
  round's Fuel too, `yardHeld`). Its laser (`destroyerLaser`, `DESTROYER.laser`: 4½ tiles, every
  0.35 s) takes an enemy Missile in flight out of `S.missiles` (it never lands) or burns an aircraft for 4
  (`hitAircraft`). Below `hurt` (30%) of its hit points, `fuel` 15 or with an empty magazine it sails to the nearest Port
  (`navalLow`; out of shells, the nearest with Ammo to give if one on its water has any: `navalArmPort`) and takes up its order again once `ready` (after `wait` 60 s, a third of a magazine will do; from a Port with no Ammo it goes out empty, its laser still at work, and checks again `dry` 150 s on: `u.dryT`). It fills its tank there to `ready.fuel` 80 (above `SHIP_REFUEL`, where other ships stop: one tied up with 70 to 80 used to wait for ever), or, from a Port with no Fuel, goes after the wait with `fuel` × 2. The **Coastal Battery** (`BDEFS.coastal`, a defence:
  `DEFENCE_TYPES`; on the shore beside open water like a Port, naval maps only: `canPlace`) shells enemy ships out to 10
  tiles and robots on the shore within `coast.land` 6 (`updateCoastal`), 12 a shell to a ship every 2.6 s, Ammo 3 shells
  each, and can be aimed (`canFocus`). Naval shells fly as `S.missiles` entries with `nshell` (1 Destroyer, 2 Battery),
  follow their target (`navalTrack`) and land on it (`navalImpact`: a splash on the water, a sunk ship's message, the
  `sunk` stat); a ship sunk goes down as ever (`killBot`). Measured (`tools/naval-war-test.js`): a Container Ship sinks
  in about 10 s, a Battery beats one Destroyer and falls to two (losing one) or three. The rival (`aiNavy`, `AI_NAVY`) acts
  only where its Ports share water with an enemy's Ports or ships (`aiNavyStake`): from 9 minutes, with a fair army, a
  Destroyer to escort its shipping, one to hunt the enemy's and one more for each enemy Destroyer on its water (up to
  `most` by level), escorts for its Ferries on landings and ships under way, hunts for enemy ships no Battery covers,
  shelling of an unguarded enemy Port (Commander and up), a guard post off its furthest Port (or off one enemy aircraft are
  over, for the laser); its Destroyers meet an enemy Destroyer off its Ports (`defend`), shell a Coastal Battery only three
  together or two beside a landing of its own (`batt`, `battLand`) and turn home under half their hit points with enemy guns
  near (`hurt`). Its shipyard puts the Destroyer first (`aiNavyYard`): its first one, and another while enemy Destroyers
  outnumber its own, waits behind no other ship order (with a Ferry afloat, the yard's other orders are held, `P.navHeld`,
  and put back once it's launched), the yard goes to High priority, and the Bot Foundry rests while the yard is short of
  Alloy or Chips (`P.navRest`, `rest` s at most a Destroyer, only with its army no more than `behind` short of its
  rival's and nothing at its gates); while its Destroyers are short of shells with no Ammo at any of its Ports
  (`aiNavyDry`), its Ammo Plant works through whatever it was resting for (a founding kit, an upgrade, a missile site); and Coastal Batteries by its
  Ports once an enemy warship or Ferry has come near them (`P.navSeen`). Land maps never reach it, so they play exactly as
  before. Art (ART_GUIDE Batch 69, the owner's picks: the Destroyer "Shard", the Coastal Battery "Rampart"): `drawDestroyer`
  turns the hull (`destroyer@T`) to its heading and puts the gun house and laser mount (`destroyer-gun-K`, `destroyer-aa-K`,
  16 ways) on its marks (`DESTROYER_ART`); the Battery is `coastal@T` with `coastal-head-K` and `coastal-flash-K`, battered
  (`coastal-dmg@T`) below 40% armor.
- **Freight rail** (`RAIL_*` in `js/defs.js`; the rail section of `js/world.js`; `layRail`, `deliverTrain` in
  `js/sim.js`): track is a tile layer (`S.rail`), laid instantly from the Paths **Rail** tool (`RAIL_COST` a tile, mostly
  Cement with a quarter of an Alloy, paid through the same credit as road Cement; `RAIL_BRIDGE_COST` over water,
  `RAIL_TUNNEL_COST` through rock: a Rail drag carries straight on over water and through crags, `drawRailTunnel`). Track
  joins where a road would (`railStep` uses `canStep`): on one level, or a level up or down over a Ramp (natural or
  built in Paths), where trains drop to `RAIL_GRADE` (0.55) of their speed and brake for it in advance (`driveSpeed`);
  rail bridges join any level, and a Viaduct with track on both abutments joins its ends (`railNbrs`). Dragging track
  across a one-level cliff with no Ramp says to build one there. A player's drag (the `paths` order's `rail`:
  `queueRail(p, t, true)`, `railBlocked(p, t, true)`, `railClearable`) can run over resources (not a Bio Farm's crop,
  a Seed Mast's bed or an oil seep, which stays under the track as ever): each such tile is marked for Workers to clear
  (`setClr`, as Paths → Clear; `clearWhy` doesn't count the colony's own planned track as in the way), the plan waits in
  the queue (`planQ`) until the resource is gone and then pays and goes down; taking the plan up drops its mark. The
  rival's track still routes round resources (`queueRail` without `clear`), so its games are unchanged. Rail Stations stand beside the track and build Freight Trains in their rail yard (the same `updateYard`; the Foundry
  builds neither ships nor trains, and orders for them in an older save move to a yard);
  their platforms are the track tiles next to them (`railPlatforms`), and `railNet` groups stations by line. Freight
  Trains (56 goods) take the dispatch role `'rail'`: trunk runs from a far station to the home station and supply orders
  between stations on one line, `RAIL_MIN_LOAD` (10) or more; `railRoute` plans along the track. Trains never need charging:
  they run off the track's power (`workerBattery` keeps a rail unit's `bat` at 100).
  A station's request takes from a station nearer the Command Base what it holds (`supplyOf`), and from a farther one
  only what that keeps beyond its own list (`keepSupply`), and nothing at all for what it stocks automatically (`auto`
  above its supply order, in `dispatch`'s `railHas`): goods go out along the line, never back in to stock another.
  A station (or Mast or Terminal) finishing, built or moved, clears `P.railT` (`completeBuilding`) so `railPlan` runs at
  once. Before Dec 6 2026 a station just moved had no list for up to 2 s, all it held counted as spare, and on the
  owner's save six trains carried the Ammo and Warheads of the moved front station back up the line.
- **Electrified track** (drawing only, `js/render.js`; ART_GUIDE.md, "Electrified track" and Batch 66): overhead catenary
  over a lit guideway. The track art (ART_GUIDE Batch 66, the owner's pick C "Colony guideway") has the guideway in it:
  `drawRail` lays `rail-<piece>-<q>` (`railArtKey`: each turn its own render, unrotated; a staircase's curve
  `rail-diag-<q>`), `drawTrackPower` its `-strip` mask in the owner's colour (`railStripTint`) and the catenary's shadows
  (`railCatShadow`), `railGlowTile` the tinted strip as a halo and line with the buffers' `rail-end-<q>-glow`, and the
  guideway's per-frame lit edges are left out (`railPowerChunk`). What follows is the code's drawing, kept while that art
  is not in. Baked with the ground over the rail art (`drawTrackPower`, the centre line from `railCentre`/`railPowerSegs`:
  straight, curves, tees, crosses, a buffer's end, stopping at a level crossing's road; on a staircase of curves,
  `railStair`, straight from edge to edge on a gravel bed of its own as `railGlide` runs the trains, `railBand`; on a
  Viaduct's deck too): a dark guideway with polished running rails and a strip in the owner's colour, and the catenary's
  shadows and mast footings (`railMasts`: a portal gantry every third tile of a straight, a single mast on curves,
  diagonals and buffers). At dusk and night the strip, the guideway's edges, the masts' lamps and a Rail Station
  platform's feed are baked into the night glow map (`railGlowTile`, in `glowTiles`, laid on by `drawBiomeGlow`). Every
  frame, for the 16×16 chunks in view only (paths kept per chunk by `railPowerChunk` until the track, roads, stations or
  Signals change, checked every few seconds against `railPowerSig` for owners, the Murmur's dark and platforms, which
  repaints the chunk: `redrawRegion`): `drawRailPower` on the ground (light flowing in the strip, one cached path per
  phase, `RP_PHASES`; at night the strip and edges crisp; each train's glow, the strip brightening ahead of it with
  chevrons, its pantograph's light; arcing at the ends of track torn up by raiders, `railCutWatch`: a player's `railCut`
  count going up as the track goes), and `drawCatenary` over the trains (gantries, masts, the contact wire and droppers,
  glowing at night; the wire lit over a train and arcs at its pantograph). Signals are fed from the wire (a feeder and a
  light in the owner's colour at the post's foot); planned track shows the guideway's edges and the wire dashed. Nothing
  of it is saved or read by the game.
- **Rail signals, double track and level crossings** (`RAIL_SIG`, `SIGNAL_COST` in `js/defs.js`; `railBeside`,
  `railBlocks`, `railRoute` in `js/world.js`; `railTick`, `railScan`, `trainAhead`, `railJams`, `railRefuge`,
  `trainGiveWay`, `trainAside`, `railHits`, `railHit`, `toggleSignal` in `js/sim.js`; `ORDERS.railSignal`):
  - *Double track by dragging.* Two track tiles side by side don't join when each has track on both its other sides
    across the way between them and neither line carries straight on beyond them (`railBeside`, inside `railStep`): a
    line dragged beside a line runs on its own and joins it only at its two ends (a passing loop; long, double track).
    A line running into a double track still crosses both; a one-tile gap in one line makes a crossover at each end of
    the gap. A pure rule of the layout (nothing saved): older saves follow it. `setRail` repaints two tiles round.
  - *Track through a station* (Dec 7 2026, the owner's ask; `railThru`, `railThruSet`, `railOn`, `stationRail` in
    `js/world.js`), as a road runs through an Outpost: a built Rail Station (not a Trade Terminal) with track joining
    it (by level: `railLevel`) on two or more of its four sides has the track run across its own tile. `railStep` joins
    a track tile to such a station's tile (never station to station, and `railBeside` never applies there), so
    `railNbrs`, `railNet`, `railBlocks` (the tile is a section of its own between its platforms), `railRoute` and the
    train code (`onTrack`, `trainComps`, `trainRouteCheck`, `railRefuge`, `ownStationBy`: a train giving way can wait
    in it, `assaultCut`) treat it as track (`railOn`). Platforms are still the track beside a station
    (`railPlatforms`): trains bound for it stop there, and leave from there. Nothing is stored: `S.rail` stays 0 on the
    station's tile (no cost, no take-up, no Signal there; robots on foot never stand on it), the set is worked out from
    the track and the stations (cached on `railVer`, which a station finished or lost now bumps, `stationRail`), so it
    needs no save field or hash entry and older saves join on load (the owner's Long haul save: three idle trains back
    at work, its home station 7 → 20 goods a minute). Drawing: the ground under the station gets its track piece, and
    `stationThru` (js/render.js) draws the track coming in from each joined side over the station's image to a dark
    doorway, graded for the time of day, the doorway lit at night. The rival's line planning (`pathRoute`) still ends
    its track beside stations. Test: `node tools/rail-through-test.js` (`RAIL_SAVE=<save.json>` adds the owner's save).
  - *Sections.* `railBlocks` (cached on `S.railVer` and `S.sigVer`, which goes up when a Signal or a Rail Station comes
    or goes) cuts the track into segments at junctions (a tile with 3+ ways: a section of its own) and each segment into
    sections at station platforms (each a section) and Signals (`S.sig`, tile → owner; a section starts there). One train
    to a section. Each step `railTick` (before anything moves; it changes only the trains' claims) lets claims go that
    are behind a train, and `railScan` rebuilds `RS` (not saved: all from the trains) from where each train's
    locomotive and wagons stand (`u.rtail`, the last `RAIL_SIG.tail` tiles it left) and the sections it claimed
    (`u.resv`, a tile of each, on its route), plus which way the trains on each single-line segment run. `trainAhead`
    claims the sections ahead within braking distance and `RAIL_SIG.look` tiles, a junction with the section past it
    (a short section between two junctions with the junction and section after it), and stops the train short of one
    held by another train or on a segment with a train coming the other way. A train in a station stays in until it
    can claim past the next junction (all or nothing), the trains in one station leaving one way in the order they
    began to wait (`u.qT`). Trains that wait on each other in a ring for `RAIL_SIG.yield` s (`railJams`): the one
    with the shortest way off the other's route (`railRefuge`: `RAIL_SIG.room` tiles clear of it, or a station of its
    own) backs there (`u.rev`), waits until the other has passed (`trainAside`, `RAIL_SIG.release` s at most) and
    goes on. A train waiting `RAIL_SIG.giveUp` s on the track drops its job. `railRoute` is a Dijkstra: running on the
    left-hand line of a double track costs `RAIL_SIG.keepRight` a tile, a tile under a train standing still
    `RAIL_SIG.busy`. Measured on a 54-tile line, trains shuttling between stations at its two ends for 10 minutes,
    trips a minute for 2 / 4 / 6 trains (`tools/rail-signals-test.js`'s layouts): before signals, when trains ran
    through each other, 7.2 / 14.4 / 21.6 on any track; now single track 3.6 / 3.6 / 3.6, two 8-tile passing loops
    5.8 / 7.1 / 5.2, double track 6.8 / 6.8 / 6.8, double track with a Signal every 10 tiles 7.0 / 13.8 / 16.9.
  - *Level crossings* (and any track): `RS.zone` marks the track a train stands on and runs over next, in sections it
    holds, up to `RAIL_SIG.zone` tiles ahead (`railRed`, `trainNear`); a robot or vehicle about to step onto track
    there waits (all the lines of a double track at once); one already on the track carries on off it, never queued to a stop on it (`queueRoom` is skipped on track) nor held by a junction's light. Drawn as a
    traffic light with the art's barriers (`drawCrossingGates`; on a curve tile of track laid on a diagonal, the lamps only).
    A road laid over track on a diagonal (a staircase of curves) runs along the track for a tile or more at each crossing,
    so a vehicle can be on the track for several tiles: `RS.eta` (`railEta`) holds how soon each train could be over each
    tile up to `RAIL_SIG.warn` tiles ahead (from its speed, speeding up; past its claimed sections only while it runs), and
    `railCrossClear` starts a vehicle over a stretch of track (every track tile of its way until it is off again) only if
    it can be past each tile, with `RAIL_SIG.reach` for the train's nose and `RAIL_SIG.clear` seconds to spare, before a
    train could get there; on the track, a train turning up that it can't outrun holds it on a tile no train is coming
    over. The lamps turn red too while a train is `RAIL_SIG.lamp` seconds off. (Before, it looked at 4 tiles' `railRed`
    only: on a diagonal, red came too late for a Hauler a few tiles along the road, and trains hit them:
    `tools/diag-crossing-test.js`.) Robots on foot pay `RAIL_SIG.walk` a tile of track
    (`tileCost`): they cross it but keep off it lengthways.
  - *Collisions* (`railHits`, `railHit`): a moving train wrecks a robot or vehicle on the track within 0.6 of its
    locomotive, in front of it, and takes `RAIL_SIG.hit` by size (a Worker or Hauler 1.5, a warbot 4, a Bulwark,
    Torch or siege gun 7, a Freight Truck or Tanker 9, a Road Train or Crawler 16 and `RAIL_SIG.stop` s stopped, `u.rstop`;
    armour takes 60%), with a blast, sparks and `trainhit`; `S.railHits` counts them. Not wild creatures or aircraft.
    **Never its own colony's or an ally's** (`railFriend`; the owner's report, Dec 10 2026, of a train running over the
    warbots it had just let out): `trainRoadAhead` brakes for them anywhere on the track ahead (`railBotsOn`, the robots on
    track tiles worked out once a tick), and one still there after `RAIL_SIG.stuck` s held (`u.fwait`), or met by a moving
    train (`railHits`), is nudged aside to the nearest free open tile off the track and re-routed (`railShove`,
    `S.railShoves`). Riders are let out off the track (`trainUnload`, `assaultLetOut`: a wider search before ever the
    train's own tile), and a hold flag's guard spot on plain track moves off it (`offTrackSpot` in the hold logic).
    `tools/rail-riders-safe-test.js`.
  - *Signals* (Paths → Signals, Shift+N): a tap on your own plain track (not a junction or platform) puts one up for
    `SIGNAL_COST` or takes it down (refunded; taking up the track refunds it too). Drawn with the automatic ones
    (`drawRailSignals`: before each junction, on each platform, on each Signal; red while a train holds the section).
  - *The rival* (`aiRail`, `aiRailRun`, `aiRailLoop`, `aiLayTrack`, `AI_RAIL` in `js/ai.js`): from `AI_RAIL.from`
    (11 minutes), Normal and up, one line: with a far working cluster (a Depot or Outpost `AI_RAIL.far` (18) tiles or
    more from its Command Base on the same ground, `AI_RAIL.works` (3) working buildings within 8 tiles, no station or
    Maglev Terminal there) and the goods in hand (the stations, the track's Alloy, `AI_RAIL.cementShare` of its Cement, plus `AI_RAIL.spare`: the
    rest of the track is laid as Cement comes in), it places (with room under the bot limit for
    its trains) a Rail Station 2 to 5 tiles from its Command Base beside its own road (nothing may touch a Command Base) and one touching the far Depot
    or Outpost (joined by conveyor), lays the track by Route to's search (`pathRoute`, a Ramp site at each one-level
    cliff) and orders `AI_RAIL.trains` (2) Freight Trains at the home station; `railPlan` stocks the far station. Once a
    minute it reads how long its trains waited at red (`P.railWait`, counted by `trainAhead`, a train and a minute):
    over `AI_RAIL.waitLoop` (8 s) it lays a passing loop beside the straight stretch furthest from its stations and
    loops (`AI_RAIL.loopLen` tiles, both ends on plain track, the far side clear), up to `AI_RAIL.loops` (2), then
    doubles the line beside every straight stretch it can with a Signal every `AI_RAIL.sigGap` tiles of both lines,
    running up to `AI_RAIL.most` (5) on double track; waiting little, it adds a train while the far station holds two
    loads (up to one more than it starts with, and one more for each loop). Lines are laid across its roads, not along
    them (`ROUTE_ROAD_RAIL`, Route to's weight for a road tile under track, for the player's Route to too). Its robots and convoys keep off the track but at crossings like everyone's
    (`RAIL_SIG.walk`). Lost, it tries again after `AI_RAIL.retry` s. In the 27-game set the rival never had a far
    cluster with Alloy to spare before the war was decided, so no line was built there (measured: IDEAS.md's git history).
    On a **Long haul** shape (`haulRich`: Long haul, Long Haul 2v2; the owner, Nov 29 2026) it plans for one instead
    (`AI_RAIL_HAUL`, `aiRailHaul`, `aiRailSaving`): a far cluster counts from `far` (13) tiles (in a straight line) with `works` (3) working
    buildings, and the route must be `track` (14) tiles or more. It doesn't wait for goods to pile up in storage (in a war
    they never do: sites and factories draw on every bit, and a first version that saved for the stations in storage never
    got there): it places both stations at once as High-priority sites (not while `P.homeCall`), lays the track's plan,
    and for `build` (600) s after keeps back what the track still to be laid costs and its first `AI_RAIL.trains` trains'
    parts (`P.railSave.need`: `aiAffordable` deducts it for anything but military buildings, and no second of a building
    that costs Alloy goes up but defences and what it is starved of). Meanwhile its Bot Foundry rests (`P.railRest`) only
    with a clear lead over its rival's army (`lead`: at least `min` 8, `more` 3 over it and `times` 1.25 it), never
    under attack, and while it rests the Ammo Plant and Chip Fab rest too with `ammo` (6) Ammo and `chip` (6) Chips in
    store. The bot-limit check stands, but for a Warlord (`aiRailRoom`, Dec 7 2026): in the owner's Long haul game (seed
    344771, 63×200) its army held it at 88 to 90 robots from minute 15, so it never laid a line and made a third less
    than the player with twice the land; on Long haul a Warlord passes the check, and while its line's first
    `AI_RAIL.trains` trains are still to come its Bot Foundry turns off at the limit less those trains (`spare`), so the
    station's yard gets their room. A line whose far station is refused after the home one was placed calls the home
    site off (one station standing with no line used to stop every later try). `P.railSave` is checked on load. `tools/rail-audit.js` reports when each colony
    first saved and first laid a line.
- **Which carrier** (`fleet-bench`: a far store full of Stone, 12 rounds of parts of each fleet, goods home in 8 min):

  | Distance | Trucks ×6, road | Road Trains ×3, road | Trucks ×6, asphalt | Road Trains ×3, asphalt | Freight Trains ×2, rail |
  |---|---|---|---|---|---|
  | 16 | 1200 | 1170 | 1512 | 2250 | 2996 |
  | 28 | 776 | 720 | 1128 | 1860 | 2016 |
  | 40 | 576 | 540 | 888 | 1560 | 1680 |

  Four trucks and a Road Train on plain road do worst of all (the Road Train holds up the trucks). The rail line ran
  15% longer than the road in these tests (it went round obstacles), and costs `RAIL_COST` a tile plus two stations.
  The Freight Trains were measured at 6 rounds of parts each; they're 5 now, so two cost 10 rounds, not 12.
- **Crawlers** (`updateCrawler`, `deployCrawler`, `packCrawler`): a slow tracked bot that drives off-road and deploys
  into the `crawlerbase` building (store, 4-slot charger burning its Fuel, Outpost territory, garrison 4). Packing up
  turns it back into a bot carrying the store's goods (`u.cargo`); if it's destroyed on the move they spill as loot.
- **Dismantled crates:** idle Haulers take reachable crates before their regular jobs. Workers can carry the remainder
  when Haulers cannot take it, after construction, staffing and other local Worker jobs. Not a rival's: it dismantles
  every gatherer that runs dry and every stuck site, so its crates wait their turn behind the goods its sites need.
- **Driving:** bots accelerate away from stops and brake for corners, junctions, red lights and the end of a trip
  (`BOT_ACCEL`, `BOT_BRAKE`, `BOT_CORNER` in `js/defs.js`; trucks have their own, slower values).
- **Frontier riches:** boulders, ore, crystal and oil hold more the further they are from the bases, up to 2.2× in the
  middle of the map; rich deposits sparkle. **Map shape: Long haul** on the new-game screen makes a narrow, long planet
  (75% as wide, 170% as long) with the bases far apart, its Ore veins and Crystal clusters holding half as much again (`haulRich` 1.5, on Long Haul 2v2 too: the economy audit of Nov 26 2026, where the late game ran short of Chips because a colony's near fields worked out and the next lay far up the map); **Chokepoint** walls the middle of the map off with a ragged belt of
  crags (2 to 5 tiles deep, rough outcrops in front) and one to three narrow channels winding through it to a gallery
  along the middle line, different every game (`chokeBand`; the mouths are kept in `S.choke`, see `chokePass`).
  **Islands** (a taller map) puts each base on its own island, with two or three medium islands in the middle (by the
  seed: a facing pair, or one in the middle and a pair out to the sides; one on a Small map; for a free-for-all, three
  between the homes out toward the rim, sized to leave as much sea as a two-way map, round an islet in the middle) and
  a couple of little islets, at least `ISLE_GAP` (4) tiles of sea apart (5 to 10 bridge tiles), so a crossing is a
  long, dear bridge (`bridgeMul`) or a ship; the AI bridges toward its rival (`aiBridge`) and makes beach landings
  (`aiNaval`: its landed warbots march on once the beach is clear, of what the warbots holding the flag would shoot
  (`RALLY_REACH2`, about 3 tiles, as in `holdRally`), idle ones across the water go after the nearest
  enemy building there, and once a rival's army is nearly gone (the weakest one, in a free-for-all) it lands by that
  rival's Command Base; warbots stranded across the water out of Ammo don't stop its Foundry, as unarmed ones at home
  do). Specks of land under 8 tiles go under.
  **Long Haul: Seas** (`seas`, two players, `minSize` Large: a smaller size asked for plays as Large, `shapeSize`; 1.05 ×
  1.75 the size's tiles, 53×122 at Large) is Long haul with a deep sea across its middle (the owner's design, Nov 28 2026).
  Each colony's home land fills its end of the planet below a wobbling coast (about a fifth of the planet's length);
  two rivers about three tiles wide run inland from the coast to a few tiles short of the base (`seaRivers`), so ships
  reach a Port on a river bank near home. Two islands stand side by side on the middle line (about a third of the width
  each, a narrow strait between), each with a rich Ore field, a rich Crystal field and an oil seep or a boulder field
  laid on it, and the scattered Ore, Crystal and oil fields all go to the islands; the home land keeps its starter fields,
  one further Ore and Crystal field each (bigger than elsewhere: radius 2.1 and 2.4), two stalk groves, Stone and Fiber. `haulRich` (1.5) applies to
  Ore and Crystal off the home land only. Measured over seeds 3, 7, 11, 21 and 25 at Large, Normal resources: within 40
  tiles of a base 179 to 266 Ore and 125 to 164 Crystal at home (Islands at Medium: 233 to 377 and 117 to 230), against
  some 1,500 to 1,900 Ore and 600 to 700 Crystal on each island: enough at home for the first Port (8 Cement, 3 Alloy),
  the founding kit (12 Cement, 4 Alloy), a Ferry (4 parts) and the first twenty or so warbots, not for a war. The Trade
  Posts stand on the islands. **The deep sea** (`deepSea`: water `DEEP_SEA` (3) tiles or more from land) takes no road,
  bridge, track (`railBlocked`) or Maglev pylon (`magSpotWhy` skips it, so a line spans at most two pylons' worth);
  rivers and the shallows by the shore bridge as anywhere. Ferries, Container and Tanker Ships, Cargo Planes, Airships and
  Mass Drivers cross as on any naval map. **The rival** (`aiSeas`): its first Port counts as its first crossing
  (`firstFerry`), it orders a Ferry there as soon as the Port stands, and the Ferry founds a Port on an island
  (`orderFoundPort`) on the free shore spot with the most Ore and Crystal (Crystal ×1.5) and oil within 7 tiles, nearer its
  home Port the better, clear of enemy guns, land and warbots, once it has the kit and a little over; meanwhile that Port
  goes High and the Bot Foundry rests (`P.seaKit`); a kit still short after 300 s is called off. The island Port gets a
  ferry line to a home Port with none (a second Port goes up at home for a second line), supply orders (`AI_SEAS.keep`:
  16 Cement, 8 Fiber, 6 Alloy, 6 Ammo) and four Workers based there (`keepWk`, as at a far Depot); island buildings get
  their roads to that Port (`aiSeaRoute`), and its gatherers count as near home in `aiSearchSpot`. A second island Port,
  on the other island, from 15 minutes. Each island Port is guarded first (the owner's call, Dec 4 2026, `aiSeaIsle`): an
  Outpost beside it at High priority that keeps `AI_SEAS.guard` (3) warbots whatever its marches want (`b.seaGuard`), and
  nothing else of its goes up on that island till the guard stands; then a Smelter and a Chip Fab beside the Port (one
  site at a time, every 30 s), so Alloy and Chips are made where the island's Ore and Crystal come in, and a second
  Container Ship once an island Port holds 40 of anything. One Ferry keeps the line; landings use the others, and only once an island Port
  stands, and until 15 minutes (`AI_SEAS.land`) only onto the islands (an early landing on a rival's thin home ended
  games at 11 minutes, before either had crossed). Ore or Crystal counts as short only while some lies free on ground it can
  reach (an Outpost every 40 seconds on spent home land only burnt its Cement), and it lays no railway (`aiRailHaul`) and
  no bridge (`aiBridge`) there. A home Port lost is put up again first.
  **Finishing across the sea** (Dec 5 2026; `aiSeaStrand`, `aiSeaFetch`, `aiSeaLead`): a landing band left with nothing to
  fight on an island it cleared goes home by its ferry line into the garrisons by its shipyard Port, or into a fort of
  its own out there if no line runs home. Warbots stranded like that (3 or more, armed, on island ground with no Port of
  its own and nothing of the enemy's left on it, `AI_SEA_FETCH`) are fetched by a spare Ferry with the players' own
  Ferry orders: Sail to the shore by them, Board, Sail home, where they get off for a garrison. Its next island Port goes
  up beside them first, on its own land there if need be (`aiSeaSpot`). A rival with three times its rival's warbots
  (and 9 or more) lands from every fort at home, its home guard too (`orderLanding`'s `all`), goes ashore whatever guns
  cover the beach (at the least covered spot), and rests its Bot Foundry for a founding kit's Alloy whatever Workers it
  has. (Seed 21 Commander ran to the cap with colony 2 at 12 to 18 warbots against 3: eight of them stood on an empty
  island with no Port to take them home, its landings had two to spare, and its kit's Alloy went to the Foundry.)
  On Islands and Sky islands each home island (or mesa) is topped up to `HOME_STONE` (300) Stone with a boulder field
  near the base, since Cement comes from Stone alone and every crossing costs Cement; on Sky islands boulders also
  get `SKY_RES_MUL` like the other mesa deposits.
  **Crater** sinks a crater one cliff below a rim in the middle, its floor holding rich fields (and Uranium in a
  Nuclear race), with one natural ramp in from each side. **Plateaus** stands each base on the top level, with a
  terrace one level down all round and only two natural slopes off it. Both force at least three levels.
  **Crossroads** (`cross`, `minLevels: 3`; its layout is `CM` in `generateMap`) stands a mesa in each corner of the
  planet, its top `CR_TOP` (2) levels above the lowland (0) and ringed by a terrace a level down about two tiles wide,
  its inner corner rounded and its outline wobbling with noise (less where the arms are narrow, so they stay open). The
  lowland between the mesas is a cross, an arm along each middle line from the edge of the planet to the plaza: open
  ground, no water anywhere, crags only away from the cliffs and the ways (each slope, the way on from its foot and down
  the middle of each arm: `crLane`), and on rougher terrain a few low hills a level up (none on Flat), kept off the
  ways and clear of the mesas and the plaza. The levels are the map's own, whatever the Terrain setting (`crBand`: 2 on
  a mesa's top, 1 on its terrace). Each mesa has three slopes down, three lanes wide with a ramp at both steps (every
  other ramp on its cliffs is cleared, as on Plateaus): one off each inner face, across the middle of its straight part,
  toward the corner across that arm (the two facing slopes meet head on), and one off the rounded corner toward the
  plaza. A crag-free rim along every mesa's top joins its slopes. With three or four the bottom-left quarter is laid
  out and turned onto the others, so the free mesa with three is a mesa like the rest; with two (a narrower planet) the
  bottom half holds the base's mesa and a smaller free one beside it, the arm between them right of the middle, turned
  half round onto the top. A colony's richer fields lie down in the lowland in front of its slopes (Ore and Crystal
  past its two faces, Oil by the corner slope's foot), and the free mesas' rich fields on their tops, so expanding
  means coming down.
  Five more shapes are for two players (laid over the finished terrain by `shapeExtras`, each tile with its twin, from
  the shape's own random numbers so laying one again gives the same map): **Rift** cuts a chasm (`T_CHASM`, 4–8 tiles
  across) along the middle line, crossed only by natural rock arches, a pair with their twins and sometimes one down the
  middle (a Sky bridge is the slow way to open another); **Ring valley** fills the middle with a massif too steep to
  climb, a valley running round it on each side (a long tunnel is the only shortcut; the massif stops short of each
  landing zone, so the starter fertile field is never buried); **Oases** is a barren,
  crag-strewn waste with nothing worth having outside the home ground and a few rich oases (three a side and one in the
  middle, fertile with two fields each) joined by narrow, winding passes; **Crossroads** (a wider map; its mesas are
  below) dries the planet out, clears the crags off its mesas' cliffs and its ways and lays an open plaza with the
  richest fields in the middle, the bases on two opposite corner mesas and the other two mesas rich and unclaimed;
  **Lakes** scatters many small lakes between the bases (the
  `naval` flag marks it, with Islands, for the ships to come). Each shape lists `links`, the places its base must reach
  by land (each arch, both valleys, the plaza and the outer ends of Crossroads' arms), and `linkBase` opens the cheapest way to each one
  round the shape's own barrier (`wall`: a ford or a cut through crags, two tiles wide, only where there's no way
  round), so the twin of every link reaches the other base and no river or crag can cut a way across off.
  **Sky islands** (`sky: true`) lays out a home island per side, a small middle one, a chain of stepping-stone
  mesas from each home island to the middle (so the sides can always meet) and a jittered grid of islands between
  (14-tile cells in 2-player, 12 in 3-player; about 11 mesas, or 13–16 with three sides; the same for every side; canyons
  kept narrow by `SKY_GAP`, so the typical Viaduct spans 4 tiles and the route between bases never needs one over 6), then turns the sea into a canyon floor at level 0 and lifts every
  island into a mesa (home islands +3 levels, the rest +4; small ones flattened to one level), so every drop is 3+ levels: no Ramp can
  reach the floor, only a Ropeway. The outermost rim of every mesa is kept clear of resources (moved up to 3 tiles inland)
  and crags so a Viaduct can start or land anywhere on it (with two players worked out on one half and copied to each
  tile's twin, so the map stays point-symmetric). Each home mesa is topped up to at least 10 Ore and 8 Crystal tiles (a
  compact field 5–7 tiles out, placed the same for every side), and Ore, Crystal and Stalk on the mesas hold
  `SKY_RES_MUL` (1.8) times the usual amount, since half the fields fall into the canyons (`richRes` scales its mark to
  match). The floor gets low rises, rock formations, plants and a thin scatter of boulders and ore. Viaducts
  cross between the clifftops; the AI finds one with `aiViaductSpot` (only spans that bring it closer to its rival),
  puts an Outpost on each mesa it lands on, and rests its Ammo Plant and Chip Fab (and, with a fair army, its Foundry)
  while it saves the Alloy for the next span. (`T_CHASM`, the old bottomless canyon, is kept for old saves and is the Rift's chasm.)
- **The Hollow** (`hollow: true`; LORE.md, The Hollow) is the Murmur's cavern lair, a two-player map with its own
  generator (`hollowMap`, called first thing by `generateMap`) and its own look: `newGame` sets the biome to `hollow`
  whatever the Biome setting (`BIOMES.hollow`, not in `BIOME_ORDER`, so the picker never offers it; the Biome row says the
  map sets it), drawn with its own art (`art/biomes/hollow`, keys ending `-hollow`, loaded only when it's played:
  `LAZY_BIOMES`, `dist/biome-hollow.js` in the single file; ART_GUIDE Batch 16), and it is always night there (`alwaysNight` on the map type: `todForced` in `js/daynight.js`,
  looks only). `murmur: 'active'` is for the Murmur's night system. The map starts as solid rock (`T_ROCK`, level 1) and
  every change is made to a tile and its half-turn twin together (`put`), so both sides are exactly the same: a home
  cavern round each base (its landing ground kept round), a **chasm hall** between home and the middle split across by
  a two-row chasm (`T_CHASM`) with one natural rock arch, a west and an east cavern (a black lake fed by a slow river,
  far under `SEA_MIN`, in the west one), a **flank cavern** on the middle line at each side (each the twin of the other),
  the **cathedral** in the middle, two side chambers, and winding passages between them (2 tiles wide, 3 from Medium
  up). Anything the base can't walk to afterwards is joined by the cheapest way through rock or water (a sliver is
  filled in; `joinAll`). `S.hollow` keeps what the game needs: `breaches` ([{x, y, r, home}]: one over each Command
  Base, radius `HOLLOW.breach.home`, and `HOLLOW.contested` (4) in the flank caverns, two each, radius `open`), `masses`,
  the Murmur's nest sites (`nests`, twin pairs, `HOLLOW.nests` a side by size, 4 to 7; `deep`, the middle of the
  cathedral) and `pillars` (single rock tiles with open floor all round, so they never close a way: a ring round the
  Deep's mound and more by the Terrain setting). **No Trade Posts or Uplinks** (LORE.md: the Pathfinder, which built
  them, never mapped the Hollow): `placePosts` places none, `worldBan` greys the Trade Terminal out with a reason, the
  rival plans no Terminal where there is no post (so it never waits on trade for Crystal), and `newGame` turns an
  Uplinks game on this map into Capture (the menu greys the Uplinks choice out and says so; a Random pick that lands
  here says so in a message).
  - **Breach shafts.** Drawn as a pool of daylight on the night-graded ground: under its soft mask (`breach-light-hollow`)
    the baked ground shows as by day, warmed (`drawBreachLight`, `drawDayGround`), with a little pale gold on top; and a
    column of pale gold (`breach-beam-hollow`) rising toward the top of the screen with motes drifting down it
    (`drawBreachShafts`), gold on the minimap.
  - **Its look** (ART_GUIDE Batch 16): the cave wall's face along every floor tile under rock (`hollowWall`), rock
    darker toward the middle of a mass (`hollowRockDark`), each floating Crystal mass and side chamber
    (`S.hollow.chambers`, from `hollowMap`) laid over the tiles under it and drawn with each of them (`hollowDecorTile`),
    the pillars (`drawPillar`) and the Deep's mound (`drawMound`) as night renders, and a faint light along the lakes'
    shores, the chasms' lips and the walls' feet in the night glow map (`hollowTileGlow`).
    **Ringfall** falls only through them (`hollowRingfall`, from `meteorPlan`): `METEOR_HITS` strikes a side, a share
    `HOLLOW.ringfall.contested` (2 in 3) through the contested breaches on that side, each with its twin; each leaves up
    to `HOLLOW.ringfall.tiles` (4) deposits `HOLLOW.ringfall.rich` (1.5) times a Ringfall deposit's amount.
  - **Bloom veins** (`R_VEIN`, `RES[R_VEIN]`: 4 Fiber, 3 s to cut): on the cavern floors in fields and along the walls
    (16% of floor tiles beside rock, away from home). A Harvester gathers them there (`gatherRes`: R_VEIN for a Harvester
    in the Hollow, so `gatherTypes`, `canPlace`, the AI and the panels all go by it). A vein cut to nothing stays a vein
    with `S.grow` 0 and grows back over `VEIN.regrow` (150 s, `growStalks`; `findNode` skips it meanwhile; `veinFull`).
    Cutting one stamps the Harvester (`b.veinT`) where the Murmur are in the game (`wildOn`), and for `VEIN.lure` (120 s)
    `veinLure` draws them to it: a night pack's `murmurPrey` scores it 6 higher, from up to `VEIN.reach` (8) tiles further
    out, and the tunnels' `murmurGoals` count it 2 more charge. No stalks or fertile soil: `worldBan` bars Grove Planters and Bio Farms (and Airfields and Trade Terminals) with a
    reason for `canPlace`, and the build menu greys them out (`ownedText`). Fuel comes from the oil seep in every home
    cavern (on Small maps, two: the side caverns there are too cramped for more oil within reach). A Worker lands in the Agribot's place.
  - **Floating Crystal**: a platform two levels up (level 3) in a pocket of chasm, worn back until only chasm touches it,
    one in each chasm hall and from Medium up one in each east cavern; its Crystal holds `HOLLOW.crystal` (2.5) times a
    cluster's (frontier richness on top). Reached by Ropeway, a Sky bridge or a Viaduct (level 1 to 3 is within
    `VIA_RISE`). The rival AI runs a Ropeway out to an unreached one (`aiRopeway`: from 5 minutes in, once it has a Bot
    Foundry, saving for it like a bridge (`P.bridgeNeed`) when its land's Crystal runs low or from 8 minutes), and puts a
    Crystal Tap there as anywhere.
  - **Side chambers**: two rows of three crates of Alloy (3–5) or Chips (1–2) each (`HOLLOW.relics`), laid with
    `addLoot(..., keep)` so they never rot (`LOOT_KEEP`).
  - **Ceiling tremors** (`TREMOR`, `S.tremor`, `updateTremor`, a map event like the Volcano's): the first at 210 s, then
    every 100–150 s, dust for 10 s (`drawTremors` in `js/weather.js`, and a rumble). Every second tremor drops rock
    (`rockSpot`: open ground 3–18 tiles from player 0's base on its own side, clear of the breaches, and its twin; a
    mission can aim one with `S.tremor.aim`): dust trickles there for `TREMOR.warn` (8 s) with a ring on the ground,
    then `rockfall` takes `TREMOR.damage` (4) armor off every building within `TREMOR.r` (1.6) tiles (never below 1;
    `b.rocked`), `TREMOR.botDamage` (3) off robots, and leaves a boulder where the ground is clear. No dust storms or
    solar flares (`updateEvents` leaves them out; Ringfall and the *Wren* take turns).
  - **The Murmur**: the most nests of any map, and at the centre the Deep's mound (`BDEFS.mound`: 160 armor, level
    `HOLLOW.deep.level` (3) from the start, `HOLLOW.deep.guards` more guards, `HOLLOW.deep.loot`; `placeHollowNests`,
    drawn by `drawMound`: the Burrow's level 4 art). Wrecking it (`clearNest`) spills its hoard and puts every other nest back to level 1 (its
    growth clock too). The nests come with the Murmur setting like everywhere else (the map's own default is `murmur:
    'active'`; `murmurStart` calls `placeHollowNests` instead of `placeNests`/`placeNestsVersus`), owned by the Murmur's
    slot (`wildOwner`) in Versus as in Colony; Quiet keeps half the pairs (rounded up) and the mound, Off none (the
    menu warns that the Hollow is their lair). They dig tunnels and open exits like any nest (`isNestB` counts the
    mound as a nest everywhere), the night windows are surges. The Deep spouts more Murmur the nearer it is to death (`DEEP_SURGES`, `deepSurgeTier`):
    below 75%, 50% and 25% of its armor its own packs come out of the mound (two every 32 seconds, three every 24,
    four every 16, every third a Brute from the second step), while fewer than 5, 8 or 12 are out, counting those out
    after a shooter on its alarm (`MURMUR.alarm`), so the alarm and the bursts never stack past the cap; and its
    tunnels hold 1, 2 or 3 more exits at once, opened every 20, 15 or 10 s instead of 25 (`deepExitsDue`, also topped
    up at once when it drops a step mid-surge), with packs 1.25, 1.5 or 1.75 times as big up through them (`deepPack`,
    in `murmurWave` and the craft waves; still within `murmurRoom`). Under 12% it makes its last stand once
    (`DEEP_LAST`, `deepLastStand`, `b.deepLast`): 10 Scuttlers and 3 Brutes out of the mound and 2 up through each of
    its exits, after its alarm's shooter or the nearest colony, and every colony is told. Its violet pulses grow
    stronger and each burst rumbles deeper (`deepSurgeAt`/`deepSurgeTier`), and
    `veinLure` still pulls packs and tunnels toward a lured colony's veins (`murmurPrey`, `murmurGoals`). In Colony,
    `murmurExitCap` keeps the exits open at once to what a Standard Colony map of the same size could have by that
    night: `colonyNests()` (its nest count) times the exits a nest has opened by night n, up to `maxExits` (Huge,
    Active: 12 the first night, 18 after); an exit due past the cap waits for one to be collapsed. Versus has no cap.
  - **No aircraft or missiles** (`worldBan`: no Airfield, Missile Factory, Missile Silo or Nuclear Silo; `nukeOn` is off
    there, so no Nuclear race; the AI plans none of them, `aiMissilePlan`) and **no Ports** (`canPlace` says the lakes are too small).
  - The rival AI: its build plan swaps Bio Farms for Oil Pumps and Grove Planters for more Harvesters, fuel trouble
    brings an Oil Pump and Refinery, its roads bridge the chasms (Sky bridges) where that's shorter, and `aiRopeway`
    (in the Hollow `roadSearch` carries road reach across a colony's own Ropeways, so a Tap on the mass counts as
    joined up). Nest sites keep 9 tiles from the masses: guards there would keep the gatherers off the Crystal for
    good. The rival lives with the Murmur here as anywhere (`aiMurmur`: exits collapsed, nests struck between surges),
    and builds as near the nests as `aiNestClear()` lets it, or it runs out of Ore. A fifth to four fifths of a map's
    Ore, and up to half its oil, lies within that many tiles of a nest (more on Small maps), so once its own run low it
    clears the nests sitting on them first (`aiNestRiches`, see The Murmur).
    With parts scarce and a clear lead, a rival can gather a smaller armed force for the final push if it can
    beat the guns and garrison: four armed warbots and twice the enemy's army and two more, below its usual attack
    threshold (with no parts its army never grows to that, and it sat out the end of the game). This holds on any map,
    and on a **dead planet**, the enemy out of parts as well (`deadPlanet`, `aiThink`), with more armed warbots than the
    enemy's whole army, two at least, its attack threshold comes down to what it has (two fewer, two at least: the
    landings of `aiNaval` and `aiBeach` too, four warbots spare or the threshold), and a lead of two is enough for the
    final push (Islands seed 21: the Ore ran out on every island by minute 40 and neither colony ever attacked again).
    That band (`finish`, four at least) is what the march planner (`aiMarch`) then asks for as well, where it used to
    ask twice the enemy's army and two more again and send nobody; the target's garrison and guns (`aiTakeNeed`, the
    guns over the flag) and its walls (the breach check) still count, so a base heavy guns cover still waits. At low Fuel, key industry Workers keep working if the available charge would not
    repay the trip. An Ore-starved rival can mine a single accessible vein and ignores distant, unclaimed veins
    when judging which nests to clear.
    **Oil first** (oil is the only Fuel here): with an Oil Pump at work, or `AI_OIL_CRUDE` (5) Crude in storage, and no
    Refinery, the Refinery comes first after the opening and is started as soon as the Cement is there, its Alloy
    delivered first (as a turret's is: `oilFirst` in `aiThink`). Its Oil Pumps go to the seeps nearest home: a tile
    further off costs a spot `AI_HOLLOW_PUMP_FAR` (0.8) of its score (0.3 elsewhere).
- **Maps for three or four only** (`minPlayers` in `SHAPE_PRESETS`: the player choice can't go below it, Random only
  picks them for three or four, and Colony games on them leave the other colonies empty). **The Wheel** (`wheel`, three):
  rock spokes run out along the lines between the thirds from a raised hub (the only ground on the top level, the
  richest fields) to a rim road of open ground round the outside; the hub's cliff has one ramp up from each third
  (`tryRamp` from the middle toward each base, the others cleared). **Three Mesas** (`mesas`, three): each third is a
  mesa at level 3 (`mesaE`, from the sides of the third and the basin's edge), with terraces at 2 and 1 round it and
  the canyon floor at 0: a basin in the middle holding the riches and a narrow canyon along each line between the
  thirds, where neighbouring mesas come 9 tiles apart (a Viaduct's span). Every cliff is a mesa's, so all the ramps
  are cleared and one way down is laid from each base straight toward the basin, a ramp at each step, two lanes where
  the ground allows. The four-quarter maps (`quad4`, turned a quarter at a time like Crossroads, for three or four):
  **Four Isles** (`isles4`, `islands`, `flat`)
  cuts the bottom-left quarter into a home island, a quarter of the rich middle island and the islets on the lines to
  its neighbours (where there's room for the sea round them), and in a team game (`cfg.teams`) lays a two-tile sandbar of
  fords from each island to its ally's (half-turn twins: west pair and east pair); **Twin Valleys** (`twin`, four only)
  is the plain four-quarter terrain with a rock spine 4–6 tiles wide down the middle column, laid after the turns with
  its half-turn twin (`orbit` is the half turn there too), crossed by a south pass and its north twin with rich fields at
  each end, the ways from each base to its pass and up its valley carved open. The Trade Post on Twin Valleys (whose
  middle is a mountain) falls back to the fairest spot there is (`placePosts`), and its Uplinks are
  two half-turn pairs. **Long Haul 2v2** (`haul4`, four only, `haul4Map`; not a four-quarter map) is the Long haul
  planet as long and 1.6 times as wide (`w: 1.2, h: 1.7`: 36×72 Small, 48×96 Medium, 60×120 Large, 72×142 Huge, the width
  kept even), standing upright, with two colonies side by side at each end: south-west and south-east (players 0 and 1,
  a team in 2 vs 2), north-east and north-west (2 and 3), allies about 21 tiles apart (17 on Small). The bottom-left
  quarter is generated (the plain terrain, a little sparser in scattered fields, `areaK` × 0.75) and mirrored left to
  right and end to end onto the others (`mirror4`; `orbit` is the tile with its three mirror images, so ramps and
  everything laid with `put` stay the same for all four). Its own fields: the "beyond" fields squeezed into the
  colony's half of the width and stretched up the map, five more strung along the middle stretch (Crystal, Ore,
  Boulders, Oil, Ore, from about a fifth to three fifths of the way from the middle line to the base row), and Ore,
  Crystal and Oil round a plaza of open, level ground at the very centre (`haul4Shape`, the ground round it kept within a
  level, a way to it from the base carved open). The frontier riches peak there, so the rich deposits crowd the middle third
  of the length (on a Medium map about four times as many as in each end third). Its Trade Post: on the plaza, the same for both teams; its
  Uplinks: the middle and one for each colony, mirrored both ways; meteor showers fall mirrored both ways too.
  **Teams: 2 vs 2** starts on when it's picked (`teamDefault`: in the map picker, a saved planet, or on loading
  remembered settings), and can be turned off for a free-for-all of four.
- **Three players, the same in every third:** the terrain is turned from player 0's third onto the others, and turned
  again after the specks and slopes are smoothed (a patch just under the 10-tile limit in one third could be just over
  it in another); the ramps are laid in player 0's third and turned onto the others (`turned`: the nearest tile at the
  foot of the same step), then any ground that lost its way up or down gets a ramp back, the same in every third. Each
  third now has about as many ramps (within a tile or two; it used to vary up to two to one).
- **Fortresses** (`fortressHome`, Three Mesas and Plateaus): a colony's home ground counts as one while no more than six
  ramp tiles lead off it. From 10 minutes in (`AI_FORTRESS_SPAN_AT`), with twice the goods to spare, the computer spans a
  canyon with a Viaduct straight onto a rival's fortress, out of its guns' reach (`aiFortressSpan`; at most two onto
  one fortress), so its attacks needn't all come up the one ramp the rival's turrets hold.
- **Shooting across a canyon:** a warbot that can't close in shoots from up to `WARBOT_RANGE_BLOCKED` (2.2) across
  a building or cliff, and up to `WARBOT_RANGE_GAP` (3.6) from a clifftop across lower ground (`overGap`: a narrow
  canyon with no rock, water or building in the line), so garrisons facing each other across a Sky islands canyon
  fight instead of standing off.
- **Loitering:** a warbot standing still in another player's territory for more than `BATTERY.waitGrace` (15 s) drains
  `BATTERY.warbotWait` a second; once flat it gives up its attack, or leaves its rally flag, to recharge at home.
- **Raids:** armed warbots holding a rally flag in enemy land with nothing to fight tear up enemy roads (not bridges or
  tunnels, which only a Missile can crater, nor a rival's trade convoy lane, where they lie in wait instead) near the flag,
  one tile per 12 warbot-seconds. **Rail raids** (Dec 5 2026, the owner's call; `tools/rail-raid-test.js`): enemy
  railway track too (`railRaidable`: on open ground, not a rail bridge or tunnel, not under a building such as a Ramp;
  rail junctions first, `railBlocks().junc`), torn up by `wreckRail` (`setRail` off, `railVer` bumped; no refund; the
  victim told at most every 25 s, `P.lastRailRaidMsg`, with the alert sound; `P.stats.railCut`). Trains find their way cut
  (`trainRouteCheck`): one with another way takes it, one with none stops on the track short of the gap (a Troop Car's
  riders are let out, `trideEnd`) and runs on once the track is re-laid. A player re-lays from Paths → Rail; a rival
  keeps its torn-up tiles (`P.railCut`, hashed) and re-plans them in `aiRailMend` (each `aiRail` look) once no gun or
  armed enemy is within 7 tiles. An Army Group's Raid weighs track as a target too (`agRaidPick`: 3, a junction 4). The
  rival's raids (`aiRaid`) score enemy track alongside roads (`aiRailSpots`, `AI_RAIL_RAID`: 6 a train on the stretch, up
  to 3; a junction 6 more and within 6 tiles of a station 4 more; the best three a stretch; kept clear of guns and
  garrisons as road spots are). The rival raids your busiest road clear of your defences every few minutes (Easy
  rarely, Hard often; a Salvager far more) once it has warbots to spare: out of reach of every gun (Pulse Turrets, Minigun
  Nests, Bunkers, Mortar Pits, Disruptor Towers, Keeps: `aiDefReach`, plus 3½ tiles for the raiders' spread) and of
  garrisons with two armed warbots in them, by a way in that crosses no gun's reach (`aiRouteHot`: the best four
  stretches are tried in turn). A raid's clock (`RAID_TIME`) starts when the first raider reaches the flag (`P.raid.at`;
  until then it has two seconds a tile from home and half a minute), and the band comes home early when the enemy
  army within 5 tiles of it outnumbers it. The rival answers your raids (`aiCounterRaid`) only when it can send a third
  more warbots than the flag has; enemy warbots standing on its land under no flag (a landing whose flag came down, a
  band that can't walk home across the water: `aiStrays`, not ones on an attack; on its home island, when theirs is
  another, those in a garrison they planted there too) get the same answer, the group nearest its Command Base first,
  counted by those that can still shoot (one out of Ammo needs one warbot spare, and three go). Every other raid (`P.raidN`), with a Torch of its own ready in a garrison, it picks a
  road within `AI_SCORCH_NEAR` (6) tiles of an enemy Bio Farm instead and sends a Torch along (`aiRaidTorch`); a Torch on
  a raid with a full tank burns the nearest patch of an enemy farm's soil within `AI_SCORCH_REACH` (8) tiles that no gun
  covers (`aiRaidScorch`), refills and comes back to the flag (`u.resume`). Missiles crater the roads where they land.
  **Maglev lines** (`aiMagCut`, `AI_MAGCUT`; Medium and up): in place of every other raid, at most once every five
  minutes, a band of the raid's size (one more if it can spare it) goes for a building of a foe's line that carries
  goods (pods on it), out of every gun's reach and the garrisons a raid keeps clear of, with fewer armed warbots than
  the band within 8 tiles of it, forts or out (each counting against it). On a line at least 12 tiles long, the band
  prefers a pylon in the middle third. If it can't safely reach a target, it tries the next one. Its flag goes beside
  the target and the band shoots it first (`rally.target`); once it's down the flag comes in and the raid is over (`P.magCutT`,
  `P.magCuts`).
- **Direct Warbot orders:** Move uses the clicked tile and cannot inherit a nearby hunt flag. Move, Hunt, Attack and Station validate each unit before changing its task or reserving garrison space. Units already in firing range can take an Attack or Hunt order. A Warbot can step into a Bulwark’s available cover while keeping its shot.
- **Warbot movement:** warbots don't queue in road traffic, give way at junctions or stop at red lights (they still wait
  for trains), and nobody queues behind one, so a squad marching along a road or massing at a Gate it means to break
  down all keeps going (and all shoot). Chasing a foe, a warbot goes straight only when the whole line to it is
  walkable (`clearLine`); otherwise it follows a route (`viaT`: committed for 1.5 s, re-planned only when the foe moves
  off its end), gives up on foes that are only reachable the long way round (more than 3 times the distance) or not at
  all (left alone for 12 s, unless they come within shooting reach), and squads holding one spot edge apart
  (`spreadOut`) instead of stacking on a single point. On the march (not in a fight) warbots, Bulwarks and Torches
  plan round enemy guns: a tile an enemy gun reaches (`dangerMap` bit 1, the map civilians keep clear of) costs
  `COVER_COST` (4) more (`routeOpts` sets `opts.cover`, see `findPath`), so a short detour beats walking through it.
  A nearby armed foe that can be hit takes priority over a quarry out of reach. Detours belong to the current
  target, and a long chase is rejected before moving. Torches advance into flame range before firing. Warbots
  and Torches take nearby Bulwark cover when there is a firing position under the active shield. Auto-repair
  waits for an opening and starts only once a route exists. Manual marches and resupply trips keep their orders.
  (A rival's warbots keep the older rules: badly hurt, they pull out for repairs even mid-fight, and on the way to
  resupply they fight what they meet. Its army lives on being mended.)
  The danger maps (`DANGER`, `updateDanger`: worked out every 15 ticks and once a second) keep what they were worked
  out from in the game (`S.dng`: each gun's disc as `[id, owner, type, x, y, R]` and each foe's spots as `[owner, x,
  y, R]`; the Murmur's gun cover likewise, `S.mgn`, for `murmurGunMap`): a game loaded part way through those 15
  ticks rebuilds the same maps from them (`dangerMap` → `updateDanger(true)`) instead of from where things stand after
  loading, so a save plays on exactly as the game would have (it could part ways before). Saved; `checkSave` checks
  them; not in `hashState`.
- **Safe routes for goods carriers** (the owner's Volcano report, Nov 23 2026: the rival joined its road to the far end
  of his, the short way to his far sites ran through its base, and his Haulers and trucks drove in and were shot). A
  civilian's route already paid `DANGER_COST` (24) a tile for the danger map (`findPath` with `avoidFor`), but with no
  way round it drove through, and a route planned before a gun went up or was loaded was never looked at again. Now a
  goods carrier at work (`safeHaul`: `gunShy` robots, so Haulers, Freight Trucks, Tankers, Road Trains, Workers and
  Pavers, the rival AI's too; not one running for cover or on a task in `SAFE_FREE`) whose route still runs into a
  gun's reach (`hotStep`: `dangerMap` bit 1, past the first `SAFE_POCKET` (4) tiles out of a reach it starts in) is
  searched again with that ground closed (`safeRoute`, `findPath` `opts.safe`; only then, so it costs nothing on a
  peaceful map). With no way round, it waits (`noSafeRoute`): the route isn't tried for `NOSAFE_WAIT` (10 s), nor
  is a job at the building there handed out (`unreachUntil`; not for storage, which stays open to the carriers that
  can reach it: two cut-off Haulers closed a rival's Command Base to six inside it for 40 minutes), the building's panel says *No safe route: enemy
  defences in the way* (`b.noSafe`, in `hashState`) and its owner is told (every 45 s at most, `P.safeMsgAt`). Once a
  second (`dangerSweep`) a carrier on its way whose route ahead now runs into a gun is flagged (`u.rv = -1`) so
  `routeCheck` plans again, round it, or stops it where it is and drops the job (`haltUnsafe`: a load aboard stays,
  for `stashCarry`). The danger map is the cached one (per player, every 15 ticks), never rebuilt per search. Enemy
  warbots stay a cost and `foeSweep`'s turning back; how far robots keep from one is its real reach now (`foeReach`:
  a Railgunner's 5 tiles + 1.7, not `FOE_SHY` for all). Freight Trains also avoid covered track (`railRoute`), replan if guns cover a queued route, and release the delivery reservation while keeping cargo aboard if no safe detour exists.
- **Haulers turning back from the Murmur on a road** (the owner, Nov 26 2026; `SHY_ROAD`, `murmurShy`, `shyRoadWait`,
  `aiRoadGuard`). A carrier whose way runs near enemy warbots or creatures turns back (`foeSweep`, `takeCover`) and the
  building it was going to waits `SHY_WAIT` (5 s) before another job there is handed out (`unreachUntil`, `reachable`).
  The output pickups (`dispatch` step 4) now ask too: they never did, so on Standard seed 25 (`d9bf339`) a Hauler was
  sent to one Mine every few seconds and each turned back from the same Scuttlers (102 times). Turning back from the
  Murmur, each turn-back that comes once the last wait is over (`b.shyN`, `b.shyAt`, `b.shyX`/`b.shyY`: where the
  creature was; in `hashState`) doubles the wait, 5, 10, 20, 40 s at most, and a pickup or delivery there starts it
  again (not storage, which carriers reach by every road). From two in a row, for 60 s after the last, the panel's
  status says *Haulers turning back: Murmur near the road* with the wait, and the "Why idle?" and the Economy panel's
  bottlenecks name it (`haulWhy`, `outWhy`). A rival (`aiMurmur`, by day, with its army at its attack threshold and
  `AI_NEST_SPARE` more) sends `AI_ROAD_GUARD.n` (3) warbots to a rally flag where they last turned back, one flag at
  a time for `AI_ROAD_GUARD.hold` (90) s (`P.roadRally`); with a smaller army, `AI_ROAD_GUARD.few` (2) against a lone
  Murmur or two out in the open (none of them a nest's guards, within 5 tiles of the spot) while it keeps two more
  armed warbots.
- **Gatherers turning back** (the rival-persistence follow-up, Nov 27 2026; `GATHER_SHY`, `gatherShy`, `shyNode`). A
  gatherer's worker (Mine, Tap, Harvester, Farm...) that turns back on its way out to a node used to go straight out
  to the same node again: on Standard seed 11 a Settler rival's Harvester workers turned back 101 times in four
  minutes and its Fiber stopped. Now the node is passed over for three times the wait (`b.shyNodes`, by `findNode` and
  `findPlantSpot`) and the worker waits inside (`b.gatherWait`, its status says so): `SHY_WAIT`, or from the Murmur
  `shyRoadWait(b.gshyN)` (5, 10, 20, 40 s), `b.gshyN` counting turn-backs in a row and cleared by a trip that brings
  something back. Two in a row count for `murmurShy` (the panel says *Workers turning back*; `haulShy` is the
  carriers' half, for the "Why idle?" texts) and so for `aiRoadGuard`. In `hashState`.
- **Where the Murmur bite** (`GUARD_BITE`, bit 4 of the danger map). A nest's guards in Versus bite only what comes
  within `GUARD_VERSUS` (3) tiles of the nest's corner, so within `GUARD_BITE` (3.75) of its middle; the danger map
  keeps the padded circle (`GUARD_VERSUS + 1`) in bit 2 (jobs, gatherers' nodes and routes keep off it, `hotFor`) and
  the bite in bit 4. `foeSweep` turns a robot back, or sends it for cover, only for bit 4 (for every other enemy the
  two are the same circle), and paving skips only guns, bit 4, radiation and a rival's `dangerAt` (`paveHot`): on
  seed 11 the only way up to that rival's groves crossed the padded ring by one tile. A danger spot in `S.dng.f` has a
  fifth number for the bite radius when it differs (saves without it load as before).
- **Cargo pickups:** after the usual capacity and network checks, dispatch compares estimated travel times when multiple carriers are eligible. The estimate uses their routes and travel speeds, including road surface and direction. It is reused for that carrier and pickup for the current dispatch pass. It does not predict traffic queues or boarding waits.
- **Marching together** (the owner's rule, November 2026 balance pass; `marchTogether`, `paceContact`, `PACE_CONTACT`):
  army robots sent together (`orderMove`, `orderAttack`, `sendAttack`, `sendToRally`; the player's and the rival's,
  not orders with `hurry`) move at the slowest one's speed: each faster one's task carries `pace`, the share of its own
  speed that matches (applied in `speedMul`, counted in `walkTime`). It ends, robot by robot, on contact: a fight, a
  hit in the last 2 s, enemy land under it, within `PACE_CONTACT` (6) tiles of its target or flag, or an armed foe that
  close; then each fights at its own speed. In the task, so a new order ends it and a save keeps it. (Audit: with
  every army robot at one speed, the W+S+A+R mix went from −.27 to −.02 at 24 parts.)
- **Setting off together:** an attack or rally flag that draws warbots from several garrisons (`sendAttack`,
  `sendToRally`: the Army panel's orders and the rival's marches, not its raids, counter-raids or hunts) times each
  one's walk along its route (`paceSquad`, `walkTime`), and the nearer ones wait where they stand for the difference
  (`task.wait`, at most `PACE_MAX` 45 s, not under `PACE_MIN` 2 s) so the squad arrives together. A person's squad
  (`bulk`: the Army panel, an Army Group's joiners; the owner's report of Dec 11 2026, `DOOR_JAM`) keeps to its bulk:
  the robots leaving one garrison are timed by the last of them out of its door (`WARBOT_GAP` apart, single file), and
  the time they go for is when most of the squad gets there (the median), so a few stragglers from the Command Base
  far behind no longer hold a Barracks full of warbots clumped at its door for up to 45 s (it used to take a new order
  to start them); the rival's marches keep the old rule, the farthest sets the time (`tools/army-depart-test.js`). One
  shot at while it waits goes at once, and one whose target falls or changes hands meanwhile (an ally took it, say) stops waiting and
  drops it at once (as an attack does: crates, the fort, or the next building near by). Selected warbots sent
  directly, and orders given with `hurry`, go at once. Army units ordered
  together share their route searches (`squadRoute`: the routes planned in the same tick, by start tile, goal, owner,
  kind, armed and fighting; each gets a copy), and a squad on its way to a flag makes for the flag tile itself until
  it is within 4 tiles, then for its own spot round it, so a 20-warbot order costs one search, not twenty.
- **Routes looked over again** (`routeCheck`, from `moveAlong`): when the roads change or a building is put up
  (`routeVer`: `S.roadVer` and the newest building), a moving bot looks over the rest of its route. One that now
  crosses water or rock (a bridge or tunnel gone) plans again at once, and with no other way drops its job there (a
  load goes down in crates) instead of driving on over open water; a civilian bot also plans again when a new building
  stands on its route, or (road-bound) when its road was taken up and the way round is quicker than crawling across
  the gap (`GAP_DETOUR`). Fighting units' routes are only cleared, so they plan their own way again.
- **Traffic:** bots queue on roads, each waiting behind the bot ahead of it going the same way. On two-way roads each
  direction keeps to its own side, but passing oncoming traffic slows bots down. Switch the Paths banner to **Arrows** and
  drag along a road to point it the way you drag (tap a road to turn its arrow). The arrows turn at once, but each drag
  or tap is remembered as a stroke, so **Undo** turns them back (`draftUndo`, op `dir`); a drag that starts off your
  roads moves the map instead (`roadPaintStarts`), so a habitual pan doesn't turn every road it crosses. One-way loops
  keep busy routes flowing; going the wrong way up a one-way road is allowed but crawls.
- **The Economy panel** (`js/economy.js`; tap a good in the top bar, or Y; I and the pause menu's Statistics open it on
  History, from the pause menu paused to plan; it replaced the Goods panel and, in a game, the Statistics screen). Display
  only (`ecData`, worked out at most twice a second; a seeded game hashes the same with it open). Three tabs:
  **This good** (a picker of the goods in play): on hand now and a line of the last 10 minutes (`S.hist`),
  made and used a minute (`goodRates`: the last two minutes), the net with *empty in m:ss*; its chain both ways
  (`ecChainSet`: up to the raw goods, down to where it ends) as a small diagram; **Made by** / **Used by**, every
  building with its state (`ecState`: working, waiting for an input, output full, unstaffed, no road, stopped, from its
  status, `stallWhy` and `wantsStaff`), problems first, a page at a time, tap to go there; and its top problems.
  **Whole economy**: every good a node (stock, made and used a minute; red when something waits and you have none,
  amber when it runs out within 5 minutes) in columns by how far it is from the raw goods, links from each input to
  its output for each kind of factory you have and on to four ends (Building sites, Robots, Upkeep, Guns), width by the
  estimated flow a minute (the output's made rate times the recipe, shared among its makers; the ends get what's left
  of the used rate), red where a consumer waits for that good; beside it the **Bottlenecks** (`ecProblems`, worst first,
  the colony's shortage from `insightColony` leading): buildings waiting for a good, with `goodWhy`'s cause and a chain
  (`ecChain`: *Chips short ← Chip Fab waits ← Crystal short ← 2 Crystal Taps unstaffed*), makers with their output full
  (`outWhy`), makers with no road, a good used faster than it's made and out within 8 minutes, makers of a short good
  unstaffed. **History**: the Statistics graphs (`renderStats(into)`), three across. **Quick actions**, only beside the
  problem they fix and only when they'd apply: Make more Haulers (`foundryOrder` 3 Haulers, where Haulers are too few or
  all busy and a Foundry is under the robot limit), Prioritise this (`wfOrder`: the row of the first unstaffed maker
  down the chain to the top of the ladder, Manual), Build a maker (Build, with it picked to place), and **Join the roads**
  for a split road network (`ecSplit`: you hold the good, but on roads that don't join those of a building waiting for
  it, directly or behind the maker of a good you're out of; Make more Haulers is never offered there). It runs
  `roadJoinRoute(owner, a, b)` (world.js: Route to's `routeTree` from every tile of a's network to the cheapest tile
  of b's, a Ramp of yours still being built counting as the road it will be, so a join already planned isn't planned
  twice; it returns the tiles to lay, the Ramp tiles, the cost and how many tiles on the way are planned already, or
  `{ why }`), then closes the panel, opens Paths on Roads with Route to on and that plan sketched (the same Build /
  Clear / Undo as any route; Build sends `ORDERS.paths`), glides the map to it between the banner and the tools, and
  outlines the gap in red with each tile dashed (`ecDrawJoin`). Already planned: a toast and the outline for six
  seconds. No way: a toast saying why and what would (a bridge, a Ramp, a Viaduct, a Port and Ferry, Route to). On
  This good the problem shows the gap's cost instead of the button, and the outline stays on the map (found once, a
  moment after the tab shows it, and again only when roads, plans, land or buildings change: `ecJoinFor`). While it's open the
  map draws the goods carried over the last minute (`R.gf`, the Goods flow map's counts) as lines along the roads with a
  dash running along, in each good's colour, and a ring on each building that makes or uses goods in its state's colour
  (`ecDrawFlow`, `ecDrawStates`); on This good only that good's. On a desktop it sits to the right and never scrolls
  (the lists page; Bottlenecks drop their last lines into *and N more* while it would: `ecFit`).
- **Why idle? (the bottleneck finder, `js/insight.js`):** a factory that isn't making anything (the Bot Foundry first,
  the Smelter, every factory with a recipe) shows **Why idle?** under its status (`whyIdle`, `refreshWhy`), worked out
  for the open panel only, once a second. It follows the missing input back down the chain and stops at the first real
  cause (`goodWhy`, `makerWhy`, `siteWhy`, at most three links down): is any in storage (then: no road, no Hauler or
  Tanker, storage no road joins to it, enemy guns, disconnected road carriers or reachable carriers busy: `haulWhy`)? Is there a building that makes it,
  and is it paused, cut off, under enemy guns, unstaffed (no free Worker: `workerWhy`), waiting for its own input
  (asked again, a link down), with no road, or for a gatherer out of deposits in reach (`insLeft`: none left, all on a
  rival's land, or all under guns; "ran dry N minutes ago" from `b.dryAt`, set in `updateDepleted`)? With none, is one
  going up (and why it isn't done), was one destroyed (from `S.log`), and are all `MAX_SITES` sites taken? A **Show**
  button opens the culprit's panel, **Build** places the missing building. The panel holds still: the box shows once the
  building has waited `WHY_DELAY` (3) seconds (a panel opened on an idle building shows it at once), the room it took
  stays while the panel is open, and a factory's progress bar stays, empty, while it waits. A Bot Foundry waiting on
  Chips used to move its buttons up to 120 px several times a minute. **The colony's shortage**
  (`insightColony`, once a second): the good gone longest without while something waits for it (`P.dry`, below), the
  Foundry's first; its counter in the top bar is ringed red (`.res-chip.starved`) and the Economy panel's
  Bottlenecks lead with it. Display only: it never asks the danger map unless it is current (`insGuns`), so it
  can't change when the simulation works it out.
- **The end announced (`overFlare(word, kick, tone, done)`, `js/ui.js`; `#o-flare` in `#screen-over`; the `.o-flare`
  rules at the end of `style.css`):** every end screen (`showGameOver`, `showMissionOver`, `showHordeOver`, `watchOver`)
  shows itself through it: the word (`#o-title`, VICTORY / DEFEAT / CONTACT, COMPLETE / FAILED, HELD / OVERRUN, GAME
  OVER) flares in over the dimmed map in the main menu title's look (Chakra Petch, the coral gradient, its glow) with a
  streak, a shine and a soft flash (`tone` 'win'; 'loss': grey, slower, a vignette, the map desaturated; 'neutral':
  Observer, no flash), holds ~1.9 s (2.3 s a loss), then a FLIP transition carries it onto the heading's own text box
  (a Range's rect) as the card fades in (`.flaring`, `.settling`); `#o-kicker` under the heading says how. A tap or a
  key (capture phase) skips to the dashboard, its buttons dead for 250 ms so the tap can't press one;
  `prefers-reduced-motion` only fades. `done`: Contingency's battles, the word in the Command Deck's blue (`.blue`, no
  card), then `contBattleOver`. Sound: `sfx('flare')` / `flareDown` beside `win` / `lose`, then the end's music
  (`musicCue(tone, story)`) and the Command core's spoken line (`voiceEnding`), neither for Contact (`gupSilence`). UI only.
- **The end's music (`musicCue`, `cueMood`, `MOODS.victory` / `defeat` / `victoryC` / `defeatC`, `cueMelody` in
  `js/audio.js`):** film-score cues (rescored Nov 26 2026 after the owner listened: grand, not cute; crushing, not
  light), each scored bar by bar (`cue`: each bar's chord `c`, parts `L`, the horns' dynamic `v`, `hold` to let its
  chords ring that many bars, one-off hits `fx`, lead notes `mel` [step, semitones over the key an octave up, length] and
  a low line `low` [step, semitones over the key two octaves down, length]), then a quiet loop on its `progs` /
  `arrange` at `settle` of its level (from loop bar `settleAt`). Its own orchestra, at the end of the file: `mHorn` (low
  brass: saws and a square a note, scooped into pitch, the filter blaring open, vibrato, spread; `hornVoicing` keeps the
  chord low and wide; `soft` for the loop), `mHornLead` (the heroic solo horn, an octave under for weight), `mTimp` /
  `mTimpRoll` (timpani, a roll swelling over a bar), `mTaiko`, `mBoom` (a sub boom into the soft clipper), `mSwell` (a
  cymbal swell into the next bar; dark, a low hollow one), `mDarkBrass` / `mDarkLead` (detuned saws driven into the
  clipper, sour and distorted), `mSubDrone` (a beating sub pedal), `mCollapse` (something huge falling far off: boom,
  rumble, a metal groan, rubble), `mKnell` (a low funeral bell). fx: 'roll', 'swell', 'swellDark', 'hit' (crash, impact,
  boom), 'boom', 'collapse', 'knell', 'crush' (the final blow: a huge boom, a collapse, a distorted cluster), and the
  older 'riser', 'toll', 'thud'. **Victory** (A, 76 bpm, 7 bars, about 22 s): Am, F, G (i–♭VI–♭VII) under a timpani roll,
  low horns and the timpani's march, the horn's call rising (E, A B C, D B D E), a cymbal swell into A MAJOR with a crash,
  sub boom, the big drums and the choir, the horn on C♯ E A (the Picardy third); F, G again with a roll and a swell, home
  on A major held two bars, wide; then a calm, proud loop (A, F, G, A in soft horns and pads, a timpani stroke a chord).
  **Defeat** (D, 54 bpm, 5 bars, about 22 s): a sub pedal on low D throughout; a collapse far off; distorted low brass
  on chords with a minor second ground in (Dm, E♭ over D, B♭ diminished, A♭: the tritone), the bass sinking a semitone
  at a time (D C♯ C B B♭ A), the dark brass sighing down (E♭ D, C♯ B♭, A♭ G), the choir an octave down, a funeral knell,
  more collapses, a dark swell, then the final blow, held, decaying into a cold, empty drone; the loop is the pedal, a far
  choir on Dm and E♭ and now and then something falling a long way off. `victoryC` / `defeatC` are Contingency's, in the
  campaign theme's key (D): the same climb (Dm, B♭, C into D major, 80 bpm, the tune's opening D A B♭ A on the horn) and
  the same descent (58 bpm, the tune twisted, its fifth flattened to A♭, on the dark brass; the Murmur's knock in its
  loop). `musicCue` dips the music bus
  to silence, makes the cue's first bar the next step (`MUSIC.next`, `MUSIC.step`) and `musicSetMood` swells it in over
  2.2 s; `musicMood` returns it (`cueMood`) while its game's end screen is up, or for Contingency (`keep`) until it has
  played out over the globe (`until`); leaving it fades out (`musicFades`: out of a cue it fades, the next swells in).
  It follows the Music volume like the rest.
- **The machine voice (`js/voice.js`):** spoken lines in an invented language with subtitles; not text-to-speech but a
  small formant synthesizer in Web Audio (`voiceRender(ac, dest, text, preset, t0)`, any context, an
  OfflineAudioContext too). The source: a glottal pulse wave (a `PeriodicWave`, harmonics falling as n^-0.75, all in
  phase: buzzy, nasal), a quieter saw and a square an octave down (the sub, also straight through a 220 Hz low-pass for
  weight), gated by the voicing; four parallel band-pass formants (`VOX_FORMANTS`, F1–F4, scaled by `fscale`) gliding to
  each vowel or voiced consonant (m n r v z d g); one noise band-pass set per consonant (`VOX_NOISE`: hisses for s sh kh
  z v, a closure then a crisp click and burst for the stops k t d g p). Then the machine: a nasal peak at 1.25 kHz, a
  band limit, a short metallic comb (a delay with feedback), an amplitude ring at `ringHz`, a little bit-crush, a soft
  clip, a dark reverb (`voxKit`: low-passed noise decaying, energy held to one). Two presets
  (`VOICE_PRESETS`): **cinematic** (64 Hz, slow, measured: a syllable about 0.26 s, long pauses at full stops, the pitch
  drifting down and falling at each full stop, a 3.3 s reverb at 0.3 wet (it was 5.5 s at 0.42: "tone it down a touch", the owner, Nov 26 2026), over a low drone on D that swells in before it speaks and
  a deep boom as it opens) for the opening and ending lines; **droid** (96 Hz, quick and even, flat pitch, narrow 290 Hz
  to 3.4 kHz radio band, sharper formants, a stronger comb and ring, a 1.2 s metal room at 0.1 wet, a radio squelch in and out) for short callouts
  later (`VOICE_CALLOUTS`). **The tongue** (`voxParse`, `voxWord`): each English word becomes its machine word of one to
  three syllables ((onset) vowel (coda) from `VOX_ONSET` / `VOX_VOWEL` / `VOX_CODA`, the first stressed: longer and
  higher), from a generator seeded with the English word (`voxHash`, `voxRng`), so a word always comes out the same and
  a line always sounds the same. **The lines** (`VOICE_LINES`, LORE.md's voice; Earth's fate never said): the openings,
  the Carrier in orbit (`voiceOpening`, from `showBriefing`; **off for now**, `VOICE_OPENING_ON` false, owner Dec 10 2026: `versus`, `many` (a free-for-all), `teams`, `colony`,
  `argos`, `hollow`, `horde` (the Maw), `mission`, `contingency`); the endings, your Command core (`voiceEnding`, from
  `overFlare`; **off for now too**, `VOICE_ENDING_ON` false, owner Dec 17 2026: `victory`, `defeat`, `held`, `overrun`, `complete`, `failed`, `contWon`, `contLost`). `voiceSay(key,
  delay, opts)` plays one on its own bus into the master at the Effects volume (`VOICE.lvl`), ducks the music under it
  (`AUDIO.musicDuck`), and shows the subtitle (`#voice-sub`, `voiceCaption`: the speaker, the machine words lighting up
  as each is said (`.said`), the English; at the foot of the screen, or at the top for an ending, `.top`); without sound
  (Effects at 0, audio locked) the subtitle alone. A tap on the subtitle skips it (`voiceStop`); it stops with its game
  (quit, or another one started) unless `keep` (Contingency's ending, over the globe). Not under test automation unless
  `window.BOTFALL_VOICE`, not for an Observer. **Settings → Voice lines** (`#p-voice`, `setVoiceOn`, `botfall.voice` in
  localStorage, on by default). Local display only: nothing reaches the simulation or the lockstep.
- **Post-game report (`gameReport`, on the end screen, `#o-report`; missions too):** the moments that mattered
  (`reportMoments`, the dozen weightiest, in order): your first robot and first defence, the first attack each way,
  runs of buildings lost or taken, every shortage of 45 s or more and how long it lasted (still going at the end
  too), Command Bases falling and surrenders, and the deciding moment (the last big run of losses before the fall, the
  fall itself, or the Domination or Uplinks hold); where your goods were lost (buildings destroyed or taken, their
  materials and the goods inside, goods on robots destroyed, crates still lying on your land); and one **Next time,
  try** tip chosen from what happened (`reportTip`: an early rush, no defences, the longest shortage, raided supply
  roads, heavy losses, or a harder rival after a win). It reads **`S.log`**, the game's story, written by the
  simulation with one-line hooks (`logEvent`, `logFirst`, `noteLost`, `noteGone`, `logTick` in `js/sim.js`): kinds
  `bot`, `def`, `hit`, `lost` (a run of losses, each within `LOG_RUN` 60 s of the last), `dry` (`LOG_GOODS`, checked
  every 2 s: none on hand while a factory, a Fuel Station or a site waits for it; `LOG_DRY`) and `out`, capped at
  `LOG_MAX` (60: past it the smallest run of losses or shortage goes; firsts stay), saved, the same on every device, and
  left out of `hashState`. A building is lost when it goes without `b.gone` (set when it is dismantled, moved, packed
  up or a Ramp is finished); a fort captured is noted in `captureBuilding`. Totals that mustn't shrink with the cap
  are in `P.stats` (`lostBld`, `lostMat`, `lostIn`, `lostAboard`); open shortages in `P.dry`. A save from before the
  log starts it where it was loaded (`S.logFrom`).
- **Ammo:** warbots carry 10 shots (each Ammo is 5: `AMMO_SHOTS`; a Railgunner's 2 slugs of its 4) and reload in your Command Base and Outposts, which haulers stock from an Ammo Plant.
  A rival with a Bot Foundry and no working charging building can give one replacement Fuel Station an emergency
  build slot. The station uses normal placement, construction and Fuel deliveries.
  Rivals exclude Crystal deposits under fire when estimating local reserves. An urgent Trade Terminal and a missing
  supply building can both qualify for an extra construction slot, and the rival weighs how many Chips or Crystal a
  contract will actually bring back during a shortage.
  A rival Foundry short of its next part can get a one-unit delivery from a nearby spare Worker if its road network
  has no Hauler or Freight Truck to serve the trip. The Worker uses safe routes and leaves the building reserve free.
  When many of a rival’s Warbots are unarmed in garrison, it prioritizes the next batch of Alloy and Cement for its Ammo Plants and sends the first reloads to the waiting troops.
  A reload fills to full (`reloadAmmo`): the spare shots of an Ammo it opened earlier (`u.ammoCr`, fewer than one
  Ammo's worth) go in first, then a whole Ammo from the garrison if it's still short, and what of that doesn't fit
  becomes its spare. No Ammo is made or lost: every Ammo taken is all its shots, loaded or spare (both lost with the
  robot, as loaded shots always were). The same in every garrison, Bunkers and Keeps included (their warbots reload
  inside after every shot). Out of
  ammo, a warbot can't fight at all: it heads back to a garrison to reload, and only armed warbots answer orders.
  On an attack, one that runs dry while the target stands and squad-mates are still on it goes to reload at a garrison
  with Ammo within `RELOAD_REACH` (16) tiles (a Torch: refills where Fuel is kept) and comes back, once per attack
  (`startReload`, `task.reload`, `task.trips`), so attacks no longer melt away at the wall.
  A rival's empty warbot sitting in a garrison with no Ammo and none on the way (an Outpost no road reaches yet)
  goes to reload where there is some and keeps away from that one for 90 s; yours stay where you posted them.
- **Rival boost (hidden):** tap the clock three times quickly, or press **`**, to give a rival a supply drop, 4 armed
  Warbots or 3 Workers at its Command Base (`BOOST` in `js/defs.js`, `boostRival` in `js/sim.js`), for a game you're
  winning too easily. The game pauses while it's open.
  - **Terrain painter** (its **Paint the terrain**, `js/painter.js`): for fun in a game of your own. The Boosts card
    closes, the game stays paused (`PNT.wasPaused`: closing it resumes unless the game was paused before Boosts opened)
    and a toolbar sits over the map: tools Rock, Clear rock, Raise, Lower, Add Ramp, Delete Ramp, a deposit of Ore,
    Crystal, Stone (Boulder), Fiber (Stalk grove), Oil or Uranium (Nuclear race, or a map with some) and Remove deposit
    (`PAINT`, `PAINT_RES` in `js/defs.js`), and a brush 1, 3 or 5 tiles across (`[` and `]`). A left click or drag
    brushes the tool over the tiles (each tile once a stroke); a highlight under the cursor shows the brush, red where
    the tool can't go (`paintWhy`: under a building or site, a road, track or pipe, ground that stays as it is). Right
    or middle drag and the wheel still move the map; **Done**, **Esc** or **`** leaves it. Each stamp of the brush is
    an order, `paint` (`ORDERS.paint` → `paintTerrain` in `js/sim.js`), so saves and replays carry it; like the rest of
    Boosts it's single player only (the order itself is deterministic, `tools/paint-test.js` runs it over the
    lockstep). Rock goes on open ground only; Raise and Lower keep to levels 0 to `TERRA.top` (4); Add Ramp needs ground
    a level up or down beside it (`tfRampHolds`), and a Ramp left leading nowhere goes; Delete Ramp takes its road and
    track with it; a deposit is as rich as the map's own (`RES` amount times the Resources setting's). Changed tiles are
    marked as the Graders' are (`S.tfTiles`, hashed and saved), redrawn, and `terrainChanged` works out the zones,
    territory, routes and minimap again (the Terrain routes layer follows `rtTerrainKey`). A robot on new rock steps off
    to the nearest open tile (`moveOff`); routes over changed ground are planned again. `S.painted` counts the tiles
    changed, and a painted game doesn't count for records (`metaAssisted`).
- **Veterans** (`VET` in defs.js; `vetGain`, `vetUp`, `vetMend`, `vetFiring` in sim.js): an army robot earns experience
  (`u.xp`) for the damage it deals enemy robots and the Murmur (a shot lands inside `vetFiring`, which sets `XPBY`, and
  `damageBot` credits it), `VET.kill` (6) more for finishing an army robot (`VET.killOther`, 2, anything else) and
  `VET.bld` (0.15) of the damage it deals enemy buildings (`hitBuilding`). Only its own fire in the open (`warbotAct`)
  counts: shots from inside a building or vehicle (a Bunker's, Keep's or Command Base's gun slots, `bunkerFire`; a
  Troop Car's windows, `assaultGuns`) run in `vetFiring(null, …)` and earn nothing, and `vetFiring` also gives none to
  a robot with `u.inside` set (the owner's call, Dec 17 2026: defenders shouldn't rank up safely behind walls). At `VET.at`
  (24, 60, 120) it makes Veteran, Elite, Ace (`u.vet` 1 to 3): `VET.hp` (10%, 20%, 30%) of its kind's base health,
  whole points, added to `u.maxHp` and `u.hp` as it ranks up; `u.cd` runs down `VET.reload` (1.05, 1.1, 1.15) times as
  fast; an Ace mends `VET.mend` (0.15) health a second after `VET.quiet` (8) s without a hit. A rank-up rings the robot in
  gold and posts a message to its owner (one every `VET.msgGap` s). Gold chevrons beside the health bar
  (`vetChevrons` in render.js), a Rank row with the experience to the next on its panel (`vetRows` in ui.js), the rank
  in its tooltip and a Veterans count on the Army panel. `u.xp`, `u.vet` are saved (checked by `checkSave`) and hashed;
  old saves load with everyone at no rank. `P.stats.vets1`..`vets3` count rank-ups (the Supply Lines mission's goal). Test:
  `node tools/veteran-test.js`.
- **Repairs:** nothing heals by itself (but an Ace, slowly: Veterans). Damaged bots go to a Repair Station (workers below 60% health, warbots below
  70% once their garrison is quiet; Colony free play too), which uses 1 Alloy per 12 health. A warbot below 35%
  (`REPAIR_RETREAT`; a Warlord rival's below 50%, `P.retreatAt`, as an Army Group's Retreat when weak sets it) on an attack, a rally flag or a sortie pulls out of the fight for repairs when a Repair Station can
  fix it (otherwise it fights on), but not while it stands where an enemy gun reaches (`gunCovers`: walking out hurt
  through the guns killed more than it saved), takes no new fights on the way (`u.retreat`), and goes back to its attack or flag
  once mended (`u.resume`, `resumeAfterRepair`; the flag stays up meanwhile, and Recall cancels the return). Haulers keep up to 3 Alloy
  in it, and an empty one gets the first Alloy that reaches storage (like an empty Fuel Station's Fuel). To fix a building, tap it and press **Repair**:
  you pay 1 Cement for every 6 missing armor and a free worker restores it.
- **Statistics:** (the Economy panel's History tab in a game; its own screen at the end and in Observer mode) graphs over time of bots, land, goods, **Economy size**
  (Output: goods made a minute, from the running total `made`; Buildings: finished non-military buildings, `econ`;
  Workers and vehicles, `civ`) and, with war on, **Military size** (Army, `war`; Defences: forts and guns, `def`),
  every colony a line (`recordHistory`), then how busy each kind of building was over the game; each building's panel
  shows its recent busy time.
- **Terrain levels:** the planet has terraces at different heights (lighter ground is higher). Bots
  can't climb cliffs; they use slopes at narrow passes, so some routes are long. Pave busy routes with
  Paths (slopes too) and build a **Ramp** (Paths, Ramps) on the top or at the foot of a cliff to open your own way up or down. A free Grader within 24 tiles takes it first (`graderDispatch`); else Worker assignment compares safe route lengths to the Ramp tile and the work tiles across the cliff (`rampApproach`, `rampSides`), so a Ramp down off a plateau is built from the top, and its foot can even be ground no bot can reach yet. Buildings can't be placed where they
  would block the only way through a pass.
- **Placement undo:** for `SITE_UNDO` (10) seconds after you place a building (the `place` order notes `b.placedAt`,
  game time) an **Undo** chip shows at the foot of the map (`siteUndoTick`, `#undo-site`), and **Ctrl+Z** / **Cmd+Z**
  on the map does the same (outside Paths, whose Ctrl+Z stays its own Undo). It is an order (`undoSite`, the last in
  the table): only the sender's own site, not finished, placed with `place` (not a move) no more than 10 s ago by the
  game's clock, so every device agrees. Unlike Dismantle, nothing is left in crates: what was delivered or paid into
  the site, a Hauler's load on its way to it and a Cargo Plane's load for it go straight into the storage nearest it,
  the way a road's Cement is refunded (`undoSite` in `js/sim.js`; crates only if you have no storage at all). In
  multiplayer the chip goes a little early, by the order delay (`siteUndoLead`). Placing several sites in a row, Undo
  takes back the newest, then the one before while its 10 s last. `b.placedAt` is dropped when the site is finished.
- **Priorities:** tap a building or construction site and set it to Low, Normal or High. High-priority
  buildings get workers and goods first; low ones are served last and lose their worker first when
  workers run short. A priority set on a construction site ends when it's built (back to Normal). **Pause** frees a building's worker entirely. A Generator, Mortar Pit or Pulse Turret can be **turned off** (`pausable`, `setPaused`): it burns no Fuel, or holds its fire, and nothing more is hauled to it until it's back on.
- **Storage:** tap your Command Base or a Depot. *Fill first* makes haulers bring finished goods there before
  any other storage; *Empty out* takes nothing new and moves what it holds elsewhere (handy before
  demolishing it). You can also switch individual goods off for that building.
- **Minimap:** tap or drag it to jump around (its picture, `minimapDetail`: the land with its relief and shores, roads as light lines, borders as lines in each colony's colour, deposits as dots); red pulses mark buildings under attack; warbots are dots in a pale shade of
  their colony's colour (`MM_WARBOT`: every rival its own). The × hides it (on a touch screen it is a 44 px tab hanging
  under the minimap, so a finger-sized button isn't lying over the map). Everything on it but the view's frame is drawn
  `MM_OVER_HZ` (15) times a second into a canvas of its own (`minimapOverlay`), laid on each frame under the frame.
- **Drawing a big late game** (Dec 18 2026, the owner's saves): the Uplink's glowing ring is a blurred sprite made once
  per colour and size step (`uplinkRing`), not a canvas shadow blur every frame; territory borders are kept per colony
  (`R.bordersBy`) and only the edges in view are stroked; effects that sit at one spot or run between two
  (`FX_CULL`, `FX_CULL_LINE`) are skipped off screen; the street lamps in view are listed once a frame (`streetLamps`);
  the sprites are sorted with each key worked out once (`sortItemsBy`); feed links are read from a list kept while no
  building changes (`feedTargetsDrawn`); team art keys are made once (`artFor`). On the Dec 17 Immense save in software
  Chromium at 1920×1080 a frame went from about 115 to 65 ms zoomed out and from 50 to 31 ms over an Uplink.
- **The rival's building spots on a big map** (Dec 18 2026, the owner's saves): `aiSearchSpot` (js/ai.js) works out
  `roadReach` only as far as its Cement budget (`roadSearch`'s `limit`: past it every tile just reads as too dear), and
  `roadSearch` keeps each tile's `open`, road-likeness and weight for its run rather than asking `canRoad` again from
  every side; the searches of one think share one map of road costs until a site goes down (`aiFindSpot`'s `memo`,
  aiThink's `spotMemo`); the scan skips tiles beside no tile within the budget (`near`), and keeps clear of a rival's
  land with a row-by-row count (`rivalNear`) instead of looking at every tile round each spot. The spots are the same,
  tick for tick (hashState every 300 ticks and the final save matched on both owner saves and on seeds 11, 22 and 33 at
  sizes 1 to 3). On a slow test machine a search on the Dec 16 Huge save went from 65 to 34 ms (median; the slowest from
  183 to 112), on the Dec 17 Immense save from 167 to 115 ms (the slowest from 280 to 178), and the worst tick of 5,400
  from 331 to 250 and from 386 to 261 ms.
- **Sharp map:** the map is baked once at 32 px a tile for zoomed-out views; zoomed in, the part on screen is baked
  again in 8×8-tile chunks at 64 or 128 px a tile (a few per frame, least recently seen dropped: off-screen ones give way
  to keep the lot under `HD_TOTAL` pixels and four screens' worth; the whole-map bake isn't drawn under chunks that
  cover it), `bakeMap` reuses its canvases and runs again only when art the map is drawn from arrives (`bakedArt`; at most
  every 2 s while more is coming, and at launch once that art is in or after `BAKE_WAIT`), and big art images keep half-size copies so they shrink cleanly (`drawMapLayer`, `artMip` in `js/render.js`).
- **Batteries:** bots drain their battery walking, working and fighting, and recharge only at a Fuel Station (or,
  for warbots, inside an Outpost). The Command Base doesn't charge anyone and you land without a Fuel Station, so
  build the first one straight away (it runs on the 10 Fuel you land with). A flat battery means half speed and half power.
  A factory's worker goes to recharge at `BATTERY.low`, or below `IDLE_TOP` (60) while its factory has nothing for
  it to do (`standingBy`: short of an input with none on the way, or full with no pickup coming), so the walk costs
  no working time. **Who takes a job on foot** (a site, a building to run, a crew's building, a repair: dispatch's `take`
  → `walkPick`): the idle Worker (or crew bot) with the shortest *walk* to it, not the nearest in a straight line.
  `walkTimes` (js/path.js) searches out from the job's tile (Dijkstra, cheapest first) in seconds at `WORKER_SPEED`:
  road at its surface's speed, off road at `OFFROAD_SLOW` (slower over resources, ramps and fords), round cliffs and
  water as robots step (`canStep`, no corner cutting, never along an Express lane), through no building but the
  goal and those a road runs through (and Viaduct and Ropeway links). The first candidate reached that has the charge
  to walk there and on to the nearest charger it could use (a Fuel Station with Fuel or Fuel coming, in reach of the
  job) with `BATTERY.critical` + `WALK_JOB.spare` (4) left over takes it, its research (`speedMul`, `drainMul`)
  counted; one with nowhere to charge goes whatever its charge. If none has it, the nearest that would on a full
  charge goes to charge first (`goCharge`); if none would even then, nobody goes and the site says *too far to walk
  to and back on a charge* (`b.walkFar`). The walk back's charge is kept on the job (`task.back`, saved and hashed):
  a builder or repairer heads back once down to `BATTERY.critical` + that (`headBack`), a staffed Worker steps out
  to charge then (not at `BATTERY.low`) when it is more. Each search stops at the walk a full charge allows (at most
  `WALK_JOB.cap`, 400 s) or `WALK_JOB.tiles` (40000) tiles, and a dispatch pass searches at most `WALK_JOB.passTiles`
  (160000): past those, the straight line and the old rule of thumb (`BATTERY.low` + half a charge a tile). Nothing
  is cached between passes, so every machine in a multiplayer game picks the same. A Ramp site keeps its own rule
  (`rampApproach`); Haulers and other carriers already rank by their planned route's time (`cargoPickupTime`).
  (Owner, Nov 29 2026: Workers ran flat walking the long way round mountains to the straight-line-nearest job.)
  Fuel Stations burn Fuel (one Fuel is
  two full charges, `FUEL_ENERGY`). A Bio Farm makes about
  2–3 Fuel a minute (its Agribot keeps up with about 4 or 5 fertile tiles: more soil than that doesn't make more); an Oil Pump and Refinery up to 10 a minute until the seep runs dry (both stop at 30 by default).
  A dry Oil Pump shows a crossed-out oil drop over it, frees its worker and says so once: demolish it (any Crude
  still in a demolished building goes to storage). Harvesters, Ore Mines, Crystal Taps and Bio Farms do the
  same with their own resource crossed out when nothing is left in reach (and go back to work if groves regrow), or
  when what's left lies where their worker can't go (`canGather`, findNode's `nodeOpen`: a rival's land, enemy guns,
  fallout) for `GATHER_DRY` (90 s) on end: a person's colony only (the rival retiring such a gatherer of its own was
  benched Dec 18 2026 on the 36 Warlord games, 18/11/7 against main's 17/9/10, and left off: branch
  `rival-experiments/dead-tap`; IDEAS, *The rival's Chips*). A Harvester or Bloom-vein cutter whose
  stalks are only growing back says so ("The fiber stalks in reach are growing back").
  A Quarry never runs dry (`bedrock` in its definition; `b.qRock` 1 cutting a face, 2 digging, drawn as an amber cliff-and-pick
  or shovel badge by `drawRockMark`): out of boulders, its worker cuts Stone from the nearest
  rock face in reach (`rockFace`: ground against a crag or a cliff; 8 s a Stone, about 4 a minute) or, with none,
  digs it at the Quarry (20 s, about 2½ a minute), against about 8 a minute from boulders. It rests while the colony
  has `bedrock.rest` (40) Stone or more, so renewable Stone only flows when it's needed.
- **Moving buildings:** tap Move on one of your finished buildings (`movable`: not the Command Base or Outposts, which
  hold your land, nor Walls, Gates, Ramps, Viaducts, Ropeways or a deployed Crawler), then the new spot. `startMove`
  puts a site of the same kind there that costs nothing (`siteFrac` treats it as fully supplied); workers put it
  together in its build time while the old one keeps working, and `finishMove` hands over its goods, settings and
  work in hand (`MOVE_KEEPS`: orders and parts, a Silo's reload, a finished nuclear missile), its armor as it stood, a
  Port's ferry line and stationed warbots, then takes the old one down quietly. Calling the move off, demolishing either
  end or losing the old one takes the site down (`cancelMove`), so no building comes free.
  Megastructures move too, slowly (`MEGA_MOVE`, the owner's call, Dec 10 2026): not while knocked out or offline, nor
  while the Lance or the Ray charges, the Uplink transmits or a climber rides the Lift (`megaMoveWhy`). The site is
  checked with `MOVE_OF` set so the one-per-colony rule in `megaBlocked` doesn't count the one moving (the placing
  overlay and ghost use `asMoving`), and takes `MEGA_MOVE.time` (1.5) times its build time (`b.buildTime` on the site).
  The old one is packed up (`megaPack`, `megaPacked`): its update is `megaPackStep` (no work; reloads, the Lift's
  cooldown and the Murmur's calls run on), its commands say `MEGA_PACKED`, Arrival City gives no boost, a Leveller's job
  is stopped and an Engine's storm ends. `finishMove` carries `MEGA_MOVE_KEEPS` (stage clocks, stages, Carrier drops,
  reloads, Dome strength) and its stock; an Engine's circle (`aeP`) starts again from its new spot, a Reservoir finds
  the basin by its new spot (`rv`), and a Dome warms up. Cancel or a lost site unpacks it (`megaUnpack`); a megastructure
  knocked out while packed calls its move off. `b.moving`, `b.moveFrom` and a site's `buildTime` are in `hashState` and
  `checkSave`. Tests: `tools/mega-move-test.js`, `tools/mega-move-e2e.js`.
- **Saved planets:** **Save** beside the planet number (More settings), or **Save this planet** in the pause menu, keeps
  the seed and the settings that shape the map (shape, size, terrain, resources, biome, players) on this device
  (`terrafall.planets` in localStorage, newest first, up to 40). Tap one in Saved planets to set the menu to it; ×
  forgets it (`savedPlanets`, `renderPlanets` in `js/ui.js`). A saved planet, or a remembered menu setting, that this
  version doesn't offer (from another version, or damaged) is left out or falls back to its default (`planetOk`,
  `checkMenuSettings`): one used to stop the game booting, and a planet's seed was shown as markup.
- **Alloy** (balance audit, AI games): Alloy income was set by how much Ore reached the Smelters, not how many Smelters
  there were. A Smelter eats Ore much faster than a Mine worker, who walks out and back for every Ore, can bring it, so
  extra Smelters just sat idle. Now a Smelter makes 3 Alloy from 2 Ore and 2 Fiber (the same 12 a minute flat out, a
  third less Ore per Alloy), keeps 6 of each on hand, and a Mine worker digs two Ore a trip: about 50 to 80% more Alloy
  by the 20-minute mark. Two or three Ore Mines keep a Smelter busy; a Smelter waiting for Ore says so.
- **Fuel, Tankers and pipelines:** Crude and Fuel are liquids (`LIQUID` in `js/defs.js`): only **Tankers** carry them
  by road, and a Freight Train's **Tank Car** by rail (see Train cars) (10 at a time, near or far; `take(…, g)` in `dispatch` hands every liquid job to a Tanker that can reach it). Haulers
  carry a liquid only when no Tanker can get there (none left, or none on that road network), one at a time, so nothing
  locks up. Every colony lands with a Tanker; order more at the Bot Foundry (2 rounds of parts, like a Freight Truck).
  A Tanker on a factory run brings it a full buffer (`LONG_BUFFER`), so a Refinery isn't kept waiting.
  **Fuel is dangerous** (`BLAST`, `fuelBlast` in `js/sim.js`): a Tanker destroyed with a load explodes (0.7 tiles
  across, up to 1.3 when full: 4½ damage to robots, 3 to buildings, half at the edge, anyone's), and so does a
  Refinery wrecked by warbots, a missile or a nuke (1.5 to 2.4 tiles: 6 and 5); its Crude and Fuel burn instead of
  spilling as crates. Loaded Tankers and Refineries caught in a blast go up a moment later (a chain reaction). Forts
  never fall to a blast (they keep 1 armor). Demolishing a Refinery is safe.
  **Pipelines** (Paths → **Pipes**, K) carry Crude and Fuel. Drag from an Oil Pump to a Refinery and the pipe routes itself
  (`pipeRoute`: inside your border, over roads and track, under buildings if it must, up cliffs, across water on stilts
  and bored through rock at `PIPE_CROSS_COST` (1.2 Cement) a tile, weighed by price so it goes round only when that's
  cheaper, with few bends); tap a
  pump to pipe it to the nearest Refinery, or **Pipe every Oil Pump** in the banner; an Oil Pump's panel has a one-tap
  **Lay a pipeline** too (to the nearest Refinery or Fuel Tank). Pipe costs 0.3 Cement a tile (`PIPE_COST`), laid at once when you tap Build (or as
  the Cement comes in). A pipe joins every building it runs under or beside; each second each line moves up to 4 Crude
  (`updatePipes`) from its pumps to its Refineries (which keep up to 6) and Asphalt Plants, then into storage on it, and
  from storage on it to its Refineries. A piped pump never waits for a Tanker. **Fuel** moves the same way, up to 4 a
  second: from the Refineries and Bio Farms on a line (`fuelMaker`) to what burns it there (`fuelUser`: Fuel Stations,
  Generators, Flame Towers, the Missile Factory, and Mooring Masts and Airfields, which take only the Fuel they keep
  for their craft and give none out) up to what each asks for, then into storage; and from storage to what
  burns it. Lines joined through something that burns Fuel count as one (its tank passes Fuel on). What's made on a line
  with storage never waits for a Tanker (`pipedFuel`); on a line with only burners a Tanker takes just a full output's
  surplus (`fuelLine`); and nothing on a line with somewhere Fuel is made, or storage holding some, is sent Fuel by
  Tanker (`fuelByPipe`), unless it has sat empty for `PIPE_DRY` (20 s). **A plane waiting for Fuel first** (Dec 1 2026,
  the owner's call): an Airfield or Mast where a plane waits on the ground for Fuel to take off (`pipeUrgent`,
  `planeFuelWait`) gets its line's Fuel before anything else on it, every line doing that before the rest (lines can
  share storage), then the order above (on the owner's save the waiting napalm bomber took off at 40.5 s → 16.5 s).
  **Storage to storage** (Dec 1 2026, the owner: "pipelines move fuel between buildings as long as those buildings can
  accept fuel"; `pipeStores`, with what the line has left that second): a store short of its Fuel supply order (or a
  Fuel Tank's Keep at least) is filled from the others' Fuel beyond their own orders (`keepSupply`), and is then sent no
  Tanker (`fuelByPipe`) while the others hold enough; then plain storage (`pipeEven`: a Command Base, Depot, Drop Outpost,
  Crawler, Port or Rail Station; not a Fuel Tank, which fills first and keeps the line's Fuel, a Terminal, Mass Driver
  end, Launch Pad or Lift) evens out: from the fullest to the emptiest (Fuel held, less claims, plus what's on the way,
  less its own order) while they differ by more than `PIPE_EVEN` (4), at most half the gap, so it never swings back.
  Never past a Hold at most or a tank's size (`pipeStoreRoom`), never what an Airfield, Mast or Launch Pad keeps for its
  craft. Crude between stores is unchanged (`tools/pipe-fuel-test.js`). Tap a Fuel Station or Generator in Pipes, or
  **Pipe Fuel to it** on its panel, to pipe it to the nearest storage, Refinery or Bio Farm (`pipeToFuel`; refused, so not
  offered, when a neighbour already feeds it Fuel by conveyor, `fuelFedNextDoor`: the same Fuel, as `pumpFeedsNextDoor`
  for a pump; its panel's Fuel comes row says by conveyor, Tankers topping it up); the rival
  pipes its own Fuel Stations and Generators that are within 10 tiles, and an Airfield with planes within 20. Raiders cut pipe (it counts like a road
  for them), missiles and fuel blasts break it; broken pipe is planned again at once and relaid when it's paid for.
  **Fuel Tank** (`fueltank`: `tank: 120`, `store`, `explodes`; Gather tab, T; 5 Cement, 2 Alloy): the hub of an **oil
  bloc**. Storage for Crude and Fuel only (`storeTakes`: liquids, never past its cap, counting what's on the way:
  `tankRoom`; `storeAccepts` leaves it out, so no other good is ever sent there, and it takes no supply orders). A pump's
  **Lay a pipeline** (`pipeToRefinery`) runs to the nearest Refinery or Fuel Tank. It appears when there are new pipe tiles to plan and no adjacent Refinery or Fuel Tank to take Crude directly. A line with a Fuel Tank
  on it moves `PIPE_RATE_TANK` (8) Crude and 8 Fuel a second instead of 4, and fills its Fuel Tanks before other storage
  (`updatePipes`). It takes part in feed links (below): it feeds Crude, and Fuel, to up to `FEED_MAX_TANK` (4) neighbours
  that use them, and takes in by conveyor only what a neighbour makes (an Oil Pump's Crude, a Refinery's Fuel; a
  Refinery's own Crude stays). Tankers and trucks fill up there like at any storage. Destroyed with Crude and Fuel in it,
  it goes up in `BLAST.fueltank` (1 tile, up to 3.8 when full; 8 damage to robots, 7 to buildings), setting off
  Refineries, other Fuel Tanks and loaded Tankers in it; its panel shows how full it is and how big the blast would be
  now. The rival puts one up by its pumps once it has `AI_FUEL_TANK_PUMPS` (1) Oil Pump at work, a Refinery and a Foundry
  (`aiSearchSpot` places it like a Refinery, near its pumps, and touching a Refinery where it can: `AI_FEED`), and its
  bombers rate it highly (`AI_BOMB_VALUE`).
  **Trucks burn Fuel** (`TRUCK_BURN`): Freight Trucks, Road Trains and Tankers have a fuel tank instead of a battery,
  draining as they drive (a full tank lasts about 4 minutes of driving, a Road Train's under 3); low, they fill up at the
  nearest storage or Fuel Station holding Fuel (one Fuel fills the tank). With no Fuel anywhere they crawl at half
  speed. A **Generator** (Build → Make) burns a Fuel every 40 s while anything in its reach is working, and makes every
  factory, Refinery, Oil Pump and Foundry within 4 tiles work a third faster. Selected (or while you place one) it
  shows its reach as an amber ring, with corner brackets and a lightning badge on every building it powers
  (`drawRanges`, `drawBoosted`).
- **Feed links** (`FEED_TIME`, `FEED_MAX`, `FEED_BOOST`; `feedTargets`, `feedStep`): a production building passes
  what it makes straight to a neighbour (any of the 8 tiles round it) that uses it, one good every 2 s a link, by a
  short raised conveyor (a pipe for Crude and Fuel), with no Hauler, and a building being fed works a tenth faster.
  Each producer feeds at most two neighbours (side by side before corners); storage and walls never take part (but a
  Fuel Tank does: see Fuel, Tankers and pipelines), and a
  Refinery also passes Crude on from its intake. So Mine → Smelter → Chip Fab → Foundry, Quarry → Cement Works,
  Smelter + Cement Works → Ammo Plant, Refinery → Asphalt Plant → Roadworks, Missile Factory → Silo work as blocks.
  Haulers leave a fed factory's input to the conveyor: they bring only its next round's worth of that good
  (`feedHaul`), never drive it over from the touching producer, and that producer keeps back for its neighbours what
  they still need instead of sending it to storage (`feedHold`; not while it is paused or cut off).
  Placing a building shows the links it would make as green arrows (`feedPreview`); a building's panel lists what it
  feeds and what feeds it; the belts are drawn over the gap between buildings, a crate riding across with each good
  (`drawFeeds`, `drawFeedLink`). The AI puts its factories beside their suppliers (`AI_FEED` in `aiSearchSpot`).
  **Smoke:** trucks emit faint diesel puffs, with at most 48 active at once, and working buildings smoke and steam from their chimneys (`vehicleSmoke`, `buildingSmoke` in
  `js/render.js`; the points are in `art/emitters.js`). The Generator plays its working loop (`generator-work-0…7`).
  Balance (`fuelprobe.js` AI games over every map shape, 45 minutes): colonies use a bit over half the Fuel they make,
  Fuel Stations stand dry about 2% of the time and trucks run empty almost never; trucks take about a tenth of the
  Fuel, a Generator a fifth where there is one.
- **Ways to win** (`VICTORY`, `S.victory`, `S.endHow`; Versus only, not missions): **Capture** is the default.
  **Surrender** (`SURRENDER`, `checkSurrender`): in any mode, 12 minutes in, a rival down to 40% of its best (buildings,
  warbots counting double) against a colony 4× as strong, or with nothing to rebuild with, gives up after about 40 s and
  everything it had changes hands as if captured. A Hard or Warlord rival (`SURRENDER.fightFrom`) beaten so fights on
  while it has a Bot Foundry or the Cement, Alloy and Chips for one (in store, at its site, or made at `SURRENDER.rate`,
  0.5 a minute) and more than `SURRENDER.army` (2) warbots or a Foundry with Alloy and Chips to make more (`fightsOn`):
  the owner's Long haul save (Warlord, minute 37) handed to a rival AI ended by surrender in 4.8 minutes, now by capture
  in 21.5, its Foundry rebuilt on the way. **Keep playing** (`keepPlaying`, `S.endless`): after a victory against
  the computer (not multiplayer, not missions) the end screen can carry on with the same game: no one wins again (no
  surrender, Domination or Uplinks count, and the last rival falling ends nothing), but losing your own colony still
  ends it. A computer rival whose surrender would end the game for a side people play on (`surrenderEnds`, Dec 8 2026)
  isn't eliminated: the game is won (`S.endHow` `surrender`), its colony stays, and after Keep playing it fights on
  (`tools/surrender-play-on-test.js`). **Domination** (`DOM`, `updateDomination`, `domShare`): hold 60% of the
  land anyone holds with one rival (half with two, 45% with three) and a fifth of the planet for 3 minutes straight.
  **Uplinks** (`UPLINK`, `placeUplinks`, `updateUplinks`): 3 to 6 (6: The Redoubt for four; one on High Relay, on its peak, with any Victory: see High Relay) neutral towers (`S.uplinks`) placed by the map's own
  symmetry (180° for two, 120° for three, quarter turns on the four-quarter maps, the half turn on Twin Valleys, mirrored both ways on Long Haul 2v2), so every colony has the same, using a travel-effort
  map (`travelCost`) to keep them fair; on Sky islands only on mesa tops. Each belongs to the colony whose land covers it,
  and an armed enemy warbot within 2.5 tiles jams it. From `UPLINK.online` (8 min) the colony holding at least half of
  them and more than anyone else runs its clock (`S.upClock`, kept when it stops); 5 minutes in all wins. The AI plays
  for the Uplinks rather than the Command Base (`aiUplinks`): it pushes Outposts toward free ones (`aiUplinkGap`, a pull
  in `aiSearchSpot`; Keeps too), bridges or viaducts across to one it can't walk to (`aiCrossTarget`), holds its own
  (garrison priority High at the forts there, a guard flag of 2 to 4 warbots beside each from 90 s before they come
  online, two more per jammer, and a Bunker right beside each that skips the queue), and sends attacks, marches,
  bombers and missiles at the forts holding a rival's Uplinks (`holdsUplink`), even ahead of a crushed rival's
  Command Base, jamming them while that rival's clock runs (`aiJamUplink`).
- **Hold (Shift+H, or Hold on the selection bar; the owner's ask, Dec 11 2026: "a 'Hold' command for war bots so they
  can hold ground even if enemies are nearby"):** order `stand` (`orderStand` in `js/sim.js`) gives each selected army
  robot out on the map (not one in a garrison, aboard anything, dropping or on a Viaduct's deck or Ropeway) the task
  `{ type: 'stand', i, j }`, its own tile. `warbotAct` keeps it there: it only takes on enemy robots it can reach from
  where it stands (`armyInRange`, its whole weapon reach scanned, any kind of robot; one it can't reach is let go), never
  advances, flanks (Skirmisher), steps into a Bulwark's cover or shuffles aside (`spreadOut`); with no robot to shoot,
  `standGround` fires at the nearest enemy building within `armyBldReach` (`strikeBuilding` with `still`), else walks
  back to its tile if it was pushed off. It keeps the task hurt (no pull-out for repairs: that is only for attack, flag
  and defend tasks), out of Ammo or fuel (no reload trip), and flat (no recharge; under `BATTERY.critical` it fires at
  half strength, as anywhere; standing in enemy land still wears the battery, `BATTERY.warbotWait`): the owner's
  choice is that Hold means hold, and only a new order moves it on. Any other order replaces the task (`readyForOrder`):
  a right-click, a Shift-queued step (it starts at once), C and Recall all (`FIELD_TASKS` has 'stand'), a garrison.
  Garrison sorties, flags and attacks from the Army panel draw on garrisons only, so they never take a held robot; an
  Army Group member's Hold pauses the group (`agManual`), so `agTick` doesn't pull it back to the flag until Back to
  order. Lockstep: the task is in the save (`checkSave` checks the tile and target) and in `hashState`; the rival AI
  never holds. The selection bar's **Hold** button shows when army robots out on the map are selected and lights up
  while all of them hold; a robot's panel says "Holding its ground" (`botActivity`). Touch Undo puts a held robot back
  on its tile (`orderSnapshot` 'stand'). Supply Lines has a goal for it (`P.stats.held`). `tools/hold-test.js`.
- **Queued orders (Shift+right-click; the owner's ask, Dec 7 2026: "attack this then this then go here"):** order
  `command` with `spec.queue` (`orderQueue` in `js/sim.js`) adds a step to each selected army robot's queue `u.oq`
  instead of replacing its order: `['m', i, j]` move, `['a', id]` attack a building, `['h', id]` hunt a robot, `['g', id]`
  station in a garrison, `['r', id]` go to a Repair Station (`oqStep` turns the right-click's spec into one; an
  earthwork, Ferry, Troop Carrier or Flagship click is a plain order). The first step is the one under way: robots doing
  nothing take a new step at once (together, as a right-click sends them), robots on a plain attack, hunt or move have
  that turned into the first step (`oqNow`) and the new one comes after. `queueTick` (every 10 ticks) moves each robot on
  when its step is done (`oqDone`: the target destroyed or no longer a foe's, i.e. captured; within `ORDER_QUEUE.near`
  (2.5) tiles of a move's spot; or the robot has stopped, no task and out in the open), giving the next step by the same
  order function a right-click uses (`oqGive`: `orderMove` plus `farRide`, `orderAttack`, `orderHunt`, `orderStation`,
  `orderRepair`), skipping steps it can't take. It waits while the robot rides (train, Troop Carrier, Ferry), drops or
  is being mended; it is dropped when the robot is taken for another job (recycling, scorching, an earthwork, boarding),
  sits in a garrison with no task, or gets any other order (`readyForOrder` deletes `u.oq`; `oqNext` puts it back for
  the queue's own next step), and a plain `command` drops the queues of every robot it is given. A garrison or Repair
  Station step ends a queue; at most `ORDER_QUEUE.max` (16) steps, the one under way counted. **Army Groups:** a queue is
  a direct order like any right-click (`agManual` pauses the group); Back to order (`agJoin`, `readyForOrder`) drops it.
  The Army panel's Attack and Hold ground draw on garrisons, not the
  selection, so they don't queue. Lockstep: `u.oq` is in the save (`checkSave` checks every step) and in `hashState`;
  the rival AI never queues. The selection bar's status counts the orders still queued, and `drawOrderQueues`
  (`js/render.js`, local only) draws the selected robots' queues: a dashed line from each robot to its step under way and
  on from step to step, a ring at each (red with a cross: attack or hunt; green: move; white: garrison or Repair
  Station). Supply Lines has a goal for it (`stats.queued`). Test: `node tools/order-queue-test.js`.
- **Army orders:** tap **Army**, then a rival building to attack it with warbots or a missile, or open
  ground to send warbots there to hold the area under a rally flag. An Attack on a building no garrison is in reach of
  plants a flag beside it that targets it (`assault` sets `rally.target`): the warbots there shoot it first
  (`holdRally`), and once it falls or changes hands the flag comes down (`followRallies`; a flag following an enemy robot, a person's right-click hunt, moves on to the next enemy robot within `HUNT_CHAIN` (7) tiles of the kill when its quarry falls, `huntNext`, nearest first, and with none left it stays as a hold flag where the kill was; a rival's hunters come home as before), so they carry off the crates
  that spilled out and come home, as after any attack. Tap the flag to call them back, or press
  **Recall all** in the Army banner (**C** on a computer) to end every attack and rally flag at once, and call in
  warbots out picking up crates (`FIELD_TASKS`: attack, defend, hold, loot; `warbotsOut` counts the same). Each is
  sent home at once (`callBack`: repair first if it badly needs it, else `goGarrison`), marching (`u.march`), and
  leaves crates be for `RECALL_NO_LOOT` (60) s (`u.noLoot`, see `lootNear`); one already carrying a crate brings it
  in, marching. (A rival's recalled warbots just drop what they were doing, as before.) Under a finger
  Recall all asks for a second tap within 3 seconds (`recallAllTap`: the button says how many come home). With warbots
  selected, **C** calls back only those (`recallKey` → the `recallBots` order → `recallBots` in sim.js, the same
  per-unit recall as Recall all; Army Group members pause their group, `agManual`); a single warbot's panel has **Call
  back this warbot** (C) while it's in the field. With nothing selected, C is Recall all.
- **Army Groups** (`S.agroups`, the Army Groups section of `js/sim.js`; orders `agNew`, `agAdd`, `agLeave`, `agName`,
  `agSize`, `agPrio`, `agHome`, `agOrder`, `agResume`, `agDisband`; cards and panel at the end of `js/ui.js`): up to
  `AGROUP.max` (6) standing armies a person, each `{ id, owner, n (badge 1-6, colour AGROUP.colors), name, home ({ b } an
  Outpost, Keep or Command Base, or { x, y }), size (target, 1 to AGROUP.maxSize 40), ord { k, pts, r, g, at, t, done },
  paused, flag }`, a player's in priority order. A unit belongs to one (`u.grp`; army units only, `isArmy`). Each group
  holds its own rally flag (`r.grp`; never reused by an order looking for a flag at a place, `!q.grp`; kept by
  `cleanRallies` while the group lives) and its units hold it like any flag (`holdRally`). `agTick` (every 10 ticks)
  moves the flag by the order (`AG_ORDERS[k].aim`, the list the panel reads, so a new order slots in there): **hold** at
  home (`agHomeXY`; beside a building, the badge's own spot, `agBeside`), **defend** at the circle's middle with
  `r.rad` (one of `AGROUP.radii`; `warbotAct` scans and leashes by it instead of `SORTIE_REACH`), **patrol** 2-3 points
  and **attack** 1-5 waypoints (`agRoute`: on to the next once 60% of those on the flag are within 3.5 tiles and none is
  fighting for `AGROUP.dwell` 3 s; an attack also needs no enemy building within `RALLY_REACH2` nor armed robot within 5,
  and holds at its last, `ord.done`), **follow** 2.5 tiles behind the other group's units (`agFollowXY`; no cycles). Free
  units of the group (`agFree`: not being mended, refilled, recycled, aboard or reloading in a garrison) are put back on
  its flag (`agJoin`: `marchTogether`, `paceSquad`). A direct order (`command`, `undoCommand`, `scorch`) to a unit of a
  group pauses it (`agManual`, `g.paused`) until **Back to order** (`agResume`); **Recall all** and a flag's Call them
  back pause it too (`agRecall`), its flag staying. Garrisons never hand a group's unit out (`takeArmed`,
  `stationWarbots`); Ferries don't board them unless selected. **Reinforcements** (`agPickFor` in `spawnFromFoundry`):
  the Reserve (the old way: the rally point, else the Command Base) while the garrisons' keeps aren't covered by the
  Command Base's free warbots (with no rally point set); else the first group by priority under its size that the
  Foundry's zone reaches, groups set to **Reinforce** (`g.reinf`, order `agReinf`, off by default; on a space map they take new
  Gunships from the pads too, once a Flagship's wing is full: `gunshipNew`) before the rest, as a recruit (`u.grpNew`) that waits at the Reserve until `AGROUP.batch` (3) are ready or as many
  as the group lacks, or `AGROUP.batchWait` (30) s (`agBatch`), then marches out (`u.grpGo` until within 4 tiles:
  `P.stats.agJoined`). In `hashState` (only when there are groups, or a unit has `u.grp`), saves and `checkSave`.
  Keys: Alt/⌥ + 1-6 selects a group (twice: the camera to it), with Shift its panel; Ctrl/⌘/Shift + 1-9 (and Alt + 7-9)
  still save control groups. Cards (`#agcards`, `refreshAgCards`): tap selects, again jumps, right-click or a 550 ms hold
  opens the panel (`openAgSheet`), a drag onto the map or minimap gives an Attack order to that tile (`agSendTo`); map
  picks for points and home (`R.mode` `agpick`, `agPickTap`, `agPickDone`); plans drawn by `drawAgPlans` in `js/render.js`.
- **Army Groups, stage 2** (sim.js "Army Groups, stage 2"; orders `agOrder` with a Raid's `rep`, `agBeh`, `agRaidRep`;
  numbers in `AGROUP.raid`, `AGROUP.rets`, `AGROUP.stances`, `AGROUP.aggLeash`, `AGROUP.hitHold`, `AGROUP.beh`).
  **Raid** (`AG_ORDERS.raid`, `agRaid`; panel key **R**, its area picked like Defend area's, 8 tiles to start): `g.ord`
  keeps `at` (0 going in and striking, 1 pulling out, 2 resting at home), the target (`tk` 'b' building, 'u' robot,
  'road' tile; `tg`), `t`, `n0`, `n`, `hits`, `why` (`AG_RAID_WHY`), `rep` (1 Repeat, 0 Once then hold: `done`), and
  for the AI a forming-up spot `sx, sy`. `agRaidPick` takes the best economy target in the circle (factories 7, Depots
  6, mines and the like 5, Haulers and trucks 5, Workers 3, roads 2, junctions 3; less for armor, distance and armed
  foes near) that no enemy gun covers (`gunCovers`, the danger map) and where armed foes don't outnumber the group;
  never defences (`agRaidValue`). The flag goes to it with `r.target` (they shoot it first), `r.follow` (they chase
  it) or `r.raid` (they tear the road up, `sabotageRoads`); `followRallies` leaves group flags alone. `r.safe`: a
  group unit on that flag, marching, routes with `opts.safe` (the goods carriers' way round the guns' reach; with no
  way round, `squadRoute` falls back to the usual dear-through-cover route), both ways. It pulls out (`agRaidOut`:
  flag home, units marching, `u.march`) on losses (40% of `n0`), armed foes within 7 tiles of the target
  outnumbering its armed units there, average health under 35%, half out of Ammo, 120 s at the targets, or nothing
  safe left; at home it rests until 70% health (10 to 60 s), then raids again or holds. **Behaviours** (`g.beh`
  `{ ret, rel, st }`, `agBeh`, defaults `AGROUP.beh` 25/on/def): Retreat when weak (`warbotAct`: a group unit on its
  flag below `ret`% goes to a Repair Station, close fight or not, and comes back by `u.resume`; 0 never; groups
  ignore `REPAIR_RETREAT`); Reload rotation (`agRotate` in `agTick` sends the lowest on Ammo, a third or less left,
  `agReloadOk` holds back `holdRally`'s own Ammo and tank runs, so at most a third (at least 1) are away at once,
  `agAwayReload`; each fills up); Stance (`warbotAct`, `holdRally`): `agg` adds `AGROUP.aggLeash` (7) tiles to the
  leash and the flag's reach, scans that much further and anywhere, and hits buildings 3 tiles further; `def` as
  stage 1; `hold` (`agHoldFire`): no new targets, no buildings, crates or roads until one of the group was hit in the
  last `AGROUP.hitHold` (5) s (`g.hitT`, kept by `agTick`); not on a Raid. **Command view** (`drawCommandView`,
  `cmdViewOn` in render.js; `toggleCmdView`, `cmdGrab` in ui.js): at zoom `CMDV.z` (13) or less, or with `UI.cmdView`
  (**Tab**, the minimap's `#mm-cmd`; Tab or Esc again restores the camera), a banner per group (badge, count, health
  bar, order word) over its units, a line and arrow to its flag, and every group's plan (`drawAgPlans`), all drawn on
  the map canvas from one pass over the robots; the banners' rectangles (`UI.cmdIcons`) are hit-tested by `mapGrab`
  (input.js `onGrab`, now for a mouse too): a drag drops an Attack there (`agSendTo`), a tap opens the panel.
  **Rivals** (ai.js): `aiGroupRaid` sends each raid but a Torch's farm raid as a "Raiders" group on Raid (that road
  first, `AI_RAID_RAD` 8, Once; a Salvager's forms up at its staging spot), broken up once home (`aiRaid`); and
  `aiHomeGuard` brings the Command Base's home guard out under siege as a "Home Guard" group on Defend area (8 tiles;
  not a Salvager), broken up 30 s after. New state in `hashState`, saves and `checkSave` (`g.beh`, `g.hitT`, the
  raid's fields, `r.safe`). Tests: `army-groups2-test.js` (the test kit).
- **Fronts** (`js/fronts.js`, the owner's "theatre of war", Dec 2026; numbers in `FRONT`): the army split on its own
  into fronts, worked out on this device every `FRONT.every` (2.5) s of game time (`frontsTick`, from `refreshAgCards`)
  and kept **out of S** (`FR`: no hash, save or lockstep impact). `frontsCompute(me)`: each rival still in (an enemy,
  not the Murmur's slot, `frontRivals`) is an axis from your Command Base to its base (`frontBase`: its Command Base,
  else the middle of its buildings); an army unit within `FRONT.home` tiles (or `homeFrac` of the map's short side) of
  your base is Home; else within `max(FRONT.axis, axisFrac × the axis's length)` of an axis (`frontSegDist`) it is that
  rival's; else loose, and loose units cluster (`clusterR`, in id order): `clusterMin`+ make a front of their own, fewer
  join the nearest. Hysteresis: a unit stays on its rival while within the axis's reach + `hyst` and not `hyst` nearer
  another; Home lets go at `home + hyst`. Identity: a rival's units go to the front that had that rival; a loose
  cluster to the front most of its units were on (while within `splitD`, or always for a hand-merged one). Fronts whose
  centroids come within `mergeD` merge (the lower number keeps it, rivals joined); part of an auto-merged front facing one
  rival splits off past `splitD`; at most `FRONT.max` (4): the smallest goes into the nearest; numbers stay while a
  front lives (new ones never take a number held a moment ago; over 4 renumbered). Names: the compass from your base to
  the rival (`frontDir`, fixed at birth) and the rivals faced, "East front (VERMILION)"; loose: the compass alone,
  "(Murmur)" with creatures near. By hand (a card's right-click, `frontMenu`): `frontRename`, `frontPin` (a circle:
  units in it are its own; no merging), `frontMerge` (held: no auto split till `frontSplit`). **Keys:** F
  (`frontKeyF`, MAP_KEYS) selects the army of the front with most units in view (`frontInView`), else the nearest, as
  `armyIds` (garrisons keep one); F twice within `FRONT.twice` s every warbot; F then 1–4 within `FRONT.chord` s
  (`frontChordOpen`, ahead of the control groups in `initKeyboard`) goes to front N and selects it (`frontGo`; Shift
  adds). F1–F4 stay camera spots. **Cards** (`frontCardsHtml`, above the group cards in `#agcards`): number, name,
  rival, count, health, Ammo, enemy near (`frontFoes`: army units and creatures within `enemyR` of its spread), the
  badges of the Army Groups on it (`frontGroups`: a group's majority front), then Home; click selects and goes there.
  Drawn: `drawFrontsMinimap` (a tinted ring and number) and `drawFrontsCmd` in the command view, which now opens with
  fronts alone (`cmdViewOn`). **Reinforcements by front** (`FRONT_REINF`): a new army unit that went to the Reserve
  (no group, no post, first seen near home: `frontNewRecruits`) gets a plain `command` order (through `act`) to the
  front marked "Send here", else the Auto front weakest against the enemy near it (`frontReinfTarget`: own health ÷
  enemies seen); "None" fronts get none; not in a Mission or for a computer-run colony unless marked; in shared co-op
  only the lowest seat still playing that colony sends them (its own fronts' choices count). FR is this device's: a
  resync snap or a rollback keeps it (`frontsKeep`), and a page rejoining from a snapshot drops the sender's control
  groups and number keys (`mpStartFrom`). An order given to
  a front's army picked by F or a card carries `spec.front` and counts `stats.frontSent` (Standing Orders' goal).
  Tests: `fronts-test.js` (assignment on Long haul and four colonies, hysteresis, merge and split, loose fronts and the
  cap, by hand, the hash untouched, F, F twice, F then a number, reinforcements in lockstep), `fronts-e2e.js` (the
  cards, the real keys, the menu, the command view and minimap, frame time with 90+ units).
- **Commanders** (`js/sim.js` "Commanders", numbers in `CMD`; the owner's "AI helper that could manage a front for me with
  an army group", Dec 2026): a brain for an Army Group. The group's standing order is k `cmd` and all its state is in
  `g.ord` (listed at the top of that section), so pausing, Back to order, recalls, recruits, saves and the hash are the
  group's. Orders: `cmdSet` (gid or 0 with robot ids for a new group; goal `push` with a spot or building, `line` with 2
  to 5 points, `harass` with a building of the colony or a spot; style; it carries everything the simulation needs, so fronts stay per device), `cmdStyle`, `cmdShare`,
  `cmdSend` and `cmdIgnore` (a request, by its id), `cmdDismiss` (Hold; the target size it had, `g.sz0`). Any other order dismisses it. People's colonies only: the
  computer rivals don't use them, and a game without one hashes as before.
  - *Goals* are a table (`CMD_GOALS`): each its points, its check for `cmdSet`, its think and the phases it goes through
    (which `checkSave` reads too). A new goal is an entry there, its think, and its words in `CMD_SAYS`.
  - *Think* (`cmdThink` from `agTick`, once a second, staggered by group). **Push** (`cmdPush`): *gather* at a muster out
    of guns' reach (`cmdMuster`), mending and reloading (`cmdCare`), until nearly all are there and it is strong enough
    (`cmdAgainst`: enemy robots by the target, its garrison and the guns on the way in, all counted in Warbots, against
    the style's `odds` and `guns`); *go* along its way together, halting every `CMD.leap` tiles; *strike*; *back* when its
    strength falls to `out` of theirs, or it is out of Ammo; *keep* once taken. On a new goal, an army standing together, fit
    and `CMD.press.odds` times strong enough goes at once from where it is (`cmdPress`). A way that failed is marked down for
    `CMD.forget` s, and it wants `CMD.more` times the odds after each beating.
  - *The way in* (`cmdWayIn`): eight ways round the target and round each gun by it, each scored by the Warbots it should
    cost (seconds under each gun, and while the thing falls), the walk and how long the last stretch really is; the best
    few are path-found out of the guns' reach and clear of the enemy army. A gun on the outside is taken first when that
    is cheaper than running past it.
  - *Places* (`cmdPlaces`): each robot on the flag has its own (`task.cx`, `cy`): Bulwarks in front, Railgunners and Arc
    Casters behind, Skirmishers on the flanks; `cmdUnit` (from `warbotAct`) walks it there, keeps the ranks together on
    the way in, picks its target and steps a hurt one back.
  - **Hold** (`cmdLine`): spread along the line (`cmdSpread`), attacks seen within `CMD.see` tiles gathered into up to
    three bands, each met by `CMD.answer` times its strength, nearest robots first; then back. Below the style's `fall` it
    gives up the line, mends and comes back.
  - **Harass** (`cmdHarass`, numbers in `CMD.harass`): the army waits at its muster and goes out in packs (`ord.pk`), each
    with its own way and spot. `cmdPrey` gathers what a raid is worth (`cmdPrize`: a building's cost and use; Haulers and
    the like; road, track and pipe tiles) into spots, leaves out what guns cover or a guard of `dare` times the pack's
    strength stands by (robots inside the garrisons there count), weighs the rest by worth against time, and path-finds
    the best few clear of guns and of the ground enemy robots would reach first. `cmdPack` leads one: to its spot, at it
    (buildings by as many as each takes, the rest on the road: `cmdRaider`), on to the next, off when `cmdComing` (robots
    close by, or further off and heading its way) is too strong, home when hurt or short of Ammo. Caught by no more than
    it can beat, it turns and fights (`turn`); else it runs without stopping to shoot (`u.march`, renewed while they are
    near) by a way clear of them (`cmdWary`), and heads home if it is still followed after 20 s. The camp fights what it
    can beat, all of it together (the damaged ones too), and moves off from more (`cmdElsewhere`, `ord.ev`). A pack that
    loses half its robots makes the commander lie low (`low`, `ord.lo`).
  - **Requests** (`cmdAsk`, numbers in `CMD.ask`): a think that finds the army short, even once it is mended, says so
    (`cmdNeed`); after `wait` s on end a request opens (`ord.rq`), one at a time, `next` s apart at least. `cmdLend` picks
    who can be spared: the Reserve first (but for those the Command Base keeps), then up to half of each group that is
    not a commander's, paused, attacking, raiding, or near a fight in the last `quiet` s; never a stationed robot. Send
    puts them in the group as reinforcements, which it waits for; Ignore is quiet about that kind of need for `ignore` s (`dull` s when there was nobody to send).
    `cmdAskWords` is the text everywhere (message, card, panel), worked out as it is shown.
  - *Shares of new robots* (`cmdTurn` in `agPickFor`): garrisons first; then every commander's share (tens of percent,
    100 between them), dealt evenly (`ord.acc`, `P.cmdAcc`), a full or cut-off one passed over; the rest as without
    commanders (Reinforce groups, priority, Reserve, fronts). A front's Auto passes over one a commander leads; **Send
    here** on it adds the recruits to the commander's group.
  - *Interface* (end of `js/fronts.js`): Assign a commander, the picks on the map, its part of the group's panel, the line
    or way in on the map, minimap and command view. `CMD_SAYS` is what the card says.
  - Tests: `commander-test.js`, `commander-e2e.js`; benches: `commander-bench.js`, `harass-bench.js`, `commander-games.js` (see Tests).
- **Saving:** solo games keep up to five restore points about a game minute apart in localStorage
  (`terrafall.restorePoints.v1`: the newest first, each `{ time, json, at }`, `at` the real time it was kept; a full
  storage drops the oldest until the rest fit). The pause menu's **Restore points** item (`#p-checkpoint-group`,
  `showCheckpoints`) lists them as "14:00 in game · 3 min ago" (`checkpointLabel`; game minutes for a point kept before
  `at`), says when the first comes while there is none, and is hidden in multiplayer, watching and Ironman. Pick one
  and choose **Restore** in the pause menu or on the game-over screen, then confirm. The main menu opens the
  latest solo history after a reload, and **Continue** still opens older single autosaves. If storage is tight, the
  game keeps fewer points. Multiplayer hides these (the host has its own: Multiplayer, Restore points). Switching away or closing the tab also
  updates the save used by **Continue**. The pause menu says when it last saved, and a failed
  save (storage full or blocked) is reported once. A long game's save is about 250–300 KB. Saves live in that browser
  only: **Download save file** (pause menu, `downloadSave`: through the artifact `downloads` capability in claude.ai,
  an ordinary download elsewhere) writes `terrafall-<mode>-<date>-<time>.json` (`saveFileText`: the save with when and
  what), and **Load a save file** (main menu, More, `importSaveFile`) loads one, a bare save too. A save is checked before it is used
  (`checkSave` in `js/world.js`: unknown building, robot, good, biome, map type, mission or event, map layers of the wrong
  size, owners or places off the map, or a name holding `<`, `>` or `"`; in text those three are swapped for look-alikes
  that can't make markup, so nothing in a save can run script in the panels; a multiplayer catch-up is checked the same
  way). One that fails is refused and changes nothing; if
  Continue can't load this device's save, the menu says so. A loaded file becomes this device's save only once its game
  is running (`enterLoaded`), and the save it replaced is kept as a backup (`SAVE_BACKUP_KEY`, `botfall.save.bak`).
  If the browser refuses the new resume save, the loaded game still plays and the warning points to **Save → File**.
- **Save slots and the Continue card** (`js/qol.js`, `#screen-saves`): the autosave (`SAVE_KEY`, Continue's) plus `SLOTS`
  = 5 manual slots, each a whole save under `terrafall.slot.<n>`, with one small index (`SAVE_META_KEY`,
  `terrafall.saveMeta.v1`: per save its name, real date saved, map or mission, mode and game time) so the list never parses
  a save. `saveGame` (js/world.js) calls `noteAutoSaved` after writing the autosave, to date its line; an autosave from an
  earlier version with no line gets one the first time it's listed (dated "earlier"). **Saved games** (pause menu **Save →
  Slots**, main menu **Saved games**) lists the Autosave and Slot 1–5: name a slot and **Save here** / **Save over**
  (confirmed; not in multiplayer, Observer mode or a finished game), **Load** (through `loadSaveText`, so a loaded slot
  becomes the autosave and the old autosave the backup; from a game it asks first) and **Delete**. The main menu's
  **Continue** card (`syncContinue`) shows the newest save's line and resumes it (`continueNewest`). A slot that doesn't fit
  in storage says so and nothing changes.
- **Camera spots** (`js/qol.js`): **Shift+F1–F4** keeps the view (x, y and zoom) as spot 1–4, **F1–F4** goes back; under a
  finger the 1–4 pips at the minimap's foot (tap an empty one to keep the view, a lit one to go there, hold to keep the
  view there instead). Kept in `S.camSpots`, an interface-only field saved with the game like `S.checkpointRun` (no rule
  reads it, `hashState` leaves it out; a save's values are checked before use); in multiplayer in `QOL.spots`, this tab only.
- **Every unit is clickable** (`tapStack`, `unitPickD` in `js/ui.js`; `parkedSpot`, `trainBodyLine` in `js/render.js`):
  a tap or click picks any unit, anyone's, where it is drawn: robots within a fingertip of their middle (bigger vehicles
  from further), a ship's and an Airship's hull as an ellipse along its heading (`SHIP_SHAPE`, `AIRSHIP_ART`), a plane's
  wings over the spot it flies above (drawn there, its shadow off down-sun; a spacecraft a little up the screen, as high
  as it is), a Freight Train or Road Train anywhere along its wagons (the trail the renderer lays them on), a capital
  ship's hull (`capAtTap`), a Harrow's bulk. A hit on a big hull ranks as a near miss on a robot (`0.3` of its
  normalised distance), so a robot under the tap still comes first, and the rally flag and building under the tap still
  come before any unit (tap again for the next). Units inside a building are picked only where they're drawn there
  (`parkedSpot`, kept in step with the drawing): the lead plane at the head of an Airfield's runway, the Troop Carriers in
  a Barracks' bay, the ship at a Port's dock, an Airship moored at its Mast, the pod docked at a Terminal, a spacecraft on
  its pad. Every robot panel (`openBotSheet`) has the movement rows (`unitMoveRows`: speed measured over a second of game
  time, else the vehicle's own `vel`; heading, from the end of its path or a creature's raid target, with the building
  there) and the home button (`unitHome`: the building it's in, else its `home`, `post` or `nest`); a creature's says
  what it's doing (`murmurActivity`) and has no battery row. A rival's, an ally's or a creature's panel says it can't
  be ordered; picking never selects what you can't command (as before: warbots, Gunships, Graders and the Tunneler are
  selected by a click) and never sends an order (`act`): selection is interface only. Box selection is unchanged (your
  army only). Checked in the browser by `tools/unit-pick-e2e.js`.
- **Follow** (`FOLLOW`, `followCam` in `js/ui.js`): **Follow** on any single robot's panel (`#sh-follow`: yours, an
  ally's, a rival's or a creature's; trains, trucks, ships, planes, warbots, Workers), or **F** while that panel is open
  (`SHEET_KEYS`; F is no robot panel's other button), keeps the camera centred on it, eased every frame (`1 − e^(−8·dt)`)
  so a fast Streamliner or Maglev Pod doesn't jitter; zoom stays the player's. A train is followed where it's drawn
  (`railGlide`), a robot aboard a train, ship or Troop Carrier (`ferryWait.ferry` with it in the carrier's `aboard`) by
  the carrier, one inside a building (a Keep, a Barracks) by the building (`followSpot`). Selecting other things and
  opening their panels doesn't stop it (`sheetMoved` makes no glide meanwhile). It stops on any pan (`keyPan` keys and
  edge scroll, a drag or sideways wheel in `js/input.js`, painting at the edge, a glide, and every jump: `centerOn`, so the
  minimap, H, J, camera spots, Go), **Esc** (first, before panels), **F** again (with no robot panel open, F stops it
  instead of selecting every warbot), the `#follow-chip` at the top (*Following: Freight Train 3 · Esc to stop*), or
  the unit lost (*Stopped following: the Freight Train 3 was destroyed.*). Camera only: no order, nothing in `S`, so
  lockstep and `hashState` never see it. Touchdown's last goal teaches it. Checks: `tools/follow-test.js` (headless),
  `tools/follow-e2e.js` (in a browser, from file://).
- **Recent alerts** (`qolAlert`, `jumpAlert`): the last 8 warnings with a place; **J** goes to the newest, and again within
  5 s to the one before, round the list, with a line in the middle of the screen (`qolFlash`) naming it.
- **Goods a minute and warnings** (`qolHudTick`, with the HUD every quarter second): `playerGoods` sampled once a game
  second over the last 60 s gives each good's net change a minute, shown after its count on a wide screen (hidden on a
  phone, where a tap opens the Economy panel and its rates) and in the counter's tooltip. A good whose producers' output
  stores (`def.out`, storage aside) hold 90% or more of what they can for 20 s gets an amber ring and a message with Go
  (at most every 3 minutes a good; it clears below 75%). At 90% of the robot limit the robot counter turns amber with
  the count against the limit, with a message at 90% and another at the limit.
- **Polish round 2** (`js/polish.js`, interface only but for Surrender):
  - **Reach rings**: pointing at any colony's defence (a building with `range` or `missile`) draws its `drawRanges` ring
    at 55%; an armed robot hovered, the robot whose panel is open and the picked army (up to 12) get a faint ring of
    `unitReach` (an army robot's `range` or `WARBOT_RANGE`). A
    building picked or being placed keeps its own rings as before. None in photo mode.
  - **Health bars** (`hpBar` in `js/render.js`, used by every robot, ship, plane, critter and building bar): shown while
    damaged, green over 60%, amber over 30%, red below; what's picked always shows one (faint when whole). The Settings
    switch **Health bars** (`R.hpBars`, `terrafall.hpbars`, on by default) hides the rest.
  - **Local time** (`initWallClock`, `updateWallClock` in `js/polish.js`): the chip `#wallclock` beside the game clock
    shows the player's own wall-clock time (hours and minutes, the browser's locale), refreshed every 5 s, so a long game
    doesn't run on unnoticed. Display only, never in the simulation. The Settings switch **Local time**
    (`tf-wallclock`, on by default) hides it; hidden on screens under 720 px wide.
  - **+N popups** (`samplePops`, `drawGoodsPops`): twice a second your built storage and producers in view are diffed
    (storage: every good; a producer: its `make`/`out` goods); gains add up per building, and each building shows at
    most one popup every 2.5 s (its top two goods, "+3 ▪"), 7 at once, 1.8 s each. Not on Graphics Saver, zoomed out
    below 16 px a tile, in photo or Observer mode.
  - **?** in a building's or robot's panel title (`panelHelp`, from `openSheet`): How to play at `helpTopic(type)`:
    `TOPIC_FIX`, else the section naming it most (bold counts triple); other panels use `PANEL_TOPICS`.
  - **Idle** (bottom bar in a war, **,**): `idleArmy` (your army robots out in the open with no task or
    a `hold`/`stand` one, not fighting or moving) grouped within 5 tiles, biggest first; each press picks the next group
    (`selectBots`) and centres on it. The badge counts them (`polishHudTick`).
  - **Surrender** (pause menu, tap twice; Versus only, not missions or Observer): the order `surrender` (js/orders.js)
    gives the colony up to `surrenderTo(p)` (`beatenBy`, as a computer rival's surrender) through `surrender`/`eliminate`,
    so in multiplayer it lands on every device on the same tick; the end screen reads "You surrendered to …".
  - **Rematch** (end screen): `UI.lastGame` holds the options `startNewGame` used (or the mission and difficulty) for the
    game being played; Rematch calls `startNewGame(opts)` again (no new random pick), or `startMission`. Hidden in
    multiplayer, Observer mode, after a loaded game and after a lost or final mission (Try again / Play it again).
- **The Daily Planet** (`js/polish3.js`): the main menu's amber card at the top of the rail (`m-daily`, its date short by `dailyShort`) starts the day's game: `dailySetup(date)`
  turns the UTC date (`dailyDate`, YYYY-MM-DD) into ordinary `startNewGame` options by a hash of it (map type of the
  ones taking two or three colonies, players, biome, ground, resources, three different doctrines, seed, planetary
  events; Versus on Normal, no challenge modifiers), so the game itself stays a plain one. A win's time is kept per day
  in `terrafall.daily` (`{ tries, wins, best }`, the last 60 days; not with Boosts) by `dailyOver` on the end screen,
  which also says so; Rematch reuses the same options and counts too. No online leaderboard.
- **Cloud saves** (`js/cloud.js`, `#screen-cloud`): **Save to the cloud** (pause menu, `cloudSave`; hidden in multiplayer
  and Observer mode) gzips `saveFileText()` in the browser (`CompressionStream`) and sends it to the relay's `POST /save`,
  or `PUT /save/<code>` with the key when this device already has a code for this game (`terrafall.cloud` in
  localStorage: `{ code, key, at, game }`; **New code** posts a fresh one and deletes the old). The dialog shows the code
  (`XXXXX-XXXXX`), the link `https://terrafall.app/#save=<code>` (`cloudLink`) with a QR code of it made offline by
  `qrSvg` (`js/qr.js`), Copy link, Share and the expiry. **Load from a code** (main menu, More, `cloudLoad`) and opening a
  `#save=` link (`cloudFromLink`: at start, on `hashchange` and from `launchQueue`, so an open installed app takes it
  too; it asks first, then clears the address) fetch `GET /save/<code>` and load it as Load a save file does
  (`loadSaveText`, shared with `importSaveFile`).
- **Sign in with Google** (`js/account.js`, `#screen-account`, the account tile `#m-acct` at the top of the main menu's
  rail): optional; signed out nothing runs and everything stays on the device. The dialog loads Google Identity Services
  (`accounts.google.com/gsi/client`) only when it opens and shows Google's own button (Client ID in `ACCT_CLIENT_ID`;
  popup mode, no auto sign-in); the ID token goes to the relay's `POST /account/signin`, which answers with a session
  token of its own (`terrafall.account`: `{ token, name, expires }`). **What syncs** (`acctItems`): settings
  (`ACCT_SETTINGS`: volumes (not the Graphics level: each device keeps its own), the switches including Local time, Time of day, War scars, menu background, photo
  mode, the multiplayer name and co-op role, workforce presets, the last new-game and Observer setups), progress
  (`ACCT_MERGE`: missions finished, Records, achievements, Horde bests, Daily Planet results, logs found, the recent-games
  list, saved planets, blueprints, lifetime stats `terrafall.stats`: `statsMerge`, device by device, and `ACCT_QUIET`:
  no restart when it comes in) and saves (the five slots and the Autosave, each with its line from
  `terrafall.saveMeta.v1`, gzipped and base64'd) and the Contingency campaigns (`camp.slot.1`..`5`: each slot's run
  `terrafall.contingency.slot.<id>` with its line from `terrafall.contingency.slots`, gzipped; by the saves' rules, and
  when the two copies are different runs and a slot is free, **Keep both** moves this device's there (`acctContMove`, the
  Autosave's battle following it); an Ironman campaign changed on both is never asked: the copy played further (more turns,
  then more territories held, then the later) stays (`acctIronPick`, the owner's call, Dec 3 2026); a battle kept beside a campaign stays on its device; nothing comes in while the
  Contingency screen is open). Not synced: restore points, cloud-save codes,
  the relay address. **How:** `terrafall.sync` keeps each item's last-synced signature and the account's revision of it,
  so a sync is a three-way merge (`acctPlan`): only one side changed → that side's copy wins; both changed → a setting
  goes by the newer change (on a device's first sync, the account's), progress is merged (`acctDeep`/`acctUnion`: either
  level ticked, the faster record, the higher count, the earliest achievement, lists joined), and a save asks the
  player (**Choose which to keep** in the dialog; never overwritten silently; a deleted save never beats a changed one).
  A write based on an older revision than the account's is refused by the relay and comes back to merge. Syncs on
  sign-in, on load, when the page comes back into view (and goes away), every 3 minutes on the menu, and 4 s after a
  change is seen (checked every 10 s; a save at most every 2 minutes); offline it backs off and retries (and on
  `online`). Changes from the account are only put in on the main menu, never in a game; settings and progress make the
  page reload itself the moment the menu is idle (at most once a minute), with a toast. It never touches the simulation
  or `hashState`, and multiplayer is unaffected. **Sync now**, **Sign out** (this device keeps everything) and **Delete
  my account's data** (the relay deletes everything; the other devices' sessions end with it). Privacy note in the
  dialog, and `privacy.html` (https://terrafall.app/privacy.html: also linked from the feedback form; it names the
  operator and a contact email, what a feedback report holds and that it is kept in a private GitHub repository, and
  that the guide loads Google Fonts). Hidden when the game is opened from a file (Google
  needs a web address). Tests: `node tools/account-test.mjs` (merge rules; two devices syncing through the relay code),
  `node tools/account-e2e.js` (wrangler dev and two browsers).
- **Send feedback** (`js/feedback.js`, `#screen-feedback`): the small **Feedback** pill beside **Lore** at the foot of the
  main menu, and **Send feedback** in the pause menu, open a short form: the kind (**Bug**, **Idea**, **Balance** or
  **Other**), the message (3 to 5,000 characters, with a counter), an optional email or name (up to 200), a hidden
  honeypot field (`website`) and, only while a game is running, **Attach my current game** and **Attach a picture of the
  map** (each ticked for a Bug, unticked for the others until the player sets it). It posts JSON to the relay's
  `/feedback` (`feedbackUrl`: `relayUrl()` with `wss:` as `https:`, see Multiplayer, The relay): `{ type, text,
  contact?, meta, save?, shot?, website }`. `meta` (`feedbackMeta`, kept under 4,000 characters of JSON) is the build
  (`feedbackBuild`: index.html's `terrafall-build` tag, `dev` in the repository, which the publishing workflow stamps
  with the commit's short hash and the date, e.g. `1902487 2026-11-17`, and `tools/build-single.js` the same with
  `one-file`), the game's version (`gameVersion`, the fingerprint the lobby compares), the browser's user agent, the window's size, pixel ratio and touch or mouse and, from a game: mode (or
  mission and its difficulty), map type, biome, size, seed, players, the rival difficulty (Versus), game time and the
  last five messages (`UI.msgLog`). `save` is `saveFileText()`, the file Download save file writes, left out (and the
  thanks say so) if it is over 8 MB. `shot` (`feedbackShot`) is the map's canvas (`R.canvas`: no panels or menus) at
  most 1,600 px on its long side as a JPEG data URL under 1 MB (a lower quality if need be). The form says in one line
  what is sent, including the short one-way code of the sender's address that the relay adds (`who`, a hash, in
  the issue and the file names) and that reports are kept on GitHub, then links the privacy notice (`privacy.html`,
  which names the operator, Tad Ellsworth, and the contact address for removals). **Sending…** holds the button; on 200 it
  thanks the player with the report's number ("Report #n is filed.") and empties the text; 503 `off` (feedback not set up
  on the relay yet), 429 (too many reports), no connection and any other error each get their own words, and the text is
  never lost (it stays through closing the form too). It is only interface: it sends no order, doesn't change
  `UI.paused` (opened over the pause menu the game stays paused; a multiplayer game runs on under its menu as always) and
  takes every key pressed in it, so no hotkey fires while typing. Esc, Back or a phone's Back close it (on the main menu
  opening adds a history entry, as the Lore guide does; in a game `escapeKey` closes it first).
- **Photo mode** (`js/photo.js`, `#photo-bar`): **Photo mode** in the pause menu, or **Shift+P** (`photoEnter`), hides the
  whole interface (`body.photo`) and stands the game still (`UI.paused`; a multiplayer game runs on), and taps and drags
  on the map only move it (`inputSwap` gives `INPUT` handlers that select, order and paint nothing). A small toolbar
  fades after `PHOTO_IDLE` (3.2 s) left alone and comes back at a tap on the map, a mouse move or a key: **Time of day**
  (a slider over the 12-minute cycle; it sets `TOD.over`, which `todNow` and `todFrame` show instead of the game's
  clock: looks only, `S` and `S.time` don't change, the narrator's nightfall line ignores it, and it is let go on
  exit), **Borders** (`R.terrOff`: the land's tint and border lines) and **Minimap** (both off unless switched on,
  kept on this device in `terrafall.photo`), **Save picture** and **Exit**. The map is drawn by `photoRender`, which
  sets aside the selection, range rings, a Paths plan, a building being placed and the hover marks only for the
  drawing, with `R.clean = 2` (render.js leaves out badges, health bars and paused and cut-off signs). **Save picture**
  (`photoSave`) draws the map once more at the screen's full resolution (`devicePixelRatio`, up to 3 and
  `PHOTO_MAX_PX` pixels: `R.dpr` may be lower while the game runs), adds the minimap if it shows and a small
  Terrafall mark bottom right (`photoMark`), and offers `terrafall-<seed>-<date>-<time>.png` (`toBlob`) the way
  Download save file does: the artifact `downloads` capability in claude.ai, else an `<a download>` link
  (`plainDownload`, which takes a Blob too). Esc, Shift+P, **Exit** or a phone's Back (`escapeKey`) leave it, back
  to the pause menu if it was opened from there; everything set aside comes back as it was.
- **Replays** (`js/replay.js`, `#screen-replays`, `#replay-bar`): the game is deterministic, so a recording is its
  start and its orders. **Recording** (`REC`): `enterGame` calls `recBegin` (not multiplayer, Observer, a Mission, a
  Contingency battle or a replay; not with **Record my games** off, `terrafall.record`), the last one ending first;
  the first step (`playStep`, which `main.js` runs for every step of a game in play) takes the start save
  (`serializeGame`, gzipped with `CompressionStream`) and its fingerprint (`h0`); `act` notes each order before it's
  done (`recNote`: `[tick, player, name, args]`; Keep playing as `'~keep'`); after each step `recAfter` keeps a
  `hashState` every `REC_HASH_EVERY` (300) ticks and a gzipped checkpoint save every `REC_CP_EVERY` (3600: two game
  minutes) with the orders before it (`oi`) and its fingerprint, up to `REC_MAX_BYTES` (20 MB); the timeline's marks
  come from `S.log` (`hit`, `lost` runs of 3+, `out`: `recMarks`). A game loaded from a save (Continue, a slot, a file,
  a restore point, the cloud) starts a recording of its own from there (`meta.from: 'save'`). Stored in IndexedDB
  (`terrafall.replays`: `meta` rows to list, the bytes in `data`) at each checkpoint, at the end of the game and when
  it's left (`recEnd` in `toMenu`; `pagehide` too); the newest `REC_KEEP` (10) are kept. The bytes (also the
  `.tfreplay` file): `TFR1`, the header's length, the gzipped header JSON (`meta` with the rules' fingerprint
  `recVersion`, `t0`, `h0`, `endTick`, `orders`, `hashes`, `marks`, the checkpoints' `tick`/`oi`/`h`/length), then
  the start and each checkpoint (`recEncode`/`recDecode`, which refuses anything else; the saves go through
  `deserializeGame`'s checks and the orders through `applyOrder`'s). **Watching** (`rpOpen`): the start loaded, `ME`
  the recorded player, `UI.watch = { replay: true }` with Observer mode's read-only input (`WATCH_INPUT`, its keys and
  CSS, `body.watching`; `body.replaying` hides the scout report), `saveGame` refused (`RP.on`), `act` a no-op;
  `rpFrame` runs the steps in place of the game's own: `rpApply` gives the orders due, `rpAfter` checks the fingerprint
  for the tick (`RP.desync`: the bar says **Replay out of sync (game version changed)**); a recording with another
  `recVersion` says so when it opens. **Seek** (`rpSeek`): the nearest checkpoint at or before the moment
  (`rpCheckpoint`; straight on when the moment is ahead and no checkpoint is nearer), then run on at full tilt, 30 ms a
  frame. The end of the game gives a toast (`rpGameOver`), not the end screen. The bar: play / pause (Space), 1×–8×
  (`setSpeed`, `WATCH_SPEEDS`), the clock (`rpTime`) and the timeline (a range input under the marks). Tests:
  `node tools/replay-test.js` (headless: a recorded game with orders replayed in sync from the start and from each
  checkpoint, a recording from a loaded save, out of sync without the orders or with a rule changed, a damaged file,
  and a 60-minute recording's size: about 0.7 MB on a Large Colony map), `node tools/replay-e2e.js [outDir]`
  (Playwright, file://: record, list, watch, pause, Space, 8×, seek, the end in sync, no page errors).
- **Observer mode** (`js/watch.js`, `#screen-watch`, `#watch-card`): **Observer** (`#m-watch`, in the main menu's **More**) opens a setup card
  (`openWatch`, built once by `buildWatch`, kept up to date by `syncWatch`), laid out like Custom Game's (sections **Match**,
  **Planet**, **Rules**, **Challenge**, `.m-sec`, with the summary and Start observing in a bar that stays in view) and
  built from its parts: `segChoice`/`markSeg` (the choice rows), `hoverInfo` (each section's line), `shapePickRow`/
  `biomePickRow` and `openPicker(kind, ctx)` (the map type and biome pickers, picking for `watchPickCtx`), `randomShape`,
  `terrainInfo`, `resourceInfo`, `MURMUR_INFO`, `VICTORY`, `MODS`. The setup (`watchSetup`, kept on this device in
  `terrafall.watch`; what an older one lacks comes as Observer mode always had it): `n` colonies (2, or the map type's
  `minPlayers` to `maxPlayers`; Random: as asked), `teams` (2 vs 2 with four, Capture only: `watchTeams`), `victory`
  (Capture, Domination, Uplinks; no Uplinks in the Hollow: `watchVictory`), `diff` (Normal by default; `humans: []`
  gives every colony, player 0 too, the level's head start and pace, and its building sites at a time (until Dec 10 2026
  player 0 was held to 2): `WATCH_DIFF_INFO`), `docs` (each colony's doctrine
  or Random: one no other colony has), `shape`/`shapeRnd`, `biome`/`biomeRnd` (Random by default; with the Murmur on, a
  random biome is never Argos, `watchBiome`), `size`, `rough`, `rich`, `seed` (a saved planet picked from Custom Game's
  saved planets, or null: a new planet each game; changing the map's settings drops it), `nuke` (on), `events` (off, as
  before), `murmur` (`w-murmur`: Off, Quiet or Active, Active by default; none on Argos or a map type without room for
  nests: `watchMurmur`) and `mods` (`WATCH_MODS`: every challenge modifier but No turrets, which only binds people; Rival
  head start gives every colony the head start). Left out: Mode (always Versus), Unlimited resources (a player's own
  colony), the device's Time of day, Weather and Graphics (set in the pause menu, they apply to a watched game too).
  The scout report has nightfall, dawn and a nest or the Deep's mound wrecked as news (whoever has the most warbots
  round it named as the wrecker), and with Domination or the Uplinks who takes or loses the lead (`watchEvents`).
  **Start observing** (`watchStart`) is a normal game in which the computer plays every colony: `newGame` with
  `humans: []` (each gets the rival's difficulty settings and doctrine; COBALT's doctrine is set straight after, since
  `newGame` gives player 0 the Steward) and the setup's options. `ME`
  stays 0, a colony the computer plays like the rest (as in the menu's backdrop game), for what this device shows and
  hears; `S.watch` has the game play on to the last colony standing (`eliminate`: a game with nobody in it otherwise
  ends when COBALT falls), and `playerName` says COBALT, not You. Nothing is saved: `saveGame` and `autoSave` never save
  a game whose player 0 the computer plays, and `clearSave` isn't called, so the player's own save stays as it was
  (Download save file is hidden). The HUD keeps the clock, the speed (`WATCH_SPEEDS`: 1×, 2×, 4×, 8×; `speedList`) and the
  pause menu (**Back to the menu**, Photo mode, Statistics); the minimap works; goods, the goal, the tools and the
  selection are hidden (`body.watching`). Taps and drags select and order nothing (`inputSwap`), and only the keys that
  move the map, pause, change speed, show the minimap, Statistics or How to play reach the game (F follows the
  action). `R.clean = 1` leaves out the marks render.js draws for this device's own colony. **The Scout report**
  (`watchReport`, once a second by the clock; its title folds it away to the colonies' line) lists each colony by doctrine ("the Warden", or "the blue Warden" when
  two share one) with its warbots, then up to two lines: news first for 15 s (a Command Base taken, a surrender, a
  nuclear launch: `watchEvents`), then the busiest colonies, read from the computer's own plans in `js/ai.js` without
  touching them (`rivalPlans`, which the scout reports of your own games read too, put in words by `watchDoing`: `P.stormOn` storming or forming up to storm a Command Base, `P.march` and `P.siegeAt` a
  march and its target, `P.homeCall` under attack at home, Missiles and bombers in flight, `P.raid` a band raiding a
  colony's road, named by its compass point from that colony's Command Base, `P.pushOn` a Warden's big push,
  `P.massFor` massing for a push; when quiet, an opening line for its doctrine or what it has built). The game's own
  messages are for a colony's player ("your Command Base"), so they're dropped. **The camera** (`watchCamera`) glides to
  the busiest fighting (`watchSpot`: warbots in a fight, buildings just hit, shells and missiles landing, in 10-tile
  cells; a spot keeps the camera while it's half as busy as the busiest), else the biggest band on the move, else each
  Command Base in turn; once the map is moved by hand it stays (**Follow the action**, or F, takes it back). The end
  (`watchOver`, from `showGameOver`) says who won (a team: both colonies) and how, and when each colony fell, with
  **Observe another** (the same setup, on a new planet unless a saved one was picked) and **Main menu**; `toMenu` ends Observer mode (`watchEnd`).
  Taps open the panel of the building or robot there (`watchTap`, `WATCH_INPUT.onTap`; tapping the same spot again steps
  to the next, as in a game), to look at only: while watching, style.css hides every button, field and switch in a
  panel (`body.watching #sheet-body`), no key presses one (`sheetKeyButton` finds none showing), and the owner line names
  the colony and its doctrine (`ownerLabel`); a tap turns Follow off, so what was tapped stays in view.
  On a phone (under 700 px wide) the Challenge section folds away under **More options** (`w-more`, `syncWatchMore`: it
  says how many challenges are on); planetary events default to off there (the owner's call).
- **Scout reports** (`js/scout.js`): in your own games (not Colony, not Observer), `scoutTick` (from `uiTick`, once a
  second by the clock) reads each enemy computer rival's plans with `rivalPlans` (the Observer's reading, above) and
  `scoutNews` turns them into news, each with a key: a storm of your (or your ally's) Command Base forming up (and
  `stormgo` as it goes in), a march on one of your forts (`P.siegeAt`'s building), a band raiding your road (named by
  its compass point from your Command Base), massing for a push on one of your forts, a Warden's big push, and a
  rival pulling back to hold its base while 3 of your warbots are within 12 tiles of it; of the other rivals of a
  free-for-all only their storms and marches. A piece of news is told once while it lasts (`SCOUT.news`: it's over
  once it hasn't been seen for `SCOUT_OVER` s), once it has lasted `SCOUT_DELAY` (6 game seconds; a storm going in, 2),
  at least `SCOUT_GAP` (15 s) after the last report, the most important first; massing and pulling back are told again
  after `SCOUT_AGAIN` (300 s) if they go on, and massing is one piece of news however its aim moves between colonies
  (`quiet` while it isn't you). Fair: bands are counted as the map shows them (warbots out in the open, `watchBand`),
  an army's size is "about" (`scoutAbout`, from the warbot count Statistics shows), and the number a rival waits for
  (`P.massFor.need`) is never told. It's a `toast` (Go to the place, kept in the message list) starting "Scouts:".
  **Scout reports** (a switch in the pause menu's Settings), kept on the device (`terrafall.scouts`). Display only.
- **Mouse cursor** (`js/cursor.js`): with a mouse (`any-pointer: fine`), the game draws its own cursors at start-up,
  sharp at 1× and 2× (`drawCursorImage`; `image-set` where the browser takes it): the owner's pick, "Midnight", in the app
  icon's colours (navy, coral, cream; flat, no glow): a navy arrow with a cream rim and three thin coral stripes across
  its tail; the arrow coral (shaded like the planet, its stripes navy) over what takes a click; a cream frame for
  placing and painting; a coral reticle for attacking and aiming, a cream one for landings and air drops; four cream
  arrows while a drag moves the map. `buildCursorSheet` reads every
  cursor rule in the page's stylesheets and asks it again under `html.tf-cur` with ours in its place (pointer → lit,
  crosshair → frame, default → arrow; the rest, such as not-allowed, stay the system's), so new styles need nothing
  here; text fields keep the I-beam. The map's cursor follows what's under the mouse (`cursorTick`, from `render`, a
  look every 0.1 s): lit over any building or one of your robots, the coral reticle over a rival's with warbots picked
  (`canvas#game[data-cur]`). **Custom cursor** (a switch in the pause menu's Settings, shown only with a mouse), kept
  on the device (`botfall.cursor`). Display only.
- **Blueprints** (`js/blueprint.js`): off unless switched on (`bpOn`, `terrafall.blueprints.on`, the `#p-blueprints` Settings switch; off hides the `#build-bp` card and the box chip). Kept on the device (`terrafall.blueprints`, up to `BP_MAX` = 8, newest first,
  each `{ name, b: [[type, dx, dy]...], r: [[dx, dy]...] }` round its middle; `bpList` drops anything damaged). Saving:
  **Build → Blueprints** (`openBlueprints`, the `#build-bp` card shown on every tab) → **New blueprint** enters mode
  `bppick` (`UI.bpPick`: tap your buildings to pick or drop them, a mouse drag boxes several, `onSelectBox`), or with a
  mouse a selection box that catches no warbots but buildings of yours offers the `#bp-offer` chip for 8 s
  (`bpBoxOffer`); `bpFrom` keeps the buildings the Build menu places (and Walls and Gates, up to `BP_PIECES` = 30) and
  your roads, laid or planned, within a tile of them. Named after its commonest building ("Smelter block"); the name
  is edited in the list, and ✕ twice deletes. Placing: mode `bpplace` (`UI.bpPlace`: the ghost starts mid-screen,
  follows the mouse, `bpHover`, or goes where a finger taps; R or **Rotate** turns it, `bpTurn`). `bpEval` checks each
  piece with `canPlace` (and `canRoad` for roads) twice a second or when it moves: red can't go, red and dashed past
  `MAX_SITES` (Walls and Gates don't count), drawn by `drawBlueprint` (called from render.js). **Place here** (or a
  click, or a second tap on the spot: `bpPlaceNow`) sends a `place` order for every building that fits and one
  `paths` order with the new road tiles, then a message says how many went down, how many the site limit held back and
  why the rest couldn't go. No new order.
- **A failed frame never stops the game:** `frame` books the next frame before running this one and catches its errors
  (reported once each to the console), and each stage of a frame (simulation, camera, drawing, interface, sound) runs
  on its own (`stage` in `js/main.js`): one that keeps failing during a game says so once and pauses saving
  (`UI.saveHold`), so the last good save is still there to reload. A Missile Silo's placement preview used to throw (`siloReady` on a stand-in
  with no stock), which stopped the drawing loop: the game froze when you went to place one. An art image that fails
  to download is tried once more a moment later (`loadImg`), and one that still fails draws nothing or the shape drawn
  in code: a missing canyon lip, Viaduct tower, Freight Train wagon or crossing barrier no longer makes the map throw
  (a Rift or Sky islands map could not start).
- **The menu's backdrop:** the planet turning (see **Wind, water, sky and the planet view**); under it an AI-vs-AI demo game plays on, drawn whenever the planet isn't showing. It opens 150 s into its game, fast-forwarded
  a slice each frame (`DEMO_WARM`, at most `WARM_MS` of a frame, in daylight: `TOD.dayHold`), so the page never waits
  for it at launch or on Save and quit (it ran all 4,500 steps at once: seconds on a phone).
- **Gates on track:** a Gate can stand across railway track (`canPlace`; a wall line crossing track puts one there,
  `wallKind`), and track can be laid through your own Gate (`railBlocked`). Your trains run straight through it (rail
  routes ignore it; it's `passTile` for its owner); enemy robots can't walk through.
- **Wall to Gate:** a built Wall's panel has **Convert to Gate** (`wallToGate`): it becomes a Gate where it stands, for
  the difference in cost (1 Cement and 2 Alloy, `gateUpgradeCost`, paid from storage), keeping its share of armor.
  Short of the goods (or with older plans still waiting for them), the order waits instead (`orderGate`): the Wall joins
  the plans queue (`S.planQ` kind `'g'`, hashed) and `settlePlans` converts it once storage has the goods, oldest plans
  first, paying once. Its panel says **Waiting for goods** with **Cancel Gate** (nothing paid), the map marks it (a
  dashed amber frame and a gate badge, `drawGateWait`), and the Paths panel counts it among the plans waiting. A Wall
  destroyed, captured or dismantled while waiting drops out of the queue. One message when it converts.
- **Through traffic:** an Outpost or Gate a road runs through counts as the best road leading into it, never worn
  (`throughPave`), for speed and route planning, so it never slows the traffic going through: asphalt on either side
  makes it asphalt (Freight Trucks and Road Trains keep their speed).
- **Crates and loot:** goods inside any building that's wrecked, blown up, lost or demolished spill out as a crate
  pile on its tile (`dropLoot`, called by `destroyBuilding`; up to `LOOT_MAX`), and a robot destroyed with a load
  drops it (`dropCarried`). On a player's own land its Haulers (a Freight Truck for a big pile; workers with no
  Haulers) collect piles and take them to storage (`dispatch` step 4d, `doCrate`) while no enemy robot or gun is
  within `CRATE_SAFE` tiles (`foesNear`). A pile no robot of theirs that can leave the roads finds a way to (walled in by
  buildings or Earthworks sites, on a ledge) is left by all of that player's robots for `CRATE_RETRY` (10) s (`l.noReach`,
  per player; every idle robot used to search the whole map for it every tick, and a few Graders' dug Stone ringed by
  their own sites took a game from 4 ms a step to 70). Idle or victorious warbots nearby carry one crate each to their side's
  nearest garrison and go back for more (`doLoot`; none where their side has no garrison on that ground, `lootNear`:
  stranded across the water they picked a crate up and put it back every tick); a rival's stays home instead while its colony, with a decisive lead,
  gathers an army it already has for a march or a storm (`lootHeld`: `P.massFor` with `lead` and as many armed warbots
  as it takes, or `P.stormOn`), since only garrisoned warbots can be sent (`aiSpare`), and on the Hollow, whose cleared
  nests' hoards never rot, half its army shuttled crates while it "massed"; one without the lead or short of the
  warbots keeps looting (the crates may be the Alloy it lives on), but while it masses for a march with the warbots
  it needs no more than a quarter of its armed army goes on carrying (`LOOT_MASS_SHARE`: in an even Hollow war 11 of a
  Steward's 26 shuttled crates for half an hour while it massed for 15 it never had at home, and a 27-minute game ran
  to 71). A player's warbots holding a flag (not the rival's) carry home piles within `FLAG_LOOT` (8)
  tiles of it once no enemy robot (the Murmur too) or gun is as near, up to half the squad at a time, and go back to the
  flag after (`flagLoot`, `flagPile`, `u.resume`); they used to stand beside a nest's hoard and leave it to rot. Crates
  left at an Outpost (`b.loot`) are hauled on to storage, and its panel lists them as Salvage (with a warning if no road
  joins it to storage).
  Piles on claimed land stay; on no-one's land they rot after `LOOT_TIME`. Claims on a pile are recounted from the
  bots' tasks every second (`updateLoot`), so a run called off never leaves a pile looking taken.
- **Walls and Gates (Versus):** in Paths, **Walls** (**X**) sketches a wall line: a Wall on each tile (5 Cement, 40
  armor) and a Gate where it crosses a road (6 Cement + 2 Alloy, 32 armor; tap a planned Wall to make it a Gate).
  They're `prepaid` (paid from storage on Build, no Hauler or road, outside the site limit). A Worker builds a Wall
  from beside it on the home side (`wallStands`: the free neighbour nearest the Command Base by walking, or a Wall
  site there, the inner row of a double wall, which then waits for the outer row), so nobody is left on top of it,
  walled out; a site with neither is built from its own tile. (Not the rival's: its lines always keep a Gate,
  `aiWallGate`, `aiTurtleWalls`, so its builders build on the tile as before.) Walls block every bot;
  Gates let their owner's bots and road through (`passTile(t, who)`). Armed enemy warbots plan through a Wall or
  Gate as if it were `BREACH_COST + armor` tiles long, so they go round a short way or stop and shoot through
  (`breachHit`); a bot whose route gets walled off re-plans (`blockedStep`). An order whose squad can't shoot
  through the walls on its routes says so to the player who gave it (`squadBreach`, `breachCheck`: the armor to shoot
  away against what the squad carries, `breachShots`, counting one reload near the wall for an attack, see
  `startReload`; a Bulwark never runs dry); the rival can ask before it orders (`attackBreach(owner, target, count, all)`
  gives `{ need, shots, sent }`), and `sendToRally` returns it as `breach`. On Chokepoint maps the AI walls the mouth
  of each channel on its side on every difficulty but Easy (a Warden on Easy too: `aiWalls`). Its Gate goes on a mouth
  tile its bots can walk to from the Command Base without going through another mouth, and get on from to the middle
  of the map with Walls on the rest (`aiWallGate`, walking the ground with `aiFlood`): an existing Gate, its road
  through, or the middle tile and outwards. The middle tile (or the road) could be a spur beside the one tile that
  leads on, and the Wall there shut the colony's own warbots in. A mouth no Gate keeps open is left unwalled, and a
  Wall of its own that shuts one (an older save) comes down; mouths with every piece up are looked at again every 30 s
  (`P.gateChk`). On The Spine it walls its two flank crossings instead (`aiSpineWalls`: see The Spine).
- **Garrisons and posts** (yours, `usesPosts`; the AI spreads its own to the front as before): every warbot belongs
  somewhere. `u.post` is the Outpost or Bunker it was stationed at; with none it belongs to the Command Base. All your
  warbots stay at the Command Base until you station some: tap an Outpost and **Station here** (how many; from the
  Command Base first, `stationSources`), select warbots and order them in (`orderStation`), or set the Outpost's
  **Keep** (`keepAt`; 0 unless set, per garrison `b.keepW` Auto/0/1/2/4 or for every Outpost in the Army banner
  `P.keepW`): `stockPost` keeps that many posted there, sent from the Command Base and replaced when lost. Wherever a
  warbot goes (a sortie, a rally flag, an attack, repairs, a loot run), it comes back to its post (`goGarrison`).
  Attacks, rally flags and beach landings draw first on the Command Base (which keeps its own Keep, 1), then on warbots
  stationed at Outposts, nearest first (`spareArmed`/`takeArmed` with `posted`): they go, and come back to their post
  when recalled; their Outpost isn't restocked while they're out (`postedAt` counts them). They sortie to defend their
  own Outpost too. Only stocking another garrison (Station here, Keep) leaves stationed warbots where they are
  (`freeToGo`). A Wall standing alone is drawn as a full section with a pillar at each end, across whatever it plugs
  (`drawBarrierArt`). **Send them back to the Command Base** (`unstation`) releases an
  Outpost's warbots and sets its Keep to 0. A Bunker always keeps its two (stocked the same way). **Your robots** (the
  population chip) lists where your warbots are (`warbotGroups`: at the Command Base, in Outposts, heading home,
  attacking, on a rally flag, guarding, being repaired, carrying loot, or standing with nowhere to go), and **Show**
  takes you to each in turn. Garrison priority (High/Low) still orders the AI's and any warbot with nowhere else to go. A garrison's panel shows how
  many are inside and what kinds (`garrisonMix`: "3 Warbots, 1 Bulwark, 1 Torch").
- **Select garrison** (`#sh-selgar`, key **S** on the panel; `selectGarrison` in ui.js): on the panel of every garrison
  of yours (Outpost, Keep, Barracks, Bunker, Drop Outpost, deployed Crawler, and the Command Base), it selects the army
  units stationed there (`garrisonUnits(owner, b)` in sim.js): those inside it and those posted there (`u.post`) that
  are out or on the way; for the Command Base, those posted nowhere. **Shift**+click selects only those
  inside (`garrisonUnits(owner, b, true)`). The button shows the count ("Select garrison (23: 15 inside)") and is
  disabled at 0. The panel closes for the selection bar, as after a box. Selecting is interface only (`garrisonUnits`
  only reads, unlike `postOf`); the orders that follow are the usual lockstep ones, and each takes those inside out
  first (`readyForOrder` → `exitBuilding`). A `command` order that brings army units out of a garrison counts them in
  `stats.garSent` (the Supply Lines mission's *Select a garrison and send it out*). A double-click on a building is
  left alone: a second click on the same spot already steps to the next thing there. Tested by
  `tools/select-garrison-test.js`.
- **Guards** (`garrisonDefense`): enemy warbots near a garrison bring out one more guard than there are of them, and
  the guards fight foes within `SORTIE_REACH` (6.5) of it. A guard lets a foe go (and leaves it alone 12 s) once it's
  more than `SORTIE_LEASH` (9) tiles from the fort and out of the guard's reach, so a passer-by can't lead the guards
  off into its own side's guns. A fort with no enemy at its own walls also answers for the buildings round it: where
  enemy warbots (or creatures) are hitting one of its owner's buildings within `AREA_DEFENCE` (14) tiles
  (`P.raided`, set in `hitBuilding`), it sends one guard more than there are raiders, never its last armed warbot
  (`task.ax`/`ay`: the guards' leash is measured from there, the spot follows the raid, and they go home after
  `AREA_QUIET` (6) quiet seconds). A squad on a rally flag outside rival land guards the ground round it the same
  way (foes within 6.5 tiles of the flag, leash 9).
- **Rival doctrines** (the lore's command doctrines, LORE.md; `PERSONALITIES` in `js/defs.js`, each player's `style`,
  applied by `aiStyle`/`aiLevel` in `js/ai.js`; the keys stay the old style words): each scales the difficulty's grace
  period, attack threshold, army growth and raid rate (the attack threshold stays between 3 and `AI_THRESHOLD_MAX`, 9:
  an Easy Warden's came to 11, more than its army ever grew to). The **Steward** (`balanced`) is the plain AI with a little more of everything (Nov 26 2026: `econ` 1.1, `army` 1.15, `armyFrom` 0.8; as the plain AI it won 4 of 16 doctrine games, its economy lasting but its army never catching up; see docs/economy-balance-audit.md). The **Warden** (`turtle`):
  rare raids, a square ring of Walls and Gates six tiles round its Command Base (`aiTurtleWalls`: once it has
  `AI_TURTLE_KEEP` (3) Outposts, the side facing its rival first, at most `AI_TURTLE_WALLS` (12) pieces standing,
  Chokepoint mouths included; with the Murmur Active not before `AI_TURTLE_ACTIVE`, 20 minutes, and its `army` 1.15
  there, `AI_ACTIVE_STYLE` over its doctrine in `aiStyle`: the parity pass of Nov 2026, when it won 3 of 16 on Active
  against 7 on Quiet, their Sappers breaking the ring its Cement went into; with it, 7 of 16), up to three Keeps from seven minutes (its first waits for 3 turrets and 3 Outposts),
  four Pulse Turrets (one every six minutes) and three front guns, no bombers, and its big push (`aiPush`, `push`): before
  16 minutes (`AI_PUSH_AT`) with twice its attack threshold and a fifth as many again as its rival's army and two more
  (`AI_PUSH_EARLY`); from then on with its threshold and two more than its rival's (after a push, as many as that push
  took less two). For four minutes (`P.pushOn`) its home guard is two, its Keeps hold two and its Outposts none, and the
  march takes all it can gather, its threshold at least; never while its base is threatened. Between pushes it marches
  as the plain rule says. (Balance pass of Nov 2026, the owner's wish for a medium-strong Warden: it won 3 of 16 AI
  games while it marched only on a push, kept a third of its army at home until then and put up six turrets, each
  ahead of its economy, with its first at two and a half minutes; 7 of 16 as it is. Walls and Keeps kept, the home
  third alone cost it about four wins.) Every doctrine fortifies (`AI_FORT`, `aiFort`):
  up to `turrets` Pulse Turrets, one more every `every` seconds (round the Command Base on the side facing the rival,
  spread apart), a Minigun Nest or Bunker by its fort nearest the rival every six minutes from about ten minutes in (up to
  `front`, through `P.defWant`), and with chance `walls` (decided once a game from the seed) an arc of Wall seven tiles
  out on the side facing the rival, two pieces every 30 s from nine minutes, up to 16 (`aiFortWalls`); Easy halves it all.
  Opening fixes: a Harvester down to its last couple of stalks it can cut (ripe, on its own side, out of enemy guns:
  `aiGathers`) doesn't count as cutting, and with none cutting and none
  on the way a new one goes up past the usual limit on sites (Alloy-starved sites could otherwise hold every slot while
  the Smelters wait for Fiber); a new gatherer's spot is scored by what it could really work there (`aiUsableRes`: not a
  rival's groves across the border, nor ground under enemy guns, and a grove still growing at half), where it used to
  go up beside the other colony's grove and cut next to nothing; and until its first Bot Foundry has its Alloy, the Ammo Plant and (with Chips enough for
  the Foundry) the Chip Fab rest, so they don't eat the Alloy the Foundry needs (`forFoundry`). With no stalks left to
  cut and Fiber under 6, groves come first (`groveFirst`): a Bio Farm gives its Agribot to a Grove Planter (placed by a
  Harvester, or else near home) until a Harvester has stalks again, since without Fiber there's no Alloy for another
  Agribot. Bio Farms go by the patch (`aiFarmClaims`, `aiFarmSoil`): each of its farms claims the nearest
  `AI_FARM_TILES` (5) fertile tiles it can farm, a new farm counts only the tiles none claims, a site with fewer than
  `AI_FARM_MIN` (3) isn't used, and the best unworked patch wins (so one farm a patch, two on a big one; before, farms
  crowded onto small patches, several sharing three or four tiles). Fuel first too: with Fuel under 6 for half a minute (`P.fuelLow`) a Bio Farm goes first (never while one
  waits for its Agribot; at most two plus one for every 15 robots), an Oil Pump once the Bot Foundry is up (oil costs
  Alloy), and a Refinery for a pump that has none; without it the Fuel Stations went dry around minute 10 and the
  workers crawled, which in turn starved the Fiber, Ore and Alloy. Low for `AI_FUEL_DRY` (60 s) with no Bio Farm that
  has soil and no Refinery with a working pump (`aiFuelSource`), it is dry (`P.fuelDry`): its Trade Terminal's route
  brings Fuel (after a Crystal one, before Chips), and dry for `AI_FUEL_TRADE` (3 minutes) its Terminal goes first,
  past the usual limit on sites. Down to fewer than `AI_FEW` (8) workers after the first
  minute (a raid got the rest), it triages until it has as many as its staffed buildings want and two more
  (`AI_ENOUGH` 10 at least, `AI_PLENTY` 16 at most): its open sites are called off and only a missing link of the
  chain that makes bots (`AI_CHAIN`) is started, every staffed building rests but the links the next robot waits for
  (the Foundry while it has a part of each kind, or always with more than three workers; the Chip Fab while Chips are
  short; the Smelter while Alloy is short; a Mine while Alloy and Ore both are; and a gatherer short of its good), so
  the few workers go down the chain to the link that can work, and the Foundry makes workers alone, with Haulers first
  once it has three workers (`aiTriageHaulers`): with none; with fewer than one for every four buildings that make
  goods and work (2 to 4, `AI_TRIAGE_HAUL`); or, up to the Haulers it wants outside triage, while two or more stand
  full of what they make with no Hauler free (`P.triage`). It used to make one only with none left, and a Warlord with
  one Hauler kept full Mines waiting for minutes. With no Hauler left, one worker stays free to carry, and a link
  that holds a round of its inputs, with room for what it makes (`hasRound`), takes even that one until the round
  is used (`dispatch`). Without it a colony left with one to three workers carried, or ran a Smelter piling up Alloy
  with no Chips, and never made another. At the bot limit (90 in Versus) it
  keeps room for the army it wants (`aiWantArmy`, but no more than `AI_ARMY_ROOM`, two fifths of the limit): workers
  stop where they would eat into that room, the Foundry makes warbots, and Haulers, trucks and other helpers aren't
  ordered (but a first Tanker); warbots past what it wants leave `AI_WORKER_ROOM` (6) places for workers. Without it a
  colony that had taken a lot of buildings made workers to staff them all until the limit was full, and never fielded
  an army again (a 2 v 2 game ran past an hour). With less room than that army wants (and outside Colony), it scraps
  its extras (`AI_SCRAP`, `aiScrap`): Freight Trucks, Tankers, Road Trains and Agribots past the ones it uses (trucks
  for its far Depots, Tankers for its Fuel runs and one more, a Road Train for a Terminal or a far Depot, Agribots for
  its farms and Grove Planters, sites too, and one more) that have stood idle two minutes (or any with nothing to do
  while it has three or more past those), then Workers past the ones its buildings call for and 4 more, then Haulers
  past the ones it wants and 2 more (4 at least), go to its Foundry to be recycled, at most 4 on their way at once and
  never one at work, carrying goods, fighting, or in transit on another vehicle. Spare Workers must be idle
  for two minutes, or one minute during a parts shortage. Its Foundry fills the freed places with warbots. It scraps the same
  spares when it's starved (no Alloy or no Chips for a minute and a half, `P.dry`, with under one a minute being made;
  short of Chips, only vehicles, which give Chips back), on every level, Easy too (the owner's call), and on
  Medium and up one vehicle, Agribot or Hauler idle five
  minutes at a time while its Foundry waits for the parts it would give back. A kind it has scrapped isn't ordered
  again for five minutes (`P.scrapT`). **Crystal** (every robot takes a Chip, every Chip a Crystal) runs short
  by how long what's left would last, in stock and in the ground on its land, at the rate its Chip Fabs burn it
  (`goodRates`; under `AI_CRYSTAL_MINS`, 10 minutes, counting at least `AI_CRYSTAL_BURN`, 4 a minute, once it has a
  Foundry), not only by the clusters left (`P.short`, by tiles, came only once the last three were all there was,
  too late to do anything). Short, with Crystal no-one holds within `AI_CRYSTAL_REACH` (20) tiles of a fort of its own
  on the same ground, its Outposts head for it (the nearest pulls the next one its way); forts holding Crystal are worth more to attack
  (`crystalHeld`); its Trade Terminal (from `AI_TRADE_AT`, 8 minutes, as every rival's) goes past the usual limit on
  sites, and it orders the Road Train for it straight away (it takes four Chips: once the Crystal had gone there were none left
  to make it). Running low (`P.crLow`: short, or under 10 in stock with the Taps bringing in less than the Fabs use),
  it puts up Crystal Taps first wherever clusters are left on its land, up to `AI_CRYSTAL_TAPS` (4), even with every
  worker busy, and they get a worker first (with no Tap at all, on a lone cluster too, any map: a Turtle's last
  clusters were single ones on Standard seed 11, and its Chips ran dry for the last half hour); its Smelters rest while it holds `AI_ALLOY_PILE` (40) Alloy, until it's
  down to half (`b.alloyRest`: the Alloy in hand buys Crystal at the Terminal, a made good for a raw one at three-quarters
  of its worth, and their workers go to the Taps); and at the Terminal (`aiTrade`) a route that brings Crystal, or else
  Chips, comes first, it never sends Crystal, and a route under way that brings neither is changed for one
  (`tradeShortest`: Crystal, then Chips, count as what it's shortest of while it runs low, whatever lies in the ground on
  its land, which can be land out by the enemy's guns it can't work). Otherwise its route brings what it's shortest of
  (`TRADE_SHORT`) for a good it has `TRADE_KEEP` and a run to spare of (never Chips), the better the rate the better; two
  Terminals run different routes; Escort is on in a war. A route with no run for `AI_TRADE_STALL` (5 minutes) is changed
  for another, and every `AI_TRADE_REVIEW` (5 minutes) for one clearly better. Before, in long 2 v 2 games the colony
  left on the losing side took Alloy for Stone while its Foundry stood idle for want of Chips, Alloy piling up, and the
  game ran to an hour. **A chain too thin** (`AI_THIN`, Nov 26 2026 economy audit): from 8 minutes, with its Bot
  Foundry up, a Mine goes first (as a starved one does: past the usual limit on sites) while a Smelter waits for Ore with
  under 4 in stock and fewer Mines working 3 deposits than 2 a Smelter (4 at most) and Ore on its land; a Smelter while
  16 Ore lies in stock with every Smelter busy (3 at most); a Tap while its Crystal runs low with fewer Taps at work than
  its Chip Fabs and one (`AI_CRYSTAL_TAPS` at most) and clusters on its land; a Chip Fab while 16 Crystal lies in stock
  with every Fab busy (3 at most). With no Harvester cutting, its Harvester
  site gets high priority, and after `AI_FIBER_DRY` (90 s) with too little Fiber for a new one, an idle Harvester is
  taken down for its Fiber (`P.fiberDryT`). Before, Long haul rivals ran one Mine and one Smelter for most of a 40-minute
  game, 3 to 5 Ore a minute with hundreds in their own land, and the Chips ran out for want of Alloy. **Ore running dry** (`P.oreLow`, `AI_ORE_FIELD`, `AI_ORE_REACH`): from `AI_ORE_AT` (15 minutes), with a Bot Foundry up, under 4
  Ore in stock and no Mine of its own working 3 deposits or more (one on the last node or two of a field counts as dry),
  a Mine on fresh Ore is starved for (`starved`: first in the plan, past the usual limit on sites, with no spare worker,
  high priority, on a lone deposit too); with no spot for one on its land (`P.noSpot.mine`), Ore counts as short
  (`P.short`) and its Outposts head for the Ore no-one holds, out of the guns' reach, within `AI_ORE_REACH` (30) tiles
  of the spot (a chain of them); its Trade Terminal buys Ore, or else Alloy, first. A megastructure's site doesn't
  count against its usual limit on sites (`megaSites`, `aiSiteCount`; it still does when placing the next
  megastructure): Arrival City and the Deep Core, saved up for as long as they take, held both of a rival's usual two
  sites from 20 minutes on and nothing else was built again, no Mine on the Ore lying in its own land, so Standard
  Large for four on Flat, Scarce ground (seed 2) ended with two colonies at 0 Ore and the game ran past an hour (now about
  24 minutes). A link of the chain that makes robots lost once the opening is done (its Smelter, Chip Fab or Bot
  Foundry wrecked, none going up) is put back the same way, first and past the limit. Its Missile Factory and Silos come
  only through `aiMissilePlan` (not the plain build plan, where a Hard rival put a factory up four minutes in), one
  site at a time, and the factory rests while no built Silo has room for another Missile. It walks its best spots for a
  gatherer (`walkRes`: only nodes within three times the reach on foot count), so it never puts a Harvester at the foot
  of a cliff below groves fifty tiles away by the ramp. Its forts (`rearGarrison`): one counts as behind the
  lines, free to send its last warbot on a march, when no rival building is within 18 tiles, or when every one that
  near has another fort of ours, with someone in it, at least 4 tiles nearer to it. Its Viaducts (Sky islands): not
  into the enemy's guns, nor for four minutes where one was just knocked down (`P.viaLost`). Under an enemy gun
  (`aiClearGuns`): a factory, gatherer or Fuel Station a gun has covered for over a minute doesn't count in its build
  plan (`aiShut`), so another goes up out of reach. It sends a squad that can win (`aiGunNeed`), and a new one only when
  it can win with half of those still at the gun counted, never a few at a time into one being shot down (before, two
  went to join one left of a squad the gun had cut down). When the gun has stood for two and a half minutes with no new
  warbot for two (the gun may be over the Chip Fab the Foundry needs), every warbot goes, the Command Base's last one
  too (`attackAvailable(p, t, 'every')`), if that gives it a real chance (enough but for the margin of one), or its Bot
  Foundry is shut down anyway (none at work: it's that or nothing).
  **Attacks into defences** (`aiGuards`, `aiFire`, `guardsNear`, `aiSpare`, `aiSquad`): before any attack the rival
  counts, in warbots, the defences that would fire on the squad at its target (their reach plus two tiles): a Pulse Turret
  or Mortar Pit 3 (a Mortar's shells burst among a squad bunched on its way in), a Minigun Nest or Disruptor Tower 2, a
  Bunker 2 for each armed warbot in it, a Keep 3 and 1.3 for each manned gun slot and 1 for each warbot past them (they
  come out), a quarter more for a defence in a Keep's aura, the armed warbots of any other garrison close enough to
  sortie, and its owner's armed warbots in the field within 7 (not a Flak Gun, nor a gun that is cut off or switched
  off; a gun out of ammo still counts). A Bulwark at the head of the squad takes `AI_SHIELD_TAKES` (2.25, about a Pulse
  Turret; never more than three quarters of a gun) off the strongest gun firing straight at it (not a Mortar's shells or
  a Disruptor's pulse); the rival's Bulwarks, then Torches, leave a garrison first (`lead` on `sendAttack` and
  `sendToRally`, see `takeArmed`). A construction site or a fort shot down to a quarter of its armor takes the usual
  band (2, or the threshold) or one more than its guards; anything else its garrison ×1.3 + 2 + its guards; a gun its
  own fire too (`aiGunNeed`); never fewer than the threshold for a finished building; and with guards worth
  `AI_HEAVY` (5) or more and no Bulwark in the squad, a third more (`aiBare`: fire from several sides adds up faster than
  the count says). So clearing a lone Minigun Nest over its buildings takes 3 warbots, or a Bulwark and 1; a building
  beside a nest and a Pulse Turret takes 10 (5 with a Bulwark). With the squad for
  it, an attack on a building a gun covers goes at the gun first (`aiFirstGun`): warbots on an attack shoot back only at
  robots, so sent at the building they stood hitting it while the gun shot them down; and the squad on a flag it plants
  (a march, a flag beside a gun it is clearing, an Uplink jam) goes for the gun covering the flag first (`r.first`, see
  `holdRally`), then on as usual. Without, it attacks what it can take
  (an unguarded target scores a little higher), or waits and gathers: the best target the guns held back is marked
  (`P.soften`) for its Missiles (+6) and its bomber, and the Foundry orders a Bulwark if it
  has none (`P.shieldWant`, whatever the size of its army). Marches (more for the guns at the flag), Uplink jams (five and the guns) and beach landings (not onto a
  beach covered by more than the boatload less two) count them the same way. Measured in the sim on open ground: two
  warbots beat a lone nest with the lead at 5 of 12 health, a Bulwark and a warbot kill it in about 14 s untouched;
  two warbots die to a Pulse Turret, three sent at the building beside one all die, three at the turret lose one.
  **The army's mix** (`aiAnswers`, `AI_ANSWERS`): once its army is up, beside the Bulwarks and Torches, each doctrine
  wants one of each answer for every so many warbots (Steward: a Skirmisher per 6, an Arc Caster and a Railgunner per 8;
  Warden: Railgunners per 6, up to 2; Salvager: Skirmishers per 2, up to 7; Herald: few, it masses warbots; Architect: a
  Skirmisher per 6, Arc Casters and Railgunners per 5). Against a rival with 2 Bulwarks or more, or 18 robots in its
  army, it adds Arc Casters (up to 3) and Railgunners (one a Bulwark, up to 2); against Railgunners and Arc Casters,
  Skirmishers; against 4 Skirmishers or more, no more Skirmishers of its own and one Bulwark at most. The answers are
  half its army at most; an Arc Caster only with 3 Crystal in hand, a Railgunner with 4 Ammo.
  **Against a blob** (`aiBlob`, `AI_BLOB`: a rival with 2 Bulwarks or more and 12 robots in its army): Mortar Pits (their
  shells come down over shields) by its fort nearest that rival's Command Base, aimed out along the way the blob would
  come, one every 3 minutes, up to 4 from this and 4 in all (2 and 3 before the November 2026 balance pass) (`P.blobMortAt`, `P.blobMortN`, through `P.defWant` with
  `blob`: its site goes past the usual limit on sites and up as soon as the Cement is there, and waits up to
  `AI_BLOB.wait` (6 min) for its Alloy: `blobFirst`).
  With `aiGuardHome` (Commander and Warlord; Dec 14 2026, the owner's three-way games) the foe is `aiBlobFoe`: its
  rival as before, or any foe with a blob or a big army (`AI_BLOB.big`, 18, no Bulwarks needed) and `AI_BLOB.near` (6)
  of it within `AI_BLOB.reach` (30) tiles of its Command Base, the Mortar Pit aimed toward that army.
  **Guard at home** (`aiGuardHome`; the Warlord bench keeps it off for its turtler): `aiHomeFirst` calls the march or
  storm home (not one whose target base is on its capture clock, ours and over half run) when one foe has
  `AI_HOMEFIRST.n` (8) armed army robots or more within `AI_HOMEFIRST.r` (24) tiles of its Command Base and more than it
  has at home (within 12 tiles and inside), holds off new marches `AI_HOMEFIRST.hold` (45) s (`P.homeFirst`), and sends
  warbots from every garrison, the rear's too, to a flag beside its base (`P.homeRally`, `sendToRally`): that foe's
  count and `AI_HOMEFIRST.more` (2), less those home and on their way; called back once nothing has called it for the
  `hold`; and `AI_RING` rings its base (within 7 tiles) with a Mortar Pit from 8 minutes, a Bunker from 11, a
  second Mortar Pit from 15 and, with three or more colonies, a second Bunker from 19 (through `P.defWant` at its Command
  Base, one a minute at most, `P.ringAt`, and only while no other `P.defWant` is open: the front's and a hit fort's
  come first, so in the three-way bench few rings were up by the time a base was stormed).
  **Holding a capture clock** (every level; `aiHoldClock`, `aiOnClock`): with a foe's Command Base or Keep beaten to 0
  and its clock the rival's, its march or storm there isn't called back for running long or thin (`aiStorm` keeps a
  storm with any armed robot left while its clock runs), and while fewer than `AI_HOLD.n` (4) of its armed robots
  stand in the ring, its free armed robots within `AI_HOLD.r` (18) tiles, nearest first, are sent at it.
  **Marches, storms and the home guard** (Medium and up; `aiMarch`, `aiStorm`, `aiStage`, `aiBattles`): nothing goes
  for five minutes within 8 tiles of where an attack or march lost more than half its warbots, unless half as many
  again go (`P.fights`, `P.beaten`); an attack whose squad couldn't shoot through the walls on its way (`attackBreach`)
  isn't sent, nor tried there again for a minute (every level). With nothing in reach, a big army (twice the attack
  threshold) marches on the enemy fort that takes the fewest to beat (`aiTakeNeed`: what an attack on it counts, and
  never less than the plain march, twice the threshold and the guns at the flag; plus 0.15 a tile from home), with that
  many and two more (14 to 22), Bulwarks at its head and at the gun covering the flag first (`r.first`); with fewer it
  masses: the army target rises (`P.massFor`, `aiWantArmy`), its Outposts with no enemy near keep no warbot back
  (`keepW` 0), the spot is softened (`P.soften`) and a Bulwark ordered (`P.shieldWant`), until it marches. With a
  decisive lead (half as many again as the enemy's army, and four more) the next march is a storm of the enemy Command
  Base (`P.stormOn`): up to 30 warbots (or what the base takes and two more, when that is more and it can gather them;
  it used to stop at 30 whatever the base took, and a base behind enough guns was never stormed) form up under a flag about 9 tiles out, on the side it comes from, where the
  fewest enemy guns reach with three tiles to spare (`aiStage`, on `DANGER.guns`); once three in five stand there the
  flag moves beside the base and they go in at the gun covering it first (`r.first`, the next one as each falls), then
  the base. It masses for it up to four minutes (`P.stormT`) and calls it off when under two in five are left armed.
  (The Storm Front's own look at the weather has its own clock, `P.wxT`: sharing `P.stormT`, every look put the four
  minutes back to the start, and the army kept massing for the base.)
  Against a crushed rival (twice its army and two more), it can storm a lightly defended base with a smaller force.
  It still wants at least eight warbots, twice the enemy's whole army and two more, and three in five of its armed
  army outside Bunkers (or the full count, if that is less). Heavy gun cover requires the full estimated force.
  If it cannot gather that many, it looks for a cheaper fort to take or a way to soften the defences. In the last fight of a free-for-all (three or four colonies, one rival left) that storm
  draws on every garrison, front forts, Keeps and the Command Bases it took too (`aiSpare` with 'storm',
  `sendToRally` with rear 'all'; its own Command Base keeps its home guard): the colony that won the earlier fights
  holds two or three colonies' forts, nearly all in reach of the last rival and each keeping warbots back, and on a
  small Crossroads the last two sat out the clock. An Easy rival marches as the plain rule says, and in an Uplinks game the forts holding the
  enemy's Uplinks still come first. **An Easy rival's finishing march** (`aiEasyFinish`, `AI_EASY_FINISH`; the owner, Nov 28 2026): from
  `at` (50 minutes) on, with `lead` (2.5) times the enemy's army and `plus` (4) more armed, `least` (10) at least (or, with fewer
  than `ahead.built` (0.75) of its buildings standing for the enemy, `ahead.lead` (2) times and `ahead.plus` (2) more), it gathers every spare
  warbot and its forts' last ones (`aiSpare` 'storm', `sendToRally` rear 'all'; its Command Base keeps its own), up to `most` (30), and
  marches on the enemy's least-defended building (`aiEasyPick`): what it takes (`aiTakeNeed`) plus twice the fire of every other gun
  reaching within `route` (1) tiles of the band's real way there (`findPath`, as a march walks, for the `tries` (16) cheapest) or `pad` (4)
  of the flag, the Command Base `base` (4) less; the band goes when it has that and `spare` (2) more. Once that building is down and none
  is left within `near` (3.5) tiles of the flag, the flag moves on to the next one the band can take from there (`aiEasyRoll`); it comes
  home (crates left be on the way, `RECALL_NO_LOOT`) after `stay` (240) s with nothing new taken, or with nothing it can take
  (`aiEasyHome`). Without it an Easy rival kept one warbot in each of a dozen Outposts and drew its march from the spares near the flag
  only: Standard 11, Settler, ran out the clock at 20 warbots to 3 (an earlier try that marched every garrison on the nearest fort,
  guns and all, lost all 14). From `AI_THIN.easy` (30 minutes) an Easy rival widens its chain as the others do from the
  start (`AI_THIN`: a Mine, Smelter, Chip Fab, Tap or Harvester where it runs thin): on Standard 7, two Settlers ran one
  Smelter each for 75 minutes, Ore piling up, armies of 5 to 18 that never pulled apart. Measured in IDEAS.md's git history; `tools/ai-persistence-test.js` check 9. The home guard (`P.homeGuard`, through `keepAt` and `homeGuarded`): while four or
  more enemy warbots stand within 12 tiles of its base, or the base was hit in the last half minute (`P.homeCall`),
  about a third of its army (2 to 8) stays in its Command Base and up to 3 in each Keep, out of every attack, raid and
  march, the rear's too, and new and idle warbots go there first (`goGarrison`); otherwise 2, and the usual one when no
  enemy army can walk to its base (on an island). A Salvager keeps the usual one, threatened or not (its doctrine's
  thin home guard: with two its first raid waited for a fifth warbot, four minutes late). With twice its rivals' warbots and two more its Outposts keep none
  back. A Normal or Hard rival (a Warden on any level) answers an army parked on its land, or within 14 tiles of its
  Command Base, with a Mortar Pit: four or more enemy warbots there, while no other defence is on order, put one by its
  fort nearest them, 7 to 10 tiles from where they stand (`P.defWant.ax`/`ay`, see `aiSearchSpot`), up to three, one at
  most every three minutes (`P.parkAt`). It remembers where its civilians were shot down (`noteDanger`, `P.danger`):
  for 3 minutes, 3 more for each further death within 3 tiles, up to 15, its workers neither build, mend nor pave
  within `DANGER_R` (4) tiles of the spot (or of where the one shot was going) and it puts no site there (`dangerAt`).
  The danger map sees the guns that can fire now; this sees one that fires now and then, such as a Pulse Turret out of
  the map while it waits for its next Crystal. Not in its own core, though (`dangerHome`): a robot shot down within
  `DANGER_HOME` (6) tiles of its Command Base, with no enemy gun that could reach the spot standing there (loaded or
  not), leaves no mark, as no spot it was going to there does; a colony can't keep out of its own core, and what raids it
  there the danger map sees while it is about (Standard 11, Settler: raids by its Command Base kept a rival's Workers
  from paving its own roads for 15 minutes at a time; its Smelter, cut off from its Mines with 67 Ore in an Airfield off
  the roads, made nothing, and it built no robot for the last 45 minutes). Nor does it build for five minutes within 4 tiles of where a building
  or site of its own was destroyed by force (`destroyBuilding` adds a `P.avoid` entry with `r2` 16).
  Once it's ready to march it orders a Bulwark for every five warbots (two, three against a dug-in rival) and a Torch
  for every four (three, four), only with Fuel for Torches. The **Salvager** (`raider`): raids three times as often from early on,
  keeping none back: its band of three (`raidSize`) goes as soon as it has three to send (`raidKeep` 0), and may take a
  rear fort's last warbot. Its raids (`harass`) go for the busiest road by the most of its rival's working buildings
  (half as much again for each within 3 tiles, up to four), clear of every manned fort by 10 tiles and of the rival's
  warbots in the field by 8, and the band forms up on the way out of the rival's land (`aiRaidStage`: the first tile back
  toward home 4 tiles clear of it, `P.raid.to`) before its flag moves on to the road, so the rival's warbots aren't
  waiting there (they answer a flag on their land). Its favourite of all is the road its rival's trade convoys run (the
  lanes of its Terminals, `aiConvoyLanes`: three times the score, and the raid waits a minute longer there for a convoy,
  `P.raid.convoy`), out of the guns' reach. Its attacks put a working building, Fuel
  Station or Depot that little guards ahead of a fort. The **Herald** (`rusher`): the fastest-growing army, raids now and then, few turrets. The **Architect** (`tycoon`): its bots work 15%
  faster (`econ`), it builds extra Smelters and Chip Fabs (and a second Crystal Tap), each after its inputs (a third
  Harvester, a Grove Planter and a second Mine come first, straight after its Ammo Plant, and a second Bio Farm after
  its second Smelter: the economy audit of Nov 26 2026), turns them into an army that grows
  from early on (`army` 1.3, `armyFrom` 0.7, `grace` 1.0: it won 6 of 16 AI games at 0.9 and 1.15, 8 as it is) and goes for Missile Silos (up to
  three) once its Bot Foundry runs: its programme (`aiMissilePlan`) starts from eight minutes (`AI_MISSILE_FROM`), with its economy running (a Mine and a
  Harvester at work: Nov 26 2026), once its army is no more
  than `AI_MISSILE_GAP` (4) behind its rival's (four at least; two ahead, as it was, put its Silos at 24 minutes on
  average under pressure: November 2026 balance pass) and two workers to spare (none, once the Missile Factory stands); the Missile Factory and then each Silo (the next once
  the ones it has hold a Missile each) go down as soon as the Cement is there, one past its site limit, its first Ammo
  Plant and turret still going ahead; while one of those sites still waits for Alloy or Chips its Ammo Plant rests
  (with 4 Ammo in hand: `aiMissileShort`), and its Arrival City waits (`aiMissileFirst`: the City's site goes down
  only once a Silo stands, or from `AI_MISSILE_CITY`, 18 minutes, and a City site already going up loses its high
  priority while a missile site waits; its 30 Alloy used to go first and the Silos stood at 22.6 minutes on average);
  its Bot Foundry rests for such a site for `AI_MISSILE_REST` (45) s at most, with its army no more than two behind
  its rival's (resting it whenever it had three warbots more than its rival, it never pulled ahead: 5 wins of 16; for
  as long as a site waited, 3 to 4; for 90 s, 5), the factory rests while no Silo has room or its army is more than two behind its rival's, and from
  `AI_ALL_IN` (28 minutes) it rests for good. Its Silos stand back from the border, nearest home with six of its
  rival's buildings in reach (`aiSearchSpot`). On Normal and Hard its Missiles go at what its rival lives on
  (`aiMissileWorth`, by `AI_BOMB_VALUE`), then any other working building, and at a fort only when its warbots in reach
  could follow; nothing worth less, a Wall say, gets one. Under siege (`P.homeCall`) the doctrines answer in their own
  ways: a Salvager raids at once, a Warden starts no push, and an Architect on Normal or Hard fires its Missiles into the
  biggest knot of enemy warbots within 12 tiles of its Command Base (`aiMissileKnot`). The new-game screen's **Rival doctrine** chips set every computer player's (`UI.menu.style`: 0 Random, then
  `PERSONALITY_ORDER`); with three or four players **Each rival** (a dropdown per colour) sets each computer player's own
  (`UI.menu.styles`, by player slot 0 to 3, null: as the chips), and in multiplayer the host picks each computer place's
  in the lobby (sent round with the settings as `styles`, by player slot, so a choice stays with its colony when people
  come and go or the teams change, and every device deals the same; the lobby lists exactly the places the game will
  have, `mpCpuSlots`: people away at the start get none). `newGame` takes `styles`, one per computer player in player
  order (`mpOnStart` turns the lobby's by-slot list into that), over `style` (all of them); Random deals one no other
  computer player has, picked from the seed after the named ones are taken out. Saves keep each player's `style`. Each
  doctrine's `quote`, `play` (what it builds first, when and how it attacks, how it defends: what headless games on
  Normal show, not the earliest the code allows, since a rival only attacks what it outnumbers) and `weak` are the
  setup's in-depth description (`docInfo`/`docHTML`). With a mouse, pointing at a doctrine (or focusing it) shows it in
  the line under the doctrines, which keeps the height of the longest so nothing moves. On a touch screen (`canHover`)
  the line is a sentence (`docShortHTML`) with **How it plays** until a tap opens the whole of it, and nothing is held for
  it; while the rivals have doctrines of their own, a first tap on a chip only shows it (`UI.docPeek`, a dashed chip) and
  a second gives it to them all. The lobby's line (`mpDocNote`) is shorter still, a few words per doctrine (`tag`), with
  How it plays for the rest: with a mouse it is always there and sized to the longest; on a touch screen it opens with a
  tap on a row and closes with another. Missions use the Steward unless they name one (Hold the Line's Herald, Convoy's Salvager, Siege Breakers' Warden). The
  briefing (`doctrineLines`, multiplayer too), the rival Command Base's panel and the Boosts menu name it, as
  "Warden (turtle)" (`docLabel`).
  A mission's scripted rival (`P.bold`: Hold the Line's Herald, which also lands with a Bulwark) makes its assault
  whatever the guns: that mission is about holding it.
- **The rival's economy** (`aiThink` in `js/ai.js`): on every difficulty its Smelters rest while Fiber is nearly gone
  and a site is short of it, or while a building it wants can't be started for lack of it (`P.fiberWait`): a busy
  Smelter used to burn every Fiber the Harvesters cut, and nothing that costs Fiber could go up. A site no road reaches
  yet doesn't count (it can't take any), and with no Harvester cutting they start again once there are 6 Fiber and
  nothing waits for it, where they used to stay off while the Fiber a cut-out grove still gave piled up. A Smelter
  already holding a batch (2 Ore and 2 Fiber in its hopper, which the colony's goods don't count) finishes it while the
  colony has under 3 Alloy, taking nothing more in (`b.drain`, see `needsOf`), whether it is going off for the Fiber
  or kept off until there are 6, and rests again once the batch is done: resting on it, a Settler sat at 0 Alloy for
  45 minutes with six Ore and five or six Fiber in its only Smelter. On Medium,
  Normal and Hard (`smart`; an Easy rival keeps the old habits) its Depots out toward the front (12 tiles or more from
  the Command Base) keep Cement and Ammo and take in no Ore, Crystal, Stone or Fiber (`reject`): a Depot among the far
  Mines used to collect their whole output, a long run from the Smelters waiting for it. Its Bot Foundry rests to save
  for a Missile Factory or Silo (`aiMissilePlan`) only while the army isn't well behind and the colony has the workers
  and the Haulers its buildings call for (an Architect by its rival's army: see Rival doctrines): with the army alone to
  go by, it stood off up to two fifths of a war game while buildings waited for workers. A rival with one site at a time
  (Easy) puts the plan's opening, up to its first Bot Foundry (`AI_OPENING`), ahead of every other ask from six minutes
  in (`AI_EASY_OPENING`) until its Foundry is under way: expansion Outposts, a spare gatherer and the Ammo Plant used
  to take its only slot first, the Outposts then waited minutes for their roads, and most Easy rivals never built a
  Smelter or a robot. (Its first minutes go as before, so it still opens slower than a Normal rival.) On every
  difficulty, once its Bot Foundry stands, with no Mine (or no Crystal Tap) at work, none on the way and under 4 Ore
  (or Crystal) in store, one goes up first, past the usual limit on sites (`starved`): a gatherer counts as at work
  while it has a node it can go to, on no rival's land and out of enemy guns (`aiGathers`), and a site as on the way
  for 150 s or once a road reaches it, but not once it has stood unsafe (`shunned`) with nothing coming in for 30 s
  (`aiHotStalled`). Such a site of a Mine, Crystal Tap, Harvester, Quarry, Depot or Outpost (`aiHotSites`), unsafe now
  and most of the time since anything last came in (goods, work, or goods on the way), is given up after two minutes
  of that (`AI_HOT_SITE`, three minutes old at least) and its spot avoided for four (`P.avoid`); the haulers still
  keep off it meanwhile (a Warlord on Standard seed 11 kept a replacement Mine like that for an hour as the answer to
  its Ore running out, and its army never came back). With its Ore run dry (`oreLow`) its first Trade Terminal goes
  past the usual limit on sites too, as for Crystal or Fuel (`tradeFirst`), and buys Ore (`aiTrade`). Sites stuck where its robots won't go (their road through ground where they were
  shot, see `noteDanger`) used to hold every place while the last field ran dry, and two rivals could sit at 0 Chips
  with a few warbots each for 20 minutes.
- **The rival's Mine and Tap spots, and Haulers for full gatherers** (`aiSearchSpot`, `AI_DIG_SPOT`, `aiHaulMore`,
  `AI_HAUL_FULL` in `js/ai.js`; Commander and Warlord: below them, the 27-game set ran 3.6 minutes longer on average): an Ore Mine's or Crystal Tap's spot counts its deposits by what is
  left in them (a full one as one, a rich one 2.5 at most, a vein dug down to a few Ore as next to nothing), none one of
  its own Mines or Taps already works (a Tap's only on no rival's land and out of enemy guns, as before). Counted by
  tiles, Mines went up on the last scraps of a field and read *No ore veins left in reach* the moment they stood. And
  with 2 or more of its gatherers *Storage full, waiting for pickup* and no Hauler free, it wants one more Hauler for
  each (6 at most) on top of the usual (about one for every three buildings), for 180 s after (`P.haulMore`): on Huge
  and Immense maps the runs to far Mines and Taps are long, every Hauler was out, and they sat full for minutes (not
  for the Murmur: 97% of that time nothing threatened them). 20 big-map AI games (Standard on Immense, Long haul on
  Huge; seeds 3, 7, 11, 21, 25; Commander and Warlord; 75-minute cap), before → after: 3 draws → 3 (all three ended,
  three others drawn), 6 games of 55 minutes or more → 3, mean 39.7 → 36.2 minutes; accepted on the whole (the owner,
  Dec 4 2026). See IDEAS, Long late games.
- **The rival's roads and Ramps** (`aiRoads`, `aiRampCut` in `js/ai.js`): where its road to a site would run the long
  way round a one-level cliff (8 tiles or more), or no slope leads there at all, it cuts up to two Ramps instead, as
  Route to does in Paths, when that way (each Ramp counted as 6 tiles) is at most 60% of the long road and 6 tiles
  shorter. The site's road waits for the Ramps (`P.rampWait`, 3 minutes at most) and then takes the short way.
  A road planned over ground its Workers won't pave (`paveHot`, or no way there: `P.paveSkip`) for
  `AI_ROAD_DETOUR.wait` (45) s on end (`P.roadHot`, by id) is planned again round it (`aiRoadDetour`: `roadRouteTo`
  with `safe`, where each such tile costs `ROAD_HOT_AVOID` (40) more; at most twice as long and 10 tiles more), the
  blocked tiles it leaves called off (refunded); with no way round, a site waiting like that for two minutes, three
  minutes old at least, is given up and its spot avoided for four (`AI_HOT_SITE`). Paving skipped such tiles, so on
  Standard seed 25 (Warlord, rival holding at 12) replacement Mines waited *No road to storage yet* with Workers idle. It
  cuts none for a Ramp, and none onto its own plateau or mesa home (`fortressHome`). It used to run a road forty
  tiles round a low cliff to a site eight tiles away, and gave up sites no slope led to. A site waiting four minutes
  with no construction or incoming deliveries can be abandoned even when the missing road is already on the books.
  That frees a build slot for work the colony can reach. A working building cut off from storage (a Kiln, Quarry,
  Smelter, Tap, Foundry or Fuel Station whose road was taken up) gets its road before new sites do: raids that took up
  a squeezed rival's core roads left its Kiln without Stone, so no Cement came for the roads, and its economy stood.
- **The rival's traffic fixes** (`aiTraffic`, Medium and up, Dec 10 2026; the owner saw a Warlord's base jammed at
  unlit T-junctions): from 8 minutes, every 30 s at most one fix on its own road, the player's own (`placeLight`,
  `placeOverpass`, at the player's price) where the road panel's sums say it saves most: a light on the junction whose
  crawl (`tdelRate` part 1) costs 4 s a minute or more, worst first; an overpass on a four-way crossing the traffic
  advisor would name (`tdelSpot` 20 s a minute or more) when it has the Cement. Only out of Alloy that piles up (20 in
  store and its Bot Foundry not waiting for Alloy), so a light never takes Alloy a robot was waiting for: lights
  whenever it had the Alloy cut more road time lost but lost games to the turtler (IDEAS.md). On the Warlord bench
  (Long haul, 12 games) its Haulers lost 24.3% of their road time to traffic against 26.2% (27.2% to 24.4% in the seven
  games where it had Alloy to spare), the score 9.5 against 9; on the owner's Versus save at minute 57 its two rivals
  (no lights, worst junctions at 23 and 141 s a minute) lit 9 and 11 junctions in ten minutes, none left above 12 s.
  It sets no road one way: one-way pairs and a one-way ring round its Command Base were tried (Dec 11 2026, branch
  `oneway-rival`) and not shipped: its roads have almost no parallel pairs, the ring didn't cut its road time lost, and
  the bench lost a win to two draws (IDEAS.md).
- **The rival's think, kept light** (every level; the owner's Long haul save at minute 58.6, Dec 8 2026, where a
  Warlord's think took about 94 ms on average and up to 400 ms once a second): its ways to march targets
  (`aiRoutePrice`, above) are searched again a couple a think rather than all at once every 20 s, and a target that
  can't beat the best so far without the way's price isn't priced; the sweep of its road plans past a walk
  (`aiFarSweep`) runs every `AI_WALK.sweep` (10) s, not every think; a pump or Fuel user whose pipe can't be laid (no
  way, or too long) is searched for again `AI_PIPE_RETRY` (90) s on (`P.pipeNo`), and none is searched for without
  the Cement it would want; a building no Ramp helps is looked at again `AI_RAMP_RETRY` (30) s on (`P.rampNo`); and
  `rearGarrison` keeps its answer for the tick. On that save, timed over the next two minutes of play: the think's
  median from 208 to 114 ms and its mean from 307 to 193 ms (a loaded machine; the ratio is what counts), its 90th
  percentile from 592 to 347 ms. (And in a bench game, Long haul seed 11 past minute 50: median 9.0 to 6.1 ms, 90th
  percentile 24.6 to 16.3 ms.) What's left of its spikes: a placement search (`aiSearchSpot`, up to half a second
  when it places a site), a Ramp search for a road (`aiRampCut`, a search from its whole road network), and the first
  march after a game is loaded, which prices every target once.
- **Where the rival's Workers can walk** (`aiWalkMap`, `aiOverreach`, `aiFarSweep`, `AI_WALK` in `js/ai.js`): a map of
  how far its Workers walk, on foot, from its Command Base, Fuel Stations, forts and stores (a road tile counts half;
  round cliffs and water; never through a foe's land, a foe's building or a gun's reach), worked out afresh from the
  game as it stands (Pioneer and up: a Settler keeps the plain rules, as do its cut-off buildings' roads and the idle
  sites below). Its sites go no further than `AI_WALK.site` (26) tiles of it on its home ground; a gatherer's,
  store's, Outpost's, Terminal's or Fuel Station's site with no work done that ends up past `AI_WALK.giveUp` (34) is
  given up and its spot avoided, and its road plans past `AI_WALK.plan` (38) are called off (not those only a gun
  keeps it from: `aiRoadDetour` goes round those). Hard and Warlord hold the forward Outpost of a push (a big army with
  nothing in reach) to it too, gun cover counting as open (the army goes with it). A site nothing has reached for five
  minutes (`AI_HOT_SITE.idle`) while the goods it lacks lie in store is given up as well, goods "on the way" or not
  (`aiHotSites`). (The owner's Long haul game, Warlord, Nov 28 2026: squeezed into the top of the map, the rival put an
  Outpost 150 tiles' walk away in the player's half every minute, Mines and a Terminal 70 tiles round mountains, and
  kept road plans 50 rows deep; its Workers ran flat on the way and were shot, and for 15 minutes it made one robot.
  `tools/ai-overreach-test.js` plays on from that save, `tools/fixtures/long-haul-warlord-min37.json.gz`.)
- **Taking back what was taken** (`aiRetake`, `AI_RETAKE`): a fort captured from a Hard or Warlord rival (`b.takenFrom`,
  `b.takenAt`, set in `captureBuilding`, in `hashState`) scores `AI_RETAKE.score` (20) more in its attack choice and
  costs `AI_RETAKE.march` (6) less in its march choice for five minutes, while it stands at the 40% armor it changed
  hands with and its new garrison is small.
- **The relentless rival** (Hard and Warlord, from 15 minutes: `AI_RELENT`, `aiBreakout`, `aiRestart`, `aiSally`,
  `aiQuiet` in `js/ai.js`; the owner, Nov 29 2026: a long struggle against a rival that fights every minute, even as you
  encroach). **Breakout:** with no Ore (or Crystal) to work, little in store (under 8, and under 12 Alloy or 6 Chips),
  no Mine (Tap) of its own on a field, and fewer than 4 free deposits within `AI_RELENT.walk` (33) tiles' walk
  (`aiStarved`), it marches on the enemy fort whose ring holds the most of it for the least fight (`aiTakeNeed`, never
  one needing more than its army and 6, or 12), the forts whose ring reaches its own land first: a fort out of touch
  would be an island it can't road to, so the touching fort nearest the goal goes first, a step on the way. Short of the
  army, it masses (`P.massFor`) and a Bulwark leads. Taken, a Bunker or Pulse Turret goes up by it (`P.defWant`).
  **War first** (`P.starved`): starved, dry of Alloy or Chips for `AI_RELENT.dry` (180) s, or under half its rival's
  army, it starts no megastructure and takes down a megastructure's site holding Alloy or Chips it can't finish yet.
  **Restart:** no Bot Foundry and not what one costs (in hand, in its crates, at the site) for a minute, none being
  made, it takes down a site holding what it lacks, then a building from `AI_RELENT_SCRAP` (an Airfield, Reactor, gun,
  Generator...), one a minute; `aiScrap` then recycles idle robots into parts. **Sally:** enemy warbots within 14 tiles
  of its Command Base or 8 of its core (or shooting at it): when its armed warbots in reach (every garrison's) and its
  guns over the spot beat theirs and their guns there by a third and one (a Bulwark counts 2, a Railgunner 1.3), it
  sends them all at the nearest (a flag that follows them), home after 90 s, once they're gone, or when they outnumber
  it by the flag; too strong, a Bulwark and a raid on their roads (the Mortar Pit for a parked army stands as before).
  **Pressure:** from 25 minutes, with no attack, march or raid for 4 minutes, a raid keeps one warbot home instead of two.
  **Cement:** with no Cement, 12 Stone piled up and every Cement Works working, another (3 at most, `AI_THIN.kilns`).
  **No surrender with a Foundry and an army:** see Ways to win (`fightsOn`).
  Settler to Colonist keep the old rules.
- **Sizing attacks by what answers them, and coming home from a lost one** (Commander and Warlord: `aiAnswerNeed`,
  `AI_ANSWER`, `aiMarchLost` in `js/ai.js`; the owner's ask of Dec 5 2026, measured on `tools/warlord-bench.js`). Every
  attack, march and storm of the Command Base asks for at least every armed warbot its target's owner has within
  `AI_ANSWER.r` (16) tiles, in its garrisons or out (the garrisons round a building that is hit send theirs, and a
  turtling player's whole home army comes out), a quarter more, and the guns that reach the target (`aiFire`), and two
  more; short of that it masses as before (`P.massFor`). A march with under half of what set off still armed
  (`P.marchN`) and as many enemy army within 9 tiles as it has left comes home (it used to stand at its flag its full
  time). Settler to Colonist keep the old rules.
- **The sharper Warlord: pricing the way in** (Warlord only: `aiSharp`, `aiRoutePrice`, `AI_ROUTE`, `aiTermExposed` in
  `js/ai.js`; the owner's ask of Dec 6 2026 after their Long haul and Standard games: tough, efficient, fair, no bonuses;
  `MAX_BOTS` stays 90). An attack (aiThink step 5), a march (`aiMarch`'s `needAt`) and a storm of the Command Base also
  price the way there: the route a march takes (`squadRoute`, from the nearest garrison that could send warbots, else the
  Command Base) and every enemy defence whose reach it crosses, valued as `aiGuards` values them, plus the enemy's armed
  army out within `AI_ROUTE.army` (6) tiles of it, a quarter more, and 2. Kept on the player as plain data by its start
  and the target's 4-tile block (`P.routeCache`, so a save plays on exactly), each way searched again `AI_ROUTE.ttl`
  (20) s after its own search, at most `AI_ROUTE.fresh` (2) a think (the rest go on with the way last found, dropped
  once `AI_ROUTE.stale` (180) s old); a march target that can't beat the best so far even without the way there isn't
  priced at all (see *The rival's think, kept light*). Too dear,
  it masses as before, or marches on the first gun on the way (nearest the start) when that alone is a fight it can win
  (`routeHeld`), and that gun is what it softens (`P.soften`). In the owner's game its march on their Command Base was
  priced at 4 while the Keep, Mortar Pits and Miniguns sealing the only way there were never counted: 168 of its robots
  died there to their 9; played on 12 minutes from their minute-57 save (their side idle), it loses 1 robot where main
  lost 42.
  **Worthless threats:** a gun of the foe's covering nothing that works, stores or charges (only its forts, walls or guns,
  `aiGunThreats` score under 3) is no threat to send the army at; the army a gun asks for (`P.gunWant`) is never more than the bot limit leaves it room
  for with its civilians as they are (less `AI_WORKER_ROOM`), and a gun that takes more than that gets no squad, only
  Missiles, bombs and shells (`P.soften`). (The Keep over its mid-map Trade Terminal had held its army target at 64 to 83,
  so its army was "behind" all game.) No Trade Terminal goes up, and one standing is taken down (every 60 s), nearer the
  foe's Command Base than its own or with the way there from its Command Base crossing an enemy gun's reach
  (`aiTermExposed`). The Warlord bench keeps all of it off for its turtler (it wraps `aiSharp`).
- **A staffed Bot Foundry** (Warlord only, `aiSharp`; Dec 2026): out of triage the rival sets Keep staffed on each Bot
  Foundry (`b.keepStaff`, a player's button), and clears it in triage so every Worker can go down the chain. Before, its
  Foundry's Worker was sent off to help elsewhere while it waited for Alloy or Chips (`benchHolds`), so it often stood
  without one when they came: 14% of its looks at 45 minutes on the Warlord bench, 3% now. Bench (72 games, jitters 0
  to 3): 29/32/11, 34.5, against main's 25/35/12, 31 (IDEAS.md).
- **Civilians at half the limit, and no long walks home to mend** (Warlord only, `aiSharp`; Dec 2026): its civilians
  stop at `AI_CIV_SHARE` (0.5) of the bot limit whatever army it wants (`armyRoom` is at least the limit less that share
  less the army: Workers, Haulers and the rest stop being made, not a Tunneler, and idle extras go to aiScrap), so late in a war the room
  goes to warbots (before, `armyRoom` capped at `AI_ARMY_ROOM` of the limit let civilians fill 50 to 58 of its 90). And a
  hurt warbot of its pulls out for repairs (`P.retreatAt`) only with its Repair Station within `AI_MEND.far` (30) tiles
  (`P.retreatFar`, read in `warbotAct`); further off it fights on (the walk home through the foe's land was where most
  of its mending warbots died). With the staffed Foundry, the Warlord bench over 72 games: 33/21/18, 42 (IDEAS.md).
- **Field repairs** (Warlord only: `aiMend`, `AI_MEND` in `js/ai.js`; the owner's ask of Dec 10 2026, "pull back damaged
  units instead of fighting to the death"). With an army of its attack threshold or more, the rival wants a Repair Station
  within `AI_MEND.near` (10) tiles of its front fort (the fort nearest its foe's Command Base, as for a Barracks), one site at
  a time and `AI_MEND.most` (3) in all (`P.mendWant`: placed `AI_MEND.back` (4) tiles behind that fort, away from the
  foe), and its hurt warbots pull out at half health (`P.retreatAt`, `AI_MEND.retreat`) instead of 35%, and go back in once
  mended (only with a Repair Station within `AI_MEND.far`, 30 tiles: see below). Both are a player's tools: build where you like, and set an Army Group's Retreat when weak. On the Warlord
  bench (18 games, the turtler on 4 sites) it scored 9 to main's 8.5 (8 wins to 6, 2 draws to 5): IDEAS.md. The bench keeps it off for its turtler (`aiSharp`).
- **Megastructures only with parts to spare** (every level: `aiMegaSpare`, `AI_MEGA_SPARE`): a rival starts Arrival
  City outside Domination (in Domination its land counts twice, and the old rule stands), its Orbital Lift or a Deep Core
  only with the building's whole Alloy and Chips in hand, its army at least 20 and 4 more than its rival's, and its base
  not under attack (`P.homeCall`). Each site at High took the Alloy and Chips first, then was taken down when the army fell
  to half its rival's (`aiBreakout`), and put up again: on the bench, 26 sites in 10 games, one finished.
- **Fuel sized to its robots** (Pioneer and up: `AI_FUEL` in `js/ai.js`, `P.fuelShortAt` in `hashState`). From 15 minutes,
  with a Fuel Station dry and under a quarter of a Fuel a robot in store (6 at least) while it makes less than its robots burn (and less than
  `perBot`, 0.13 Fuel a minute each), for a minute, the rival is short (`P.fuelShort`) until it holds twice that or makes
  a quarter more than they need. Short, it adds a Fuel maker (an Oil Pump for a Refinery with none at work, a Bio Farm
  up to one for every `farmBots` (10) robots and one more, a Refinery for its pumps, Oil Pumps up to `pumps` (3)), skips
  the plan's "plenty of Fuel" rule, keeps its Bio Farms and Refinery when Cement runs short (`aiFreeCement`), wants a
  Tanker for every 3 buildings that make or burn Fuel (5 at most) instead of every 5, and its Trade Terminal's route
  brings Fuel (`aiTrade`); short for `trade` (120) s, it docks a Terminal first. Before, it bought Fuel only with no
  Fuel source at all (`P.fuelDry`). (Long haul seed 11 from its 35-minute save, the other side passive: robots flat 18.8 → 3.2 on
  average, Fuel Stations dry 77% → 15% of the time; in its war it still ran dry, its Terminal's convoys and best farm lost:
  IDEAS.md's git history, *Surrender later, and Fuel for a squeezed rival*.)
  **Fuel crews first** (`crewFirst`, `fuelCrew` in `js/sim.js`): while it's short, a Fuel Station of its charges the crews
  of its Fuel makers (a Bio Farm's Agribot, an Oil Pump's or a Refinery's worker, out to charge or at work) first: the
  other robots inside get nothing while one charges there (`b.chCrew`, counted by `countCharging`). The player's Fuel
  Stations are unchanged (first come, first charged, the slots shared). **Lean on Fuel** (`AI_FUEL.lean`,
  `P.fuelLeanAt` and `P.fuelBackAt` in `hashState`): short for `lean` (120) s more with no Fuel maker's site going up, it
  keeps Workers for the buildings that have one or want one now (`wantsStaff`) and `leanFree` (2) more, one a site (2 at
  most), and Haulers `leanHaul` (half) of the ones it wants (4 at least): the Foundry makes no more, and `aiScrap`
  recycles the rest once idle `leanIdle` (20) s, until its Fuel (its Fuel Stations' counted) has stood at twice the
  short mark for `leanOff` (180) s. Its warbots charge free in their garrisons, so the army loses nothing.
  **A deadly road** (Pioneer and up: `AI_TRADE_LOSS`, `b.lostN` and `b.aiDown` in `hashState`): a Terminal that loses two
  convoys within ten minutes (`convoyLost` counts them) stands its route down for ten (`aiTrade`). (Long haul seed 11,
  Warlord, squeezed, against a foe working 1.6 times as fast: robots flat after 25 minutes 14.8 → 1.6 on average, Fuel
  Stations dry 62% → 4% of the time, captured at 59.9 minutes → it captured its foe at 47.3: IDEAS.md's git history, *Fuel for a
  squeezed rival, step 2*.)
- **The rival's opening** (Medium, Normal and Hard, a mission's rival too: `AI_OPEN_FIRST`, `P.opened` in `js/ai.js`):
  its Bot Foundry goes up straight after its first Fuel Station (it lands with what the Foundry costs), and the rest of
  the plan's opening (two Harvesters, a Quarry, a Cement Works, a Mine, a Crystal Tap, a Smelter, a Chip Fab) comes
  before every other ask until each of them has stood once (what it can't place yet, a Mine with no Ore on its land, is
  passed over for the rest). Meanwhile its Foundry counts the opening's buildings as wanting a Worker each, so it makes
  Workers for them, not warbots, and doesn't rest for the Ammo Plant. Tenth in the plan, the Foundry used to wait
  behind Outposts toward what was short and their long roads, spare gatherers, Bio Farms and the Ammo Plant, then for a
  Worker of its own once the buildings before it had taken every one: on Long haul both rivals sat at their ten landing
  Workers until minute 10 to 15. Now the first robot comes about half a minute in. In missions it reaches every rival
  of Medium and up (a mission's `rival` level for the difficulty): Hold the Line's on every level; Supply Lines',
  Convoy's, Siege Breakers', Final Descent's and King of the Hill's on Normal and Hard; Live Fire's, Border Dispute's
  and Chain Reaction's on Hard. Played headless before and after (the AI on your side plus the hints' steps, three
  times or more for each mission and level it reaches), each is still won: a passive rival is weaker early, since its
  Foundry makes Workers first (Live Fire on Hard went from one win in three to three); Siege Breakers on Hard takes
  about 30 minutes instead of 22 (its 45-minute clock stands); Final Descent on Normal and Hard is a real war now,
  where the old rival's army was gone by minute 10 (six wins in seven on each: one lost on Hard, one still open at 41
  minutes on Normal); Hold the Line's Herald hits a colony that only follows the hints a minute or two sooner on Easy
  and Normal (about 8½ and 7½ minutes in). Easy rivals are as they were. Convoy, played the same way, was won on Hard at
  about 9 to 12 minutes, so its Hard clock went from 40 minutes to 13; with the Grove Planter in its kit since, Hard was
  won in only 2 of 7 such runs, so its Hard rival is Medium, as on Normal: 4 of 4 won, at 9 to 11 minutes (measured: IDEAS.md's git history). On Warlord it keeps that Medium rival with 16 minutes on the clock (its own five-long values, the balance audit of Nov 22 2026: with a Normal rival and 13 minutes none of three runs was won; now 4 of 5, at 11 to 13½ minutes). No mission's rival is across the water, so none makes beach landings (`aiBeach`) yet;
  Harbour's briefing tells of them.
- **The story** (LORE.md is canon; text and presentation only, nothing in it changes a rule). **Callsigns**
  (`CALLSIGNS`, `callsign(p, colour)`): players are named COBALT (player 0, blue), VERMILION (red), VIRIDIAN (green) and
  TYRIAN (purple) wherever the game used to say "the Red rival" (`playerName`: 'You', a person's name in multiplayer,
  'VERMILION (ally)' for a team-mate, 'Murmur' for the Murmur's slot), with the colour where it helps find them
  ("VERMILION (red) to the north"); the setup's Each rival dropdowns and the lobby's computer places are named so too.
  **The narrator** (`NARRATOR`, `narrate(p, key, x, y, every)` in `js/world.js`): your Command AI's dry lines, as toasts
  of kind `narr` (italic, a grey edge): the first road (`layRoad`), the first nightfall (`nightfallLine`, UI-side, with
  the day/night cycle on), the first Uplink taken, a rival Command Base captured (or one changing hands between two
  others), and the landing line on the briefing card (`landingLog`: "Terrafall complete... Landing site: the Rust.")
  and the end screen's last line (`#o-log`: the region secured, or lost on the Uplinks, "another colony speaks for Ithaca
  I", or on land, "settlement priority lost"), and the *Wren*'s arrival, each visit. **Doctrine voices** (`PERSONALITIES[k].voice`, `doctrineVoice(p, to, what)`):
  a computer rival speaks to the colony it hits, under its callsign, as toasts of kind `voice`, after the alert it goes
  with: when its warbots or raiders hit you (at most every 4 minutes each), when it fires a Missile at you (every 90 s)
  or a nuke your way (every launch: a key of its own), and when it surrenders; the Warden counts the days (`wardenDay`). Lines are picked by `hash2` of the time and the
  players, never the game's RNG; what has been said is kept in `S.lore` (saved with the game, left out of `hashState`),
  so nothing here can split a multiplayer game. A save from before the narrator gets `S.lore` filled in on loading (the
  first road, Uplink and nightfall already said), the first nightfall is only said in the first game day, and a
  multiplayer resync keeps this device's own nightfall key. Never in missions (`loreDue`), which keep their own texts
  (the *Wren*'s arrival line included). A story toast never counts towards the toast limit or pushes a warning out: it
  goes in under a newer warning (a phone on its side shows only the newest) and gives way only to a newer story line,
  the lines of one moment (a surrender's last words and the narrator's line after them) staying together.
  **Regions** (`BIOMES[k].region`, `regionName`): the Rust, Greenreach, the Polar Caps, Emberwood, the Long Grass, Blackwater,
  Cinderlands, Steamwells, the Shoals and the Bloom, regions of Ithaca I, and Argos, its moon (Lunar), as flavour only (briefing, landing message, loading lines): the
  setup keeps the plain biome names. **Panel flavour** (`FLAVOR`, `flavorLine`): one quiet italic line at the foot of
  every building's and robot's panel (and the Trade Post's and Uplink's), below every button; the Command Base's is its
  Arrival clock (`ARRIVAL_CLOCK`), shown under its name. **Loading lines** (`SPLASH_LINES`, picked at first paint by an
  inline script in `index.html`, which keeps its own copy): one under the splash bar, which now stays about 2 s.
  **When loading fails**: a second small inline script in `index.html`, just after the splash, watches the load. If one
  of the page's own scripts fails to load, an uncaught error happens before the menu is up, or the menu isn't up within
  25 s, the splash turns into "Terrafall couldn't finish loading. Reload the page to try again." with a **Reload** button
  and the error in small print (to quote in a report). `hideSplash` (`js/main.js`) sets `window.TERRAFALL_UP`, which
  stands it down; art and other files that fail don't count, and if a slow load gets there after the 25 s the splash
  fades out as usual.
  **The Lore guide** (`#screen-lore`, `openLore`/`closeLore`/`initLore` in `js/ui.js`): the small **Lore** button in the
  main menu's bottom row (beside **Feedback**) opens the colony's archive, LORE.md told in eleven pages (Terrafall, The Arrival clock,
  Ithaca I, The atlas, The regions, The four vanguards, The doctrines, Neutral ground, The Murmur, Accord standards, Your colony),
  in the archive's own voice: Earth's fate is never stated, only hinted (an unreviewed second reading of "terrafall",
  "no ark construction update on file after T−14", the *Wren*'s waystation last answering at T−2). It pages like the How
  to play, on the same code (`pagerInit`/`pagerShow`, `HELP_PAGER` and `LORE_PAGER`): it opens on its first page, which
  lists the rest; a picker stays on top, Previous / Next end each page, ← → turn them; Esc, Back or a phone's Back
  closes it (opening adds a history entry; closing takes it back). While it's open the music is the campaign theme, The
  Long Silence (`musicLore`; see Sound). Its pictures are `data-src` until it first opens,
  then all fetched at once, so the service worker keeps them for offline play, and `tools/build-single.js` puts them in a
  bundle beside the page (`dist/lore.js`, fetched when the guide first opens, so the page stays under 16 MB):
  `art/lore/ithaca.webp` (Ithaca I from orbit, the Ring, Argos and Corvane: `renderer/b/lore_planet.js` and
  `renderer/post/lore_planet.py`), `art/lore/atlas.webp` (the atlas, LORE.md: The atlas, made by `tools/atlas/atlas.py`;
  on The atlas page a tap enlarges it over the whole screen to pan with a finger, a tap or Esc closing it, as does a page
  turn: `.lore-zoom` in `initLore`), `art/lore/region-<biome>.webp` (each region's ground, shot from the game),
  `art/lore/murmur-<class>.webp` (night renders of the Murmur built to LORE.md's art brief, `renderer/b/murmur_moles.js`
  with `hero=1`, cropped by `renderer/post/murmur_lore.py`), and the game's own Command Base, Trade Post, Uplink
  and *Wren* art. The Ithaca I page's catalog plate and the callsign emblems are inline SVG. Only the Scuttler and the
  Brute are met in the game so far, so the Leech, Spitter and Sapper are on file as "sighted".
- **The Murmur** (players' name for the wildlife; `WILD` and `MURMUR` in `js/defs.js`, the wildlife section of `js/sim.js`).
  **The setting** (`S.settings.murmur`, `murmurLevel()`: 'off', 'quiet' or 'active'; `opts.murmur` to `newGame`; unset,
  the map type's own `SHAPE_PRESETS[shape].murmur` outside a hand-made map, else off; an older Colony `opts.wildlife` is
  Active; the new-game Rules' Off / Quiet / Active, `UI.menu.murmur`, remembered on the device, Active by default, an old
  saved `wild: 0` reading as Off; sent with the multiplayer settings, `mpGameOpts`; shown on the planet card, the summary,
  the briefing and the pause menu). In missions only where one asks (`murmur: 'quiet'|'active'`, or the older `wildlife:
  true` as Active), as The Murmur (id `bughunt`) does. `murmurStart(level)` brings them into a game: `S.wildlife`, their
  owner slot (`wildOwner()`: Colony's empty second slot, `WILD_OWNER`; in Versus a slot of their own appended after the
  colonies, `S.wildSlot`, `absent` and `wild`, so `nColonies()` counts colonies without it), the tunnel layer and the
  nests. **None on a silent biome** (`BIOMES.lunar.silent`, `murmurGround`): on Lunar, Argos the moon, there are no nests
  and no raids in any mode; the setup shows Off, greyed (the saved setting is kept for other biomes), and an old Lunar
  save that has nests keeps them. **Nor on Sky islands or Four Isles** (`noMurmur` on their `SHAPE_PRESETS`, `murmurShape`):
  no nest ever found ground there, and the dusk warning came every night with nothing after it; the setup greys it the
  same way. Wherever no nest stands (none placed, or all wrecked) there is no dusk warning (`murmurTick`). Internally the creatures are `wildlife`, the nests type `'nest'`, tunnel exits type
  `'burrow'`; players see "the Murmur", "Murmur Nest", "Tunnel Exit", Scuttler and Brute. **Nobody's side**: the slot is
  `absent`, so it never counts for capture, surrender, Domination, the Uplinks or teams (`foes` with every colony; `isWild`).
  - **Nests.** Colony: one per `WILD.perTiles` tiles (3–8, `colonyNests`, `placeNests`), at least 16 tiles from the landing site.
    Versus (`placeNestsVersus`): sets of nests following the map's own symmetry (`uplinkOrbit`, each set one nest a
    colony), up to `MURMUR[level].orbits` (Active 2, Quiet 1), one set a `perTiles` of map for two colonies; on open ground a
    colony can walk to, at least `max(MURMUR.minBase, a fifth of the map across)` from every Command Base, at least
    `MURMUR.offRoute` (6) tiles off the shortest walks between the Command Bases (and their twins: the wars between the
    colonies aren't decided by which side of the way a nest landed), 12 tiles apart, by Crystal and rich deposits
    ("strike sites"); crowded out, a little closer, but only to have one set. Each keeps
    `guards + level` Scuttlers on guard (they go for what comes within 7 tiles of the nest in Colony, within `GUARD_VERSUS`
    (3) in Versus, and robots keep that far clear of them: `foeReach`; a nest beside a colony's way to its fields stopped
    a rival's economy dead; in Versus the ground kept clear is that circle round the nest and a tile more, drawn once for
    all its guards in `updateDanger`, not a circle round each guard, which reached 5 to 6 tiles out over roads they
    never bite on, so Haulers on them turned back for good: the balance audit of Nov 22 2026) and grows a level every
    `WILD.grow` s (to 3). The rival builds no nearer a nest than
    `aiNestClear()` tiles (`aiSearchSpot`): `AI_NEST_CLEAR` (8) in Colony, `AI_NEST_CLEAR_VS` (6) in Versus, where the
    guards only reach 3 (on the Hollow the Ore off a colony's home ground can all lie that near nests), and in Versus its
    roads keep out of that guarded circle where there's a way round (`roadNestAvoid`: `ROAD_NEST_AVOID`, 30 tiles' cost
    a tile; on Standard Large seed 31 on Active both rivals' only roads to their Crystal ran past nests, were never
    driven, and 6 of 8 games there ran to the cap). Nests send
    nothing by day (`updateNest` keeps the guards up and grows the nest), **in Colony as in Versus** (the owner's call,
    Nov 2026: Colony's daytime raids are gone; packs come only at night, through the exits).
    **A nest fights back** (`MURMUR.alarm`; `nestAlarm`, `nestRally`, `murmurAvenge`; the owner's call of Nov 23 2026):
    hit from out of its guards' reach (`guardKeep`: 7 in Colony, `GUARD_VERSUS` in Versus; a colony building at any
    distance, since the guards never go for buildings on their own), by a warbot, Railgunner, Torch or Arc Caster
    (`hitBuilding`'s `src`), a gun or Bunker shooting its guards (`damageBot` with a source point: `nestShooterAt`), a
    Mortar Pit's shell among them (`shellImpact`), a Missile on or by it (the Silo), the nest raises an alarm on the
    shooter (b.alT until `alarm.last` (20) s after the latest hit, b.alId; the nearer shooter first; its colony told,
    b.alMsg, at most every `alarm.tell` s), only within `alarm.leash` (16) tiles of the nest. Once a second while it's on
    (`updateNest`) its guards, by day or night, and at night the plain packs up within `alarm.packR` (10) tiles (a raid
    with no role or focus: never a strike's, hunt's or form's) take `{ type: 'avenge', target, n, g }`: they bite what
    gets in their way and then the shooter, a robot or a building (to 1 armor; a Wall in the way when walled off), never
    anything in the air or at sea (`nestFoe`; a robot inside a building means the building). The shooter gone, out of the
    leash, or 20 quiet seconds, the guards go back on guard and the packs back to their raid (`murmurAvengeEnd`); none
    goes further than the leash and 3 tiles. Bombers can't hurt the Murmur, so never stir them. Avenging
    guards still count as the nest's guards (`nestGuarding`). Hashed and checked in saves.
  - **Nights** (`murmurNight(t)`: `todNameAt` of the game clock, `TOD_CYCLE` in `js/defs.js`, never the display setting,
    so every device agrees; on a map type with `alwaysNight`, the Hollow, the same windows are **surges**, with a silent
    lull, `murmurLull`, `SURGE_LULL` (60 s) before each). `murmurTick`, once a second: `MURMUR.warn` (40 s) before
    nightfall the dusk warning ("The Murmur are stirring", or "The ground has gone silent"); at nightfall
    (`murmurNightfall`, night `n`) each live nest's network sets out along `branches` branches (`murmurGoals`: power
    within `MURMUR.reach` first, by `chargeWorth`: Generators, Fuel Stations and chargers, Refineries 3, storage holding
    10 Crystal and Fuel 2, any other colony building 1), digging `tiles` that night (up to `cap` in all) over its first
    two minutes (`murmurGrow`, `murmurDig`: a tile at a time toward the goal, wandering a little, stopping 6 tiles short
    of it, under any ground, roads, buildings and Walls, not water, chasms, rock, lava or the tide); `exits` new exits
    open along it (`murmurOpenExit`: on open ground over a tunnel, not a road, building, resource, ramp or a Trade
    Post's ground, on level open ground all round (`exitRoom`: never in a pass it would plug) that a colony's robots can
    walk to (`murmurReach`), 4 tiles from another exit, clear of collapsed ones still shut, off the nest's own mound, at
    least `exitFromBase` (12) from a Command Base and `exitFromBld` (4) from any colony building, about six from the
    nearest, up to `maxExits` a nest), and `waves` packs come up (`murmurWave`, a minute in and again later): one
    through every exit with something of a colony's within `MURMUR.prey` tiles (`murmurPrey`: charge first, then bots,
    then roads; with two colonies or more a building's charge counts times `murmurFair(owner)`, the colonies' mean charge
    over its colony's own clamped to `MURMUR.fair`, 0.5 to 1, so the richest draws them less and their attacks spread
    more evenly: the owner's call of Nov 23 2026; on where tunnels head too, or up to twice for a lean colony, or with
    the pressure by the colonies' mean power, three Standard Large games on Active ran past 90 minutes), `pack` strong, Brutes from night `brutes`, at most `room` up at once (12, and 6 a colony). Night
    raiders (`task.night`) move on to the next thing near them when there's nothing left where they went
    (`murmurOnward`). At dawn (`murmurDawn`) they go back down: into the nearest exit of their nest within
    `MURMUR.retreat` (16) tiles (task `down`), or dig down where they stand (task `dig`). Each [base, per night after
    the first, most] (`murmurBy`), Quiet then Active: tiles [14, 4, 28] / [28, 8, 56], branches [1, 0.34, 2] / [2, 0.5,
    4], cap [36, 18, 120] / [60, 36, 260], exits [1, 0.25, 1] / [2, 0, 2] (at most 2 / 3 a nest), packs [2, 0.25, 3] /
    [2, 0.5, 5], Brutes from night 4 / 2, waves 1 / 2.
  - **Tunnels** (`S.tun`, a tile layer: a nest's slot in `S.mur.nests` + 1; saved, `TYPED_FIELDS`, and in `hashState`
    with `S.mur` and each nest's branches `b.br`) are drawn as raised ridges of heaved earth with violet root-veins, as
    smooth curves: each run of a network between its forks and ends is one curve through its tiles, each tile's point
    nudged off its middle so the ridges wander and then smoothed so they sweep across the grid instead of stepping
    along it (`tunnelRuns`, `tunnelPoint`, `tunnelRun`), the earth in the ground's own colour, tapering where it's still
    digging. Each layer (shadow, flanks, lit side; the veins' haze, glow and bright thread) is the filled outline of
    every run at once (`fillRuns`, `addRunOutline`), broken where a road, track or cliff lies over it (`runPieces`), so
    nothing beads where pieces meet. Zoomed in they're drawn live at the screen's resolution (`tunnelsLive`: past
    1.25 × `TUN_PX` device pixels a tile); zoomed out, and on the minimap, from layers baked at `TUN_PX` a tile (only
    the `TUN_BLOCK` blocks round tiles that changed when `S.mur.ver` changes: `tunnelLayers`, `bakeTunnels`). Faint
    by day and glowing at night with pulses flowing back to the nest along the curves (`drawTunnelGlow`), violet threads
    on the minimap (`minimapTunnels`); exits are art (`drawBurrow`: `tunnel-exit`, re-lit for the time of day), violet
    rings on the minimap, and collapsed ones a caved-in mound fading as it settles (`drawExitScar`:
    `tunnel-exit-collapsed`).
  - **How they're drawn** (`drawCritter`; art from `renderer/b/murmur_moles.js`). Each form true to the others' size,
    but the Brute shrunk to fit the map (`MURMUR_LOOK`, the sprite's width in tiles): Scuttler 0.62, Spitter 0.73,
    Leech 0.81, Brute 0.82, Sapper 0.9, the Harrow 4.8 (eight walking frames, `L.frames`, and its own takes on the
    poses, `HARROW_POSES`: rearing and the slam, flinching, coming up; its body's motion on the frame, `harrowMotion`:
    breathing as it stands, its weight dipping as it walks, the bite's lunge (the `harrow-bite-f0` frame for half a second
    after a blow, read from `u.cd`), the slam's crouch, rise and impact; its walking frames fading into each other,
    `L.blend`; its hindquarters following its shoulders round a turn, bent at the middle, `drawBent`; the Scuttlers on
    its back drawn over it, `drawHarrowRiders`; its crater, the slam's broken ground
    (6 tiles, `HARROW_CRACKS`, the slam's reach) and its dead on the ground, `drawHarrowMarks`; its death,
    `HARROW_DEATH`, `drawHarrowDying` and `drawHarrowDeathFx`; its light pool 7.5 tiles, `L.light`; a pulsing violet ring
    on the minimap), with a shadow turned with it. **How they move** (`murmurGait`, `MURMUR_MOVE`, looks only): the
    game moves a creature tile centre to tile centre 30 times a second, its heading snapping at each corner; what's
    drawn follows that eased (a critically damped follow, `smoothDamp`: the corners rounded, starts and stops eased,
    every frame between the game's steps moving; the Harrow about a quarter of a tile behind, the rest a tenth), its
    heading swinging round eased at each form's own rate (the Harrow at most 1.4 radians a second), along the way it's
    going while it walks and to where the game has it face when it stands. The walking frames go by the distance
    walked (`stride`, tiles a cycle), so the feet keep to the ground at any game speed, and settle on a stance when it
    stops; with each step its weight rolls side to side, its shoulders swing and it dips (`sway`, `yaw`, `bob`: a
    Scuttler's quick lope, a Brute's heavy plod, a Leech rippling), the Harrow leaning out of its turns. A tap picks
    a creature where it's drawn (`murmurDrawnAt`, in `unitPickD`), its light pool lies under it there, and a Harrow
    that dies settles from where it was drawn onto the spot the game laid it (`harrowFellFrom`). Nothing of it is
    kept in the game or a save. Four walking frames each, and the forms' actions
    as loops timed by `u.poseT` (`MURMUR_POSES`, `murmurFrame`): the Leech feeding (`u.pose` `feed`: the star pulsing,
    the sac swelling), the Spitter spitting (`spit`: wind-up, the spit, recoil, recovering), the Sapper digging in
    (`dig`), under the ground (`under`: only the heave of soil shows) and coming up (`up`: the ground bursting, played
    once). The sprites are rendered hungry; each has a glow image (`<key>-glow`) added over it as bright as it's charged
    (`u.charge`, 0..1; none kept, as in an older save: 0.75), stronger as the light goes, breathing slowly (the Leech's
    quick throb while it drinks, the Spitter's pouches flaring as it winds up, the heave's crystal chips glinting:
    `murmurGlow`). At dusk and night each throws violet light on the ground round it, as bright as it's charged
    (`drawMurmurLights`), and the lamps and the glow of a building a Leech drinks beside dim (`drunkLight`). A Sapper under
    the ground shows only where the colony on this device can see it (`colonySees`: within `SIGHT_R`, 6 tiles, of any of its
    or its allies' buildings, bots or streetlamps; watching with no colony of your own, everywhere), and so does the fresh
    ridge it leaves behind it (`sapperTrails`, `drawFreshRidges`: kept as it goes, drawn like the tunnels; once it's
    through, the sim's tunnel takes over). The Spitter's volley (`addFx('spit', x, y, { tx, ty })`: the shards flying to
    the target, `drawSpitFx`) and its hit (`'spitHit'`: eight frames, turned the way the volley came, `drawSpitHitFx`)
    are effects; a building it has shorted (`b.shortT` > `S.time`) has its gun dark and charge crawling over it
    (`drawHeadDark`, `drawShortArcs`) and no searchlight. Their art loads only in a game with them (`ensureMurmurArt`,
    from `applyBiome`, with their re-lit sets: `MURMUR_TOD_KEYS`, `todMurmurAdd`); in the single file it's a bundle beside
    the page (`dist/murmur.js`). Fields the drawing reads and doesn't find (an older save, a Quiet game) fall back to
    today's walk.
  - **Counterplay.** Turrets, garrisons and warbots treat creatures as enemies; a creature battering a building marks it
    raided (`P.raided`), so forts round it answer (`garrisonDefense`). Warbots **collapse an exit** (`MURMUR.exitArmor`, 30;
    `collapseExit`: gone, nothing opens within 3 tiles for `MURMUR.shut`, 15 min, `S.mur.shut`; `stats.collapsed`) and
    **clear a nest** (`clearNest`: its hoard spills as loot, its creatures scatter, its exits close and its network dies
    back from the tips, `murmurDieback`). Nothing can be built within `WILD.clear` tiles of a nest. The exit's panel says
    what it is, whether its Murmur are up, where its nest is and how to deal with it.
  - **The rival AI** (`aiMurmur`): by night its Command Base keeps two warbots home; it collapses exits within
    `AI_EXIT_NEAR` (12) tiles of its buildings (3 warbots and more for the creatures round it), and by day, with no night
    due and its attack threshold and `AI_NEST_SPARE` (4) more warbots, strikes the nearest nest within `AI_NEST_REACH`
    (26) tiles (`aiMurmurStrike`: from the garrisons in reach, or from further off to a rally flag beside it that comes
    down with it, as the Army's Attack does). **A nest on what it's running out of comes first** (`aiNestRiches`): the
    Ore and oil within `aiNestClear()` tiles of a nest (and of no other), on its own ground or no-one's, count once the
    Ore it can still get at away from every nest is under `AI_NEST_ORE` (150), and the oil under `AI_NEST_OIL` (60)
    where oil is its Fuel (no Bio Farm at work: in the Hollow, always); the nest holding most of what it lacks, within
    `AI_NEST_RICH_REACH` (34) tiles, goes before the nearest, its rear garrisons send every warbot they hold to the flag
    (`rear`, as for a march), and while it hasn't enough it masses for it (`P.massFor`: the army target rises and its
    Outposts give up their keepers). (On the Hollow, once the home Ore and seeps were worked out, everything left lay
    2 to 5 tiles from the flank caverns' nests; striking only the nearest nests, which guarded nothing, both computer
    colonies ran dry of Alloy and Fuel at half an hour with ten warbots each, and Medium seed 11 never ended.)
    The Murmur never call its army home (`wildHit`) or count as an enemy army.
    Where the Murmur cut its power (`P.murCut`, see below) with no gun over it, it wants one Pulse Turret more and
    sites it a couple of tiles from what they cut (`aiMurCut`).
  - **Their craft (Active only; Quiet keeps the plain packs: the owner's call).** `MURMUR.craft` in `js/defs.js`, the
    section after `murmurWave` in `js/sim.js`. Plans (`S.mur.plans`, saved, checked by `checkSave`, in `hashState`): at
    the dusk warning `murmurDusk` makes one for each colony (`murmurPlan(p, n, round)`): the target is the weak spot
    (its building scoring most on charge `chargeWorth`, Bloom-vein lure, being alone, out of every colony gun's reach
    with 3 to spare (`murmurGuns`/`murmurGunAt`: `gunReach` of every colony building, made once a tick), where they fed
    and not where they were killed, within the network's reach). The rally point is outside the colony and close
    to the target. On each wave, the planner checks paths from live exits to the rally and from the rally to the
    objective. A blocked route can send the pack to another rally point or make it withdraw. Unassigned exits may
    send an independent pack if it has a route to nearby prey. A dusk watcher (task `watch`) marks the initial
    approach and goes down after nightfall.
    The first wave can send a feint from a reachable exit after night `feintFrom`. It records armed defenders
    covering the main target. If one of those defenders moves to the feint and overall coverage drops, the main
    pack can go early. A defender who was already there does not trigger the strike. The main pack otherwise
    proceeds once the feint ends or `feintWait` elapses.
    `murmurPlansTick` launches once all are physically at the rally, or after a wait with at least two-thirds
    present. Stragglers go back down. `murmurLaunch` favors cuts to fuelled chargers that lack a backup, working
    generators with dependent factories, and active Maglev Terminals. A Leech, Scuttler or Brute cuts power while
    the main group holds its position (`role: 'cut'`, `murmurCutStep`). When the first cut succeeds, the cutters
    are gone, or `cutWait` expires, Brutes batter the assigned target and Scuttlers spread out to hunt nearby.
    A cut building stays out until dawn or repair (`b.murCut`). Nearby lamps and road glow fade (`murmurDarkAt`).
    A strike that's down to `half` of the number it set out with goes back down (`murmurPullBack`, task `back`).
    If night has enough time left, survivors that reached an exit can regroup for another strike. On the way in and about, night
    creatures route with the guns' cover as a cost (`routeOpts` `coverMap`: `murmurGunMap`, every 15 ticks; findPath
    adds `COVER_COST` there), `murmurPrey` scores what a gun covers 6 a gun lower, and Scuttlers scatter `scatterFor` s
    when `scatterN` armed warbots are within `scatter` tiles (`murmurScatter`, `murmurFlee`; not again for
    `scatterCd`). One killed on Active leaves no blast or fire (`killBot` → `murmurBody`): a body in `S.mur.dead`, which
    the nearest Scuttler or Brute within `dragR` (the Leech, Spitter and Sapper keep to their own work) drags (task `drag`, at `dragSlow`, `u.drag` drawn behind it) down the nearest
    exit (a guard, into its nest); one nobody comes for sinks after `bodyLast` s, and all at dawn. Memory
    (`S.mur.mem`: `kill` and `fed`, each up to `memMost` [x, y, weight], merged within 3 tiles, × `memDecay` each
    nightfall, gone under 0.3; `murmurRemember`, `murmurMem` within `memR`): a creature on a strike killed by a gun or
    warbot (`u.hitX`/`hitY`/`hitT`, set by `damageBot`) adds a `kill` there; a colony robot they kill, or a building
    they cut, a `fed`. Exits open away from the guns and the `kill` memory and toward tonight's rally points; plans and
    `murmurPrey` steer by both. Messages, in the colony's voice: the watcher, `Power lost at your …`, `Contact
    withdrawing underground…`, `The Murmur are up again…`, `Second contact, far side…`. Dawn clears the plans, the
    dark and the dead.
  - **Their other forms (Active only).** `leech`, `spitter`, `sapper` in `BOTS` (wild; `drain`, `spit`, `sap`), numbers in
    `MURMUR.forms`, the section after the craft in `js/sim.js`. From each form's night `from` (a mission can bring them
    sooner: `S.mur.formsFrom`, and `formsAll` for all three whatever the target), a plan's wave brings at most one of
    each from an exit that supplied the main pack (`murmurFormsFor`: the Leech where there's power to cut, the Spitter and
    the Sapper where a gun or Wall of the colony stands within 8 tiles of the target, `murmurDefenceNear`), gathering
    with the pack. At `murmurLaunch`: the Leech takes the cutting (role `cut`): there it feeds (`murmurFeed`, pose
    `feed`, `u.charge` up by `rate` a second; the building is cut and stays dark while it feeds, a Fuel every
    `fuelEvery` s and `bat` a second off each bot charging in it), and full (or its building gone) goes home (task
    `carry`, `murmurCarry`; whatever brings one down, `murmurDeliver`: its nest's `born` moves `grow` × charge s
    back, so it levels sooner). The Spitter (role `spit`, `murmurSpitStep`) goes in with the Brutes for the nearest gun
    or Wall within 12 tiles of the target, stops `range` tiles off, and spits every `every` s while its charge holds
    (`cost`, back at `regen`): pose `spit`, `u.fx`/`u.fy` its target, fx `spit` (`tx`, `ty`) and `spitHit`;
    `murmurSpitHit` takes `damage` armor (a Wall or Gate twice that, and can go; anything else not below 1), marks the
    colony raided, and shorts a gun out (`b.shortT`, `short` s: `shorted(b)`; Pulse Turrets, Minigun Nests and Mortar
    Pits don't fire meanwhile, their panels say so). The Sapper (role `sap`, `murmurSapStep`) digs in where it stands
    (pose `dig`, `dig` s), goes under (pose `under`, `u.under`: `aloft` counts it out of reach, so `damageBot` does
    nothing, and `nearestEnemyBot`, `foeReach` and the guns' and warbots' targets leave it out) straight for a tile by
    the target at `speed`, every tile it passes (that can be tunnelled) becoming its nest's tunnel (`S.tun`, so exits
    can open there), comes up (`up` s, pose `up`: open to a strike, not striking back) and then fights as a Brute
    does. Every form keeps `u.pose` ('walk' otherwise), `u.poseT` and `u.charge` (its glow); saved, checked by
    `checkSave`, in `hashState`. The drawing reads those fields (`drawCritter` with `MURMUR_LOOK`, `murmurFrame`,
    `murmurGlow`; a Sapper underground shows, and can be tapped, only where this device's colony sees it:
    `murmurInSight`; `enemyBotAtTap` never picks one). Repair brings a cut building's power back
    (`doFix` at full armor → `murmurPowerBack`; a cut dents it so it can be repaired; `stats.powerBack`). Kills of
    each kind are counted (`S.mur.slain`). The rival: warbots to a rally flag where an underground Sapper will come up
    (`aiMurmur`, one at a time, called home after 40 s: `P.sapRally`); a shorted gun counts as a place to cover
    (`P.murCut` → `aiMurCut`, another Pulse Turret there). Missions: *What Comes Up* (First Contact).
  - **Bolder as the game goes on (Active only; Quiet is as it was).** `MURMUR.bold` in `js/defs.js`, the section after
    `murmurDeliver` in `js/sim.js`. **Threats** (every game on Active, missions too): an armed robot (`isArmy`, `botArmed`,
    out in the open) within `threatR` (5) tiles of a night creature, or a robot that hit it in the last `hitFor` s, is
    never walked past (`murmurThreat`, from `updateCritter` before anything else of a raid or rally): it weighs its pack
    within `packR` tiles (`w`: a Scuttler 1, a Brute 4, a Leech 0.5, a Spitter 1.5, a Sapper 3) against the armed robots
    within 4 tiles of the robot (health / `robotW`, 4: a warbot 3) and the guns covering it (`gunW` each); with `engage` (1.5) times as much
    it fights it (`task.thr`, until `thrT` or it's dead, inside or out of reach), else it falls back 5 tiles for
    `avoidFor` s (`task.scat`, as the craft's scatter; `task.av` counts it) and comes on again; fallen back `avoidMost`
    times it carries on past it, and hit after that (in the last `hitFor` s) it fights. The Leech, Spitter and Sapper keep to their parts: they turn only
    on a robot that just hit them, and never fall back. Not the watcher, a feeding Leech, a Sapper digging in or under, or one going home. **Pressure**
    (`murmurBold`: Active, and not in a mission unless it sets `bold`): `murmurPressure(p, n)` is 1 for the first nights,
    then from `nightFrom` (3) 1 and `perNight` (0.25) for that night and each after (1.25 on the 3rd, at most `nightMost`, 2.2) times colony p's power
    (`murmurColonyPower`: its finished buildings and twice its armed robots, once a tick) over `powerRef` (40), clamped
    to `powerMin` (0.6) to `powerMost` (1.6) (`murmurPowerMul`), and never under 1: a small or beaten colony draws them
    less, and gets fewer hunting teams. It scales a craft wave's packs (`murmurPack`, Brutes a quarter), how many may be up at
    once (`murmurRoom`: `room` × the mean pressure on the colonies still in), a nest's open exits (`murmurMaxExits`: one
    more from `exitNight` 4, two from `exitNight2` 6; the Hollow's Colony cap follows it) and the waves
    (`murmurWaves`: a third from `waveNight` 4, at 175 s into the night). A creature done at its strike's objective (a
    Brute that battered it to 1, a Scuttler with nothing to catch there for `idle` s) goes on through the colony
    (`murmurLoose`, role `loose`: a Scuttler after the nearest unarmed robot out of the guns' reach within `quarryR` (6) tiles,
    `murmurQuarry`, else `murmurPrey`; `murmurOnward` likewise every 8 s). **The hunt** (`murmurHunt`, from `huntFrom` 4;
    a mission can bring it sooner with `S.mur.huntFrom`): every `huntEvery` (40) s of the night, from 70 s in to 40 s
    before dawn (`S.mur.huntAt`, `huntSeq`), each colony gets `teams` (base 1, half a team a night, at most 4) teams of
    `teamN` × the pressure (a Brute leading from `teamBrute` 5) at its weak points (`murmurWeak`: no gun within reach with
    a tile to spare, no armed robot within 6 tiles, not a Command Base, Wall, Gate or Viaduct nor anything a plan or team
    is after; scored on power they can cut, charge, sites, being alone, the `fed` and `kill` memories), each from a
    different exit within `huntR` (40) tiles of the colony's buildings with a route there (none near, no hunt: the
    counter). A team member (role `hunt`, `murmurHuntStep`): a Scuttler cuts the power there (`murmurCut`), any of them
    bites a site; then it fights as a strike's main pack does. The colony is told once a night (`P.murHunt`). **The
    horde** (`murmurHorde`, from `hordeFrom` 5): a plan in its strike (phase 2) gets `hordeN` × the pressure more
    (every third a Brute) every `hordeEvery` (35) s (`pl.hordeAt`, added to `pl.n0`) up the exit nearest its target with
    a route, until 30 s before dawn; its colony is told once (`pl.hordeMsg`). New state is saved, in `hashState` (only
    when set, so a game on Quiet hashes as before) and checked by `checkSave`. The rival copes as it did: it collapses the
    exits near its land (`aiMurmur`), which is what starves the hunt and the horde. Taught in *What Comes Up* (First
    Contact: `bold`, the hunt from the second night, and a goal to collapse an exit near the colony). Test:
    `lh/murmur-smart-test.js`; measuring: `lh/murmur-smart-measure.js`, `murmur-smart-batch.sh`, `murmur-smart-sum.js`.
  - **The Harrow, the behemoth (rare and late).** `harrow` in `BOTS` (wild, `behemoth`), its numbers in `HARROW` in
    `js/defs.js`, the section after the Sapper's in `js/sim.js` (`spawnHarrow`, `harrowTick`, `harrowSlam`,
    `harrowFurrow`, `harrowBatter`, `harrowPath`, `harrowTarget`, `harrowDied`, `harrowDown`, `harrowMound`,
    `harrowRoll`, `harrowNight`, `harrowMarks`), `aiHarrow` in `js/ai.js`. The biggest of the Murmur, drawn 4.8 tiles
    across (its body about 3.6 by 2.4). **When it comes:** (1) the Hollow: the Deep's mound under `mound` (a quarter) of its
    armor (`updateNest` → `harrowMound`): two burst out of it, 4 tiles out toward each colony's Command Base, one for
    each colony, once a game (`S.mur.hw.mound`); (2) a long game on Active (not the Hollow, not a mission unless it sets
    `harrowRoll`): at the dusk warning of night `rollNight` (6, about 70 minutes in: confirmed by the owner, Nov 21
    2026), one roll from the seed (`hash2(S.seed, …)` < `chance`, 0.5: `S.mur.hw.roll` 2, or 1 for no), and on a
    hit a seeded night in `nights` (6 to 8, `S.mur.hw.night`); at that nightfall (`harrowNight`) it comes up through the
    exit of the nest grown most nearest its colony (or 4 tiles out of the nest), at the colony holding most charge
    (`chargeWorth`), once (`S.mur.hw.done`); (3) `spawnHarrow(x, y, p, { nest, noEscort, quiet })` for missions and the
    campaigns (CAMPAIGN.md, CONTINGENCY.md), and a mission's `S.mission.harrowAt` (*The Harrow*). It needs the Murmur
    in the game (`S.wildlife`); its pack and riders need a nest left. **Coming up** (pose `up`, `up` s): a cave-in
    crater (`S.mur.craters`, drawn `crater` s) crushes what's within 2 tiles (Walls, roads, track and pipes) and stays
    open as a tunnel exit of its nest (a `burrow` with `b.crater`, on the nest's tunnel: packs use it on later nights,
    warbots collapse it like any other; none when no nest is left to own it), and its
    pack (`escort`: 6 Scuttlers, 2 Brutes) comes up raiding the Command Base; every colony is told, its target loudest
    (`sfx('harrow')`), and the music goes to Night Murmurs (`musicMood`). **Its walk** (task `harrow`: `p`, `tb`,
    `ph` 'up' | 'go' | 'slam', `path`/`pi`, `re`, `slamAt`, `born`): at `speed` (Worker × 0.45) along its own route
    (`harrowPath`: A* over open ground and fords only, round cliffs, water and lava, through buildings), to what its
    colony holds the most charge (`harrowTarget`: `charge` per point of `chargeWorth`, the Command Base +2, less `far`
    a tile; re-picked every `repath` s; another colony's when its own has none); what stands on its route it batters
    (`harrowBatter`: `smash` armor every `every` s, a Wall or Gate twice that; it feeds, `feed` health back, on a
    building of charge 3 it wrecks); a Command Base, Keep, megastructure or Arrival City only down to `floor` (half)
    of its armor (`harrowSpares`, `harrowFloor`), then on to the next. A robot within `reach` (2.1) takes `bite` (10) every
    `every` s. **The furrow** (`harrowFurrow`, each tile it enters): its tile and the 8 round it lose their road (not a
    bridge or tunnel), track, pipe and plans, and become its nest's tunnel (`S.tun`). **The slam** (`harrowSlam`,
    `ph` 'slam', pose `slam`: rearing `rear` s, then the blow): every `slamEvery` s with `slamMin` of a colony's robots
    and buildings within `slamR` (3) tiles of a point 1.2 ahead of it: robots take `slamBot` (6) and are stunned
    `stun` (3) s (`stunT`, as a Quake's), Walls and Gates go, other buildings lose `slamBld` (25), roads, track and
    pipes are torn up, `drop` (2) of its `riders` (6) jump off as Scuttlers raiding its target, and the broken ground
    is drawn 20 s (`S.mur.cracks`). **Its hide** (`damageBot`'s `small`): small arms do `small` (a quarter): warbots,
    Bulwarks, a Railgunner's sidearm, Skirmishers, Pulse Turrets, Bunkers, Minigun Nests, a train's guns; the rest in
    full; a Missile `missile` (60). Shots reach its body's edge (`r`, 1.2: `nearestEnemyBot`, `armyInRange`). A heavy blow (6 or more) makes it flinch (pose `hurt`). **Dead** (`killBot` →
    `harrowDied`): no body to drag; it dies on screen over about 3.4 s, looks only, timed from the husk's `t`
    (`HARROW_DEATH` in `js/render.js`: staggering, its light stuttering and cracks of light racing over its plates; at
    0.9 s its spires shatter, shards flung out; it topples and at 1.9 s comes down with a thud, a ring of dust and the
    screen shaking, `fxShake`; at 2.8 s its core bursts in a violet flash and shockwave and goes dark; the sound,
    `sfx('harrowdown')`, timed with it), then lies `husk` s (`S.mur.husks`, the dead art), its riders scatter home, a Crystal
    hoard of `loot` (40) spills (`addLoot`), the colony whose army stood nearest is credited (`stats.harrows`), and
    `S.mur.slain.harrow` counts. After `stay` (15 min) up it goes back down (`harrowDown`, a crater). **The rival**
    (`aiHarrow`, at the top of `aiMurmur`): with one going for it or within `aiReach` (30) tiles, one rally flag
    (`P.hwRally`) a few tiles ahead of it on the way to what it's after (by that, once it's within 10), every warbot it
    can spare sent there (the rear too), the flag moved with it until the fight is on, `P.massFor` raised to `aiNeed` + 4,
    and no exit or nest strikes meanwhile; the flag comes down when it's gone. Saved: the task, `u.riders`, a crater exit's `b.crater`, `S.mur.hw`,
    `craters`, `cracks`, `husks` (checkSave; hashState). Mission: First Contact's *The Harrow*. Tests:
    `lh/harrow-test.js` (the kit).
- **Research** (`TECHS` in `js/defs.js`, `startResearch`/`updateLab` in `js/sim.js`): a Research Lab (staffed)
  researches one upgrade at a time, cost paid on start (Cancel refunds), progress `dt × labPace` (the colony's `mult` without Power Tools) per staffed Lab. Upgrades:
  Cargo Racks (`botCarry`: Haulers +1, trucks and Tankers +2, Road Trains +6, Freight Trains +8, ships and Maglev Pods +1), Long-life Cells (`CELLS`: `drainMul` 0.7 on the move, at work and running a building, chargers 50% faster (`chargeMul`) and 50% more charge from each Fuel (`fuelEnergy`); the old Fast Charging upgrade is folded into it), Rapid Paving, Sentry Optics (`turretRange`,
  `shotsPer`), Turbo Motors (`speedMul`: ground and rail bots; ships and aircraft move on their own speeds), Power Tools (`mult` × `TOOLS_MUL` 1.1, held in `P.tools`; research and refits go by `labPace`, without it; a save from before Dec 10 2026 has its 1.15 turned into 1.1 on loading), Nanite Repair (`naniteRepair`).
  Research under way (`P.research`: key and progress) is in hashState and checked by checkSave.
  **The Upgrades setting** (`UPGRADE_LEVELS` in `js/defs.js`; `opts.upgrades` → `S.settings.upgrades`): `'off'`, `'lab'`
  or `'full'` (the Lab and the Refit Works). `labOn()` reads it (on for both); a mission's own `lab` flag
  wins; a save without it reads as before (Colony on, Versus off). Custom Game keeps one per mode (`UI.menu.upgrades`
  `{versus, colony}`: `menuUpgrades`), Observer its own (`WATCH.setup.upgrades`, default Off), multiplayer sends the
  host's (`mpSettings` → `mpGameOpts`). `TECHS` and `REFITS` are part of `gameVersion` (js/net.js), so builds whose
  upgrade tables differ show as different versions in the lobby.
- **The Refit Works** (`BDEFS.works`, Defend tab after the Repair Station, key `E`; 8 Cement, 6 Alloy, 3 Chips; staffed;
  `refit` flag: buildable only while `refitOn()`, which is Upgrades on Full with `warOn()`, or in a mission its own
  `refit` flag (`S.mission.refit`: War's *Standing Orders*, whose last two goals build a Works and refit the Warbots to
  Mk II, with the goods for both in its setup; the rival doesn't refit in a mission); docs/upgrades-plan.md phases 2,
  3 and 5). **Versus starts Off** (the owner's call at the rollout, Dec 10 2026); Full is a pick in Custom Game,
  Observer and the lobby. Its own one-at-a-time queue per colony, apart from the Lab's: `P.refit`
  (`{ key: kind, t }`) and `P.refits` (`{ kind: tiers done }`). `startRefit`/`cancelRefit`/`finishRefit`/`updateWorks` in
  `js/sim.js`, orders `refit` and `cancelRefit` (js/orders.js): paid on start, all back on Cancel, progress `dt × labPace`
  per staffed Works (two, twice as fast), staffed only while a refit is under way. A finished tier holds at once for
  every robot of the kind (`finishRefit` adds the health it gains to those out, and the armor a defence gains to those
  standing) and every one built after (`addBot` via `refitHp`; a defence's `armorMax`).
  **Tiers** (`REFITS`, `REFIT_MK`, `REFIT_COST`, `REFIT_TIME`, `REFIT_ORDER` in `js/defs.js`): each kind's `mk` list
  (Mk II 4 Chips, 6 Alloy, 4 Crystal, 75 s; Mk III 8, 10, 8, 120 s; the Warbot's Mk IV 10, 12, 10, 150 s) and each stat
  by tiers done, read by `refitVal(p, kind, stat)`: Warbot `hp` 12/15, `fire` (reload × 1/1.15 from Mk III: `gunCd`),
  `mag` 10/15 (`botMag(k, p)`), `bld` × 1.25 at Mk IV (`gunBld`); Bulwark `shield` 40/55, `regen` 4/6, `down` 8/5;
  Torch `tank` 12/16 (`botTank(k, p)`), `cone` 0.5/0.62, `fort` 1.6/1.92, `blast` × 0.6; Skirmisher `hp` 9/11, `dash`
  6/4.5; Arc Caster `cells` 10/14, `per` 5/7, `jumps` 3/4; Railgunner `charge` 0.8/0.6, `reload` 5/4, `range` 5/5.5
  (`botRange`). **The colony's kinds** (phase 3; a kind covers the robot types in its `types`, `REFIT_OF` maps a type to
  its kind, `refitName` names it): Workers `hp` 5/8, `off` × 1.25 off roads (`moveAlong`); Haulers `hp` 5/8, `road` × 1.1
  on roads; Trucks (Freight Truck, Tanker, Road Train) `wear` 3/2 a tile (`wearRoad`; a Road Train's 8 scales the same,
  to 5), `hpMul` × 1.5 (8 → 12, Road Train 14 → 21), `blast` × 0.6 (a Tanker's); Freight Trains `fitRate` × 2 and `upCost` × 0.75 for their upgrades (`trainFit`, `trainUpCost(k, p)`, each
  good rounded, at least 1), `accel` × 1.2 for speeding up and braking (`trainBt`, a Long Train too); Aircraft (Cargo
  Plane, Vulcan Bomber, Airship) `burn` × 0.8 (`fuelBurn`, also `flightFuel`), `hpMul` × 1.25, `bomb` × 1.25 (a bomb's
  hit on its target: `bombImpact`); Ships (Container Ship, Tanker Ship, Ferry) `burn` × 0.75, `hpMul` × 1.3 (rounded),
  `seats` 6/8 (`ferryCap`); Defences (`blds`: every `DEFENCE_TYPES` building) `reach` +0.5 for Minigun Nests, Mortar
  Pits and Flak Guns (`REFIT_REACH`, added in `auraRange`) and Sentry Optics for Pulse Turrets (`finishRefit` sets
  `P.tech.sentry` at Defences Mk II), `armor` × 1.25 (`armorMax`, read by repair, Nanite Repair, a Keep's mending, the
  armor bars). **Sentry Optics** is the Works' on Full: `labTechs()` leaves it out of the Lab's list there, `startResearch`
  turns it down, the rival's `aiResearch` skips it in its doctrine's order (a Warden goes on to Nanite Repair), and
  `sentryRefit` gives a colony that has it (a save from before, or research under way when saved) Defences Mk II on
  loading. With the Lab only it stays the Lab's. **Hidden kinds**: `refitShown(k)` leaves a kind with a `yard` (Freight Trains:
  `station`, Aircraft: `airfield`, Ships: `port`) out of the Works' and the Upgrades panel's lists where that building
  can't be built (`bpAvail`, `worldBan`), unless it is already refitted or under way. **Marks**: `drawRefitMark` (js/render.js) draws a gold chevron for each
  tier (`refitTiers(u)`) by a robot (aircraft in the air layer) or a defence, from 14 px tiles up (ART_GUIDE "Refit
  marks"). `P.refit` and `P.refits` are hashed (`-73`) and checked by checkSave (a known kind, no tier past the
  last); a save without them has none. The rival builds and uses it too (below). Art: its own render
  (`renderer/b/works.js`, `buildings/refit-works@0/1.webp` and the re-lit versions, `works@0/1` in the manifest and
  `TOD_KEYS`; ART_GUIDE Batch 52); `drawWorksSparks` (js/render.js) flickers its welding arm while it refits. Without
  art the code Repair bay is drawn with `drawWorksMark` (a striped gantry and claw) over it.
  **The Upgrades panel** (`Shift+I`, `openUpgrades`/`refreshUpgrades` in `js/ui.js`; **All upgrades** on a Lab's or a
  Works' panel): the Lab's research and progress, the Works' refits (orderable there), and how many Freight Trains
  are upgraded with a link to the Trains panel. (`U` stays Your robots; `Shift+U` the Trains panel.) Test:
  `tools/refit-test.js` (each stat on robots out and new, Cancel, a second Works, Sentry Optics with the Works on and
  off, saves, the fingerprint, two devices in lockstep); `tools/refit-mission-test.js` (Standing Orders' Works goals
  played through at three levels, a save mid-refit). **Allies** each have their own research and refits (`P.tech`,
  `P.refits` are per colony): nothing is shared.
  **The rival researches** with the Lab on (`AI_LAB`, `aiLabWant`, `aiResearch` in `js/ai.js`; not on Easy): from
  `AI_LAB.from` with a Foundry and Chip Fab built, a Lab as a plan entry (its site waits for Alloy and Chips like a
  turret's), then the next tech in its doctrine's `AI_LAB.order` as soon as it holds the cost (Crystal and Cement with
  `AI_LAB.spare` besides). Short of Alloy or Chips it saves (`P.labNeed`): the Foundry rests (army ≥ `AI_LAB.army` and
  `AI_LAB.ahead` times its rival's: resting while merely level stalled its army; the Architect's `AI_LAB.aheadBy`, 1, merely level), the Ammo Plant rests, the Chip Fab makes up to the cost, for `AI_LAB.rest` s;
  then `AI_LAB.wait` s before it tries again. Never while starved, short of Fuel, called home or under half its rival's
  army (`aiLabCalm`). `P.labT`, `P.labNeed` are hashed and checked. Test: `tools/research-lockstep-test.js`.
  Its Lab (and Works) site goes up past the plan's cap on sites (`upCap` in `aiThink`: room for that one site alone; under
  the cap it waited behind the colony's other sites to 10 to 12 minutes), is not cancelled as stuck for 7 minutes (as a
  Silo's), and while it saves (`aiUpNeed`) no other site that costs Alloy or Chips goes up but its forts and defences
  (`aiAffordable`), and its Foundry makes no Bulwarks, Torches or answers (`labRest`).
  **The rival refits** on Full (`AI_REFIT`, `aiWorksWant`, `aiRefitPick`, `aiRefit`; not on Easy): from `AI_REFIT.from`
  with a Foundry and Chip Fab built (an Architect once its Lab stands), one Works as a plan entry; then the next kind
  `aiRefitPick` names, paid and saved for as research is (`P.refitNeed`; research and refits are saved for one at a
  time, whichever came first). Only kinds it fields (`AI_REFIT.fields`, and `refitShown`), only while settled and with an
  army of `AI_REFIT.army` and at least `AI_REFIT.even` of its rival's (`aiRefitCalm`). Counters first: against a Bulwark
  clump (`aiBlob`) Arc Casters, then Railgunners; against a foe's Vulcan Bomber or Airfield its defences. Then its
  doctrine's list (`AI_REFIT.order`; a kind listed n times is wanted up to Mk n+1): the Herald Warbots, the Salvager
  Skirmishers, the Warden defences and Railgunners, the Architect Haulers, trucks, trains and Workers, the Steward army
  and colony in turn. **Freight upgrades** (`AI_LOGI`, `aiFreightUps`, any Upgrades setting): once its railway runs and
  from `AI_LOGI.from`, while `aiRefitCalm`, a container yard on each of its two stations, then a Long Train for each of its
  trains that is not a Streamliner, one at a time, with the Crystal and Cement in hand (the yard takes the rest as it
  comes). `P.refitT`, `P.refitNeed`, `P.logiT` are hashed (`-80`) and checked. Bench: `tools/warlord-bench.js` takes
  `BENCH_UPGRADES=off|lab|full` and `BENCH_OPP=rival:DOCTRINE` (colony 1 a plain computer rival), and logs research,
  refits, yards and Long Trains (`ups`).
- **Planetary events** (`EVENTS` in `js/defs.js`, `updateEvents` in `js/sim.js`; new-game option; in missions only with
  `events: true`, as in Trade Winds, whose setup brings the first one forward with `S.nextEvent`): the
  first after 8 minutes, then one every 5–8 minutes (2–3 in a mission, `MISSION_EVENT_GAP`), never one of the last two
  again, most with a 20 s warning. **Dust
  storm**: bots at `DUST_SPEED` (⅔) and every missile grounded (`missileBlocked`, `nukeBlocked`). **Ringfall** (a meteor
  shower, pieces of the planet's Ring; type `'meteor'`):
  `METEOR_HITS` strikes on each colony's share (mirrored with two players, turned with three: `meteorPlan`; in open space,
  The Ring and Orbital platforms, `spaceRingfall`: only pieces on a course for ground are planned, each on solid ground clear of
  the edge (`ringfallSpaceOk`: ground all round, no drawbridge strip or control box within a tile, no Trade Post ground, for
  the strike and its twin), half of them near the base; each strike on Orbital platforms leaves up to `ORBITAL.ringfall` (4)
  tiles; drawn streaking in long and low from the backdrop, white-hot, with misses burning up over the void, `drawSpaceRingfall`,
  and a ring of dust in place of smoke, fx `spacedust`), each
  cratering roads (re-planned at once if the Cement allows), denting buildings and bots (never below 1 armor) and
  leaving a rich Ore or Crystal deposit (Uranium sometimes in a Nuclear race; a piece that would lie on a Trade Post's
  ground lies just off it instead, `calmSpill`); it ends "Ringfall over. Fresh Ore and
  Crystal in the strike zones. Listen for the Murmur." (its last words only where the Murmur are in the game, never on
  Lunar). **Solar flare**: battery drain ×
  `FLARE_DRAIN` (2). **The *Wren*** (the trader ship, type `'trader'`; its card shows the name in italics,
  `EVENTS.trader.html`, and one of its 31-year-old cargo lists, `WREN_CARGO` by the event's number): 75 s; as a rule it takes raw goods only and brings finished goods only (`traderOffer`:
  the raw good of `WREN_TAKES`, Stone, Fiber, Ore, Crystal or Crude, you hold furthest over `TRADE_KEEP`, for the finished
  good of `WREN_BRINGS`, Cement, Alloy, Chips, Fuel or Ammo with a war on, you hold least of against it) at `TRADE_BONUS`
  (1.3×) its worth. On about one visit in four (`WREN_RAW_CHANCE` 0.25, rolled for each colony in `startEvent` from the
  visit's seed) it makes its older offer instead (`wrenRawOffer`, the offer marked `raw`): the raw good of `TRADE_GET`
  (Ore, Crystal, Stone, or Crude once you have an Oil Pump) your land is closest to running out of (stock plus what's in
  the ground on your land, against `TRADE_LEFT`), for a good of `TRADE_GIVE` you hold well over `TRADE_KEEP` of (never
  Chips, Ammo or Missiles, nor a made good for its own ingredient), at the same 1.3×; with nothing to spare for it, the
  usual offer. The AI takes either deal when `short` (of the finished good it brings, or its land of the raw one). (From
  Nov 18 to Nov 20 2026 it brought finished goods only; the owner brought the raw offer back now and then.)
  An event card under the top bar shows it with a countdown, the Trade button and which kind of deal it is.
- **The Bloom tide** (the owner's spec, Dec 12 2026; `BLOOM_TIDE` in `js/defs.js`, `tideStart`, `tideTick`, `tideRise`,
  `tideAt`, `tideClear`, `doTideBurn`, `tideNode` in `js/sim.js`; the rival's `aiTide` in `js/ai.js`; `drawTide`,
  `drawTideMinimap` in `js/render.js`): only on the Bloom (biome `alien`), with Planetary events on and the **Bloom tide**
  Rule (`UI.menu.bloomtide`, on by default, shown only with events on; `opts.bloomTide`, carried in the lobby's settings);
  never in a mission but Under the Bloom, whose setup starts it (`tideStart(240)`). Its own clock beside the other
  events (`S.bt`: `next`, `n`, `warned`, `id`, `v`, `ps`): the first at `first` (690–750 s, from the seed), then every
  `gap` (600–900 s, `tideGap(n)` from the seed), "The Bloom is rising" `warn` (60 s) ahead. Each tide lays `n` (3 or 4,
  the same for every colony) patches of `size` (3×3) on each colony's own land, `near` (2–7) tiles from one of its
  buildings, `apart` (5) from each other, every tile open ground (`tideTileOk`: no building, deposit, slope, water,
  tidal flat, earthwork, drawbridge, Trade Post ground, Uplink, runway, nor an Atmosphere Engine's circle at Rain or
  later); roads and track may lie under it. A patch (`{ id, o, x, y, r, t0, cut, tiles }`) blocks building (`canPlace`,
  `footPlace`), closes roads (`roadLike`, `roadLikeFor`: road-only traffic routes round, and its routes over newly covered
  tiles are dropped, `tideChanged`, which bumps `roadVer`/`railVer`) and track (`railStep`), and halves walking speed
  (`tideSlow` in `speedMul`; `tileCost` charges it as off-road at half speed). Uncut, it grows a ring every `grow` (120 s)
  to `most` (5×5), never onto a building; it fades `life` (900 s) after it came, and its tiles over a road or track `roadLife` (300 s) after it came (Dec 12:
  with no Torch, a colony's roads were shut for up to 2,800 patch-seconds a game; cutting is still Torches' and
  Harvesters' alone); in an Engine's circle at Rain or later it
  withers `wither` tile a second. **Torches** burn it (`tideburn` order: select them and right-click a patch,
  `onMapCommand`; task `tideburn`): `burn` (1.5 s) of the tank clears the tiles within `burnR` (1.5) of the one aimed at,
  tile after tile till the patch is gone, refilling at `fuelPoint` when dry. **Harvesters** (any gathering Fiber) cut
  patches in reach before their groves (`tideNode`), `cut` (6 s) a tile for `fiber` (2) Fiber. Workers can't. The
  rival's Torches standing by burn its own patches every `AI_TIDE.every` (10 s), `AI_TIDE.n` (2) at a time, at most
  `AI_TIDE.per` (2) to a patch, those over roads or track first, then those nearest its Command Base; with a patch over
  its roads or track and no Torch at all, its Bot Foundry orders one (as it orders any). Messages: the
  warning, and on each tide where your patches are, with a jump to the first. Hashed (`hashState`) and checked in saves
  (`checkSave`); a save without `bt` has no tide.
- **The Carrier drop** (`CARRIER_DROP` in `js/defs.js`; `cdStart`, `cdTick`, `cdSpot`, `cdTake` in `js/sim.js`; drawn in
  `js/planetev.js`; the owner's spec, Dec 12 2026): with Planetary events on and its own switch (**Carrier drop**, a
  Rule shown under Planetary events, on by default: `UI.menu.carrier`, `opts.carrierDrop`, carried in the lobby's
  settings), on every map with a surface (`cdMapOk`: not The Ring, Orbital platforms, The Graveyard, The Void Fleet or
  the Hollow; on Hollowgate on the surface only), never in a mission unless its setup calls `cdStart` (*Border
  Dispute*: from 4 minutes, every 5 to 6, with a goal *Win a Carrier drop*). Its own clock from the seed: the first at
  1050–1110 s, then every 1200–1500 s (`cdGap`). 45 s ahead (`warn`) it picks the spot (`cdSpot`) and says where (a
  message with a jump, an amber marker with a countdown on the map, a pulsing ring on the minimap, `pevMinimap`;
  nothing can be built there, `evBuildWhy` in `canPlace`): open, bare ground (`cdOk`) 2 tiles in from the edge, out of
  every colony's land if it can be, `clear` (6) tiles from any colony's building and `nest` (8) from a Murmur nest (3 and
  5, `clearMin` and `nestMin`, where nothing else is fair: Crossroads for four, a crowded map late on; never on a
  Trade Post's pad),
  at least `minFromBase` (14) steps from every Command Base, and as near the same distance on foot from each as the map
  allows (`cdWalk`, 4-way steps over walkable ground; within `fair` 3, doubling to `fairMax` 12), the Trade Posts'
  rule; where the colonies don't share the ground or it has no fair spot (Twin Valleys for four), by `travelCost`
  (bridges, ferries and tunnels counted), within twice that. With no such spot that drop burns up. It falls
  (`fall` 2.4 s, a burning streak) and lands with a small impact (no harm), a gunmetal capsule with an amber band and a
  blinking beacon (code-drawn). It holds `goods` (20 Alloy, 10 Chips, 20 Ammo). Every third of a second, the colony with
  a robot of its own (any ground robot, Workers and Haulers too; not aircraft) within `takeR` (1.25) tiles takes it all
  (the nearest robot first; ties to the lower player), unless an armed enemy (an army robot with Ammo, or any Murmur)
  stands within `block` (3) tiles: the goods go to its storage nearest the pod (`storeFor`, else the Command Base),
  `P.stats.carriers` counts it, and every player is told who took it. Untaken it lies there; the next comes no sooner
  than `after` (120) s after it is taken. The rival (`aiCarrier` in `js/ai.js`) races for it from the warning on with
  `ai.n` (4) warbots from its garrisons to a rally flag on it (`sendToRally`, when it has `ai.min` 2 to spare), calls
  them home once it is taken or after `ai.hold` (240) s: its normal tools, no bonus. `S.cd` ({ next, n, gap?, pod: { x,
  y, at, n, down } }) is hashed (`-71`) and checked; a save from before it loads without one. Test:
  `tools/carrier-drop-test.js`.
- **The Ring eclipse** (`ECLIPSE` in `js/defs.js`; `eclStart`, `eclFit`, `eclTick`, `eclDarkFalls`, `eclDark`, `eclDepth`,
  `eclHush` in `js/sim.js`; the owner's spec, Dec 12 2026): with Planetary events on and its own switch (**Ring eclipse**,
  shown under Planetary events, on by default: `UI.menu.eclipse`, `opts.eclipse`, carried in the lobby's settings), on maps
  under the sky (`eclMapOk`: not in open space, the Hollow or any always-night map), never in a mission unless its setup
  calls `eclStart` (*Trade Winds*: due from 10 minutes, its ridden-out eclipses counting toward *Ride out 2 planet
  events*). Its own clock from the seed: due at `first` (900–960 s), then every `gap` (1200–1500 s, `eclGap`); always at
  midday: `eclFit` puts the dark (`dur` 60 s) and `near` (30 s) either side of it inside TOD_CYCLE's full day (120–360 s
  into the 12-minute day), else the next midday, so it never comes at or near dusk or night. `warn` (30 s) ahead "Shadow
  of the Ring" (a jump to your Command Base); the birds fall quiet through it (`eclHush`: `faunaHush` in
  `js/wildlife.js`, `biomeCall` in `js/audio.js`). In the dark (`eclDark`): `todNow` mixes the day toward night by
  `eclDepth` × `dark` (0.85: the lights, headlights and glows come on; just short of the narrator's night line), sweeping
  in and out over `fade` (6 s) with the shadow's edge drawn across the view (`pevEclipse` in `js/planetev.js`; the night
  sprites load from the warning on, `todFrame`); Bio Farms' crops stop growing (`growStalks`); the game's night rules
  hold (`cityNight`: Arrival City burns its Fuel for its lights; `nestRally`: a nest's alarm calls the plain packs near it).
  With the Murmur in the game (`eclDarkFalls`), each colony gets one pack of `pack` (2–3, the same for all, from the
  seed) Scuttlers out of the nest nearest its Command Base, on a night raid (`task.night`, so the night's threat rules
  apply) at its building nearest that nest; when the light comes back they go home. No rival bonus: it meets them as
  any pack. `S.ecl` ({ next, n, t0, t1, dark, pack, gap? }) is hashed (`-72`) and checked; an older save has none.
  Test: `tools/ring-eclipse-test.js`.
- **Flood season** (`FLOOD` in `js/defs.js`; `fsMapOk`, `fsStart`, `fsPlan`, `fsTick`, `fsAt`, `fsSlow`, `fsCrop`,
  `fsChanged` in `js/sim.js`; drawn in `js/planetev.js`; the owner's spec, Dec 12 2026): with Planetary events on and its
  own switch (**Flood season**, under Planetary events, on by default: `UI.menu.flood`, `opts.floodSeason`, carried in the
  lobby's settings), on maps with rivers or lakes (`fsMapOk`: `minWater` 20 water tiles, lava aside; not the islands
  maps, Tidal flats, open space or the Hollow), never in a mission unless its setup calls `fsStart` (*The Dam*: from 4
  minutes, every 8 to 10, goal *Ride out a Flood season*). Its own clock from the seed: due at `first` (840–900 s), then
  every `gap` (900–1200 s, `fsGap`). `warn` (60 s) ahead "The water is rising" (a jump to the flood nearest your base),
  and the ground it will take (`fsPlan`: open ground up to `reach` 2 steps in from water, by 4-way steps over no cliff,
  no higher than the water it spreads from, no slope or cave; terrain alone, so mirrored maps flood alike; a burst dam's
  water counts, so the two stack) shows faintly. For `dur` (90 s): ground robots there move at `slow` (½, `fsSlow` in
  `speedMul`; `tileCost` charges it so), roads and track there close (`roadLike`, `roadLikeFor`, `railStep`), fords
  can't be crossed (`walkable`: zones recomputed, routes over the changed tiles dropped, `fsChanged`; a robot on a ford
  is put on the nearest dry ground), nothing is built there (`evBuildWhy` in `canPlace`), and nothing is damaged. Ships
  and Ports carry on (water is unchanged; a Port's road may be shut). Then for `farmFor` (300 s) crops within `farmR` (3)
  tiles of water grow `farm` (1.25×) as fast (`fsCrop` in `growStalks`). `S.fs` ({ next, n, t0, t1, on, tiles, boost, v,
  gap? }) is hashed (`-73`) and checked; an older save has none. Test: `tools/flood-season-test.js`.
- **The Ring drizzle** (`updateDrizzle`, `drizzlePlan`, `drizzleLand` in `js/sim.js`; `DRIZZLE_*` in `js/defs.js`): in
  every game, Planetary events or not (in a mission only with `drizzle: true`; none asks yet), a lone piece of the Ring
  every `DRIZZLE_GAP` (160–240 s, seeded; the first at `DRIZZLE_FIRST`, 710–740 s, once the opening is over) on each colony's share of the planet:
  a spot `DRIZZLE_NEAR` (10–30, further the more tries it takes) tiles from player 0's Command Base, copied onto every
  colony's share as Ringfall's are (`fairShare`, which `meteorPlan` uses too), every copy on open ground no colony holds
  (`drizzleOk`: bare ground, no road, rail, pipe, plan, building, ramp, fertile soil, lava, ford, tide or fault, off a
  Trade Post's ground, an Uplink or a wreck; on Orbital platforms never a drawbridge's strip or a control box), or none falls this time (on The Ring and Orbital platforms
it looks three times as long, `DRIZZLE_TRIES` × 3, since most of the ground round a base is void: on The Ring, a quarter
hour in, one drizzle in eight found no spot before, one in sixty now). None in the Hollow (`drizzleOn`):
  it's underground, where only Ringfall reaches, through the breaches. It leaves `DRIZZLE_TILES` (2) tiles of Ore or Crystal (half and half) at
  `DRIZZLE_RICH` (0.4) times a Ringfall deposit's amount each, or in a Nuclear race now and then (`DRIZZLE_URANIUM`, 10%) a
  single tile of Uranium; no damage, no crater, no war scar, and a Shield Dome doesn't stop it (it never lands in a
  colony's land). The pieces show for `DRIZZLE_FALL` (1.4 s) as a streak in the sky (effect `'drizzle'`, brighter on
  Argos), then a puff and a glow, with a soft whoosh (`sfx('drizzle')`, heard on screen only) and a ring pulsing on the
  minimap for 12 s; no message. None falls while `DRIZZLE_CAP` (6) of its deposits lie unclaimed. (Tuned so computer-vs-computer games end as often as without it: the first version, every 120–200 s from minute 3, cap 8, half a Ringfall deposit, left more of them undecided at an hour.) State: `S.drizzle`
  (`next`, `n`, `spots`, `fall`), saved, checked (`checkSave`) and in `hashState`; a save without it starts the clock
  from when it loads. Rivals give active drizzle deposits extra weight for Outposts, Ore Mines and Crystal Taps when
  that mineral runs low. Outposts prefer neutral drops they can bring inside their border. Gatherers can use a
  single surviving drop tile if their workers have a short walk to it. Existing coverage, enemy fire and road
  access still matter (`aiDrizzleTargets`, `aiSearchSpot`).
  In 12 matched Normal Versus games on Medium Long haul, Lakes and Standard (seeds 11, 21, 25 and 37 on each,
  60-minute cap), rivals mined 158 drizzle Ore and 108 drizzle Crystal, up from 38 and 46. Undecided games stayed at
  1/12 and the mean game length was 22:36 before and 22:56 after, counting the capped game at 60 minutes.
- **The capture clock** (`SIEGE` in `js/defs.js`, `siegeStep` in `js/sim.js`; the owner's call, Dec 14 2026: in a
  three-way game against computers one colony's slug of warbots walked into another's base and took it in seconds,
  15 warbots knocking its 30 armor down in about two). A Command Base or a Keep (`siegeSecs`) beaten to 0 isn't taken
  at once: `hitBuilding` holds it at 0 and starts its clock (`siegeStart`: `b.sg`, `b.sgT` seconds, `b.sgBy` whose,
  `b.sgW` its 10-seconds warning sent; all in `hashState` and the save). Each tick (`updateBuilding`, before a cut-off
  or paused building's early returns) `siegeSide` looks for armed army robots within `SIEGE.reach` (3) tiles of its
  walls: foes' alone fill it (`SIEGE.lander` and `SIEGE.keep` both 15 s) and keep its armor at 0, so no repair takes
  (`doFix` waits too while the clock runs at 0); any of the owner's side there, it stops; nobody (or armor mended above
  0) runs it back at `SIEGE.decay` and empty it's off. Two foes there don't cancel out: the one with the most there
  holds it (the holder, `b.sgBy`, keeps it on a tie), and a different foe taking it over starts its own clock from
  nothing (`siegeNews` tells both sides again). While the clock is on at 0, `strikeBuilding` fires no more at it: a
  robot attacking it (or a march flag's holders) walks in to within `SIEGE.reach` − 0.6 of its walls and stands, as at
  a knocked-out megastructure, and a held robot (`standGround`) just keeps its tile. (Before, the attackers kept
  shooting a base at 0, which did nothing, ran dry, went home to reload, and the clock ran back: in the three-way bench
  one colony's band beat the same base to 0 eight times in 15 minutes and never took it.) Full, it's
  `captureBuilding` as before. Messages to its owner at the start (`… being captured by …: 15 s`) and with
  `SIEGE.warn` seconds left; the side taking it hears how long to hold. A dashed ring round it (red pulsing while it's
  being taken) fills in the taker's colour with their flag and the seconds left (`drawSiegeRing` in `js/render.js`),
  and its panel has a bar and the rule (`ui.js`); its status line says the same. A mission's capture lock
  (`captureLocked`) still holds the base at 1, so its clock never starts. Murmur and wild damage take the old way.
  `tools/capture-clock-test.js` covers it (15 s held, contested stops it, runs back, a Keep's 15 s, a new foe from
  nothing in a three-way game, the bigger of two foes' bands keeps it, a band on the clock keeps its Ammo, the hatches,
  a save mid-clock).
- **A Command Base fires from its hatches** (`slots: 4, fire: 4` on `BDEFS.lander`): like a Keep's gun slots
  (`bunkerFire`, which now skips the civilians a Command Base shelters), up to 4 armed army robots in its garrison
  each shoot the nearest enemy robot within 4 tiles every `BUNKER_FIRE` s with their own Ammo; `gunReach` counts it, so
  danger maps and the rivals' pricing see it. Under `SORTIE_ARMOR` they go out to fight as before.
- **Missiles** are built at a Missile Factory (2 Alloy, 1 Chip and 1 Fuel each, 20 seconds) and carried to Missile Silos
  by haulers. A hit does 24 damage, which wrecks most buildings outright, plus 5 to other rival buildings and 9 to bots
  within 2.2 tiles. Only a Command Base or Keep (`captureOnly`) drops no lower than `MISSILE_FLOOR` (35%) of its armor, from Missiles or bombs alike; warbots have to capture those. Everything else, Outposts and Bunkers included, can be knocked out, and a wrecked fort's garrison walks out alive (`releaseBotsFrom`; a nuke kills it first). A fort under `SORTIE_ARMOR` (25%) sends every armed warbot inside out to fight, and capturing one ejects whoever is left inside instead of killing them.
  A Silo is drawn with its launch pit empty until it's ready to fire (loaded and not reloading), then the missile fades
  in (`siloRise`; art `silo-empty`). A Nuclear Silo is always drawn open (`nukesilo-empty`), the nuclear missile (drawn in
  code: `icbmArt`) rising into its hatch once it's armed.
  To fire, tap a Silo and press **Aim missile**: its 22-tile range shows as a red ring; tap any spot inside it (a
  building, open ground, or a rival robot or vehicle on the ground) to see the blast radius, then **Fire**. With no
  building there, a rival robot or vehicle within `MISSILE_LOCK` (0.9) tiles of the tile's middle is the target
  (`missileBotAt`, `m.bot`): the Missile flies to where it stood at launch (no homing: the owner, Nov 21 2026), and at
  impact it takes the full 24 if still within 0.6 tiles; moved off, only the blast can catch it. Not aircraft. (Army → rival building → Fire missile also works.)
  Under a finger the view never zooms out past `AIM_TILE` (20 px a tile; fitting the whole ring on a phone made tiles
  9 px, twenty under a fingertip): tap to drop the crosshair, drag it to adjust (`mapGrab`, a drag that starts on it;
  elsewhere a drag moves the map), and only Fire launches (a second tap on the spot fires only with a mouse). A bomber's
  strike is picked by a tap, ringed, then confirmed on the banner (`pickTarget`).
- **Nuclear race** (new-game option): six small Uranium deposits on each side (`URANIUM_DEPOSITS`, in each colony's half, third or quarter) glow green. An Ore Mine within 4 tiles
  digs Uranium before ore; a Nuclear Reactor enriches it (2 → 1) and a Nuclear Silo assembles a missile from 6 Enriched
  Uranium, 4 Alloy and 2 Chips (60 s), so 12 Uranium a bomb. It lands `NUKE.flight` (30) s after it's fired (the target is warned and sees the blast
  ring; the **Evacuate** button on the incoming-nuke card, or the AI by itself, sends every robot in the ring plus
  `EVAC_MARGIN` out of it and holds jobs there until the blast: `startEvac`, `evacSweep`, `doFlee`) and wipes out every building, robot and road within 6 tiles, yours included, except
  Arrival City (knocked down, `cityDown`); a Command Base survives with no
  garrison and 1 armor, unless the missile lands on an enemy's (within `NUKE.direct`, 2 tiles, of its centre, and `foes`): then it's
  destroyed and that colony is out, what's left of it going to the colony that fired (`eliminate(..., 'nuke')`), so the
  AI aims for a rival's Command Base whenever one is in range. The ground stays scorched for 4 minutes: nothing can be built there. The AI races too.
  **The strike as it looks** (render only, `drawNukeFlight` in `js/render.js`; the game still just counts the 30 s down,
  the owner's spec, Nov 26 2026): a klaxon (`sfx('klaxon')`) and the launch sequence in the Silo, the missile still in
  its shaft with its nose out of the hatch, beacons turning, the hatch rim flashing red and steam venting
  (`drawNukeSiloAlarm`), the engine lighting in the shaft in the last 1.6 s; liftoff `NUKE_LAUNCH` (10) s before impact
  (`sfx('nukelaunch')`, heard far off), straight up and faster and faster (`icbmClimb`) off the top of the screen,
  leaving a smoke column and a ground cloud that linger 9 s after the blast (`drawNukeAfter`); in its last `NUKE_FALL`
  (2) s it falls steeply out of the sky onto the target from the Silo's side, nose glowing with re-entry heat, a
  white-hot streak behind it (`drawNukeFall`). The minimap shows a blinking red dot at the Silo until liftoff, then the
  missile crossing to the target. The missile is a long three-stage ICBM drawn in code (`icbmArt`, see ART_GUIDE): the Garrison look, matte olive drab
  with a black nose, a yellow live-warhead band and white stencils.
  Tunables: `NUKE` and `URANIUM_DEPOSITS` in `js/defs.js`.
  - **Radiation** (`RAD` in `js/defs.js`; the rules in `js/sim.js`, "radiation"; the looks and sound in `js/radfx.js`).
    A nuke's fallout (`radAdd(..., 'nuke')` in `nukeImpact`, after `domeCatch`: a nuke a Shield Dome stops leaves none)
    and a Nuclear Reactor destroyed by a foe (`reactorDown` from `destroyBuilding`: by force, and a foe hit its colony in
    the last 2 s, `liftKiller`; dismantled, moved or wrecked by its own side it shuts down safely) leave a zone in
    `S.rads` (`{ id, x, y, r, cr, t0, life, k, o }`): 7 tiles round a nuke for 330 s, 4 round a Reactor for 300 s, its
    radius shrinking linearly to nothing (`cr`, set every half second by `updateRads`, so every reader sees the same
    circle on every device and after a load). In a zone: robots out in the open (not indoors or in the air) lose
    `RAD.hurt` (2%) of their full health a second at its middle, `RAD.edge` (half) of that at its rim (`radDose`): about
    10% walking through a Reactor's, dead in a minute standing at a nuke's middle; buildings work at `RAD.work` (half:
    `radWork` in `produce`, a gatherer's trip and a site going up; the panel says "slowed by radiation"); `findPath`
    adds `RAD.path` a tile (`radMap`) for robots that don't fight (`avoidFor`) and for a rival's army on the march
    (`routeOpts` `rad`), so they go round where it's short and still go in when their job is inside; gatherers, Pavers
    and road crews take no node or tile in one (`radTile`); `canPlace` and `footPlace` refuse a building in one with how
    long until that ground clears (`radWhy`, `radClearIn`); the rival's site search keeps 1.5 tiles clear of one, and
    its nuke aim counts its own buildings in the fallout ring against a target. A breached Reactor leaves a ruin
    (`S.ruins`, `{ id, x, y, t, o }`, up to `RAD.ruins`): drawn among the buildings as the Reactor's art greyed, its stack
    broken and dome holed, smoking, and at night casting a green and blue light column for `RAD.glow` s before it goes
    cold; it goes when something is built, laid or planned on its tile (`ruinTidy`). Zones and ruins are in `hashState`,
    saves and `checkSave`; a save from before has none. On the ground (`drawRadGround`): the grass desaturated grey
    (a plain wash on Saver), a green-yellow haze thickest at the rim with a slow flicker, a dashed ring at the edge and a
    trefoil on its north side; motes drifting up (`RADFX.motes`, by Graphics step), robots in a zone glowing green, and
    on the minimap a ringed disc (`drawRadMinimap`). With a robot selected in a zone, or the camera over one, a faint
    Geiger crackle on the Effects volume (`radGeiger`). Reduce motion: no flicker, drift or creeping ring.
- **Megastructures** (the new-game rule, on by default; IDEAS.md "Megastructures", the owner's look A for each, built
  Nov 2026). Late-game, one of each type per colony (`megaBlocked`), on the Build menu's own **Mega** tab (`BUILD_GROUPS` `mega`,
  key **5**; L the Lance, Y the Sundering Ray, H the Dome, C Arrival City, O the Orbital Lift, N the Atmosphere Engine, E the Deep Core, U the Great Uplink, M the Mandate Array), all bigger than a tile: `def.foot` (3, 3, 2, 4, 3, 4, 3 or 3)
  is a square of tiles from the building's own tile (its north-west corner, its door) east and south (`footTiles`,
  `footClaim`, `footPlace` for placing: every tile open, level ground of yours, the buildings beside it keeping a side,
  `footBlocks` for not closing a way through; `bCentre` its middle, `footDist` distances to it).
  - **The Lance of Corvane** (`BDEFS.lance`, `LANCE`; key L; 40 Cement, 30 Alloy, 15 Chips, 10 Crystal; 160 s to
    build). Its panel's **Aim the Lance**, then a tap anywhere (the `lanceAim` order, `setLanceAim`; `lanceStop` stands
    it down): it charges for `LANCE.charge` (90) s and fires. Power (`lancePower`): `LANCE.gens` (2) Generators with
    Fuel within `LANCE.reach` (4) tiles of its square (`megaGens`), each burning a Fuel every `genFuel` (30) s while it
    charges, or a Nuclear Reactor there with `uranium` (2) Uranium or an Enriched Uranium in it (`reactorCharge`), taken as the charge starts; losing that power
    mid-charge loses the charge (`lanceStillPowered`). While it charges its owner's lights dim and factories work `slow`
    (a third) slower (`lanceDim`, `P.dimUntil`), every player is told, and a hum rises (`lanceHum` in `js/audio.js`); the
    Murmur are drawn to it (`chargeWorth` 6, `murmurPower`). A dust storm holds the shot. The beam (`lanceFire`,
    `lanceLine`, `lanceTiles`, `lanceTargets`, `lanceBand`) runs from its middle through the aimed tile to the map's
    edge, stopped by the first foe's Shield Dome it enters (which takes it and drops; nothing under a foe's up Dome is
    touched, even beside the line: `lanceDomes`). Its **core** is `width` (2) tiles wide: every building whose footprint
    touches the strip within 1 tile of the line is destroyed (`destroyBuilding`, a Command Base or Keep held at
    `missileFloor`, Arrival City knocked to 0 and down, Murmur nests and exits cleared), every robot within it killed
    (not aircraft aloft), groves and crops burned. Its **scorched edge**, `edge` (1) tile more either side: buildings
    touching it (and not the core) lose `edgeDmg` (half) of their full armor, robots there half their full health, but
    the edge alone destroys nothing (it leaves at least 1; a Command Base or Keep its Missile floor). Nothing on a Trade
    Post's ground is touched. The cut is kept (`S.cuts`, up to `cutsMax`, each with its core's width `w`, an
    older save's cuts none: drawn 0.8 wide; drawn as a trench that glows and cools, its edge a fainter scorch, steam over
    water, then fades away over `LANCE.fade` (360) s once cool, looks only: `drawCuts`, `drawLanceBeams`) and on War scars burns the core's ground to ash with the animals there and
    scorches the edge lighter (`scarTrench`). The aim line (`drawLanceLine`) shows the core as a red band and the edge
    as a fainter orange one, buildings in the core ringed red (yours amber) and those only in the edge ringed dashed. Then `reload` (240) s. Not in the Hollow (`worldBan`).
  - The Lance's gun turns toward its aim at 0.35 rad/s (`updateLance`, `b.aim`); its art has 16 ways, and the render
    turns the nearest one the rest of the way about the turntable (`lanceTwist`), so it points exactly along the shot
    and swings smoothly (Nov 21 2026).
  - **The Shield Dome** (`BDEFS.dome`, `DOME`; key H; 30 Cement, 24 Alloy, 12 Chips, 20 Crystal; 120 s). Up while it
    has power (a Generator with Fuel within `reach` 4) and Crystal (one every `crystal` 20 s, `cap` 6, hauled as its
    ammo): `updateDome`, `b.dUp`. `domeCatch(x, y, by, kind, sx, sy)` in each impact (`missileImpact`, `nukeImpact`,
    `bombImpact` and napalm, `shellImpact` from guns outside it, `meteorImpact`, `rockfall`, a rival
    canister coming down into it in `updateCans`) lets the nearest up Dome of a foe (any Dome for the planet's own) take
    it instead: `domeHit` takes `DOME.cost[kind]` off its 100 strength; unhit for `quiet` (10) s it regains `regen` (1) a
    second; at 0 it drops for `down` (60) s and comes back at `back` (40). Drawn in code (`drawDomes`): a hex lattice on
    the dome's surface, shimmering, flashing where hit, breaking up as it drops. Pausable (`pausable`): turned off it's
    down and burns no Crystal; turned back on (`setPaused`) it stays down for `warm` (30) s, `b.dWarm`, as long as a
    nuke's flight, so it can't be raised on seeing a launch.
  - **Arrival City** (`BDEFS.city`, `CITY`; key C; 60 Cement, 30 Alloy, 15 Chips, 24 Fiber; 200 s; 4 × 4; the owner's
    look A, Nov 2026; its look since Nov 21 the second sheet's A, Four Blocks round a Square). It opens `CITY.at` (12 min; 15 before the November 2026 balance pass) into a free-play game (`cityOpen`; a mission
    with `mega`: at once) and is banned on Argos, the Lunar biome (`worldBan`). **Arrival drive** (`cityBoost(owner, x,
    y)`): its owner's work within `reach` (8) tiles of its middle goes `boost` (20%) faster: `produce` (factories, the
    Oil Pump, the Bot Foundry), the gather/farm/plant timer in `doStaff` and `doBuild`'s site progress; half that while
    it's dark at night for want of Fuel (`dark`), none while it's down. `cityList` caches the finished Cities per tick and
    land change. **Land**: a military-rank claim of `land` (6) tiles round its middle in `computeTerritory` (`cityRing`,
    `cityRingD`), so it is never cut off; in `updateDomination` every tile of every City's ring held by its owner counts
    once more (`cityLand`). **Lights** (`updateCity`): at night (`cityNight`: `murmurNight`, or always on an
    always-night map) a Fuel every `fuel` (60) s (`fuelCap` 6, Tankers bring it, `b.cFuel`); without it `b.cDry` (dark,
    the boost halved); lit it is `working`, so the Murmur see it like a Generator (`murmurPower`, `chargeWorth` 3).
    **Never destroyed**: `captureOnly` takes it in with a `missileFloor` of 0, and every way a building is wrecked holds
    it at 0 instead and calls `cityDown` (`hitBuilding`, `missileImpact` and its splash, `shellBuilding`, `bombHit`,
    `nukeImpact`, `lanceFire`; `destroyBuilding` by force as a backstop; `demolish` and the order refuse it; not on a
    fault line that will open (an old Fault line save), `footPlace`). **Knocked out** (`b.cDown` while dark): seized like any megastructure (see
    **Seizing megastructures** below), with no Demolish it; taken, its land, boost and Domination count change sides
    (`P.stats.cities`, `logEvent` `city`). Saved whole with the building; `hashState` covers owner, down, Fuel and dark
    (the seize state with every megastructure's). Art: `renderer/b/city.js` (`tools/render_city.sh`, `tools/install_city.py`): four prefab panel blocks
    of raw concrete round a square (lawns, deer, a fountain, the Arrival clock on a stele ringed like Ithaca I, an empty
    tram at its stop, WELCOME HOME on the north roof): `city@T`, `city-down@T` (every time of day: dark broken windows,
    cracked and fallen panels, a corner blown out, the C fallen) and four light layers `city-lit-0..3` that
    `drawCity`/`cityLights` add at dusk tier by tier on a timer (`cityLightLevel`: lamps, then the windows floor by
    floor, the top floors, WELCOME HOME, the clock and the Ring last), `city-led` (the LED strips round its roofs, white,
    tinted in the owner's colour once per colour and size: `cityLedTint`; on with the lamps), `city-lit-down` (what still
    burns on the wreck, WEL OME HOME and the clock, flickering; steady on Graphics Saver), a warm pool and
    a wide glow (`drawCityGlow`), its reach and land when placing or selected (`drawRanges`), a ring filling in the
    taker's colour (`drawCityTaking`). Sound: `cityHum` (an empty-city drone on the Ambience volume, near one on screen),
    `cityclock` (its clock striking now and then) and `citychime` (the station chime when it's taken or lit again).
  - **The Orbital Lift** (`BDEFS.lift`, `LIFT`; key O; 60 Cement, 44 Alloy, 26 Chips, 20 Crystal; 220 s; 3 × 3; armor
    90; the owner's look A, the Beacon Cable, Nov 2026). **Fall line**: placed with a direction, `b.lfDir` 0..7
    (`LIFT_DIRS`, east then clockwise; R turns it while placing: `UI.liftDir`, `liftTurn`; the `place` order's axis
    argument carries it, and `liftDir` turns a site's), `liftLen()` tiles (half the map's width for its size: 15, 20, 25,
    30) from beside the pad out (`liftLineTiles`; diagonals as long), all on the map and over no other colony's land, Trade
    Post or Uplink (`liftLineWhy`, in `footPlace`). **Call down** (the `liftCall` order, `liftCall`, `liftCallWhy`): one
    of `LIFT.drops` (Security: 6 Warbots, 2 Bulwarks; Work crew: 6 Workers, 2 Freight Trucks; 30 Alloy; 18 Chips), times
    `liftMul` (1 + `boost` 0.5 per restock, `boostMax` 2); `climb` (45) s down (`b.lfMove` 1, `b.lfT`), every colony told
    as it starts down (`logEvent` `liftCall`), then `liftLand`: robots out round the pad (`liftSpots`), goods into its
    stock as `b.loot` (Haulers take them to storage), `b.lfCd` = `cooldown` (360) s from the landing. The Carrier's
    reserve `b.lfRes` (`reserve` 6) goes down a drop a call. **Restock** (`liftSend`, `liftReserve` orders: `b.lfSend`
    {good: kept home}, up to `goods` 3 of `LIFT_GOODS`): Haulers and Tankers bring what's held beyond the reserve
    (`needsOf`, `liftWant`), touching stores and factories by conveyor (`liftConveyor`); at `load` (30) goods
    (`liftLoaded`) it climbs up (`b.lfMove` 2; never while one comes down; the cooldown runs on), and `liftArrive` puts a
    drop back (`b.lfRes`, up to 6) and adds a restock (`b.lfBoost`). **Power**: each climb burns `fuel` (2) Fuel from
    Generators within `reach` (4) (`liftGens`, `b.lfPaid`); without it the climber waits; a solar flare holds it
    (`eventNow('flare')`); climbing it is `working` (the Murmur: `murmurPower`, `chargeWorth` 3). **Weak**: below `weak`
    (30%) `liftWeak` tells its owner and whoever has land or robots on its line (*Lift cable unstable*, `b.lfWarn`), and
    the line flashes red on the map and minimap. **The fall**: `destroyBuilding` by force calls `liftDown`; a climber on
    it is lost; if a foe hit its colony in the last 2 s (`liftKiller`, from `P.hitBy`) it falls (`liftFall`: `S.liftFalls`
    {id, o, by, ax, ay, d, n, t, k, sp, hit}), else (dismantled, its own side's Lance, the ground) it's reeled in.
    `updateLiftFalls`: `creak` (5) s, then tile k of the line at `sweep` (4) tiles a second (`lunar` half on Argos):
    `liftCrush` (each building and robot once: `f.hit`): `crush` (30) off a building (destroyed at 0; Walls, Gates,
    Viaducts, Ropeways, pylons and sites broken outright; a Keep left at half, a Command Base at `missileFloor`, Arrival
    City down at 0, another megastructure at 35%), robots on the tile killed and those beside it `side` (3) hurt (not
    aircraft aloft or ships), roads (`wreckRoad`), track and plans broken, and the wreckage laid (`liftWreckPile`): War
    scars' scrap of kind 4 (`s.cb`, `s.d` its direction, `s.ft` when it fell), one a tile worth `cut` (1) Alloy, kept even
    with War scars off, never merged or squeezed (`scrapAdd`, `scrapSqueeze`, `scrapTidy`). `liftWreckAt` (a map remade
    as the scrap changes) refuses building and roads there (`canPlace`, `footPlace`, `canRoad`) and halves robots' speed
    (`moveAlong`, `slow`); `salvageRun` cuts it up (with War scars off too; on no one's ground as well as its owner's),
    the pile gone once cut. `scrapHeaps` brings the Murmur's tunnels. Not in the Hollow (`worldBan`). Saved with the
    building (`lfDir`, `lfRes`, `lfBoost`, `lfCd`, `lfMove`, `lfT`, `lfPaid`, `lfLoad`, `lfMul`, `lfSend`, `lfUps`,
    `lfDrops`, `lfWarn`, `lfFeed`) and `S.liftFalls`, all checked by `checkSave`; a save from before has none; `hashState`
    covers them, and the wreckage when War scars are off. Art: `renderer/b/lift.js` (`tools/render_lift.sh`,
    `tools/install_lift.py`): `lift@T` and `lift-down@T` (below 30%) at every time of day, framed as the Lance
    (`LIFT_FRAME`); in code (`js/render.js`, the Orbital Lift): the cable rising up the screen from its foot in a column
    of its owner's light, red warning lights, climber pods (the higher, the smaller; amber windows at night) and the real
    climber (`drawLiftCables`, `drawLiftBeam`, `drawLiftPod`), the shadow along its fall line and the red flash
    (`drawLiftLines`, `drawLiftShadow`; on the minimap too), the line when placing or selected (`drawLiftLine` from
    `drawRanges`), the floodlights' pools, the falling cable (`drawLiftFalling`) and the wreckage baked into the ground
    (`drawCableWreck`), sparking for `sparks` (60) s. Sound (`js/audio.js`): `liftHum` (the cable's held note, a whine
    while a climber moves), `liftclimb`, `liftland`, `liftgroan`, `liftsnap`, `liftimpact`. Its panel: `renderLiftSection`
    (the six lamps, Call down on Z X C V, Restock the Carrier).
  - **The Deep Core** (`BDEFS.deepcore`, `DEEP`; key E (D pans); 60 Cement, 40 Alloy, 20 Chips, 10 Crystal; 300 s; 3 × 3;
    armor 100; the owner's look A, the Headframe, and the sheet's numbers, Nov 21 2026). Opens `DEEP.at` (20 min) into a
    free-play game (`deepOpen`; at once in a mission). `updateDeep`: power from a Nuclear Reactor within `reach` (4) tiles
    (`deepReactor`; no Uranium used) or a Generator there with Fuel (`deepGen`): it takes a Fuel from it every `genFuel`
    (60) s itself (`b.dcFuel`, `b.dcGen`; the Core isn't in the Generator's own reach list, and a Generator feeding one
    runs for it: `deepFeeds` in `updateGenerator`); `b.dcSrc` says which. Without power (or cut by the Murmur, or turned off:
    `pausable`, a raid already called still comes) nothing happens and `b.dcT` (seconds of depth) is kept. Powered it is `working`; above `weak` (half) of its armor `b.dcT`
    grows; `deepStageAt` gives the stage from `stages` [0, 360, 960] (`b.dcStage`; `deepDeeper` on reaching one: told,
    `logEvent` `deep`, `P.stats.deepStage`). It brings up `out[stage - 1]` a minute (6 Ore; 8 Ore, 3 Crystal; 10 Ore, 4
    Crystal, 0.25 Uranium) times the colony's `mult`, half below `weak` (`deepRates`; no Crystal on Argos), into its own
    stock (`b.dcAcc` the fractions; `def.out` 30 of each, Haulers take it as from any producer; full, that good waits),
    counted in `P.stats.deepOre`, `deepCrystal`, `deepUranium`. The Murmur: at work it is `chargeWorth` 3 and adds to
    `murmurPower` like a Generator. A stage reached with the Murmur on and a nest standing sets `b.dcCall` (the stage)
    for night `b.dcCallN` (the next one): `deepWarn` tells its owner at dusk, and `deepCalls` (from `murmurTick`, 50 s into
    that night) sends a pack for it (`raid` with `focus` the Core) of `call` (1.5) times the night's (`MURMUR` `pack`),
    `hollow` (2) times that in the Hollow, from the exit nearest it; at stage 3 first `deepExit` opens a new exit within
    `exitR` (8) tiles of it (open, reachable, `exitRoom`; for good, until collapsed) and `breakers` (2) Brutes more come
    (`logEvent` `deepCall`); at dawn, still standing, `deepHeld` counts `P.stats.deepHeld`. Destroyed by force
    (`destroyBuilding`), its stock is lost (no crates) and so is its depth; with the Murmur on, `deepShaft` puts a tunnel
    exit (`burrow`, `e.shaft` its colony, the nearest nest's) on its middle tile, and that colony's Workers cap it by
    themselves (the worker pass, `deepShaftsFor`, `assignCap`, task `capshaft`, `doCap`: `capCement` (4) Cement taken from
    storage once, `e.capPaid`; `capT` (20) s of work, `e.capT`; `P.stats.shaftsCapped`), or warbots collapse it as any
    exit. Saved with the building (`dcT`, `dcStage`, `dcAcc`, `dcSrc`, `dcFuel`, `dcGen`, `dcGenT`, `dcCall`, `dcCallN`,
    `dcWarn`, `dcHeldN`; on a shaft `shaft`, `capper`, `capT`, `capPaid`); `hashState` covers them. Its panel (the dynamic
    part of the building sheet): the gauge's three lamps and a bar to the next stage, what it brings up, its hoppers, its
    power and the coming call. Art: `renderer/b/deepcore.js` (`tools/render_deepcore.sh`, `tools/install_deepcore.py`):
    `deepcore@T` (the tower without its wheels) at every time of day, framed as the Lift (`DEEP_FRAME`), and the wheels
    alone, `deepcore-work-0`…`7` (through 60 degrees, one set for every team), drawn over it by `drawDeep`: turning at 8
    frames a second while it works, standing where they stopped when not (`DEEP_WHEEL`, looks only). In code
    (`deepLights`, from `DEEP_MARKS`): the violet glow rising out of the shaft from stage 2, brighter and pulsing at stage
    3, faint by day (`deepGlow`), the gauge's lamps (the next one blinking while it works toward it), the floodlit wheels at
    night, and its light pools. Sound (`js/audio.js`): `deepHum` (its winding engine and drill on screen, sinking with each
    stage; the wheels' clank) and `deepstage` (a stage reached). Rivals: `aiDeep` (outside `AI_MEGA_KIND`, so never under
    the cap): any rival, from `DEEP.aiAt` (20 min; it was 30 and waited for its last Ore Mine to run dry until the
    owner's call of Nov 22 2026), with half its Cement and Crystal in hand, by a Generator or Reactor within 14 tiles of its Command Base (else by the Base,
    a Generator then going up beside it; `aiMegaSpot`), the goods of both first; `aiDeepGuard` rallies up to 8 warbots by it before dusk on a call
    night (`P.deepRally`, called back at dawn). The Salvager marches on a foe's stage-3 Core (`aiMarch`).
  - **The Atmosphere Engine** (`BDEFS.atmos`, `ATMOS`; key N (A pans); 50 Cement, 40 Alloy, 24 Chips, 30 Crystal, 20
    Fiber; 360 s; 4 × 4; armor 100; the owner's look A, the Rain Tower, and the sheet's numbers, Nov 21 2026). Opens
    `ATMOS.at` (20 min) into a free-play game (`atmosOpen`; at once in a mission); `worldBan` keeps it off Argos and out of
    the Hollow. `updateAtmos`: power from `gens` (2) Generators with a whole Fuel within `reach` (4) tiles (`atmosGens`;
    it takes a Fuel from each every `genFuel` (60) s itself, `b.aeFuel`, `b.aeGens`, `b.aeGenT`; it isn't in a
    Generator's own reach list, and a Generator feeding it runs for it: `atmosFeeds` in `updateGenerator`), or a Nuclear
    Reactor there with Uranium (`atmosReactor`; a Uranium every `uEvery` (360) s, an Enriched one for two: `b.aeU`,
    `b.aeUr`); `atmosPower`, `b.aeSrc`. Unpowered (or cut by the Murmur) nothing grows. Powered, `b.aeT` (s of power,
    times the colony's `mult`) gives the stage (`atmosStageAt` from `stages` [0, 360, 960, 1680]; `atmosStage` on
    reaching one: told, `logEvent` `atmos`, `P.stats.atmosStage`, the `atmosstage` sound), and its change spreads out
    from its middle at `spread` (0.25) tiles a second to `r` [8, 12, 16, 20] of its stage (`b.aeP`, `atmosReach`).
    The land (`atmosTick`, once a second): `atmosPaint` marks every ground tile in its reach with the stage in `S.green`
    (a sparse map, tile → 1 to 4, kept for good; not on burned soil, lava or the tide), and from Rain sets `S.fert`
    (Bio Farms plant it like any fertile soil; the soil stays when the Engine goes). Green: crops on `S.green` ≥ 3 grow
    `crop` (1.25) times as fast (`growStalks`) when the crop's holder (`soilHolder`) is the owner's or an ally's
    (`atmosOwnAt`); every `wither` (60) s `atmosWither` takes the nearest tile of the Bloom in
    its reach (a tunnel, `S.tun`, or a Bloom vein; `P.stats.atmosWither`). Garden: all of it at once, any tunnel exit
    in it caves in, and every `seedEvery` (20) s `atmosSeed` puts a stalk grove on open Garden ground, `groves` (24) in
    its reach at most (`P.stats.atmosGroves`). Its hold (`atmosHolds`, worked out once a tick; `atmosAt(x, y)` the
    highest stage over a spot; each hold carries its owner `p` and `on`, its power): Calm, no dust storm for its owner
    and allies (`evSpeed(x, y, p)` → `atmosOwnAt`, from `speedMul` and a ship's speed; with no `p`, anyone's); Rain, no
    tunnel dug in (`murmurDig`); Garden, no exit opens (`atmosGardenAt` in `murmurOpenExit` and `deepExit`). Destroyed
    or dismantled (`destroyBuilding` → `atmosGone`), `S.green` and the soil stay, and its hold goes into `S.aeFade`
    ({ x, y, r, st, t0, p }), shrinking to nothing over `fade` (600) s. **The circle is its owner's:** from Rain a
    foe's robots and vehicles in a standing Engine's circle move at `mud` (0.5) speed (`atmosMud` in `speedMul`; not
    the Murmur, aircraft or ships; `atmosFoeAt`), and while it has power (`b.working`) a foe's Torches are rained out
    there (`atmosRainAt`): `scorchTileWhy(t, by)` refuses the tile, and their flames leave no burns (`scarBurn`) or fire.
    **Its Storm Front** (`STORM`): the order `atmosStorm` (`setAtmosStorm`; `atmosStormBlocked`: from Rain, with power,
    on the map, `cd` (60) s after the last, the centre at least its stage's radius + `r` (5) from its middle, not inside
    another standing Engine's reach) sets `b.aeStorm` ([i, j]) and `b.aeStormT`; `atmosStormOff` calls it off. It is up
    while the Engine stands at Rain or later with power (`atmosStormOn`; listed in `atmosHolds` → `atmosStorms`), and
    over a spot for a foe of its owner unless the spot is in any Engine's hold (`stormOver`, `stormOverB`): robots
    `slow` (0.6, `atmosMud`), building sites `build` (0.6, `stormWork` in the builders' progress), guns `range` (0.75:
    `auraRange` takes the rest off `def.range`, so every gun's reach and `gunReach` follow). From Green, `atmosDrought`
    (from `atmosTick`) counts a foe's crops under it (holder by `soilHolder`) in `S.drought` (tile → s, rebuilt each
    second: a crop out from under it starts again); `growStalks` skips them, and at `drought` (180) s they wither (the
    soil stays; `P.stats.droughtCrops`). At the Garden every `boltEvery` (60) s of power (`b.aeBolt`) `stormBolt` picks
    one of the foes' buildings under it with `hash2(b.id, b.aeBoltN, S.seed)` and takes `boltDmg` (0.15) of its armor,
    never below `boltFloor` (0.3) (fx `stormbolt`, sound `stormbolt`, `P.stats.bolts`). Destroyed, `atmosGone` ends it
    and tells the colonies under it. Saved in `aeStorm`, `aeStormT`, `aeBolt`, `aeBoltN` and `S.drought` (checked by
    `checkSave`; a storm only on a Rain Engine, on the map) and hashed. Drawn by `drawAtmosStorms` (a dark cloud turning
    over the spot from `wxCloud` billows, its shadow and dashed rim, rain under it; lit blue-grey at night; it rolls in
    and breaks up over a few seconds) and, aiming, `drawStormAim`; the panel's **Storm Front** button (`sh-storm`, F)
    aims it through `startAim` (anywhere: the Engine's kept-clear circle shown), **Cancel Storm Front** (`sh-stormoff`,
    C); a building of yours under a rival's storm says so on its panel. The Murmur: `chargeWorth` 6 and `murmurPower` +3
    whether it works or not; `atmosLure` puts it first for a pack (`murmurPrey`, from `lure` (20) tiles further out, +40)
    and for an Active strike (`murmurPlan`, +60, from further out); each stage from Rain, with the Murmur on and a nest
    standing, sets `b.aeCall` for the next night (`b.aeCallN`): `atmosWarn` at dusk, and `atmosCalls` (from `murmurTick`,
    50 s into the night) sends `sappers` [0, 1, 2, 2] Sappers from the exit nearest it to dig in under it (`raid`,
    `role: 'sap'`; `logEvent` `atmosCall`). Burned soil (`scorchSoil`) loses its `S.green` (`P.stats.burnedGreen` for the
    burner). Saved with the building (`aeT`, `aeStage`, `aeP`, `aeSrc`, `aeFuel`, `aeGens`, `aeGenT`, `aeU`, `aeUr`,
    `aeWith`, `aeSeed`, `aeCall`, `aeCallN`, `aeWarn`) and in `S.green`, `S.aeFade` (checked by `checkSave`); `hashState`
    covers them, and a mission's `greenPct`, `greenRun`. Its panel: four stage lamps and a bar to the next, its circle,
    its power and the coming Sappers. Placing it shows the four circles and its Generators' reach. Art:
    `renderer/b/atmos.js` (`tools/render_atmos.sh`, `tools/install_atmos.py`): `atmos@T` at every time of day, framed as
    Arrival City (`ATMOS_FRAME`); in code (`drawAtmosPlumes`, from `ATMOS_MARKS`): the plume (puffs rising from the throat
    and drifting east, thinner unpowered), at night lit cyan from the throat, the waist band's glow and the rim lamps'
    blink, and from Rain a drizzle round it at night; its light pools. The changed land is drawn in the ground tiles
    (`drawGreen`: Calm a little cleaner, Rain damp dark earth with sprouts, Green grass, Garden deep grass with flowers and
    young trees). Wildlife (`js/wildlife.js`): a cell with a dozen Garden tiles gets deer and songbirds (`hab.garden`),
    whatever its biome. Sound: `atmosHum` (the air through it on screen; rain from stage 2) and `atmosstage`. Rivals
    (`aiAtmos`): the Steward's main project (`aiMegaMain` → 'atmos', `AI_MEGA_KIND` main) in place of Arrival City when
    `aiAtmosHome` (Planetary events on; until Nov 22 2026 also The Rust and Cinderlands, where it made the Steward the
    strongest doctrine), from `ATMOS.aiAt` (21 min), with half its Cement and
    Crystal and its Fiber in hand, near its Command Base, its 2 Generators going up beside it. The Herald (`aiAtmosBurn`):
    every `burnEvery` (120) s, up to `burnN` (2) of its Torches with full tanks go to scorch the fertile ground nearest a
    foe's Engine at Rain or more, where no gun of the foe's covers it (`P.stats.aeBurnSent`); rained out of a powered
    Engine's circle they go for a Generator feeding it (or its Reactor) instead (`P.stats.aeCutSent`). Any rival with
    an Engine at Rain and power sets its Storm Front (`aiAtmosStorm`, every `AI_STORM.think` (20) s, `aiStormSpot`,
    `aiStormScore`): a warlike one (Herald, Salvager, Warden, or any at Warlord) over the foe's guns when its next attack
    is within `AI_STORM.soon` (75) s, the Steward and the Architect over the foe's farms and crops, otherwise over the
    foe's base; it moves the storm only to a clearly better spot (`P.stormWant`). The rival AI's building
    spots no longer keep Engine-made soil free for farms. Missions: *Rain* (Growing the Colony), *Seed Vault* and
    *Under the Bloom* (First Contact), *Landing Zone* and *Overcast* (War); helpers `aeOwn`, `aeFarms`, `aeKit`, `AE_BUILT`,
    `aeStageGoal`, `aeOpenNear`; a mission's `greenWant` makes `atmosTick` count the greened share of the land
    (`atmosGreened`: stage 3 or more) in `S.mission.greenPct` and the seconds it has held (`greenRun`); Seed Vault's
    hull (`S.mission.hullX`, `hullY`; `pathfinderHull`) is drawn with the landmark art `lm-hull` (`ensureLandmarkArt` loads it
    there too, and it stands among the robots as a Contingency battle's hull does), `drawPathfinderHull` only until it
    loads; its seed stock four crates of Fiber that never rot.
    *Overcast* (after Landing Zone): a Steward on The Rust with its Engine already at Rain (Green from Colonist) behind
    its base (`ocEngine`), its 2 Generators full and a Tanker, its storm over your Command Base; goals: break it
    (`stormBrokenFor(0)`: no foe Engine standing, or your own Engine's circle over your Command Base), hold the sky
    3, 4 or 5 minutes (`S.mission.stormCalm` makes `atmosTick` count `calmRun`, hashed and checked), and send a Storm
    Front of your own (`P.stats.storms`).
  - **The Great Uplink** (`BDEFS.gup`, `GUP`; key U; 50 Cement, 40 Alloy, 30 Chips, 24 Crystal; 200 s; 3 × 3; armor 120;
    the owner's look A, the Dish Array, Nov 2026). Only in a game with the **Great Uplink win** on (`gupWinOn`:
    `S.settings.upWin`, Megastructures on, Versus, not the Hollow; `megaBlocked` and `worldBan` say why, and the Build menu
    leaves it out otherwise). Its panel's **Begin transmission** (`gupBegin` order and function; `gupBlocked` why not;
    key T: `renderGupSection`) from `GUP.at` (25 min; at once in a mission: `gupOpen`), with `gens` (3) Generators with
    Fuel within `reach` (4) tiles (`megaGens`, `gupPower` 'gen'), each burning a Fuel every `genFuel` (30) s while it
    transmits; or a Nuclear Reactor with Uranium and `rGens` (1) Generator there (`gupReactor`, `gupPower` 'reactor'):
    `gupBurnUranium` takes a Uranium for each `uEvery` (240) s of transmission as the stretch begins (`b.gU` the seconds
    paid for; an Enriched Uranium pays for two), so a whole transmission costs 2 Uranium, a sixth of a nuke (12) on a map
    with about 24; while jammed none is burned. With both, the Generators (`b.gSrc` says which). **Stand down** (the
    `gupStop` order and function, key C) ends a transmission: its progress is lost (a transmission paused and resumed
    would dodge jamming and Fuel for free), every colony is told (`logEvent` `gupStop`); a rival never stands down. `updateGup`: `b.gT` counts up to `hold` (480) s and `gupContact` wins (`S.winner` its owner, `S.endHow`
    `'contact'`; with teams its side). An armed warbot of a foe within `jam` (3) tiles of its square (`gupJammer`,
    `b.gJam`), or no power (`b.gPow`), stops it and runs the clock back at `back` (half) speed, down to 0. Once begun it
    stays on (`b.gOn`) until contact; destroyed, the transmission is lost; taken by another colony (`b.gBy`), or played on
    past a victory (`S.endless`), it stops. Everyone is told as it begins and at `alerts` (4, 2 minutes and 30 s left:
    `gupAlert`, `b.gWarn`); `logEvent` `gup` and `contact`; `P.stats.gupTx`. Working while it transmits: it draws the
    Murmur (`murmurPower`, `chargeWorth` 3). Saved with the building (`gOn`, `gT`, `gBy`, `gJam`, `gPow`, `gWarn`,
    `gBest`, `gU`, `gSrc`), checked by `checkSave`; `hashState` covers them. **The banner** (`updateGupCard`, `#gup-card`): for every
    colony and in Observer mode, the sender's callsign and colour, "transmitting · contact in m:ss", a bar, JAMMED or NO
    POWER; tap to look at it (`gupLive` orders them). **The end screen**: *Contact!*, and under it what answered,
    `GUP_ANSWER` ("Signal acknowledged. Source unidentified. Further instructions to follow."), for winner and loser
    alike; Observer mode's end and the game report (the deciding moment) say so too. Art: `renderer/b/gup.js`
    (`tools/render_gup.sh`, `tools/install_gup.py`): `gup@T` and `gup-down@T` (below 30%) at every time of day, framed
    as the Lance (`GUP_FRAME`); in code (`drawGupSignals`, from `GUP_MARKS`): red rim lights blinking at night; while it
    transmits a glow in its owner's colour swelling in the bowl each `GUP.pulse` (2.4) s (`gupPhase`, on the game's
    clock), a pale beam rising up the screen from the feed horn with the pulse climbing it, a ring spreading over the
    ground; jammed, all of it flickering and broken in red; without power a slow red blink. On the minimap, rings pulsing
    out from it. Sound (`js/audio.js`): `gupbegin` (heard by all), `guppulse` (its slow pulse, with it on screen), in the
    last `echo` (20) s with the Murmur in the game `gupecho` (the ground repeating it back), and at contact `gupSilence`:
    the music falls silent, then one answering tone (`gupanswer`).
  - **The Mandate Array** (`BDEFS.mandate`, `MANDATE`, `MANDATE_COST`; key M, short name Mandate; 60 Cement, 50 Alloy,
    40 Chips, 30 Crystal; 280 s; 3 × 3; armor 110; the owner's idea Dec 17 2026, a hijack of a rival colony; art: the owner's pick, look A, the Crown Dish,
    `renderer/b/mandate.js`, with its two build stages, `mandate-site1@T` and `mandate-site2@T`, drawn as the Ray's; its tower
    `mandate@T` and its head, the mount and the dish, `mandate-head-K@T` turned 16 ways, drawn as a turret's head by
    `drawMandate`: `mandateHeadAim` slews it at `MANDATE_SLEW.rate` toward the Command Base of the colony it locks onto or
    holds, idle back to rest south-west and a slow scan, in render only (`_mdHead`, not the simulation); the beam leaves
    the feed horn where that head has it, `MANDATE_HEADS`). Opens at
    `MANDATE.at` (20 min; at once in a mission: `mandateOpen`). Its panel's **Command override** (`renderMandateSection`)
    has a **Take** button for each rival colony (`mandateWhyNot`: a foe still in, not the Murmur, with a Command Base, not
    held by anyone, not freed in the last `immune` (300) s: `S.hjImm`); the `mandateAim` order and function start a lock
    (`b.mnTo`, `b.mnT`), every colony told, the target at `alerts` (2 min, 1 min, 20 s left). `updateMandate`: with
    `gens` (2) Generators with Fuel within `reach` (4) tiles (`mandatePowered`, each burning a Fuel every `genFuel` (30) s)
    and its upkeep paid (`mandatePay`: `MANDATE_COST.lock`, 3 Crystal and 1 Chip a minute, taken from storage whole as
    they come due, `b.mnAcc`), the lock counts up to `lock` (210) s at `mandateSpeed` (each of the target's Disruptor
    Towers within `dis` (6) tiles of its Command Base takes `disSlow` (15%) off, `disMost` (45%) at most); a foe's armed
    warbot within `jam` (3) tiles (`mandateJammer`, `b.mnJam`), no power or no upkeep (`b.mnPow`) runs it back at `back`
    (half) speed. Full, `mandateTake`: `S.hj[target]` its holder, `S.hjA[target]` the Array; `foes`, `allies` and
    `teamOf` (world.js) read `hjBoss`, so the held colony is on the holder's side both ways (its turrets, its army, its
    land), and a computer's army is handed over (`mandateHand`: its orders dropped, out of its garrisons, `u.owner` the
    holder, `u.hjFrom` the colony; a person holder's stand where they are, a computer holder's are its own to use), and
    every warbot its Foundry makes after, once a second (`mandateTick`). Its computer keeps running its economy. A held
    colony never surrenders (`checkSurrender`). The hold's upkeep (`mandateRate`): `MANDATE_COST.hold` (4 Crystal, 2
    Chips a minute) times 1 + `grow` (a quarter) for every `growEvery` (300) s held (`b.mnH`), `growMost` (3) at most,
    the Generators burning on; with `lowWarn` (120) s of it left in storage (`mandateLeft`) its owner is warned once
    (`b.mnLow`); `starve` (30) s without power or upkeep (`b.mnStarve`) and it breaks free. **Breaking free**
    (`mandateFree`): the Array destroyed, knocked out, offline, packed up to move or seized (`mandateTick`), starved, its
    holder out (`eliminate` frees what it held first), **Stand down** (the `mandateStop` order, key C: a lock's progress
    is lost; a hold let go), or a person's robots slipping it: the colony is a foe again, the robots it lent go back to it
    wherever they stand, and `S.hjImm` keeps every Array off it for `immune` s. A colony taken drops its own Array's lock
    and frees what that held (no chains). **A person's colony** (the multiplayer rule, IDEAS.md "The Mandate Array") is
    forced onto the holder's side but keeps its robots; its armed robots within `jam` tiles of the Array for `slip` (30) s
    in all (`b.mnSlip`, running back at `back` while none are there) slip it. **The Mandate win** (`mandateTick`,
    `S.hjWin`): a colony whose every rival still in is held by its team for `settle` (120) s (`settleP`, 300, with a
    person's colony among them: time to march to the Array and slip it) wins, `S.endHow` `'mandate'` (not in a mission or Colony; played on past a win, `S.endless`, the Array locks, holds and is paid for as ever, only this win is spent; short of power its status and panel say how many Generators it lacks, `mandateGensShort`); `eliminate`'s last-team-standing win goes to the holder
    (`hjBoss`); the end screen says so, and a person held by the winner has lost. **The rivals** (`aiMandate`, while `aiMandateOn`: `MANDATE.ai` names the lowest level that uses it: `''`, none (the owner asked for Sovereign alone, Dec 18 2026; benched that day on his saves it cost Sovereign's armies more than it won, so it is off: IDEAS.md); `'sovereign'` Sovereign alone (`aiSovereign`, so the benches' stand-ins for a person never do), `true` from Warlord): from `aiAt` (25 min), never against their two-megastructure cap, with a colony to take (`aiMandateTarget`: its rival, `rivalOf`, Sovereign's land leader in a free-for-all and the opponent in a one-on-one, else the biggest army, a computer's first; `mandatePerson` counts a person's, and the bench's turtler, `P.mnPerson`) with its army ahead of that colony's, `aiGuard` twice over at least (`aiMandateAhead`), and half its Cement and Crystal in hand (`aiMandateFunds`; its site's Alloy and Chips come first; its Foundry rests for the Chips the site still lacks while it stays ahead; a squeezed one's `aiBreakout` gives the site up, as any megastructure's), on the side of its Command Base away from its rival (`aiMegaSpot`); its `gens` Generators beside it, then `aiGuns` (2) Pulse Turrets toward its rival; built, with `aiGuard` (6) armed warbots within 14 tiles and `AI_MANDATE_KEEP` (8 Chips, 16 Crystal) in store it locks on, its Foundry resting till then and whenever the store drops under that (`aiMandateRest`); a foe's warbot jamming it while it locks or holds calls its spare army, garrisons too, to a flag by it every 30 s (`aiMandateGuard`, `P.mnGuardRally`). A colony locked onto (or its team: `aiMandateFoe`) marches to jam it
    (`aiJamGup`), and its Missiles and bombers go for a locking or holding Array first. In the Economy panel (`ecMandate`)
    the upkeep on Crystal and Chips, and the time left; on the event card (`mandateCard`, `#gup-card`) each lock under way
    and a Mandate win's countdown; on the map (`drawMandateBeams`) the lock's beam and rings closing on the target base,
    a held base's slow ring, red and flickering when jammed, starved or slipping. Draws the Murmur while it works
    (`chargeWorth` 3). Saved with the building and `S.hj`, `S.hjA`, `S.hjImm`, `S.hjWin`, `u.hjFrom` (`checkSave`);
    `hashState` covers them. `node tools/mandate-test.js`.
  - **The Sundering Ray** (`BDEFS.sunder`, `SUNDER`; key Y, short name Ray; 50 Cement, 30 Alloy, 12 Chips, 8 Crystal;
    240 s; 3 × 3; armor 90; from `SUNDER.at`, 18 minutes, at once in a mission, `sunderOpen`; everywhere, the Hollow
    too). The owner's look B from the design sheet (the Piston Battery; drawn on the sheet as the Seismic Lance, renamed
    Nov 21 2026) as the owner's plan in IDEAS.md has it: a phased array, three hydraulic rams in a concrete block round a
    bore tower over a shot hole, and six ram plates in the ground. Its panel's **Strike the Deep** (F) and **Quake** (Q),
    then a tap (the `sunderAim` order with the blow, `setSunderAim`; `sunderStop` stands it down, the blow lost;
    `sunderReactor` its Use Reactor switch, `b.sUseR`). It winds up `charge` (60) s on `gens` (2) Generators with Fuel
    within `reach` (4) tiles, burning a Fuel every `genFuel` (30) s each, or `reactorCharge` (40) s on a Reactor with
    `uranium` (1) Uranium or an Enriched Uranium, taken as it starts (`sunderPower`, `sunderReactor`, `sunderTime`); lose
    the power and the blow is lost (`sunderStillPowered`). Then `reload` (300) s, `reactorReload` (240) on a Reactor.
    State on the building: `sMode` ('deep' or 'quake'), `sAim`, `sOn`, `sCharge`, `sTime`, `sSrc`, `sReactor`, `sReload`,
    `sShot`, `sLure`. A Quake's aim is fixed for the last `warn` (20) s, when its ring shows for everyone
    (`sunderLocked`); a Quake reaches `range` (30) tiles from the middle of the square, Strike the Deep anywhere but only
    with the Murmur on (`sunderDeepOn`: greyed out on Argos). The blow is a ripple (`sunderFire`, S.sunders: `{ id, o,
    b, m, x0, y0, x1, y1, t, at, f, done }`) running `speed` (10) tiles a second, between `travelMin` (1.5) and
    `travelMax` (6) s on the way, caving in the tunnels a tile either side of its path as it goes
    (`updateSunderWaves`), and landing at `at` (`sunderLand`): every tunnel in its circle caves in (`sunderCave`; the
    nests' own tiles stay, `sunderRoot`), every exit in it collapses. **Strike the Deep** (`deep`, 16 tiles): the circle
    is sealed (`S.mur.seal`, `{ x, y, r, n }`, through night n + `sealNights` (2): `sunderSealed` in `murmurOpenExit`),
    every nest in it loses `nestHit` (a third) of its full armor, never below 1, and sends no raid the next night
    (`b.sQuiet`, skipped by `murmurWave` and `murmurCraftWave`), a Sapper underground in it dies. **Quake** (`quake`, 5
    tiles): every colony building in it (whosever) loses `dmg` (40%) of its full armor,
    never below `floor` (10%) of it (a Command Base or Keep `baseDmg`, 20%), and its foundations crack (`b.crack`: it
    works at `crackWork` (half) speed, in `produce` and the gatherers, until repaired to full; a Wall or Gate takes
    `wallTakes` (2) times the damage, `hitBuilding`); roads and track crack (`S.crk`, a sparse layer like War scars',
    `S.crkN` of them: robots on them at `crackSpeed`, half, `sunderPace` in `speedMul`) until a Worker mends them (the
    dispatcher's step 1c, `sunderMendSpots`, the `mend` task, `doMend`: `mend` (4) s a 3 × 3 patch); robots there are
    stunned `stun` (4) s (`u.stunT`: no moving, no firing), unhurt; aircraft untouched. Nothing calls `domeCatch`: a Shield
    Dome doesn't stop it. In the Hollow each blow brings `rocks` (3) rocks down from the roof inside its circle (the
    tremors' `S.tremor.rock`, a few seconds on). Winding up draws the Murmur like the Lance's charge (`chargeWorth`,
    `murmurPower`); after a blow `b.sLure` is the next night, when every nest within `lure` (40) tiles sends its packs at
    it first (`sunderLure`), `packMul` (1.5) times bigger on Active, as ever on Quiet (`sunderPack`), and its owner is told
    at nightfall. Saved and in `hashState`; `checkSave` checks it all; an older save has none. The art
    (`renderer/b/sunder.js`, `tools/render_sunder.sh`, `tools/install_sunder.py`): the pad and block with the bore tower
    (`sunder@T`), two construction stages (`sunder-site1@T`, `sunder-site2@T`: the footing and shot-hole rig, then the
    block cast and the tower in scaffolding, `drawSunderSite`), and its moving parts each on the same frame
    (`SUNDER_FRAME`): the rams at three heights (`sunder-ram-w|e-0..2`) and the plates seated or raised
    (`sunder-plate-K-0|1`). In code (`js/render.js`, the Sundering Ray, from `SUNDER_MARKS`): winding up, the rams pump
    in turn and the plates drum down the row, faster as it nears the blow (`sunderAnim`, `sunderPhase`), dust off the
    plates, the shot hole glowing, the stacks breathing orange smoke; the blow's flash and the plates slamming in a
    ripple, the far side from the aim first (`sunderOrder`); the ripple's bulge running through the ground with dust and
    a line of cracks behind it, the heave on landing, the cracks spreading through the circle and fading over `scar`
    (300) s (`drawSunderGround`), cracked roads, the Quake's ring (for everyone in its last 20 s; its own side sees the
    aim all the way), cracks on cracked buildings and sparks round stunned robots (`drawSunderAir`); aiming draws the
    circle, a Quake's reach and the tunnels it would cave in (`drawSunderAim`). Sound (`js/audio.js`): `sundercharge`,
    `sunderthud` at every stroke of its rams (heard by everyone, in time with them), `sunderfire`, `sunderquake`.
    Flavor: "Piling rig for the arrival district’s foundations. Something under the district keeps time with it."
    Mission: First Contact's *Something Keeps Time*.
  - **Seizing megastructures** (`MEGA` in `js/defs.js`; the owner's call, Nov 24 2026). Robots that beat one to 0
    (`hitBuilding`: shots, Torches, Arc Casters, Railgunners) don't wreck it: `megaDown` knocks it out (`b.mDown`, armor
    held at 0, its owner kept on paper). Dark (`megaDark`: knocked out, or seized and offline), `updateBuilding` runs
    `megaDarkStep` instead of its work, `ownB` refuses its owner's orders (aim, call, transmit, pause, dismantle, repair),
    the start checks refuse too (`lanceBlocked`, `sunderBlocked`, `gupBlocked`, `liftCallWhy`, `atmosStormBlocked`, for
    the rivals' direct calls), `requestRepair`, `demolish` and Nanite Repair skip it, a Dome is down, an Engine's circle is
    no one's (`atmosHolds`: `p` -1) and Overcast's storm counts as broken (`stormBrokenFor`). `megaReset` loses what it was
    gathering (the Lance's and Ray's charge and aim, the Uplink's transmission, the Lift's climber, boost and restock list,
    the Dome's warm-up and Crystal burning, the Deep Core's Fuel and part-made goods, the Engine's Fuel, Uranium, wither and
    seed clocks and its storm, the City's Fuel) and keeps what it built up (`dcT`/`dcStage`, `aeT`/`aeStage`/`aeP`, the
    Lift's reserve and reload). **Seize clock** (`megaSeize`): armed army robots of one side (not aloft, not inside) within
    `reach` (3) tiles of its walls (`footDist`) and none of a foe's fill `b.mCap` toward `cap` (40) s for `b.mBy`; contested,
    it stops; empty, it runs back `decay` times as fast; a new side starts from 0 (its owner is told). Robots sent to attack
    it stop shooting and stand within reach (`strikeBuilding`: `megaHeldBy`), so an attack or a flag on it holds it. While they seize it, the owner gets a seize warning instead of repeated attack alerts.
    **Seized** (`megaSeized`; its old owner too, retaking it): owner, `noteLost`, `P.stats.captured` and `megaSeized`
    (`cities` for a City), `logEvent` `megaTaken` (`city` for a City), territory and roads redone; offline (`b.mOff`) at
    `armor` (25%) of its armor owing `b.mNeed` = `fee` (a quarter) of its build cost (`megaFee`, rounded up). `needsOf`
    asks Haulers for it; `megaCommission` takes what reaches its stock off the bill; paid (`b.mReady`) it sets `fixLeft` to
    mend it to `online` (50%) of its armor (at least 5 s of work), dispatch's repair step sends a Worker, and `doFix`
    finishing calls `megaOnline` (a Dome warms up again; `logEvent` `megaOn`). **Demolish it** (ORDERS.`megaWreck`,
    `megaWreckOrder`: `b.mWreck`, a bit per colony; not Arrival City): that colony's robots knock it out and shoot on,
    `wreck` (half) of its armor more in `b.mWr`, then `captureBuilding` destroys it, adding `salvage` (a quarter) of its
    build cost to what spills in crates (`dropLoot`). Missiles, nukes, bombs, napalm, fuel blasts and the
    Lance's shot destroy one as before (a City: knocked out). The panel (`megaParts` in `js/ui.js`): Knocked out (who is
    seizing it, how long left) or Bring it online (what it still needs), and an enemy one's **Demolish it** / **Seize it
    instead** (`sh-mwreck`, key D); the map (`drawMegaDark` in `js/render.js`) veils it dark, rings its seize reach dashed
    and fills the ring in the seizer's colour with their flag, and blinks an amber lamp while it's knocked out or offline;
    its night lights stay out meanwhile (`megaOut`: `drawMegaArt` draws its graded day art, not its lit night art; no
    `megaNight` layer, pools, beacons or Lift cable lights) and come on again once it's back online. The rivals
    (`aiMegaHold`, `AI_SEIZE` in `js/ai.js`): every 5 s a rival without a seize band out sends one (its own: at least 4
    armed; a foe's within 45 tiles of its base, not ordered wrecked: at least 6, and two for each foe's armed robot within
    8 tiles) under a flag by its walls, called home once it's taken or after 3 minutes; a march near a knocked-out one it is
    seizing stays that much longer (`aiSeizing`); a Lift it marches on for its fall it orders wrecked. A rival plans a
    road to a seized megastructure ahead of ordinary sites when it can afford one, and gives the commissioning fee
    High delivery priority until it is paid; while it owes a good (`megaFeeOwed`, a rival's only), its factories'
    conveyors don't hand that good on and keep none back from the Haulers (`feedStep`, `feedHold`), its Ammo Plant
    rests, and its Bot Foundry too once the fee has waited a while (`b.feeRest`): `AI_SEIZE.rest` (45) s for a fee of
    `restFee` (18) Alloy and Chips or more (an Orbital Lift's, a Great Uplink's), longer for a smaller one (45 × 18 ÷ the
    fee's Alloy and Chips, `P.feeN`, the most owed since it began: a Shield Dome's 9, 90 s), never for one under `restMin`
    (6) (the owner's question, decided by the economy audit of Nov 26 2026: `tools/mega-fee-audit.js` gave a Dome the
    same time online either way, 111 to 123 s, with the Foundry resting 5 to 18 s instead of 51 to 66). Before (Nov 26 2026,
    seeded games, a Lance or Deep Core seized at 10 to 12 minutes) a Smelter's Alloy went straight into the Foundry
    beside it and the fee sat a few Alloy and Chips short for ten minutes and more; now it comes online 5 to 7 minutes
    after it is seized. `hashState` covers the seize state. Test: `node tools/mega-seize-test.js`.
  - **The cap on the rivals** (`AI_MEGA_CAP`, `AI_MEGA_KIND`, `aiMegaProjects`, `aiMegaRoom`): a rival builds at most
    one weapon (the Lance, the nukes or the Sundering Ray: the `megaPick` choice counts as the one) and two megastructures in all; a
    Shield Dome (`shield`) never counts, nor does a Deep Core (`aiDeep`, above); the Atmosphere Engine is a main project (`aiAtmos`, above). Its main project is `AI_MEGA_MAIN` by doctrine (Arrival City for the Architect, once its first Silo stands or
    from 18 minutes (`aiMissileFirst`), and the Steward; the Orbital Lift for the Warden, and the Herald from `AI_MEGA.heraldLift`, 19 min; none for the
    Salvager; Arrival City for all in Domination: `aiMegaMain`). `aiLift` places the Lift from `AI_MEGA.liftAt` (15 min)
    once it has a Bot Foundry and half its Cement and Crystal (`aiLiftFunds`), with its line over the fewest of its own
    buildings, toward open ground, never its Command Base (`aiLiftSpot`), and keeps its other buildings off that line
    (`aiOnLiftLine`, in `canPlace`). Built, `aiLiftUse` calls a Security detail when attacked or before a push, Alloy or
    Chips when short (`liftShort`), keeping the last drop for an attack, and sends up what it holds more than `liftSpare`
    (60) of. The Salvager (`aiLiftAmbush`) sends `ambush` warbots to wait at a foe's anchor once a climber starts down.
    `aiMarch` goes for a foe's Lift when its fall would crush enough of the foe's (`aiLiftWorth` ≥ `liftWorth`). With the
    Great Uplink win on, the Steward's main project is the Great Uplink (`aiMegaMain`, `AI_MEGA_KIND.gup` 'main'): `aiGup`
    places it from `AI_MEGA.gupAt` (22 min) once it has a Bot Foundry and half its Cement and Crystal (`aiGupFunds`), near
    its Command Base on the side away from its rival (`aiMegaSpot`), its 3 Generators beside the site at once (their goods first, again as any is lost), and begins
    transmitting once it may with `gupGuard` (6) armed warbots within 14 tiles (`aiArmyNear`). A foe's transmission is
    every rival's first target: `rivalOf` returns the colony furthest along (`gupFoeLive`), `aiJamGup` sends all it can spare,
    garrisons too as for a storm (up to 30), to a flag within 3 tiles of it every `gupJam` (45) s while none is there or on the way (its first target the nearest gun,
    then the Uplink), `aiMarch` takes it as a march target scored 30 better, Missiles score it 40 more, a bomber 30, and
    the Lance weighs a line through it at 14 (`aiLanceWorth`). `aiCity`
    places it from `AI_MEGA.cityAt` (12 min) once it has a Bot Foundry and half the City's Cement and Fiber
    (`aiCityFunds`: its Alloy and Chips never pile up), where its reach covers the most of its factories and gatherers
    near its Command Base (`aiCitySpot`), its site first for goods (`prio` 'high'), never given up. `aiMarch` treats a
    foe's City as a march target like a fort (scored 2 better, 6 in Domination: the prize), its flag going for the City.
  - **Uranium for the late game** (`aiUranium`, `AI_MEGA.reactorAt`, `uReach`): from 13 minutes in a Nuclear race, a
    rival with no Ore Mine on a Uranium deposit and less than 2 Uranium in hand puts a Mine on the deposit nearest its
    Command Base that its land reaches (or an Outpost by the nearest unclaimed one first), every 20 s while it finds
    none; the Mine digs the Uranium first. From then on, with Uranium in hand (or a Mine on a deposit) and no Reactor,
    the Reactor goes first in its plan, past the usual limit on sites (`reactorFirst` in `aiThink`). (Before, the
    Reactor sat tenth in the plan and waited behind every Outpost, Mine and Harvester the colony wanted, with its price
    in hand: in long games both rivals held Uranium from 10 minutes on and never built one, so the choice below almost
    never came up.)
  - **The rivals** (`aiMega` in `js/ai.js`, `AI_MEGA`): from `lanceAt` (15 min; it was 25, then 18, and most games were over by then), in a Nuclear race, with a Reactor
    and Uranium to feed it, a rival picks once (`aiMegaPick`, `P.megaPick`, the reasons in `P.megaWhy`) between the
    Lance and the nukes: its doctrine's lean (`AI_MEGA_LEAN`: Architect +2, Warden +1, Steward 0, Salvager −1, Herald
    −2), +1 for the Lance when its enemy's buildings lie strung out (the best line through them takes 2 or more more than
    the best blast), −1 when they're bunched, +1 when the enemy has a Shield Dome (it swallows a nuke whole), +1 when
    Uranium is scarce (a nuke takes 12, a shot 2); above 0 the Lance (no Nuclear Silo then), else the nukes. The Lance
    only with half its cost in hand (`aiHalfway`; the owner's call of Nov 22 2026: chosen without it, 28 rivals in 160
    games gave up their Silo for a Lance none of them placed): short of that it doesn't choose yet (looked at again every
    `look`, 20 s) and its Nuclear Silo plan goes on, and once a Nuclear Silo stands or is going up it's the nukes. Its Lance
    goes within reach of its Reactor, on the enemy's side of it so its own buildings stay off its lines (`aiMegaSpot`;
    with no room there, on open ground near its Command Base, a Reactor following beside it), and fires along the line through a foe building worth the most
    (`aiLanceWorth`: its foes' buildings and army in the core, 0.3 of that for those only in the scorched edge, its own side's six times over, 5 for dropping a foe's Dome), if worth
    `worth` (6). The Sundering Ray (`aiSunder`, `AI_SUNDER`, kind 'weapon' in `AI_MEGA_KIND`): a Warden picks it as its
    one weapon (`P.megaPick` 'sunder', then no Nuclear Silo) from `pickAt` (15 min), with half its cost in hand and no
    Nuclear Silo of its own standing or going up (as the Lance, since Nov 22 2026), when the Murmur are Active and a
    nest's tunnels reach within `near` (12) tiles of its Command Base (`aiTunnelNear`); it goes up near home
    (`aiMegaSpot`, its goods first) with its 2 Generators going down with the site (again as any is lost), Use Reactor
    off. By day, after a night the Murmur raided it (or with their tunnels that close, or every `every` (2) nights while
    that nest is within 40 tiles of home: `P.sunderNight`), it strikes the deep over the nest closest to home; the night after a blow it keeps `guard` (6) warbots at the Ray (a rally); any rival with a Ray Quakes the spot
    worth the most within reach (`aiQuakeSpot`: a foe's buildings, defences and roads in the circle, its own side's
    taken off, at least `worth` 5) when its next attack is due within the wind-up, so its army arrives while the Walls
    are cracked. From `domeAt`
    (17 min), or at once against a Lance going up, a rival threatened from afar (a Lance, a Missile or Nuclear Silo, an
    Airfield or bombers) puts up a Shield Dome by a Generator nearest its Command Base (a Generator first if it has none),
    once it has half of either one's cost in hand (`aiHalfway`: the site fills as the rest comes in, and is never given
    up); its
    Missiles and nukes pass over targets under a foe's Dome (`aiDomed`).
- **Pace:** the whole game runs at 85% speed (`GAME_PACE` in `js/defs.js`) for a calmer feel; the speed button
  gives 2× and 3×.
- **Ordering bots:** the Bot Foundry only builds the bots you order. Tap it and use +1 or +5 for Workers or
  Warbots (Clear cancels the queue); with nothing queued it sits idle and uses no Alloy or Chips.
- The **Build** menu shows how many of each building you already have, and how many are being built.
- **Demolishing** returns half a building's materials straight to the nearest other storage; anything inside it (a
  Silo's Missiles, a Nuclear Silo's finished missile as its parts, a Depot's whole stock) spills out in crates for the
  Haulers to collect.
- **Land is influence** (`computeTerritory`): military buildings claim their ring (BDEFS `terr`: Command Base 8,
  Outpost 7, Keep 6), every other finished building `CIV_CLAIM` (2) tiles round itself (`civClaims`), and a military
  claim outranks the small ones. You build on your own land or on no-one's within `BUILD_REACH` (10) 8-way steps of
  your buildings, roads or track (`reachMap`, `inReach`, `landRule`), never on a rival's; defences (`DEFENCE_TYPES`)
  only on your own land. Roads, track and pipes run on any ground no rival holds that your bots can reach
  (`reachZone`); roads and track have their own owner (`S.wown`, read through `wayOwner`), so raids, missiles,
  creatures, paving and junctions go by who laid them, not whose land they're on. A rival's road only holds you back
  while the rival holds the ground under it (owner, Nov 29 2026: roads left in no-man's land between your patches after
  you took the Outposts round them stayed the rival's, so you couldn't pave them): `roadClaimable(p, t)` is another
  colony's road on p's land, or an enemy's on no-one's (not under a building, not a town's, not the Murmur's), and
  marking it for asphalt or as an Express lane (`setPaveMark`, the `paveMark` and `paths` express orders) moves it to p
  first (`claimRoad`: its light and overpass too, the old mark dropped). It's read off the land as it stands, so taking
  or losing an Outpost changes it at once and there's no new state; `hashState` covers `S.wown`. Rivals build no
  Roadworks and mark nothing, so they never claim; their raids go by `wayOwner` as before. `tools/road-owner-test.js`.
- **Warbots march in single file** on roads (`queueRoom`, `WARBOT_GAP`): a warbot on the march falls in behind the next
  warbot of its side in its lane (never behind a truck, nor one that's fighting or breaking down a Gate) and spreads out
  for its last `WARBOT_SPREAD` tiles; off-road tiles cost `WARBOT_OFFROAD` times more when it plans a route, so squads
  keep to the roads. Other traffic still never queues behind a warbot.
- **Rail Stations** can go up before any track: a rail drag over your own station skips its tile, so dragging from one
  station to another lays track that ends beside each. Dragged on across a station, the track on its two sides runs
  through it (see *Track through a station*). Or **Lay track to…** (T) on a station's panel, then click the other
  station: the best route between them is planned (see Route to).
- **Cut off** (`cutOff`, `crumble`): a finished building whose ground a rival's ring takes stops working (nothing is
  hauled to it, its worker leaves) and loses `armor / CUT_CRUMBLE` (90 s) a second until it's lost (`dropLoot`); it
  recovers if its owner takes the land back. A construction site on a rival's ground is lost at once. A land-claiming
  building can't go where its ring would cover a rival's ordinary building (`ringOverRival`; a Drop Outpost dropped, a
  Port a Ferry founds and a Crawler deploying too): cut-offs come from capture or a fort falling. The AI builds on its own land first and on open ground only when it has no spot at home.
- **Salvage:** a colony out of Stone or Fiber with no Quarry or Harvester that can still work salvages 1 every 20 s from
  its Command Base (up to 6), so it can always rebuild. Meanwhile, in a person's colony with a Quarry or Harvester
  site waiting that a road joins to storage (`P.salvaging`), that good goes only to sites, not to finished buildings (a
  running Smelter would burn the Fiber meant for the Harvester site). Not for a rival, which has its own Fiber rules:
  behind a Harvester site that never got built its Smelters went without for good. Capturing an enemy Outpost takes its land,
  and enemy buildings its ring now covers are cut off (see above).
- **Controls:** drag to pan, pinch or scroll to zoom, tap anything to inspect it. Wheel deltas are normalised and capped
  per event (smooth on a Magic Mouse or trackpad); a Ctrl + wheel pinch zooms faster, a sideways swipe or Shift + wheel
  pans, and Safari's trackpad pinch (`gesture*` events) zooms the map instead of the page. Drawing resolution is capped
  at `RENDER_BUDGET` pixels (about 4K; a 5K iMac at 2× would be four times the work) and `watchFrameRate` lowers it,
  down to 1×, if frames run below ~45 a second and drawing is what's slow (not when the screen or a power-saving mode
  holds a steady beat, such as 30 a second, nor when the simulation is the slow part), and raises it again when there's
  room; the minimap is laid out again whenever it changes. Nothing is drawn under a full screen (the pause menu, Help,
  Statistics, Send feedback, game over) while the game behind it stands still, unless the view, the canvas or the art changes
  (`drawNeeded` in js/main.js), and the demo behind the main menu is drawn 30 times a second (`DEMO_FRAME`).
- **Graphics** (a device setting: `setGfxStep` and the `GFX_LEVELS` table in js/render.js; the pause menu and Custom
  Game's Rules; kept in `localStorage` as `terrafall.graphics`, read once before the first resize, never in the game or
  an order). **Auto**, the default, is all of the above unchanged. **Saver** draws at 1×, runs at most 30 frames a
  second (`frame` in js/main.js), halves sparks, embers, smoke puffs and weather specks (`fxCount`, `wxCount`), and
  drops the city haze and the roads' wide glow at night (the pools under buildings and the road lines stay), and the
  heavier touches of `js/nature.js` (swaying plants, wind in the grass, frost, the aurora, the far-zoom tilt), and living
  lava (`lavaLive`: the lava is the still baked art, with no fumaroles or steam). **High**
  lifts the pixel budget to 21 million (a 6K screen at 2×), switches to the sharper ground chunks as soon as the coarser
  ones would be stretched (`hdLevel`), keeps twice the chunk memory, and draws 1.5× the sparks and smoke. **Ultra**
  draws at the screen's full `devicePixelRatio` (budget 36 million), with twice the effects and weather, a finer city
  haze and robots carrying a light in their colour at night (`drawUnitLights`). On High and Ultra `watchFrameRate` steps
  down once most frames of 1.5 s have been slow (instead of after 120 frames), two steps at once under 25 frames a
  second, and counts frames of up to a second (Auto takes one over 250 ms for a hitch, so a picture too big to draw four
  times a second was never brought down); it climbs back no higher than the step allows.
- **Phones and tablets (touch):** a touch on the map is only ever a touch there: the click a browser makes after it
  is cancelled (`initInput`), so the tap that opens a panel can't also press a button that appears under the finger,
  and a tap on a tile beside a button doesn't press the button. Where panels open across the bottom of the screen
  they open at **half height** (`setSheetSize`), with the goal card out of the way, and the map glides so that what the
  panel is about sits in view above it (`sheetMoved`; the map may scroll further up past its last row for this,
  `R.lift`). Under a finger (`pointer: coarse` in style.css) every button, choice, switch, stepper and slider in a game
  is at least 44 px to press (the goods counters stay 32 px high, so their two rows don't take more off the map), and no
  text in a game is under 12 px. The **grab handle** at the top of the panel drags it to full height, to half, or down to just its title
  strip (further down closes it); a tap on the handle swaps half and full. The Build list, Goods and Your robots open
  at full height, which stops below the goods and the clock. The panel's body scrolls; its handle and close button
  stay put.
- **A phone on its side** (`(orientation: landscape) and (max-height: 519px)` in style.css) has its own layout: the
  goods in one row across the top, the tools as a **rail down the left edge**, panels as a **column down the right**
  (as tall as the screen allows, so no grab handle; the map glides to bring the panel's subject out from under it), a
  mode's banner and the selection bar as a box at the bottom left beside the rail, and only the newest message, at the
  bottom right. The minimap is sized from the short side (`layoutMinimap`: 84 px there, where it got the desktop's 156
  and filled two thirds of the height), and a new game opens at a zoom that fits the short side (`enterGame`).
- **How to play on a touch screen** (`helpForTouch`): the Touch controls card (`#h-touch`) heads the contents page,
  on one screen, and key names are left out (the mouse and keyboard paragraphs and brackets that only name keys are
  marked `.keys` once at start-up, before the section pager is built, by `helpMarkKeys`, and hidden under
  `(pointer: coarse)`).
- **Messages and the goal card** (`toast`, `openMsgSheet`): a message stays for a time that fits its length (3.8 s up
  to 12; a building lost, 8 at least), lets taps through to the map, and has a **Go** chip when it's about a place. The
  last 20 are kept for the messages button beside the folded goal card. On a small screen the goal card folds by
  itself at the first tap on the map and opens again for each new step (unless you fold or open it yourself); folded
  it still counts buildings with no road. In free play the Build list pins the building the step asks for at the top
  (`OBJECTIVES[].build`, `nextBuilds`), and a building with no road to storage has Lay road at the top of its panel.
- **Colony goals, Records and achievements** (`js/goals.js`; display and device only: nothing there changes `S` or
  sends an order, so the save and the lockstep are untouched). `metaTick` (from `uiTick`, once a second of real time)
  reads the game. **Colony goals** (`COLONY_GOALS`, Colony free play): about 16 optional goals in four tiers
  (`GOAL_TIERS`: Groundwork, Long hauls, Across the planet, Accord scale), each counted from `S` by its own `count(P)`
  (a traffic light or overpass, a pipeline joining two buildings, a Generator, a Depot with supply orders, a Research Lab
  upgrade; 30 tiles of asphalt, a Road Train, a Freight Train, a run on a Trade Terminal's route, a Murmur nest; a Ropeway, a
  Viaduct, a Port and a Container Ship, a Cargo Plane delivery, goods flown along an Airship line; goods moved by Maglev pod, three Freight Trains at once, 100 Alloy a minute
  (`goodRates`), 100 robots, every upgrade), with `when` leaving out the ones the planet can't offer (`navalMap`, no
  cliffs, a Cargo Plane in the Hollow, no Murmur, no Trade Posts). A goal met stays met: its flag goes in this game's entry in `terrafall.games`
  (localStorage, `metaStart`: a new game gets an entry keyed by its seed and the time it started on this device; a
  loaded save finds the newest entry for its seed and mode that isn't further on than the save, so goals met before a
  save stay met, and those met before a load bring no second message). The goals button beside the Goal card
  (`#btn-goals`, `goalsHUD`) opens the panel (`openGoalsSheet`, sheet kind `'goals'`): the land milestones, then each
  goal with its count, a hint and a button (`goalAction`: **Show** goes to the nearest building of `at` and opens its
  panel, else the `paths` tool opens, else the Build list on the `build` building's tab with its card ringed). A goal
  met brings a message and a flash of the button. **Records** (`terrafall.records`, `metaRecordsTick`, `metaGameOver`):
  fastest win per map type and rival level, most robots, most buildings (not Walls, Gates or Ramps), longest game and
  most land held, from single-player Versus and Colony games (`metaCounts`: no mission, no multiplayer, no autopilot,
  and never Boosts, rival bans or Unlimited resources at any point, `metaAssisted`). The end screen (`#o-meta`) lists
  the records a game beat (one it set where there was none isn't news, except a first win on a map type and level) and
  the achievements it earned. **Achievements** (`ACHIEVEMENTS`, 32, `terrafall.achievements`): victories from the
  result (a win; on Hard; by Domination; on the Uplinks; a free-for-all; on every map type; each doctrine beaten at
  Medium or harder, and all five; no Pulse Turret site placed, Normal or Hard; **Full escort**, a rival Command Base
  taken with `STORM_MIN` (20) of your armed robots within `STORM_R` of it, counted each second before it fell,
  `metaStormTick`), deeds from any game played without help, multiplayer and missions too (`metaDeeds`: the first
  Ropeway and Freight Train, a nest cleared, every upgrade, the last Colony milestone, every Colony goal), and the
  missions (`metaCampaign`, from `loadCampaign`), and nine for **Horde** (any Horde game without help, alone or co-op:
  `metaHordeTick` once a second, 10 waves cleared, waves 15 and 25 in Endless, and each wave watched from its launch,
  `META.hw`, for a boss wave cleared with no building lost, `stats.lostBld`, or with no army robot up; `metaHordeOver` at
  the end, a Fixed win, Commander or harder, the Maw wrecked, a co-op win). The Records screen's **Horde** table: the
  Endless best wave per level (`terrafall.hordeBest`, co-op's under `coop`) and the fastest Fixed win (`R0.horde`,
  `R0.hordeCoop`). Earned in a game they pop up as a message. **Records** in the main
  menu's **More** (`#m-records` opens `#screen-records`, `openRecords`) shows them all; an earned achievement with
  `lore` has a button that opens the Lore guide on that page (`openLore(id)`). **Forget records and achievements**
  (two taps) clears both. Challenge modifiers don't stop a game counting: records keep the ones on (`mods`, `metaMods`)
  and achievements too (`_mods` in `terrafall.achievements`), both marked ◆ on the Records screen; a win with some on
  earns each one's **challenge badge** (`R0.mods[k]`: wins and the hardest rival, `metaModBadges`, its own row on the
  Records screen and ◆ on the planet card), and a win with a `pace` modifier (Fragile robots) isn't a fastest win.
- **Lifetime stats** (`js/stats.js`; display and device only: nothing there changes `S`, sends an order, or goes in a
  save, a replay or the hash). The **Stats** screen (main menu, **More**, `#m-life`; or **Your stats** `#ac-life` in
  Your account; `#screen-life`, `renderLifeStats`): time played (real time while a game is on screen, not paused, the end
  screen not up and the page in view), games played / won / lost / drawn / left by mode (`statsModeOf`: `vs:<difficulty>`
  single player against computers, `mp` against people, `coop` (a shared colony `S.crew`, co-op scenarios, Horde in
  multiplayer, or people together against computers), `colony`, `horde`, `mission`, `cont` Contingency battles), with time
  per mode; missions completed (missions won), robots built (`stats.bots - startBots`), buildings completed
  (`stats.built`), rival Command Bases captured (`S.log` `out` events by you), the longest game and fastest win (game
  clock; Versus or multiplayer, no help), the favourite map type. Stored in `terrafall.stats` as `{ v: 1, dev: { <id>:
  rec } }`: each device writes only its own rec (`terrafall.statsDevice`, never synced) with a rising `seq`, so two copies
  merge device by device (`statsMerge`, the higher seq) and the totals add the devices up (`statsSum`): signing in merges
  what was played signed out into the account once, and merging again never counts twice. Each game counts once:
  its progress (`ss`: the result `st` and the robots, buildings and bases counted) lives on its recent-games entry
  (`META.game`, js/goals.js), so a loaded save (even an earlier one of the same planet and mode) only adds what's new.
  `statsTick` (uiTick), `statsGameOver` (showGameOver, showMissionOver, the Contingency battle's end), `statsLeave`
  (toMenu); a game replaced or left before its end counts as left (`q`) if it ran a game minute, and moves to its result
  if finished later (`q` - 1 on that device). Written every 2 minutes in a game (each write is an account sync) and at
  the end. **Reset stats** (the foot of the screen, `statsResetRow`, a confirm step: "Reset all your lifetime stats? This
  can't be undone."; `statsReset`): the document carries a reset epoch (`reset`, the time of the latest reset) and each
  rec the epoch it counts under (`ep`); `statsMerge` takes the later epoch and `statsDoc` drops every rec from before it,
  so a reset syncs like the rest and no old copy (another device's, the account's) brings the counts back. Signed in it
  sets a new epoch (later than the last) and syncs at once: the account's stats, everywhere; a device that hears of it
  (`statsCatchUp`, before each write and each game) starts its rec again, its `seq` going on. Signed out it keeps the
  epoch, drops the other devices' recs kept here and counts under a new device id: this device only, the account
  untouched. A game's `ss.at` (when it began counting) before `statsSince` (the epoch, or this device's own last reset,
  `terrafall.statsSince`, not synced) counts nothing more, Continue or not. Tested by `tools/stats-test.js`,
  `tools/account-test.mjs` (two devices, and a reset across them) and `tools/stats-e2e.js` (browser).
- **Back and the screen** (`initBack`, `syncWakeLock`): in a game a phone's (or the browser's) Back button steps back
  like Esc instead of leaving the page: it closes the start-of-game card, a screen, a panel or a mode, clears the
  selection, and with nothing open brings up the pause menu (a history entry is added on entering a game and put back
  each time Back takes it; leaving for the main menu removes it). The screen is kept awake (`navigator.wakeLock`) while
  a game runs, and let go when it's paused, over, left or hidden. A long press brings up no browser menu.
- **Warbots by touch** (`touchSelect`, `touchOrder` in js/ui.js): tap one of your warbots to select it
  (tap it again within half a second for all of its kind in view). The selection bar (docked across the bottom in
  place of the tools on an upright phone) says what they're doing and has two rows of buttons that fit without
  scrolling: **All in view**, **Whole army**, **Box** and **Info**, then **Undo**, **Recycle** and **Save as group**
  (where the bar is under 380 px wide a few words go: Recycle 6, Save group 1, Tap again); while it shows, a tap on the map is the order a right-click gives, with a ring and
  **Undo** for 4 seconds (`ORDER_UNDO`; the `undoCommand` order sends each back to what it was doing). A drag or a
  pinch is never an order. **Box** (or a finger held still 350 ms, `LONG_PRESS` in js/input.js, then dragged, where
  you have warbots out) draws a selection box. With a panel open the bar steps aside and taps inspect.
- **Buildings on number keys** (`bldGroups`, `S.bgroups` { key: building id }, beside the robots' `S.groups`): with no
  robots selected and a building of yours open, Ctrl/⌘/Shift + 1–9 (Alt only for 7–9: Alt + 1–6 is the Army Groups') (`saveGroup`) puts it on that key; the key
  (`recallGroup`) opens its panel, twice to jump to it, and the group bar shows it as a chip. A key holds a group of
  robots or one building, and a building one key; both are kept through a multiplayer catch-up (`snap` in js/lockstep.js).
- **Vibration** (`haptic` in js/input.js): under a finger, on a device that can vibrate (`navigator.vibrate`), a short
  buzz says an order went through (a tap-to-order with warbots selected or in the Army banner, a building, Viaduct or
  Ropeway placed, a Paths plan built, Lay road) and marks a warning or alarm from the game (at most one every 2.5 s).
  **Vibration** in the pause menu (shown only on a touch screen that can vibrate) switches it off; it is kept on this
  device (`botfall.haptics`), on by default.
- **The pause menu** (`#screen-pause`; Space, Esc or the button top right): two views in one card (`pauseView` in
  js/ui.js), and it opens on the first each time. The main view: **Resume** and **Plan while paused** (in multiplayer
  **Back to the game**, and **Pause the game for everyone** beside it, with no Plan while paused), a grid of **Settings**, **Statistics**, **Photo mode** and **How to play**,
  the saves under a **Save** label (**This planet**, **File** and **Cloud**: Save this planet, Download save file and
  Save to the cloud, their full names in `aria-label` and `title`), the line on when the game last saved, then
  **Feedback** and **Save & quit**. **Settings** (`#p-setview`; **Back** or Esc returns, and the focus goes to Back on
  the way in and to Settings on the way out): the Music, Effects and Ambience sliders, **Graphics**, a switch each
  (`role="switch"`, `pauseSwitch`) for Voice lines (`#p-voice`, js/voice.js), Full screen, Weather, Scout reports and Vibration where they apply on the device,
  and **Time of day** as a Cycle / Day / Night radio group (Day locked with the Murmur, Cycle and Day on an
  always-night map, with the line under it saying why). A goal's `ui` selector for a pause-menu button lights the
  pause button while the menu is shut, and Settings or Back for a button in the other view (`COACH_OPENERS`). It fits
  without scrolling at 390×664, 844×390 (laid out wider there, Settings in two columns) and on a computer. Settings
  also has **Menu background** (Classic, the default / Colony / Planet: see The main menu under Looks). **From the main menu**: the
  **Settings** button (`#m-settings`, a gear, in the bottom row with How to play, Lore, Feedback and More) opens the same view on its own
  over the menu (`openMenuSettings`: `#screen-pause.from-menu`, in the menu's colours); every setting there is a device
  setting, so all apply. **Back** or Esc closes it (`closeMenuSettings`) and the focus returns to the button.
- **Plan while paused** (single player, missions and Contingency battles included; `planPause` in js/ui.js): the pause
  menu's **Plan while paused** (`#p-plan`, hidden in multiplayer and Observer by `mpSyncPauseMenu`), or **Shift+Space**
  (or the **Pause** key) on the map, shuts the menu and leaves `UI.paused` on with `UI.plan` set, so the simulation,
  the clock and time of day stand still while the map takes input: `uiFrozen()` (paused and not planning) is what
  `onMapTap`, `onMapCommand`, `fieldUnits`, the cursor and the reach rings check now. A banner across the top
  (`#plan-banner`: **Paused**, **Menu**, **Resume**; `syncPlanBanner` every frame) and an amber pause button
  (`body.plan-paused`) show it. Orders are applied at once as always in single player (`act`), so a placed site, a
  planned road or a warbot order is in `S` straight away: the next placement's preview and blocked tiles see it, saves
  and restore points keep it, and Haulers and Workers set off when the game resumes (nothing is queued, so lockstep,
  `hashState` and saves are untouched). **Space**, **Resume** on the banner or in the menu resume (clearing `UI.plan`);
  **Esc** steps back and, with nothing open, opens the pause menu. While planning in a mission, a site placed or a road
  laid sets `S.mission.planned`, which the Hot Metal goal *Place a building while paused* counts.
- **Game speed:** the speed chip in the top bar opens 0.75×, 0.875×, 1×, 2× and 3×.
- **Sound** (`js/audio.js`, all Web Audio, no audio files): a generative synthwave score that follows the game (menu,
  building, war when you're attacked or fighting, **Night Murmurs** when the Murmur come close (`MUSIC_MURMUR` (2) of them
  in your land or within `MUSIC_MURMUR_NEAR` (9) tiles of your buildings, lingering 35 s; enemy robots in your land too
  still bring the war music: 70 bpm Phrygian, a whispering choir of filtered noise pitched on the chord (`mWhisper`), a
  slow heartbeat, a bass creeping a semitone, far-off crystal glints; it never cuts in: the theme playing fades out over
  `MUSIC_FADE_OUT` 3 s and Night Murmurs swells in from silence over `MUSIC_FADE_IN` 9 s, and the same back at dawn,
  `musicFades`, `musicRamp`; war, the nuke alarm and the end still cut in at once), and an alarm while a nuke flies; the building music takes turns between
  three themes, `BUILD_THEMES`, every `MUSIC_ROTATE` seconds of play: Lost in a Dream, the main theme (the menu music is a
  slow take on its chords), Night Drive (Dorian, octave bass,
  claps, a plucked lead) and Horizon (half-time, a chord every two bars, an arpeggio in threes)), written a bar at a time from chord
  progressions, arpeggios, bass, drums and short melodies in 8-bar sections. **The war music** takes turns between two
  themes, `WAR_THEMES` (`warTheme`): a game's first fight gets Overdrive (112 bpm Phrygian, sixteenth-note bass,
  four-on-the-floor kick, stabs, the bell lead) and each new fight (war music again after `WAR_GAP` (30) s of game time
  without it) the other one; within a fight it stays the same. **Redline** (`war2`), the second, is darker: relentless
  and threatening, the machines grinding forward. It's built on the buzzy bass, lower and dirtier (`mGrind`: two saws an
  octave under where `mBass` plays and one an octave up, driven hard into the clipper, `boomCurve`, then through a
  resonant low-pass, with a clean sine on the note, all high-passed at 45 Hz; played dry): straight eighths on a pedal,
  the key's root whatever the chords above do, but for a half step up and the tritone (`GRIND`), its filter opening
  slowly over each whole section, 200 Hz to 1.8 kHz, and shut on the next. 104 bpm, D or C♯ Phrygian, a chord every two
  bars over the pedal (the flat second, the diminished chord on the tritone); a straight, heavy drive with no swing
  (`mKickHard` four on the floor, or a pounding half-time: kick, kick, snare, kick), a dry snare with an industrial
  clank (`mClank`), tight closed hats; a low brass swell with a minor second in it (`mBrass`), dissonant stabs on the
  downbeat (`mStabD`), a droning pedal (`mDrone` on the key's root), a cold low lead now and then (`TOLL`, `mCold`: no
  vibrato, no glide), and a noise riser (`mRiser`) into a crash and an impact (`mImpact`) on each new section.
  **The campaign theme**, **The Long Silence** (`campaign`), tells the story's arc from a level (`storyLevel`, 0 to 1)
  instead of the game: `musicStory(level)` sets it (the campaign, planned in CAMPAIGN.md, would raise it chapter by
  chapter, `(mission - 1) / 14`; while set, the theme plays in a game in place of the build themes; `null` ends it), and
  until the campaign exists the **Lore guide** plays it while it's open (`musicLore` from `openLore`/`closeLore`, at
  `LORE_STORY` (0.33), the first murmur, quiet enough to read by). At each 8-bar section the level picks a stage (its
  `stages`, each standing over the theme's own settings: `moodDef`); one key, D, all through, the stages walking the
  modes from the brightest to the darkest, and the same four-bar tune (`STORY_THEME`, played in each stage's scale, so it
  darkens with them): Landfall (0; Lydian, hopeful and wide: a halo of high chords spread across the stereo, `mHalo`, the
  shimmer, the arpeggio in threes, the bell), the colony at work (0.1; Mixolydian, half-time drums), the first murmur
  (0.25; Dorian: the drums fall away, the choir comes in, a heartbeat, the Uplink's call, `mBeacon`, which the ground
  sometimes answers in its rhythm, `mThud`), Contingency (0.4; minor, the main theme's chords, drums back, the bass
  creeping a half step), the Murmur rising (0.68; Phrygian, the climax, on Redline's machinery: its straight, pounding
  drums, four on the floor or the half-time, with the dry snare and clank and tight hats, its low grind on the pedal,
  `mGrind`, under the filter opening over each section, and an impact on each new one; a drone; the tune on a gliding
  saw lead, `mSaw`) and the Silence (0.96: everything stops; suspended chords, every progression ending away from home, two lights
  left, the tune's first bar alone, the choir again, fainter and far off). Bar by bar the level also sets how much of
  the Murmur is heard: the choir grows 15 dB from 0.25 to 0.75 (an octave higher too from 0.6), glints come oftener,
  the heartbeat beats harder, the ground answers oftener, and the road lights (the `lights` arpeggio, eight a bar) go dark
  one by one (`LIGHTS_OUT`). **Now playing** (`nowPlayingTick` in js/ui.js,
  display only): on a computer (a mouse, the wide layout) a card in the bottom left corner names each theme as it starts
  (`MUSIC_TITLES`: the menu's slow take is Lost in a Dream too, the war themes Overdrive and Redline, the Murmur's Night
  Murmurs, the nuke alarm Zero Hour, the campaign theme The Long Silence (not shown over the Lore guide, a full screen), `end`
  and the end cues none) for `NP_SHOW` ms, then fades away (nothing stays in the corner between themes); a title shown in the last `NP_AGAIN` ms (a minute) isn't
  shown again, and nothing shows with the Music at 0, in photo mode, under a full screen (the main menu is fine) or where
  it would run into the tools or the menu's card (a new theme's card waits for room). Effects include radio blips for orders, a
  Pulse Turret's tesla-coil discharge (a short charge whine, then a buzzing arc crackling with sparks: `pulse`), a
  nuke siren and blast. Every gun, blast and machine is heard from where it is (`sfx(name, x, y)`, `blastWhere`): panned
  across the view and, past its edge, quieter and more muffled by the tile, to nothing at `soundReach` (5 tiles for a small
  sound, 9 for a gun, 19 for a missile, 32 for a volcano; only a nuke, the Lance and news such as a capture carry over the
  whole map). And sounds from the map when on screen (traffic hum, louder where the moving bots bunch up in 5-tile squares, with engines
  going by, warning beeps, toots and robot chirps from the busiest squares; welding, concrete, asphalt, truck air
  brakes and horns, biome wind, jungle birds and insects). Ambience that grows with the colony (`ambienceBeds`): a
  city murmur that rises with the built-up area on screen (and a little with the colony's size; quieter at night),
  far-off horns in a big town, a soft industrial hum under working factories (it and the traffic hum wander in pitch and swell and ease, never one
  steady drone) plus their own one-shots (`WORK_SOUNDS`:
  furnaces, clanks, drills, pump thumps, beeps; the Smelter and the Bot Foundry also press, ratchet and machine), trains (`ambienceBeds`, one voice per kind however many, panned):
  a Freight Train's diesel drone climbing with its speed, a clickety-clack over the joints that quickens with it, a deep
  three-chime horn pulling out and two blasts at level crossings, air brakes squealing in, a hiss and its couplings
  clanking down the train as it stops and starts; a Streamliner's electric whine sweeping up and down with its speed
  over a rush of air, a lighter, quicker tick, a bright two-note chime pulling out, its motors humming down braking in,
  a soft sigh at the platform and a whoosh going by close (zoomed in, mid-view), aircraft engines panned to where they fly, with a rival's take-off
  roll, the approach whine and the touchdown chirp, a ship's horn leaving port, the sea's wash (full on the sea maps,
  Islands, Tidal flats and Four Isles; softer on lakes and rivers) and bubbling lava. Under it
  all, **the land's own sounds** (`natureBeds`, `biomeCall`, `nightSounds`; with the wind, the night and the sea they go through a bus of
  their own, `AUDIO.natureBus`, set by the Ambience volume apart from the effects, `NATURE_LEVEL` at full): each biome's bed (`NATURE`: leaves rustling as the wind
  gusts in the forests, grass on the savanna, sand or snow hissing in the desert and at the poles, cicadas in the
  savanna's heat and insects in the forest by day, the swamp's frogs and insects by night, the Bloom's shimmer, brighter
  by night, the ashlands' ground rumbling) and calls now and then (forest birds by day and a night bird's hoot, cicadas
  and far-off calls, frogs, drips and bubbling mud, the Bloom's sliding calls and night chimes, vents hissing, sand
  skittering, wind whistling through rock and rock ticking as it cools at night, ice cracking and groaning, snow
  sliding). Both are loudest out in the wilds and fade as the view fills with a town: `WORLD.wild` is the share of the
  land on screen that isn't built on, paved or laid with track (a third built up is all town), eased so it doesn't jump;
  the calls come every few seconds in the wilds, hardly ever in the streets, more at dawn and fewer in rain or fog.
  **The night** (`nightSounds`, `NIGHT_SET`, Nov 2026): out in the wilds a cricket chorus comes in as dusk deepens (one or
  two first, the rest joining by full night), each cricket its own pitch, pulse count, chirp rate and loudness, singing
  in bouts and falling quiet, another taking its place, so it never loops; a tree cricket's soft trill under them, a
  katydid's rasp far off on the green, warm maps (Greenreach, Blackwater, the Shoals), a cicada's buzz swelling on the
  Long Grass. In the forests (Greenreach, Emberwood) and Blackwater, now and then an owl hooting, a far-off night bird
  (a three-note whistle or a nightjar's churr) and the leaves stirring; in Blackwater peepers by the water, frogs and
  the odd splash; on the Long Grass and in the Rust a few insects and a dry, gusting wind. It follows `WORLD.wild` like
  the beds, goes quiet in a fight (`WORLD.fray`: robots fighting on screen, or a blast a moment ago) and comes back over
  ten seconds or so, thins over War scars and near a nest; rain hushes the insects (the frogs call on), a sandstorm or
  gale too, fog a little. The Hollow, Argos, the poles and the Bloom keep their own nights. It costs at most
  `NIGHT_VOICES` steady voices (made when a night first comes, let go after half a minute of day, their gates
  scheduled a moment ahead on the audio clock) and `NIGHT_SHOTS` calls at once; audio only, nothing in the sim.
  Water: surf breaking on a sea map's shore, little waves lapping at a lake's or a river's banks (quicker on a river
  delta). The ground rumbles near the volcano on a Volcano map, harder once it rumbles its warning and while it erupts,
  and over lava. The weather (`weatherSound`: `weatherAt` while weather is shown, or a planet event's dust storm) is
  heard too: rain, with thunder a moment after each lightning flash the storm shows (the same flashes: `hash2` of the
  seed and the 5-second stretch), the wind blowing up in a sandstorm, blizzard or gale (`STORM_WIND`; fog stills it),
  sand and snow hissing, leaves in a gale, embers ticking as they fall in an ashfall, an aurora's shimmer. Near a Murmur
  nest or tunnel exit, now and then (more at night), a low sound in the ground (`groundMurmur`), and at night (while
  they're up: `murmurNight`) over their tunnels too, more often the more of them are on screen (`WORLD.tun`); on an
  always-night map it goes silent in the lull before a surge (`murmurLull`). Argos is near-silent: only the
  faintest rumble for a wind, no calls, and its frozen pools make no water sounds; the Cinderlands' lakes sound like the
  lava they look like. The mix, measured against the build music at the default volumes (a tap on the music bus and one
  on these voices): a calm wild scene sits about 18 to 22 dB under the music, a storm about 11 to 14 dB under, an
  eruption about 16 dB under, and a town about 25 dB under (the land fades there); thunder and surf peak at least 8 dB
  under the music's peaks. (A drone is a narrow band of noise, so its level number is far higher than a rustle's for
  the same loudness.) Music, Effects and Ambience volumes are in the pause menu (Ambience: the land's own sounds, `AUDIO.amb` on
  `AUDIO.natureBus`, apart from the effects; default 50%, where the owner turned them down to).
- **The Murmur's voices** (`MURMUR_VOICES`, `murmurVoices` in `js/audio.js`): each form has a voice of its own, made
  like a burrowing animal's (breath, throat and ground, low and muffled as if through earth; never human, never a
  screech). A Scuttler pack chitters and scrabbles while it runs and bites (one swarm voice from where they are,
  thicker the more are on screen, a rattling churr from 4 up; a snap at each bite); a Brute grunts and huffs at each
  smash, with a heavy thud when it's a building, and now and then growls as it charges; a Leech sucks as it latches on,
  hums while it feeds (`mvHum`: climbing, brightening and quickening with its charge, as the lights round it dim) and
  crackles as it lets go; a Spitter clacks, spits, and the slurry hisses where it lands (a fizz from a gun it shorted);
  a Sapper grinds as it digs down, scrapes under the ground (panned only to the side of the view it's on, at one level:
  the way, not the spot) and the earth bursts as it comes up; a Harrow just out of sight (within 0.6 of a screen past
  the edge) breathes, long and slow, from its side, every 11 to 17 s, before it comes into view (on screen it keeps its
  own `harrow`, `harrowslam`, `harrowdown`). A death is a sigh and a drag. Very rarely (`MV_ANSWER`, 4% at each
  pulse, then 3 to 5 beats) a pack running near a Great Uplink transmitting on screen falls into its pulse's rhythm
  (`murmurAnswer`: they answer). Heard only on screen or up to `MV_EDGE` (110 px) past its edge (quieter and darker
  out there), louder zoomed in, on the Effects volume; at most `MV_MAX` (4) at once (`mvTake`: the swarm leaves the
  last one for a bite, smash or death, and a waiting Harrow breath gets the next free one); none on Argos
  (`murmurGround`), none in the lull before a surge (`murmurLull`). It all only watches the creatures from the audio
  side (pose, bite cooldown, a Spitter's `spitCd`, the dead) and keeps its own memory (`MV.seen`): nothing touches the
  simulation or `hashState`. `tools/murmur-voices.html` plays each voice (and renders it to WAV);
  `node tools/murmur-voices-e2e.js` stages a strike in view and checks each voice fires, the cap and the lull.
- **Briefing at the start:** the messages a new game opens with (where you landed, your goal, the map's notes) come
  together on one card while the game waits paused behind it; it closes by itself after a few seconds (longer for
  more text), or at a tap or key. In multiplayer the game doesn't pause for it.
- **Keyboard shortcut sheet:** press **/** during a game, or tap **Keys** in the pause menu. **/** or **Esc** closes
  it. The sheet pauses single-player games while open, and multiplayer play continues. **?** still opens **How to play**.
- **Command Deck look (the game's interface):** `body.deck` (on by default in `index.html`) dresses the whole in-game
  interface in the Command Deck look in the app icon's coral (ART_GUIDE.md, "Command Deck interface"; the "Command Deck
  in game" block of `style.css`, its `--dk-*` colours; the root `--accent` and `--danger` are coral and magenta-red too,
  and `#screen-contingency` puts back the blue ones for Contingency): near-opaque navy glass panels with coral corner
  brackets and scanlines, labels and buttons in Chakra Petch, numbers in the system monospace, alarm red as a
  magenta-red (`#ff4d8a`) apart from the coral, the Missions' light in cyan. It reskins the top bar, goal card, minimap
  ("Survey"), Army Group cards, tools, messages, panels, selection bar, banners and the screens over a game (pause and
  Settings, Statistics, How to play, Missions, Keys, the end, Boosts, multiplayer, saves); the main menu has its own
  block in the same look (below).
  Markup it adds: the callsign block first in the top bar on a wide screen (`#callsign`: `CALLSIGNS[ME]` in
  `PLAYER_COLORS[ME]`, set in `updateHUD`; in multiplayer each player's own), the robot counter's names under the counts
  (`#pop .pn`), the clock's time of day (`.ck-l`), each message's game time (`.toast[data-t]`, drawn by CSS), a label
  line over each panel's name (`sheetEyebrow`, `SHEET_EYEBROW` in js/ui.js: "Construction · sites 1/6", "Make · Yours",
  "Army group · priority 1 of 3"), and `body[data-sheet]` to light the tool whose panel is open. On an upright phone a
  panel docks above the bottom bar instead of over it (`sheetMoved` measures from the panel's top), and the Army Group
  cards are a row of small cards across the top left (`.agcards.row`, placed in `refreshAgCards`). Without the class the
  old look comes back. On a wide screen the top bar is locked to one 40 px row (two fixed rows of seven goods below
  1270 px): the goods counters are each three digits wide in tabular figures, the rate a minute sits under the number
  out of the flow, and the shortage dot sits inside the counter, so nothing moves as the numbers change; short of room
  the rates go first (their tip keeps them), then the callsign block (below 1600 px). Panels dock below the bar
  (`--hud-top`, `placeMinimap`), and the minimap hides under a docked panel. A long panel (`sheetCols`: its content
  taller than the panel) goes wider, its sections in two columns (`#sheet.cols2`, three, `.cols3`, from 1800 px wide when
  it's very long), the panel's content wrapped in `.sheet-flow` (which lays out as nothing otherwise); Missions take four
  columns, Statistics' charts two across, and the end of a game a two-column dashboard (result and buttons, the report).
  The Foundry's and the yards' orders are one compact line a type (▲ ▼ side by side, the count in grey). The good
  Chips is `chip`, also the top bar buttons' class: `body i.gi.chip` undoes `.chip` for its icon. Second pass
  (`pinSheet`, `foldLong`): a panel's `.sheet-title` is lifted out of the `.sheet-flow` and sticks to the top on a wide
  screen (`--pin-h` is its height), the Army panel's `.ar-orders` sticks under it, and a building's last `.actions` row
  (Pause, Move, Dismantle) or an Army group's `.army-cmds` is moved after the flow as `.sheet-foot` and sticks to the
  bottom. A `p.desc` or `p.hint` over three lines folds to two (`.folded`) with a `.more-btn` (More / Less, remembered
  in `UI.unfolded`). A very long panel takes three columns from 1400 px wide (`long > 1.6`). Build's cards are in tab
  order, one tab at a time (there is no All tab since Nov 27 2026: an old saved `botfall.buildTab` of `all` opens on
  Gather); the grid's CSS `order` keeps the next step, Roads, Blueprints and Walls first. Missions and Keys flow down columns (four
  or five), Statistics' tiles take one row and its charts three across. Under a mouse (`pointer: fine`) a panel's rows
  of controls are compact (buttons 34 px, order rows 30 px); touch keeps 44 px. Third pass (a 1280×720 desktop): a
  panel two columns don't hold takes three from 1200 px wide (decided in the same frame, so nothing jumps); under
  1400 px those span the screen above the dock (solid, the selection bar stepping aside), and on a short screen
  (≤ 820 px tall) a panel three don't hold takes four (`.cols4`). A short screen also packs a panel's name line, rows,
  paragraphs and upgrade cards, Keys (smaller type), Statistics (118 px charts), Missions, Settings (two
  columns) and the end of a game (its numbers two pairs a line) tighter; a mouse gets 30 px buttons there, touch
  keeps 44 px.
- **Desktop (RTS controls):** on a wide screen the top bar is one row, the tools sit in a small dock and panels open
  on the right (the Build list three cards across in a wider panel from 1600 px wide). Drag a box to select warbots (Shift adds; a box round a garrison takes its spare warbots), right-click
  ground to hold it, a rival building to attack, or your garrison to station them (with a defence's panel open instead,
  right-click an enemy to aim it there; Shift+right-click, every defence that reaches it). With warbots selected,
  Shift+right-click queues the order instead (see Queued orders below). Ctrl/Shift+1–9 saves a control
  group, 1–9 recalls it (twice jumps to it). Pan with **WASD** or the arrow keys (with Shift: `PAN_FAST` 2.5× faster; Shift+W/A/S/D always pan, no Shift shortcut uses a pan key: Workforce is Shift+K, Ally Shift+O), the window edge, or right/middle drag; hover for
  tooltips. Clicking the same spot again steps through what's piled there (a Crawler on a Foundry, workers at a site). A
  tall building is picked by its picture too (`buildingUpperAt`: the solid pixels of its art and turning head above its
  tiles, a Mooring Mast's cup, a Keep's walls; the one in front where they overlap; the Walking Factory's whole sprite,
  `walkerAtTap`; Passenger Town's buildings, `townAtTap`), robots drawn in front of it still first. Keys:
  **B** build, then **1–6** a tab (Gather, Make, Move, Defend, Mega, Terraform; **Tab** steps; a new game opens on Gather, then on the last one used; on a phone up to 480 px wide the six tabs tighten their letters and padding to fit across without scrolling, `body.deck .build-tabs` in style.css) and the
  letter on a card (`BUILD_KEYS` in js/ui.js: letters are per tab, so every building has one and none needs W, A, S, D or B;
  R is Ore Mine on Gather and Refinery on Make; elsewhere **B R** lays roads, **B X** walls), **R** (or **P**) opens and closes Paths
  and inside it picks a tool (**R** roads, **G** bridges
  and tunnels, **V** ramps, **Shift+V** viaducts, **Shift+Y** ropeways (`PATHS_SHIFT_KEYS`: every plain letter is taken),
  **E** pave, **O** one-way arrows, **L** junctions, **X** walls, **T** traffic map, **Shift+T** goods flow map, **Shift+L** rail network map), **Shift+R** Terrain routes, **Shift+X** Highlight a resource (`js/reshl.js`), **Q** army, **C** recall all warbots (selected: only those), **Shift+H** Hold (the selected warbots stay where they stand and fire at what comes in reach), **F** select the army on the front in view, twice quickly every warbot, then **1–4** front 1–4 (**Shift+1–4** adds it; `js/fronts.js`; on a robot's panel: **Follow** it with the camera; while following: stop), **,** pick idle warbots a group at a time, **Shift+F** a Bot Foundry's Order bots list from anywhere without moving the map (again: the next Foundry, `openFoundryOrders`), **Shift+U** the Trains panel (`toggleTrainsSheet`), **J** latest alert (again: the one before), **F1–F4** a camera spot (**Shift+F1–F4** keeps one),
  **H** base, **I** statistics (Economy: History), **U** robots, **Y** Economy, **[ ]** speed, **+/−** zoom, **M** minimap, **.** a co-op ping under the mouse (`coopPingHere`), **Enter** the banner's main
  button, panel buttons by the key shown on them (`SHEET_KEYS`; **Delete** twice demolishes, and on a robot's panel
  recycles it; the incoming-nuke card's **Evacuate**, **V**, works with no panel open too: `LOOSE_SHEET_KEYS`), **Space** pause, **Shift+Space** (or **Pause**) plan while paused, **Esc** back / clear selection (in Paths it takes back the last stroke; **Ctrl+Z** is Undo there, and on the map, for 10 s after placing a building, it takes the site back), **Alt+Enter**
  full screen (also a top-bar button and a pause-menu item). Chrome opens the installed app in a plain window on a
  computer (it ignores the manifest's `fullscreen`), so the app goes full screen itself on the first click unless you
  left full screen last time; Esc stays the game's key (`navigator.keyboard.lock`; hold it to leave). On a screen wider
  or taller than the map the planet's ground carries on, darkened, past the map's edges (`drawOffMap`).
  Phones and tablets keep the touch controls.

## Custom art

Buildings, bots, resources and ground use custom art made in Claude Design (`art/`, with SVG sources in
`art/source/`). The renderer that made the 3D art (three.js scenes in headless Chrome, plus the compose, effect and
terrain scripts, and `jobs.txt` with the recipe for every shipped file) is in `renderer/`: see `renderer/RENDERER.md`
to render new sprites in the same style. The art rules are in the Terrafall design system
(https://claude.ai/artifact/GAdLBz6kefeJeTRz57TTV7). The production buildings, Depot, Outposts and construction sites use the pre-rendered 3D set
(512×512, each on its own pad, placed by an `anchor` point in `art/art-manifest.js`), as do the Fuel Station, Bio
Farm, Oil Pump, Refinery, Cement Works, Asphalt Plant, Roadworks, Ramp, Ammo Plant, Missile Factory and Missile Silo
(team versions for the military ones), plus the Repair Station, the fortified Command Base, the Nuclear Reactor and
Nuclear Silo. All six robots (Worker, Warbot, Hauler, Agribot, Paver, Freight Truck) have four driving frames per team
plus brake-light and boost overlays (WebP, `driveSet()` in the manifest); the frames advance with the distance driven.
The nuclear missile's 24-frame detonation sheet and the scorch mark are custom too (the missile itself is drawn in code: `icbmArt`), and so are the Bunker,
Disruptor Tower and Mortar Pit (with their firing overlays, the Mortar's tube in 16 directions and morning, evening
and night sets), the streetlamps along roads (`streetLamps`: posts sorted with buildings and bots, lit heads and
light pools at dusk and night) and the Pulse Turret's twin violet laser and hit burst (`fx-pulse-laser`,
`fx-pulse-hit`), the 3D Pulse Turret (a base and its gun head in 16 directions, with its violet charge-up,
`turret-charge-0…15`, and the beam leaving the barrel tips in `PULSE_MUZZLES`), the Walls and Gates
(`drawBarrierArt`: the dark Citadel, smooth charcoal stone with bastion towers at the posts, razor wire on insulator
posts along the top with live arcs crackling over it now and then, and steel blast-door Gates that slide open into
the towers, layered per tile), the
Viaduct's abutment tiles (`viaduct-abut-*`) and the working loops of the Oil Pump (its beam nodding over `pump-base`),
Refinery and Smelter, the Hollow's own set and the Murmur's tunnel exits (ART_GUIDE Batch 16). Hollowgate's cave mouths are the Rock Arch (`js/mouths.js`, `renderer/b/cavemouth.js`, ART_GUIDE Batch 41): one wall section in the terrain's projection for each way the map faces, cut and closed up to each mouth's width, its cheeks under the robots and its span over them, with the throat's shadow, the light through it and the minimap's mouth bars drawn in code. Fiber's Stalks have no art: each is a clump
of **Lantern Cane** drawn in code (`js/reedcane.js`; ART_GUIDE Batch 34): tall jointed mint-teal canes, 1.5 tiles tall,
a look for each growth stage (`reedState`: a quarter grown mostly pale stumps, then canes regrowing a joint at a time,
then ripe with mint rings; a ripe clump being cut shows a third, then two thirds of its canes as stumps, from `S.amt`),
one of three clumps a tile by its position (`reedVariant`), each look drawn once and cached (`REED.cache`) and baked with
the ground after the tiles round it (`drawStalks`); at night the rings glow, a halo in the night glow map and, zoomed in,
each ring's own light (`drawReedLights`), dimmer the less grown. An oil seep
has no art at all: it is a puddle of crude made in code from its tiles (`js/seep.js`: one glossy black shape across the
seep with a white rim light, sheen and droplets, baked with the ground and gleaming faintly at night; it recedes from a
pump as it is pumped and breaks into pools) (ART_GUIDE Batch 20). The crash sites aircraft leave when they're shot down are rendered too: the broken,
burnt airframes of the Cargo Plane, the Vulcan Bomber and the Airship (`wreck-cargoplane`, `wreck-bomber`,
`wreck-airship`, every time of day, from `renderer/b/wreck.js`; ART_GUIDE Batch 19). The **Grader** is the owner's
concept A, "Dozer" (`renderer/b/rob_grader.js`, ART_GUIDE Batch 35): driving frames with its blade raised and work
frames with it down for both teams at every time of day, the earth heaped ahead of its blade at three sizes, brake,
dust and headlight overlays, and effect sheets for clods and dust off the blade, splashes and silt plumes; the ground
of the Earthworks (cuts, spoil and fill heaps, tongues of new land, trenches, fresh soil in each biome's earth, track
marks) and the plans' outlines and marks are drawn in code (`js/terraform.js`).
The map's last code-drawn pieces have art too (ART_GUIDE Batch 57, the owner's picks): the ramp (`slope`, a see-through
"graded track" over the tile's own ground; ramps side by side facing the same way are drawn as one wide ramp, the wing
walls only on its outer sides: `drawSlope`), fertile soil for every biome (`fertile` for the Red desert, `fertile-<biome>`
for the rest: `fertileArt`; on a two-biome map each tile takes its own region's, blended where the ground blends), the
Red desert's small cliff faces (`cliff`), the energy crop and the uranium deposit (`crop`, `uranium`, with their light at
night, `crop-glow` and `uranium-glow`, in the night glow map: `resourceGlow`). Fertile fields have soft, natural edges
(`paintFertile`, `fertMask`): the farmland round each tile is blended between tile centres, so outside corners are
rounded and inside ones filled, the edge wanders by noise and fades into the ground; baked with the ground, and the tiles
round a changed one are painted again when farmland comes or goes (`fertNear`).
Batch 58 (the owner's picks): a River delta's fords are "stepping stones" on a gravel bar seen through the shallows
(`ford`, see-through: `drawFord`), the Tidal flats wet sand with weed, shells and pools (`flat`: `drawFlat`; at high tide
the same image at 40% under the water, in place of the old pale tint), both edged with the fertile soil's soft mask built
from the fords, or flats, round each tile (`softOverlay`; an edge tile's masked image is kept, so the tide repainting the
flats costs no more than before), and the lava banks' fumaroles a "sulphur cone" (`vent`: `lavaVentSprite`) whose
throat's light (`vent-glow`) is added only as the light fades (by day it washed the ember out). Their steam stays in code.
The Hard Crossing's river ice is "River ice" (`ice`, ART_GUIDE Batch 59: `drawIce`, soft-edged over a pale ice ground; its frost,
cracks and the change drawn in code, `pevSeason`).
The crude-looking animals are rendered sprites (ART_GUIDE Batch 60, style A "Rendered 3D", the owner's pick: `art/fauna`,
`renderer/b/fauna.js` and `renderer/fx/whaleblow.py`, made by `renderer/tools/render_fauna.sh` and `install_fauna.py`;
drawn by `faunaArtDraw` in `js/wildlife.js`, the code shapes kept as the fallback). About 220 KB. The rest followed in
Batch 61 (`renderer/b/fauna_kin.js`, `renderer/tools/render_fauna2.sh`), about 300 KB more, mostly loaded with its biome;
the heron last, on its own rig (Batch 63, `renderer/b/fauna_heron.js`, about 50 KB, loaded with the Blackwater swamp).
The war's leftovers have art (ART_GUIDE Batch 62, the owner's picks, about 2 MB, the carpets and stumps loaded with their
biome): the healing ground is a "creeping carpet" per biome (`heal-<b>`, `heal-flowers-<b>`, the shared `heal-order`, made by
`renderer/terrain/heal_carpet.py`; `paintHealArt` in `js/warfx.js`), scrap the game's own robots fallen and charred with a
`-team` mask tinted to the owner's colour (`scrap-*`, `scrapArt`), bones a bleached skeleton (`bones-<k>-<n>`), and burnt
stumps charcoal stumps by tree family that sprout and leaf out as the ground heals (`stump-<v>-<stage>-<b>`); modelled in
`renderer/b/leftovers.js` (`renderer/tools/render_leftovers.sh`, `install_leftovers.py`), the code drawing kept as the fallback.
Boulders, Ore veins and Crystal clusters are dressed for each biome (ART_GUIDE Batch 64, the owner's go-ahead, about
570 KB, each set loaded with its biome): one shape per resource everywhere, the biome's rock and what lies on it (snow,
moss, ash, leaves, sulphur, Bloom caps); `boulder-<b>`, `ore-<b>`, `crystal-<b>` (`depositSet`) with the Ore's and
Crystal's light at night (`<key>-glow-<b>`, and the Bloom's and the Hollow's Boulders; `resourceGlow`). `resArt` takes
the tile's own region's version (two-biome maps pick per tile), else the Desert's (`resources/*.webp`); modelled in
`renderer/b/deposits.js` (`renderer/tools/render_deposits.sh`, `install_deposits.py`). Argos (and so every space map:
The Ring, Orbital platforms, The Graveyard, The Void Fleet) draws the Desert's set, its own grey one not loaded (the owner,
Dec 21 2026: the resources there were grey and hard to see); through Argos's colourless dawn and dusk grade the deposits
in view are drawn again in `color` blend (`duskResColour` in js/sunset.js) so they keep their colours, and Argos's
minimap Boulder dots are warm sandstone.
The rail track is a rendered tileset (ART_GUIDE Batch 66, the owner's pick C "Colony guideway", about 60 KB): a low
composite trough on a gravel shoulder with lit curbs, rails on a rubber strip and a centre power rail, one render per
piece and turn (`rail-<straight|curve|tee|cross|end|level-crossing|diag>-<q>`, drawn unrotated so the light stays
top-left), each with a `-strip` mask tinted the owner's colour by day and in the night glow map, the buffers' lamps
`rail-end-<q>-glow`; modelled in `renderer/b/railset.js` (`renderer/tools/render_rail.sh`, `install_rail.py`). The old
single track images (`rail-straight` … `rail-level-crossing` and their re-lit copies) are gone; the code's track and
guideway draw while the art is not in.
The roads are a rendered tileset (ART_GUIDE Batch 67, the owner's pick A "Kerb & blacktop", about 310 KB): Road pale
cast concrete in slabs with sawn joints and polished wheel tracks, Asphalt near-black with a white edge line and
pale-yellow centre dashes (none on a one-way road), both with a raised concrete kerb; the Express lane the dark motorway
with shoulders, lines, cat's-eyes and a pair's jersey barrier; one render per piece and turn (`road-|asphalt-<straight|
curve|tee|cross|end|dot|diag>-<q>`, `-1w` one-way, `xl-<piece>-<q>`; `roadPiece`, `xlPiece`, drawn unrotated by
`drawRoadArt`), a dead end's turning bulb, a road on a diagonal as true diagonal pieces (`roadBendAt`, as `railStair`).
Each tile lays its `-verge` mask first, tinted for the biome (`ROAD_VERGE`: dust, ploughed snow, ash), and a road up a
ramp is shaded toward its foot (`roadSloped`); wear, the one-way arrows, lights, congestion, paving marks and the overpass
deck stay code. At night the kerb's top (`-strip`, Road's masks serve Asphalt) lights in the owner's colour, following
bends, and the Express's cat's-eyes and studs (`-glow`) shine, both baked in the night glow map (`roadGlowTile`). The sign
gantry is `gantry-<ew|ns>-<a|b>` (`drawGantryArt`). Modelled in `renderer/b/roadset.js` (`renderer/tools/render_roads.sh`,
`install_roads.py`); the code drawing (`drawRoad`, `drawExpress`, `drawGantry`, `drawRoadGlow`) is the fallback.
The last crude code drawings are rendered too (ART_GUIDE Batch 65, the owner's picks, about 580 KB): the Horde's Maw a
"geode cage" of seven spires over the level-3 Burrow (`maw-mound`, its crystal light `-glow` breathing with the pulse; the
ring and glows stay code), the Murmur dead rolled onto their side (`murmur-dead-swarmer`, `-brute`; both with the Murmur's
art and re-lit sets), road and rail tunnels a cut-and-cover concrete lid with lit headwalls (`tunnel-road-*`,
`tunnel-rail-*`, baked, their lamps in the night glow map), the runway an asphalt airstrip (`runway-end|aim|mid`),
missiles, bombs, napalm and shells (`missile@T`, `bomb@T`, `bomb-napalm`, `shell@T`), loot a salvage crate with its lid in
the good's colour (`loot-crate` + `-team`), loose cargo per good (`load-<good>`), feed links a troughed belt and pipe
(`feed-belt-f0…3`, `feed-pipe`), bridge bends and junctions a curved deck (`<bridge|skybridge|railbridge>-j-<arms>`) and
armoured trains riveted skirts with their guns (`armor-*`); modelled in `renderer/b/maw.js`, `crude.js`, `bridgej.js` and
`dead.js` (`renderer/tools/render_crude.sh`, `install_crude.py`), the code drawing kept as each one's fallback.
Still to make: goods icons. The biome art is in `art/biomes/` (six plants per biome with their
shadows baked in, and each biome's ground, water, rock, cliff and fertile soil), and the Red desert ground, water, rock
and fertile soil are 512×512 (one image per 4×4 tiles, sharp on the zoomed-in map); all WebP to keep the single-file build small. The app icon is in `icons/` (its source: `icons/icon.svg`). Anything without an image falls back to placeholder art drawn in code, so new art can be
added one piece at a time. See **[ART_GUIDE.md](ART_GUIDE.md)** for specs, the style brief and prompts,
including the remaining pieces (goods icons).

Work is acted out in code (`workPose`, `drawWorkUnder` and `drawWorkOver` in `js/render.js`): a builder circles its site
welding, sparks flying; a worker paving spreads fresh concrete across the tile (bridge decks and tunnel linings too);
a Paver lays asphalt that steams behind it. **Gathering** (`harvestPose`, `harvestAnim`, `drawHarvest`): a robot stops
at the near edge of what it gathers, facing in (it eases back onto its path as it leaves), and works it with an arm.
It scythes Reedcane in sweeping arcs, flecks of cane flying the way the blade went (Bloom veins shed glowing violet
and teal motes as they're cut); drills Ore a few holes at a time, shaking as the bit bores in, cuttings and sparks
spraying (Uranium's cuttings glow green); breaks boulders and rock faces with a hammer, rearing back between blows,
each blow a flash, chips flung back off the rock and a cloud of dust; and scores Crystal with a cutting beam that
traces across the cluster, glints twinkling and slivers coming away. An Agribot turns from plant to plant, snipping
ripe pods and lifting them back to its hopper as leaves flutter down, or plants a row of three seedlings (crop sprouts,
or Reedcane shoots for the Grove Planter), the soil puffing up as each goes in. The glows brighten at night. It is all
drawn from the render clock and the job's own timer (`harvestTime` matches the simulation's), so nothing of it is in
the simulation; the old up-and-down bob is left for the few jobs without a pose of their own.

Weapon effects are drawn in code: muzzle flashes, tracers, gun smoke, dust kicks and bullet pockmarks round each
target (sparks on buildings), the Disruptor's arcs, and blasts with a fireball, flying debris, smoke and a scorch mark.
A Mortar Pit's shot also lights its tube's muzzle (`mortar-flash-0…15`, the one for the tube's direction, fading over
0.15 s), as a Bunker's firing slit flashes (`bunker-fire`).
A destroyed building shakes, leans and sinks into the ground in a dust cloud, with secondary blasts, and leaves rubble.
Big blasts and quakes near the middle of the screen shake the view (`fxShake`), unless the device is set to reduce
motion (`LESS_MOTION`). Each frame starts from a clean canvas state (no dash offset, line ends or text baseline left
over from the last one), and a train's wagons start again behind it after it drove unseen (`trailOf`).
Trains glide (drawing only: the simulation still runs them from tile centre to tile centre): a Freight Train or
Streamliner is drawn on the line through the middles of the tile edges it crosses (`railGlide`, js/world.js), so a
curve is one smooth swing and track laid on a diagonal (a staircase of curves) is one straight diagonal run; its
wagons follow where it was drawn, and every car, the locomotive too, is turned along the line between points a quarter
tile ahead of and behind it. A train gets no off-road scatter or road lane offset (it keeps to its rails over level
crossings) and no lagging turn. (Before, it zig-zagged tile to tile on diagonal track, its cars swinging up to 45°
either way, and shifted sideways at level crossings: `tools/train-smooth-test.js` measures both, old and new.)
A Pulse Turret charges for 0.45 s before each shot (`PULSE_CHARGE`; the charge builds while it reloads, so its rate of
fire is unchanged), energy gathering at its muzzle, then fires a thick electric beam wrapped in arcs. At night,
streetlights light every third road tile (`drawStreetLights`): sodium orange over concrete, white over asphalt.
Ground marks fade over a minute or so (at most 350 at once). Each effect can be swapped for a sprite sheet
(`frames` and `cols` in the manifest; `FX_ART` and `DECAL_ART` in `js/render.js`): see ART_GUIDE Batch 15.

## Enabling GitHub Pages

1. In the repository: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
2. The workflow in `.github/workflows/pages.yml` publishes the game on every push to `main` (the development branch
   `claude/elegant-cori-a8yj96` no longer deploys: work reaches the site once it's on `main`). The `github-pages`
   environment must allow `main`: **Settings → Environments → github-pages → Deployment branches and tags**, a Branch
   rule for `main`. To publish right away without a push, open **Actions → Deploy to GitHub Pages → Run workflow**.
   A `check` job runs first (lint, help coverage, mission data, the one-file build and the save/lockstep test, about
   5 minutes); if any fails, the site is not updated and the run names the failing check.
   Before uploading it writes the build (the commit's short hash and the date) into `index.html`'s `terrafall-build`
   tag, which feedback reports name (see Send feedback).
3. Installed copies (Add to Home Screen) check for a newer version each time they open with internet, so they update
   by themselves.

(GitHub Pages on a private repository needs a paid GitHub plan; on a public repository it is free.)

### Day and night

The planet turns: morning, day, evening and night, 12 minutes of game time round (`TOD_CYCLE` in `js/defs.js`, read
through `todPhase`), starting at dawn, with half-minute crossfades. It runs on game time, so it pauses with the game and
is saved with it; the clock in the top bar shows a sun (coloured for dawn, day and dusk) or a moon. Turn it off in the
pause menu (Day and night; a display setting kept on the device, `todStored`), except in a game with the Murmur: they
live by the night, so `todMode()` shows the cycle for Always day there (`todForced` 'murmur', `TOD.force` set by
`js/ui.js`) and the pause menu says why under the button. A map type with `alwaysNight` (the Hollow) is night whatever
the setting (`todForced` 'night'), photo mode's slider included. Nothing in the game itself ever asks what the light is:
the Murmur's nights (and the Hollow's surges) come from the game clock (`murmurNight`). Always night stays a choice
with the Murmur on, for its looks only: they still come out at the game clock's nightfall, after the dusk warning (the
pause menu's line under the button says so, as does the new-game Rules' Always night).

- **Re-lit art.** Every 3D sprite (buildings, robots and vehicles, track and bridge pieces: the 207 keys in
  `art/tod/tod-keys.js`) has a morning, evening and night version from the Claude Design day/night kit, at
  `art/tod/<time>/<same path as the day art>` (WebP, the day file's size; the kit's design names, such as cement-works
  for the Cement Works, are installed under the game's). `drawArt` draws the current time's version and fades in the
  next one over a transition (`todVariant`); only the sets in use now and next are loaded (`todFrame`), and a set's
  re-lit and graded copies of each sprite, the green and purple teams' too, are let go with it (`todDropSet`, `todFree`;
  a graded stand-in goes as soon as the re-lit image arrives), and the sprites drawn lately get the coming set's versions
  ready a couple a frame ahead of the change (`todWarm`, `artSeen`). The single-file
  build puts each set in a bundle beside the page (`dist/tod-<time>.js`, loaded when needed); the Murmur's re-lit
  sprites (`MURMUR_TOD_KEYS`) join a set only in a game with them, from their own bundle (`dist/murmur.js`).
- **Graded in code** (`out = in × multiply + add`, values from the kit's `art/tod/shared/time-of-day.json`): the baked
  ground, roads, track, pipes, plants, resources and territory tint (`todGradeGround`), and any sprite without a
  re-lit version or whose set hasn't loaded yet (`todGraded`). Tile art drawn over the graded ground (bridge piers,
  towers and cables, Viaduct decks, level-crossing barriers) goes through `withTod`, like `drawArt`. Light overlays (brake lights, boost glow,
  lamps), the UI and nuke blasts are never graded.
- **Evening and night:** vehicles' headlights (`drawHeadlights`, the kit's overlays at 3× the sprite), a glow in team
  colour under every finished building (`lightPool`, all drawn in one additive pass; small ones along Walls, bigger at Gates), a searchlight
  sweeping ahead of every Pulse Turret's gun as it turns (`drawSearchlight`), and bots' drop shadows lean left at dawn, right at dusk and
  fade at night (`todShadow`).
- **Sunsets and sunrises** (`js/sunset.js`, render only: no sim state, saves or randomness). From 75 s before the day
  turns to evening until night is in (`DUSK_TIMES`, worked out from `TOD_CYCLE`), a golden-hour grade comes in, warms
  through fire colours and deepens to magenta and violet; dawn runs the other way, gentler and cooler. Corvane sets in
  the west and rises in the east, so the ground is lit from that side of the screen and falls into a cool long shade on
  the far side, and robots' drop shadows stretch and turn violet (`duskShadowLength`, `duskShadowRgb`). Each biome has
  its palette and touches (`DUSK_BIOMES`): glints on water, motes (dust, spores, embers, pollen, ice), light shafts (off for now: the owner, Nov 21 2026),
  plant silhouettes (a map of every plant at a few pixels a tile, made a few rows a frame and kept up with the ground:
  `duskSilTiles`), pink fog, heat haze easing off; the Bloom's glow and the Cinderlands' lava wake early (`duskWake`),
  Steamwells' steam is lit gold (`duskSteamRgb`), the tops of the war's smoke columns catch the low sun (`duskSmokeRgb`, read by `wfxSmoke` in js/warfx.js), Argos has a hard terminator sweeping east to west instead (bowed, its middle leading, as on a round world: `D.lineAt`, `duskNightPath`), and the
  Hollow has none. The Ring shows as a faint arc over the top of the view zoomed out. A storm, fog or dust storm mutes
  it. Two passes: `duskGround` after `todGradeGround` (under the buildings, so team colours keep their light) and
  `duskSky` after the sky's beacons (lighter, and fainter zoomed far in). Graphics Saver keeps just the colour grade;
  with reduce motion nothing drifts or twinkles. **The light grade, Auto only** (`duskWatch`, called with each frame's
  ms from main.js; `DUSK_LITE`): while a dusk or dawn shows, frames are averaged over `win` (1) s; over `slow` (33 ms),
  or over `rise` (1.4) times the day's frames and `floor` (22 ms), the light grade is wanted, under `fast` (20 ms) the
  full one again; the day's frames are kept as a running average (`DUSK.lw.day`), and from `pre` (20 ms) the next dusk
  or dawn starts on the light grade (Nov 30 2026: the owner's game lagged at every dusk while Auto waited to change), a change at most every `dwell` (6) s (doubled, up
  to 8 times, when the last change was undone within 20 s), faded over `fade` (1.5) s (`DUSK.lite`, `D.lite`). Light:
  one soft-light pass over the ground (`duskLiteGround`) in place of the soft light, colour dodge and multiply
  (`duskFullGround`), no heat shimmer, and over everything standing one soft-light gradient on the sun's half in place
  of the tint and the glare (`duskGlare`). High and Ultra always draw the full grade, Saver its flat one. Measured
  (headless Chrome, software drawing, a 22-minute 2-colony save, the median frame drawn through to its pixels): desktop
  1600x900 at z47, day 23 ms, dusk 65-70 ms full, 45-55 ms light; phone 390x844 with touch at z35, day 18 ms, dusk
  60-68 ms full, 41-52 ms light.
  **Cheaper passes** (Nov 30 2026, the owner's 15-minute Colony save at 1920x1080, z20): the grade's gradients (the
  ground's three, the light grade's two, the glare) are painted into a canvas a quarter of the screen's size each way
  and laid over unsmoothed (`duskPaint`, `DUSK_Q`): without the graphics chip a gradient filling the screen cost twice
  a flat colour, and four pixels apart these differ by under a shade (screenshots before and after differ by half a
  shade on average). The long shadows' layer (`duskCastLayer`) is kept from frame to frame (`DUSK.castC`), made again
  only when the buildings in view, the plants, the zoom, the screen, the shadows' length (steps of `lenStep`, 0.02 of a
  building's height) or colour change, and covers `pad` (12%) more than the screen each side, so a pan within that only
  lays it over where it now falls. A pass too faint to show (alpha under 0.004) isn't drawn.
  **The evening drawn for less** (Dec 2 2026; the same save, 1920x1080, z20): the evening (6:30 to 8:30 of the day) cost
  more than the night because it drew every one of the night's soft layers at full cost, with the sunset and the day's
  cloud shadows on top; without the graphics chip a small canvas stretched over the screen costs for every pixel it
  covers, whether there is anything in it or not. Now the city's haze (`drawCityGlow`), the cloud shadows
  (`drawCloudShadows`), the night glow map (`drawBiomeGlow`: only the tiles with any glow, `R.glowMap.occ`, read back as
  tiles are painted, `glowOcc`) and the long shadows are laid over only where there is something in them (`blitMarked`
  and `markBlocks` in js/render.js: the marked blocks' runs, each clipped to whole pixels, so the picture is the same to
  the pixel); where the night sky's light is the Ring's alone it is folded into the ground's grade (`natSkyFlat`, read
  by `todGradeGround`: its colour at the screen's middle, a shade or two off at the screen's corners); and the land
  beyond the map is kept between frames (`NAT_OFF`, see **The planet view**). Median frame on Auto (headless, software
  drawing): day 29 → 19 ms, evening 77 → 54, night 52 → 29; the whole day and four more cases in IDEAS.md's git history ("A lighter
  dusk on slow devices").
Ground light follows each structure’s footprint. Mass Drivers and Catchers have local status lights, and the checked megastructures and newer ground units have lights attached to their own art. Express gantries light their two lanes independently.

- Every building and robot has a re-lit set (lit windows, beacons and team-colour glows; headlights on everything that
  drives), including the 3D Pulse Turret and its heads, every Wall and Gate piece, the Viaduct's abutments and the
  moving parts of the Generator's and Oil Pump's working loops. Light loops (the Smelter's furnace, the Refinery's
  column lights, the turret's charge-up, the walls' sparks) are never graded.

On Active outside missions, working industry near Murmur exits can feed up to two additional Scuttlers per pack
from the second night onward. Existing raid population limits still apply.

### Wildlife

Animals on the map, for looks only (`js/wildlife.js`): the Pathfinder's garden (LORE.md), Earth's animals in the green
regions and, the hardiest, at their edges; small native creatures where the land is strange; nothing on Argos. Nothing in
the game reads them: they live in `FAUNA` (never in `S`, a save or an order), move by the frame's clock with
`Math.random`, and two players needn't see the same ones. They can't be selected or tapped and carry no team colours.

- **Who** (`FAUNA_LIFE`, `FAUNA_KINDS`): deer and foxes in Greenreach and Emberwood, wildebeest and hares on the Long
  Grass, alligators and turtles in Blackwater, hares and arctic foxes in the Polar Caps, lizards and hares in the Rust,
  lizards and ash beetles in Cinderlands, lizards, turtles and red shore crabs on the Shoals, and bison, lizards and turtles in
  Steamwells. Deer, wildebeest and bison have distinct bodies and grazing poses. Sizes are true to each other (`size` in
  `FAUNA_KINDS`): about 2.7 m of animal to the tile, so a vulture's wings span little more than a wildebeest's length,
  and a herd keeps an animal's length between its members (`faunaNearSpot`). Gulls cry over the Shoals and
  Steamwells (`gullCry` in js/audio.js), mud pots pop in Steamwells, and a geyser going
  off in view is heard (`geyserSound`, from `drawSpringSteam` in js/ambient.js: render-only, at most one every 1.5 s). Shorebirds,
  songbirds or raptors fly over each region according to the habitat. Look for broad-snouted alligators with paired
  rows of scutes in Blackwater. The Bloom’s armored hinge-backs, twin-tailed switchtails and rib-winged sailwings
  share dark plates and amber eyes. Arctic foxes have shorter ears and a thicker coat than red foxes. Geese show
  white cheek patches on the water and in flight, and turtles have domed, plated shells. Cinderlands ash beetles
  have an ember-colored seam and ember moths show warm bands when they flap. Blackwater herons tuck their necks
  in flight and extend them to fish. Woodland owls have ear tufts, while snowy owls have rounded heads and pale
  barred feathers. Rock lizards dart with splayed feet and a swinging tail. Hares crouch before each bound with
  their ears back, in sandy coats on dry ground and white coats on the Polar Caps. Bats in the Rust make quick,
  banked turns at dusk on dark, scalloped wings. Hawks show broad rust-colored tails, vultures rock on fingered
  wings, crows spread a fan, and ravens trail a wedge-shaped tail. The Hollow has pale, blind crawlers, hinge-backs and cave sailwings with ragged translucent membranes. Argos is airless.
- **Where** (`faunaHab`, `faunaRoster`): seeded 8-tile cells hold local species. A road, railway or building reduces
  usable habitat within and around its footprint. Visible animals move away from new development and the occupied area
  stays quieter. Walkers may cross a road to leave the area. All wildlife remains display-only.
- **When**: by the light on screen (`TOD.state.lights`, so the Time of day setting and photo mode's slider): the day
  animals bed down a few at a time through the evening (each roster entry has its own threshold: `faunaActive`) and the
  night ones come out. Storms keep the birds down; rain puts the fireflies out.
- **The war** (`faunaHear`): new effects in `S.fx` (read only) are heard within `FAUNA_FEAR` tiles: flocks lift and fly
  off the view (with a soft flutter near the camera, `faunaFlutter`), herds bolt, small things hide. The cells round
  the noise stay empty until it has been quiet `FAUNA_QUIET` (40) game seconds; then the animals come back in from off
  the view. They step aside from robots and convoys, and a warbot on the move puts a herd to flight. No carrion birds come to wrecks
  (the owner, Nov 23 2026: robots leave nothing to eat); `faunaCarrion` is no longer called.
- **The Murmur** (read only: `murmurNight`, `dayClock` and `NIGHT_FROM`, the nests, mounds and tunnel exits, the
  packs; `faunaMurmur`): `FAUNA_DREAD` (75) seconds before a Murmur night the day animals within 18 tiles of a nest or
  exit flee from it and the rest bed down early, and `faunaHush` hushes the day calls and the insects' daytime drone in
  `js/audio.js` (`biomeCall`, `natureBeds`). At night the animals and fireflies keep away from the packs, and the moths
  scatter from lights a pack comes near. At dawn the birds fly back in, and `faunaChorus` brings the calls on fast for
  about fifty seconds (Greenreach, Emberwood, the Long Grass, Blackwater: `FAUNA_SONG`). In the Hollow the glow-worms
  go out one by one in the lull before a surge, stay dark near the Murmur through it, and the crawlers hide.
- **Night lights** (`faunaLights`, `faunaGlows`): moths (ember moths on the ashlands, glowing motes over the Bloom)
  circle streetlamps, buildings' lights and the Command Bases.
- **Drawn** from two hooks in `render`: `faunaGround`, before the buildings and robots (walkers and waders seen side on,
  as the three-quarter view shows them, birds perched, tracks in the snow), and `faunaAir`, after the smoke and under
  the aircraft (fliers seen from above with their shadows, and the glows). Colours follow the light (`faunaCol`, from
  `TOD.state`), night animals lifted a little so they still read. Sounds go through `AUDIO.natureBus`, under the
  ambience.
- **Sprites** (ART_GUIDE Batch 60, `art/fauna`): the songbird and snowbird (in flight and perched), the hawk, the vulture,
  the owls and geese in flight (the V too), the hinge-back, the ash beetle and the whale's blow are rendered strips
  (`faunaArtDraw`: frames picked from the same phases the code shapes move on, top-down ones turned to the heading and
  perched ones flipped, the fliers' shadows from a `-shadow` strip, the seams' light from a `-glow` strip drawn
  `'lighter'`, brighter at night). Night is `faunaCol`'s grade on a copy of the strip (`faunaGraded`, kept until the
  light moves a step, at most two strips re-graded a frame). Until the art loads, without it, or drawn under 3 px, they
  keep their code shapes. Batch 61 did the rest the same way: the alligator, lizard, turtle, crab and blind crawler
  (top-down), the foxes, hares, deer, bison, wildebeest and switchtail (side on, `side` pose: walk, run, standing and
  grazing frames), the swimming goose, perched owls (face on) and crow, crows, ravens and gulls in flight, the dusk bat
  (banked frames), the ember moth, the sailwing and cavewing, the leaping fish and the dolphin. Batch 63 gave the heron its
  own rig (`wade` pose, side on: a wading step, standing with the S of the neck tucked, the strike shooting the neck out
  to the water on the code's 0.4 s, coming back up with a fish about every other strike, wings up and down while it
  takes off or lands near the ground; in flight top-down with the neck folded back and the legs trailing; its rings and
  shadow stay in code). Only the frog (and the unused bat) are still drawn in code. A biome's own species load with its art (`fauna-…-polar` and the
  like: LAZY_BIOMES).
- **Cost**: none on the Saver Graphics step; at most `FAUNA_CAP` (150) animals at Auto, 1.25× on High and 1.5× on Ultra
  (`FAUNA_STEP`), and down to about half that zoomed right out (`faunaCap`), where small ones are drawn plainer.

### The Shoals (tropical coasts) and lava effects

Choose a naval map to enable **the Shoals** (tropical islands) in the biome picker. It uses coral sand, palms,
reef water and pale shallows. Gulls bank on broad, black-tipped wings and tuck in to land. Red crabs sidestep along the beaches. Small waves drift across open water. On naval maps, dolphins arch out of open water and leave a splash where they dive back in. Fish leap and
whales sometimes surface to blow. Frozen water and lava have their own scenery.
**Living lava** (Nov 2026; `js/fx.js`, ART_GUIDE Batch 46): on the Volcano and in the Cinderlands the lava moves. The
crater turns slowly, the rivers run down the flanks away from it, a long lake or river elsewhere drifts along its length
and other lakes churn slowly (`lavaLife` gives each body of lava its motion; `drawLavaFlow` moves the lava art itself,
with the ground). Over it (`drawLavaLife`) its molten channels glow and pulse (strong at night), cracks in the dark crust
open and close on the glow, highlights run with the flow and, zoomed in, bubbles swell
and pop with a spark. Small fumaroles (cinder cones crusted with sulphur, their throats glowing at dusk and night: the `vent` art, ART_GUIDE
Batch 58) stand on the banks here and there with steam rising off them on the wind, wisps
rise off the lava's edges, and where lava meets water a bank of steam hisses along the edge (`drawLavaVents`). Only
what's on screen is drawn (a pattern fill a body a chunk, bubbles and plumes capped). All of it is scenery: the
fumaroles stand on no real ground of their own (anything built there hides them) and nothing in the game changes. On
**Saver** (and with reduce motion) the lava is the old still art with its glow.
Lava's shores are rounded as water's are (Nov 28 2026; `lavaRounds` in `js/render.js`): a lava tile's corner with
ground, or water, on both sides and beyond is filled with it, and a bank's corner with lava on both sides and beyond is
filled with lava, in the same quarter circles as water's shores. The baked tiles, the dark crust at the banks, the moving
lava and its light (clipped to the rounded shape), the glow and its halo, the steam where lava meets water and the night
glow map all follow one shape. Square as before: against rock, where ground and water meet the lava at one corner, and
under a cliff's face; never on a bridge or under anything built. Saver shows the rounded shores too, still. Render only:
which tiles are lava, the map and the game are unchanged.

### Steamwells (geothermal basin)

Select **Steamwells** under **Custom Game → Planet → Biome**. The geothermal basin has sulfur-stained
limestone textures, mineral bands along lake shores, and six terrain decorations, including steaming
vents and periodic geysers. The mini pools are decorations cleared by construction. The selected
map type still determines water crossings and resource placement. The terrain and Sky islands
cliffs are rendered by `renderer/terrain/terrain_springs.py` and load in their own biome bundle.

### Wind, water, sky and the planet view

The land alive, in `js/nature.js`, for looks only: nothing there changes the game, `S`, saves or orders; what it keeps
(`NAT`) is display-only and made afresh for each game. Anything random comes from the planet's seed (`hash2`), so every
device sees the same land. Hooks in `render`: `natureGround` after the ground is drawn and before the time of day grades
it, `natureLight` after the grade (before the water's ripples), `natureOffMap` from `drawOffMap`, and `natureView` over
the finished frame (before the selection box). Reduced motion stills the sway, the gusts, the twinkles, the waves and the
clouds' drift (`natureCloudTime`).

- **Wind** (`natureWind`): one wind for the map, its way and strength from the same stretches of the weather's clock as
  the clouds' drift (`ambWind`, veering as `ambDrift` does), stronger in a spell of weather. Gusts (`natGust`) roll
  across it downwind: crests `NATFX.wind.gap` tiles apart in patches. Zoomed in past `NATFX.sway` px a tile the
  decorative plants are drawn live (`natPlants`) instead of baked into the sharp chunks (a chunk baked while they sway
  has `noPlants`; `drawPlants` skips it, `natRebake` bakes the ones on screen again one a frame), each leaning with the
  wind and the gust over it, and pushed outward for a moment by a blast near it (`natHear` reads new blasts in `S.fx`).
  (Off for now: the owner, Nov 21 2026.) At any zoom, crests of bent grass with their darker side upwind roll over the grassy land (`natSheen`: a small buffer
  masked to `natVegMask`, one tile a pixel, laid over the view in one draw), and a blast sends a ring of them out.
  Not on Graphics Saver.
- **Wet ground** (`natureWet`): through a rainstorm and for a few minutes after it (`NATFX.wetFor`) the land is darker
  and cooler, roads glossy, puddles in the low spots; at night the wet ground mirrors the streetlamps and the lit
  buildings (`natWetNight`). The spells are the weather's (`weatherAt`), so it needs no state.
- **Frost** (`natureFrost`): on the Polar Caps and Argos, and lightly on Emberwood (toned down: the owner, Nov 21), rime creeps over the land in the last of the night,
  is thickest at dawn and melts by midday, following the time of day as shown. Four layers of crystals, each with more
  than the last; not on open water, not on Saver.
- **The night sky** (`natNightSky`): the Ring's faint silver light on the land, its strength, angle and tint by planet
  (`natRing`), and on the Polar Caps, Argos and the Bloom a slow aurora's light drifting over the ground (not on Saver).
  Without an aurora (and outside Hollowgate's caves and The Ring) the Ring's light is folded into the ground's grade
  instead of a pass of its own (`natSkyFlat`, `todGradeGround`: the gradient's colour at the screen's middle, as it
  spans the whole map and changes by a shade or two across a screen); elsewhere without one it's laid over unsmoothed.
- **Water** (`natWater`): the sun's sparkle by day (thickest up the view, toward the sun), the Ring's band and Argos
  mirrored by night with stars on clear nights (fixed on the view, as reflections are), and small waves lapping along
  the shores (`natShores`). Not on lava or Argos; none of the sky in the Hollow.
- **The planet view** (`natureOffMap`, `natureView`): past the map's edge its own ground carries on, mirrored, faded and
  sinking into a haze of the biome's colour (`NATFX.haze`) that thickens outward. Zoomed far out (below
  `NATFX.tilt.from` times the furthest zoom) the camera tilts a little (`natureTiltAt`, at most `NATFX.tilt.most`): the
  finished frame is redrawn in strips, each row as wide as its distance makes it (a true perspective: straight lines stay
  straight), under a depth haze thicker toward the far side, with a few stars through it at night. `screenToWorld` and
  `worldToScreen` map through the same tilt (`natureUnwarp`, `natureWarpPt`), so taps, clicks, the box select and the
  minimap are as before; the drawing code culls by the flat frame (`viewToWorld`). No tilt on Saver. The land beyond the
  map is drawn into a canvas `NAT_OFF.pad` (12%) of the screen's longer side bigger each way (`natOffBake`,
  `natOffDraw`) and copied from it unscaled onto the parts of the screen off the map, to a whole device pixel (as the
  sharp map's chunks are); made again when the zoom, the screen, the haze or the map changes, when a tile it mirrors is
  painted again (`natOffTouch`, from `drawTile`), or the camera passes the margin; while the zoom keeps changing it's
  drawn straight onto the screen (Dec 2 2026: about a quarter of a day's frame on a map narrower than the screen).
- **The main menu's layout** (`#screen-menu` in index.html; `showMenuView`, `renderCampaignHub`, `menuArrowKey` in
  js/ui.js; the "cinematic Command Deck (M2)" block at the end of style.css). One card (`#menu-card`) with four views, in
  the Command Deck look in the app icon's coral (ART_GUIDE.md). **Home** fills the screen over the planet: the
  **TERRA/FALL** title top left (`.logo`, the coral gradient clipped to the text, a soft glow; a status line over it and
  the tagline under it), **Continue** / **Saved games** / restore points / **Rejoin** under the title when they apply;
  one console docked along the bottom (`#m-dock`: **Play** `#m-new` in the coral cell with the setup summed up on it, the
  whole cell its button, then **Campaigns** `#m-campaigns` with the Missions progress (`syncCampaignTile`), **Custom**
  `#m-customise` and **Multiplayer** `#m-multi`); and a bracketed rail on the right (`#m-rail`: the **Daily Planet**
  `#m-daily` in amber, then **How to play** `#m-help`, **Lore** `#m-lore`, **Settings** `#m-settings`, **Feedback**
  `#m-feedback` and **More** `#m-extras`, and at its foot, under the status line, the small **About · Credits** text link
  `#m-about`). Below 900 px wide the rail is a column of icons (the About link hides; More has an About row, `#m-about-row`); on an upright screen
  (`max-aspect-ratio: 23/20`, as `mplLayout`) the planet sits across the top, the title under it and Play at the foot
  with the other three under it, the rail of icons beside the planet. `#m-go` (Play / Start with its summary,
  `#m-more-sum`) moves between the dock and Custom Game's bar (`showMenuView`). The planet's marks (`#m-marks`: a ticked
  ring and its name on a leader line, placed by `mplMarks`) show on Home with the Planet background only.
  **Custom Game** (`#m-more`, `'setup'`) is as below. **Campaigns** (`#m-camps`,
  `'camps'`): a card a campaign, a picture from `art/menu/` beside a line in the setting's voice: the **Missions**
  (`#m-missions`, opens `#screen-missions`; `missionsProgress` gives finished / total and Next up, also the Campaigns
  tile's line), the **Main Campaign** (`#m-campaign`, CAMPAIGN.md, *In preparation*: not a button,
  its three acts as a teaser), **Contingency** (`#m-contingency`: calls `openContingency()` once that exists, its status
  line from `contingencyMenuLine()` if that exists too; until then *Coming soon*, which a tap nudges) and
  **Co-op scenarios** (`#m-camp-coop`: opens Multiplayer with a scenario picked, see Co-op scenarios). **More** (`#m-extra`, `'extra'`): **Observer** `#m-watch`, **Records**
  `#m-records`, **Stats** `#m-life` (lifetime stats, `#screen-life`), **Load a save file** `#m-import`, **Load from a code** `#m-cloud` (shown where it works). Every
  destination is two taps from Home at most. Back (`#m-camps-back`, `#m-extra-back`, `#m-back`) or Esc returns Home
  with the focus on the tile or button that opened the view; Esc also closes How to play and the Missions (a mission's
  brief, then the list) over the menu, and Multiplayer's first screen. The arrow keys move the focus between the
  buttons of Home, Campaigns and More by where they sit (`menuArrowKey`; Custom Game keeps its arrows for its choices),
  and Tab goes through them in reading order. Load messages (`menuMsg`, `#m-import-msg`) show above the dock or under
  More. `tools/menu-test.js` checks that every destination opens and Esc / Back return, on a computer and a phone.
- **First Play asks about the tutorial** (`#screen-welcome`; `welcomeWanted`, `openWelcome`, `welcomeChoose`,
  `initWelcome` in js/ui.js). A new player's **Play** (`#m-new`) first opens a small dialog: a one-line welcome,
  **Play the tutorial** (`#wl-tutorial`: mission 1, *Touchdown*, at the level the Missions screen would start it, as
  Campaigns → Missions → mission 1 → Start) and **Skip, start a game** (`#wl-skip`: what Play does). It asks only when
  `terrafall.welcomed` isn't set and the device shows no sign of play: no mission ticked (`loadCampaign`), no game or
  minute in the lifetime stats (`statsSum`), no goal records (`metaGames`), no autosave and no save slot; a returning
  player's Play starts a game at once. Either answer sets `terrafall.welcomed` (localStorage, in try/catch: with storage
  blocked it never asks), so it is asked once. Esc is Skip; the arrow keys move between the two buttons, and Tab stays
  inside the dialog. Multiplayer setup's Play (`mpSetupDone`) never asks, nor does a browser under automation
  (`navigator.webdriver`, so the e2e tests' Play starts a game) unless the page sets `window.BOTFALL_WELCOME`.
- **About · Credits** (`#screen-about`; `openAbout`, `closeAbout`, `initAbout` in js/ui.js). The title, a line from
  the setting, the build (index.html's `terrafall-build` tag, `dev` in the repository) and the credits: design and
  development, sound and music (made live in code with Web Audio, no recordings), art, type (Chakra Petch by Cadson
  Demak, SIL Open Font License 1.1, bundled in style.css), code (no outside libraries; the optional sign-in uses Google
  Identity Services), and a thanks to players and testers. Back (`#ab-close`) or Esc closes it, the focus back on the
  link. Two settings in `ABOUT` (js/defs.js) drive it:
  - `ABOUT.creator`: who the credits name for design and development (`'Tad E.'` since Dec 12 2026; `'the Terrafall
    team'` when empty; its first letter is capitalised on the screen), with `ABOUT.creatorTitle` (`'Terrafall
    Developer'`) in small type under it (none when empty).
  - `ABOUT.tipUrl`: the tip jar, the game's Ko-fi page (https://ko-fi.com/terrafallgame, set Dec 12 2026). While it's `''` there is no tip button at all (nor its line). Set it to an
    `http(s)://` link, a page that takes tips, and a small **Support the game** button (`#ab-tip`) appears at the
    bottom under "Terrafall is free. If you enjoy it, you can leave a tip.", opening it in a new tab
    (`target="_blank"`, `rel="noopener"`). Nothing else in the game links to it. `tools/menu-test.js` checks both.
- **Custom Game's list and pickers** (`syncSetupRows`, `openSetPop`, `closeSetPop`, `setPopKey`, `syncAdvanced` in
  js/ui.js). A large preview on the left (seed, Save, New planet, saved planets), **Match** and **Planet** as a list of
  rows (`.m-prow`, `data-pop` the id of the setting's control) and **Advanced** (`#m-adv`: Rules and Challenge, folded
  or open by `#m-adv-toggle`, `UI.advOpen`, open at first only on a screen at least 1700 × 1000; folded, `#m-adv-sum` sums it
  up), with Start in a docked bar. Each row shows its value (`setRowValue`: the lit choice, the doctrine or *Each its
  own*) and hides with its control. A row opens `#m-pop`: the row's own control (the radio row, the doctrine chips and
  each rival's dropdown, kept hidden in the row's `.m-ctl`) is moved into it while it's open and moved back on close,
  so every option keeps its handlers, data-info lines and greying out; the Second biome dropdown is shown as a list of
  choices kept in step with it. A popover beside its row on a big screen (`placeSetPop`), a sheet from the bottom under
  a scrim below 700 px wide or 500 tall. A pick closes it (not the doctrine's: each rival can get its own); ← → ↑ ↓
  move the pick through the enabled choices, Enter picks and closes, Esc or a tap outside closes, Tab stays inside, and
  the focus goes back to the row. Map type and Biome keep their card pickers (`openPicker`).
- **The main menu** (`js/menuplanet.js`): Corvane's system behind the menu on its own canvas (`#menu-planet`), the
  menu's edges shaded over it (`#screen-menu::after`). Ithaca I sits large and still in the middle of Home (`mplLayout`:
  left of the rail, between the title and the dock; across the top on an upright screen), its lit side toward you:
  Corvane is behind its left limb, the light fixed from the front, a little left and above (`mplState`), so the thin
  night side on the right shows the colonies' lights. It turns west to east (the land moves to the right), opening with
  the Rust toward you; its face is the atlas (LORE.md: The atlas):
  `art/lore/ithaca-map.webp`, the atlas made small by `tools/atlas/atlas.py` (`menu_map`: 512×256, no labels or borders,
  the regions' colours blended at their seams, the ringfall belt's craters), its alpha the colonies' night lights (towns
  along the coasts and in the territories' hearts; `mplAtlas` reads it; inline as `window.ITHACA_MAP` in the one-file
  build), drawn up smoothly into a 1024 × 512 map, its colour then sharpened from the Contingency globe's
  `art/globe/ithaca-2048.webp` when that comes (`mplHd`; not in the one-file build). The clouds are the globe's
  (`mplClouds`), else made from a fixed seed (`mplMakeMap`, a few rows a frame at launch, at half the map's resolution), and so is a face of its own
  (the old coral patchwork) until the picture comes, at most `MPLANET.atlasWait` seconds, or if it can't be had (a page
  opened from a file, whose canvas can't be read). It is shaded per
  pixel in an image up to `MPLANET.res` (520) across, 300 on Graphics Saver, from its normals (`mplShade`; the light's
  part, which holds still, is worked out once per size in `mplLightPrep`, so a frame only looks up the map and clouds;
  Argos's shadow, where the line from Argos away from the star meets the planet, works it out again there). Corvane's corona, bloom and flares (`mplStar`), the Ring (`mplRing`), Argos (`mplMoon`), the four
  vanguard Carriers (`mplCarriers`), ringfall (`mplRingfall`) and the Wren coming in on its loop (`mplWren`). The war on
  the surface (`mplWarTick`, `mplWarDraw`): fronts near the colonies' lights flicker with bursts and the odd bigger
  boom, leave fires (smoke by day), missiles' lines arc between colonies, a big strike about every half minute (busier since Nov 21 2026: up to 4 fronts, more bursts and missiles), all placed on
  the map and turning with the planet, hidden past the limb; and after `MPLANET.nukeFirst` seconds on the menu, at most
  once every `MPLANET.nukeGap`, a nuclear blast on the night side (`mplNuke`, also `MPL.nukeNow()` for testing).
  Sprites (glows, flashes, the sky) are made once. A dozen frames a second; on Graphics Saver five, the sphere shaded
  every other one, fewer flashes, no ringfall, Wren, drifting stars or lens rings; with reduced motion near-still
  (`MPLANET` time at 3%) with no flashes, just steady fires. Stops while the menu is hidden or the tab is in the
  background. While it shows, the demo game behind the menu plays on but isn't drawn (`menuPlanetCovers` in
  `drawNeeded`). Only with **Menu background** on **Planet** (`menuBg` /
  `setMenuBg`, kept on the device as `terrafall.menubg`; the default until Dec 10 2026): on **Classic** the menu shows the demo game through its dimmed
  gradient, the planet's marks hidden and the panels as solid as ever, and the canvas and map aren't even made (`mplMake` runs the first time Planet is wanted); switching to
  Classic stops the frames (`cancelAnimationFrame`) and hides the canvas at once.
- **Colony at night** (`js/menucolony.js`; a **Menu background**, `colony`, the default from Dec 10 to Dec 12 2026, when the owner put **Classic**, the demo game, back as the default): a still of the
  core of a big colony round its Command Base after dark (`art/menu/colony-night.webp`, 3840×2160, 650 KB), made from
  the game's own renderer, on its own canvas (`#menu-colony`, `.has-colony` shading the menu's edges a little deeper).
  Over it a light layer: 38 cars and 7 trains (`mcoMake`) moving tile by tile along the still's real roads and lines
  (`mcoStep`: trains keep straight and come back in from the far end of their line, cars turn at junctions now and then
  and keep right), each with headlights and a trail; the towers' beacons blinking; an Airship crossing every 70 s. Its
  map (the grid, roads, rails, beacons and the core's centre) is `art/menu/colony-night.js` (`MENU_COLONY_MAP`, 4 KB).
  The view pushes in and out over 2 minutes and drifts round the core, never past the still's edge (`mcoDraw`). 30
  frames a second at most (15 on Graphics Saver; 13 to 16 ms a frame painted at 1920×1080 in a headless browser, against about 46 for the planet),
  near-still with reduced motion; started and stopped with the planet's watch (`mplWatch` calls `mcoWatch`): only while
  the menu shows and the tab is in front, so never during a game. `menuPlanetCovers` covers it too, so the demo game
  isn't drawn under it. The canvas, sprites and picture are made the first time it's wanted. In the one-file build the
  picture is a bundle beside the page, `dist/menu-colony.js` (`MENU_COLONY_PIC`, fetched then; `MENU_COLONY_BUNDLE`).

### Cloud shadows, remains and beacons

Three touches that keep the world going on without its people, all in `js/ambient.js` and for looks only: nothing there
changes the game, `S`, saves or orders. What they keep is display-only (`R.amb`, made afresh for each game and each
load); they read the game's clock, seed, buildings and effects. Hooks: `drawRemains` after the game's ground marks
(`drawDecals`) and `drawAmbientSky` after the aircraft (`drawAirLayer`) in `render`, and the `beacon` sound in `sfx`.

- **Cloud shadows** (`drawCloudShadows`). By day soft shadows of clouds drift over everything on the ground. The sky is
  a field of cells (`AMB.cloud.cell` tiles), each with a cloud if its hash from the seed is under the cover, each cloud
  a cluster of soft puffs; the wind carries the field (`ambDrift`), each stretch of the weather's clock (`WEATHER.slot`)
  blowing the way a spell in it would (`weatherAt`'s `dir`), faster in a stretch with a spell, veering smoothly between
  stretches. So, like the weather, it comes from the seed and the game clock alone and every device sees the same sky.
  A spell of weather (or a dust storm event) thickens and darkens it (`AMB.thick` by kind); the light fades it out toward
  night (`AMB.sun`). Made in a buffer at an eighth of the screen (a quarter on Ultra) and laid over the view in one draw,
  only over the blocks of it the puffs reach (`blitMarked`; all of it once they reach over 60% of them).
  None on Argos or in the Hollow, none with Weather off, none on Graphics Saver.
- **Remains** (`drawRemains`). The game's own marks of a fight fade in a minute or two (`S.decals`: rubble, scorch; a
  wreck's fire in `S.fx`) and aren't saved. `ambScan` looks through the effects added since the last frame: a building's
  `collapse` with its fire on the same step (destroyed by force; one taken down on purpose only drops its rubble), a
  robot's or vehicle's wreck fire (`killBot`: the robot is found by where it fell and its id). Murmur nests and
  creatures leave nothing (they take their dead with them), nor do ships. Each becomes a
  remains record in `R.amb.ruins` (at most `AMB.ruin.max`, one wreck pile to a tile, only on open ground) that carries the
  rubble on as the game's mark fades (the same pieces from the same seed) and, from its age in game time, grows over by
  biome (`AMB_GROW`): grass, moss and vines in the green biomes, drifting snow in the Polar Caps, sand in the Rust, ash in the
  Cinderlands, violet Bloom veins and nodules (glowing after dark) in the Bloom and the Hollow, only dust on Argos (slower).
  After `AMB.ruin` seconds they go back into the ground; a building or site, road or track on the tile clears them at
  once. Each is drawn from a small picture (`ambSprite`, one per time of day in use, blended across the change as
  `drawArt` blends the re-lit art), made again only when its growth steps on, the zoom needs another size or the wind
  turns, a few a frame; out of view for 20 seconds, its pictures are let go. Kept in `R`, not `S`, so the simulation is
  untouched and nothing new is saved: remains don't outlive a save and load.
- **Aircraft wrecks** (`ambWrecks`, `ambWreckArt`). An aircraft's wreck is the game's own (`S.wrecks`, see **Aircraft
  shot down**), so it outlives a save and load; each is taken in as remains (kind `p`, carrying its wreck as `e.w`)
  from when it came down, and let go when the game lets it go (or the moment `wreckStands` says something is built
  on it). Drawn in `drawRemains`: the burnt ground under it, long down the way it came in and back along its skid,
  fading as it overgrows (`ambWreckBurn`); its broken airframe (`ambWreckArt`: the art `wreck-<type>`, turned to its
  heading and re-lit for the time of day by `drawArt`, its `scale` the frame's width in tiles; an aircraft with no art
  of its own gets its outline broken in two, charred); then the growth over it, in patches along the hull (three, or
  five on the Airship's; a drift of snow, sand, ash or dust in two or three and laid a little thinner so the wreck
  still shows), never going back into the ground (`AMB.ruin.p`: growth from 60 s, full at 20 minutes, slower on
  Argos). A fresh one smoulders (`ambSmoulder`: thin smoke off the hull for `AMB.ruin.smoulder` s, its embers glowing
  after dark for `AMB.ruin.embers` s). After dark every wreck is lit faintly so it shows (`ambWreckNight`, the owner's
  call): a few small flames along the hull, coming in as the embers die and dwindling to one as it overgrows, firelight
  on the ground and the hull, and a red light at one end blinking every 2.4 s. (No carrion birds come to it.)
- **Beacons** (`drawBeacons`). From evening until dawn (`AMB.beam`, faded in over the evening crossfade and out at dawn,
  so never in Always day and always in Always night or the Hollow) every standing, finished Command Base, whoever holds
  it, shines a short beam from its mast, up to four tiles or 16% of the view height, a hint of its owner's colour in it, with a soft halo, light
  on its pad, and a slow pulse every beacon keeps in time (`AMB.pulse`). In the Hollow it goes up its breach (`breachAt`);
  a base under rock would only light the roof. When your own base's beacon comes on in view, a soft low hum
  (`ambHum`, through `sfx('beacon')` and `mapVoice`).

### War scars

The owner's design (Nov 19 2026): over a long war the land between colonies turns from green nature into a World War
One battlefield. Most of it is the simulation's own and in `S` (so saves, multiplayer and every device agree), made from
the game's own blasts and the planet's hash; it is drawn into the baked ground (`paintScars`, `paintScrapTile`,
`drawStump` in `js/render.js`), so a battlefield costs nothing a frame. The War scars section of `js/sim.js` has the rules,
`SCARS` and `SALVAGE` in `js/defs.js` the numbers.

- **The setting** (`S.settings.scars`: `off`, `light` or `full`, **Full by default**). Only in the pause menu's Settings
  (`#p-scars`, `scarsPref` in `js/ui.js`, kept on this device as `botfall.scars`), never on the new-game screen. Each game
  takes it as it starts (`newGame`'s `opts.scars`: Play and Custom Game, missions, Observer, and in multiplayer the
  host's, sent with the lobby settings) and keeps it, so it can't drift between devices; changed during a game it applies
  from the next (the Settings note says so). A save from before the setting plays on with Full from where it is.
- **Craters** (`S.crater`, a byte a tile: the low four bits count shell holes, the high four a big crater's size, its
  reach in eighths of a tile). `scarBlast(x, y, r)` is called where a real explosion lands: a Mortar shell (0.45), a
  robot going up (0.3, a heavy one 0.55), a bomb (1.1), a Missile (1.4), a fuel blast (its
  reach × 0.6, at least 0.7) and a crash (the aircraft's `blast`); `scarNuke` a nuclear blast (glass to 0.7 of its reach,
  ash beyond, craters scattered across it). From `SCARS.big` (0.7) up a blast leaves a big crater (another in it churns
  it); below, a shell hole (Full only). Four or more holes in a tile churn into mud. Drawn: a rim of thrown earth round a
  dark bowl, spilling onto the tiles round it (each tile draws its share, clipped); with rain, dark puddles in the big
  ones (`drawScarPuddles`, the only per-frame part). A tile with shell holes is torn earth, browner with each. Craters never slow anything.
- **Scorch and ash** (`S.ash`, a byte a tile: 1 to `SCARS.light` a light scorch that steps back toward grass every
  `SCARS.step` s, about ten minutes in all, redrawn as it passes each third (`scarFade`); `SCARS.good` ash for good;
  `SCARS.glass` a nuclear blast's glass). Blasts scorch their reach and on Full burn their heart (r × 0.55) to ash; a
  Torch's flame lightly scorches the ground it licks (`scarBurn`); napalm burns its 3 × 3 to ash (`scarNapalm`). The
  decorative plants on ash, in a big crater or on a tile with two shell holes are drawn as charred stumps or burnt logs
  (`scarStump`, `drawStump`; `S.decor` is untouched), by the biome's tree family, sprouting and then leafing out as the
  ground heals (`warHeal` under 0.3, 0.67, then more: looks only). A Grove
  Planter planting a grove clears the scars of the tile and the eight round it (`scarHeal`).
- **Scrap** (`S.scrap`: piles `{ id, x, y, n (Alloy in it), k (0 bits, 1 hull, 2 heavy wreck, 3 rubble), c (pieces),
  o (owner), a (its turn), cut, w }`, at most `SCARS.scrapMax`). `scarBotDown` (from `killBot`, not quiet ones) and
  `scarBuildingDown` (from `destroyBuilding` by force) add it with `scrapAdd`: on a road, track or building it lands on
  open ground beside it; within 0.6 of a tile of another pile it joins it (graveyards), up to `SCARS.pileMax` Alloy.
  Worth: a Worker's, Hauler's or warbot's 0.5, a Torch's (or anything else of two rounds of parts) 1, a Bulwark's,
  vehicle's, train's or Crawler's parts / 2 (at least 1.5), a building's 1 + its Alloy cost / 2 (a Command Base's 4 more, at most 6). An aircraft wreck
  (`crashLand`, `S.wrecks`, drawn by `js/ambient.js`) gets a pile linked by `w`, worth parts / 2; cut up, the wreck goes.
  Past the cap the smallest of the oldest forty piles joins its nearest neighbour within 3 tiles (`scrapSqueeze`). Built
  over (a building, road, track or pipe), a pile goes (`scrapTidy`). Murmur creatures leave none (they take their dead),
  ships sink. With scars on, `js/ambient.js` takes in no remains of robots and buildings (the scrap stands for them).
- **Salvage** (`salvageRun`, last of `dispatch`'s jobs, every fourth round; `doSalvage`): an idle Hauler goes for a pile
  on its colony's land or in no-man's land (`S.owner` < 0; never a rival's or an ally's: "salvage battlefields", the
  owner's ask, Dec 18 2026) with a whole Alloy in its **sweep** (`scrapSweep`: the ordinary piles within `SALVAGE.sweep`
  (2) tiles of it count and are cut together, nearest first, `scrapTake`; found through `scrapGrid`, 2-tile cells, made
  again when `S.scrapVer` moves; so a broken army's bits pay while a lone warbot's half an Alloy still doesn't) less what
  its colony's robots have spoken for (`scrapTaken`), and no enemy within `CRATE_SAFE` on its land or `SALVAGE.safe` (10)
  in no-man's land (`foesNear`, cached per 4-tile cell a round). It pulls up on a road tile on its network within
  `SALVAGE.reach` (2.5) tiles of it, or, with none that near, one within `SALVAGE.field` (6) on the same ground: then
  (`t.field`) it drives off the road to the pile (phase `field`; `salvField(u)` lifts `routeOpts`' road-only rule and
  runs it at `OFFROAD_SLOW` rather than the stranded crawl, there and back with the Alloy). It cuts for `SALVAGE.time` (5)
  s, takes the whole Alloy up to its load, and goes on to storage as a crate run (`stats.salvaged` counts it,
  `stats.salvField` the no-man's land part; the first time, a message). A cut pile keeps `cut` and is drawn stripped: its
  machines turn to bare frames as its Alloy goes (`scrapArt`: whole ones kept in the share left, against `SCRAP_ART.worth`
  a robot of its kind), a frame alone once under one Alloy. The
  rival AI does the same through the same dispatch. **Warbots on a flag** (a player's, Army Groups' too: `flagLoot`, once no
  crate is left, `flagScrap`): the pile nearest the flag within `FLAG_LOOT` with a whole free Alloy in its sweep, no enemy
  within `FLAG_LOOT` of the flag (Collect crates under fire doesn't lift it): a `loot` task with `scrap`, cut for
  `SALVAGE.cutBot` (2) s, one Alloy home as a crate (`doLoot`; `stats.salvaged` and `stats.salvBots`, not `looted`).
  The Economy panel's Alloy page shows **Salvaged from scrap** (`ecSalvage`: a minute, sampled on the device, and in all).
  Test: `tools/home-crew-salvage-test.js` B, C.
- **The Murmur** (`murmurGoals`, `murmurIndustry`): heaps of 6 Alloy or more in a 10-tile cell (`scrapHeaps`) are goals
  for their tunnels, weighted like a building with charge (up to 2.5, below a Generator's 3); on Active an exit with 10
  Alloy of scrap within 12 tiles adds a Scuttler (inside the usual caps). Deterministic, from `S` only.
- **Animals and bones** (`S.bones`, at most `SCARS.bonesMax`). The fauna is scenery (`js/wildlife.js`), so the deaths
  that leave bones are worked out by the simulation (`scarFauna`): each untouched open tile in a blast's reach (no scar,
  road, building or deposit) had an animal on it with a chance of `SCARS.fauna` (more under trees, more near the middle,
  every tile for a nuke); its bones (small, a deer's or a bison's size) stay. On screen, the animals on the ground in a
  blast are killed (`faunaKilled`: gone at once), the ground the game counts as heavily scarred (`scarDead`) is no
  habitat (`faunaBusy`), and the birdsong and insects thin out as the view fills with battlefield (`faunaScarred`, read by
  `biomeCall` and the drone in `js/audio.js`).
- **The land healing and the war in the air** (`js/warfx.js`, looks only: display state in `R.wfx`, never in `S`, saves
  or the hash). Where no fighting has gone on in a 6-tile cell or the cells round it for `WARFX.heal.quiet` (150 s), its
  scars green again over `WARFX.heal.grow` (480 s, in 6 baked steps, `wfxHeal`): the scorch and ash fade back into the
  ground under them (glass less), churned mud partly, and a carpet of grass creeps over them in patches, flowers from
  step 4, until the field is grassed over with the big craters' bowls left bare (`paintScarHeal`, `paintHealArt`: the
  biome's carpet art, each step's image made once in idle time, `healStage`/`healWarm`, edged by `fertMask`; without the
  art, tufts and flowers in code by `WFX_BLOOM`). A new blast on a tile starts its healing again; fighting nearby only holds
  it. The craters, stumps, scrap and graveyards stay; `S.ash` never changes (the herds still keep off it). A loaded game
  starts healing afresh. Also drawn there, from the game's effects as they're added (`wfxScan`): **smoke columns** from
  buildings burned down, burning wrecks and big blasts, leaning with the clouds' wind, joining when close, lasting a few
  minutes (`WARFX.col`, at most 6/14/20/28 by Graphics step), thinner zoomed in and faint at their foot; **fires** that
  creep up to 2.4 tiles from a wreck over grass already scorched (trees burn higher) and die out, lighting the ground
  and buildings round them at night (`drawLightPool`); **ash and embers** drifting over a fight's 6-tile cells and
  settling over about two minutes; **shockwaves** (a ring of dust and light along the ground, `WARFX.shock`) from blasts of
  reach 1.5 or more (a Missile, Ringfall, a fuel blast, a nuclear blast) and along the Lance's line, with a flash over the
  area (none with reduced motion, and a fainter, slower ring).
- **Flames** (looks only): every fire is drawn with the burning oil's soft tongue (`fxTongue` in `js/fx.js`, cached,
  feathered all round so no flame has a hard, flat foot). `fxFlames` draws a few flickering, swaying tongues sunk into
  the fire with a soft white-hot glow low down, for a wreck's or burning building's fire, napalm and a fuel blast's
  burning ground (`drawFireFx`: 5 tongues, 3 on Graphics Saver), the grass and trees burning (`drawWfxFires`) and a
  fallen aircraft's small flames after dark (`ambWreckNight`); `fxTongueAt` turns one to stream back off a falling
  aircraft (`crashFlames`). A Torch's spray keeps its own cone. Their light at night is unchanged.
- **Burning oil** (`js/warfx.js`, looks only). A building destroyed by force (`collapseFx` marks its collapse effect
  `burn`) that is in `WARFX.oil` burns (`wfxOil`): an Oil Pump for 210 s (its last 35 guttering out) then smoulders 240 s;
  a Refinery 100 s and 140 s; a Fuel Tank 120 s and 160 s. Drawn: a jet of flame from the wellhead (3.4 tiles high for a
  well, lower and wider for a tank), its own black smoke column pouring off the top of the flame (never joined with
  another), blackened ground and the building's own ruin, wrecked and charred (art: `oilwell-ruin`, `refinery-ruin`,
  `fueltank-ruin`, ART_GUIDE Batch 54, faded in as the building sinks; without it a stump and a fallen beam or a burst
  tank's shell in code), the flame rising from its wellhead or burst tank (`WARFX.oil[...].at`), embers in it for a
  minute after. At dusk and night two light pools, flickering (`drawWfxOilLight`). Sound: `oilRoar` in
  `js/audio.js`, one voice on the Effects bus for all of them (the loudest on screen, panned to it, a little louder with
  more, at most 1.3×). A building put up on the spot puts it out in 3 s; nothing stops a rebuild. Its ruin then stays
  (see Ruins below: the burning-oil art is drawn as the building's ruin for good, not only while it smoulders).
- **Ruins** (`BRUIN` in `js/defs.js`, `bruinAdd` in `js/sim.js`, drawn by `js/ruins.js`; the owner's wish, Dec 17 2026:
  "blow up an enemy's base and it leaves tons of visible ruins"). A building destroyed by force (`destroyBuilding` with
  `burn`, not quiet: not taken down, moved, captured, swallowed by a chasm or a flood) leaves its ruin where it stood,
  in the game's own list `S.bruin` ({ id (the building's), ty, x, y (a megastructure's top-left), t, o, sp (the War scars
  rubble pile it came with, 0 for none), ax (a Mass Driver's way) }; at most `BRUIN.max` 600, the oldest going). None
  for the kinds in `BRUIN.none` (a Reactor leaves its own: `RAD`; Walls, Gates, Viaducts, Ropeways, ramps, pylons, a
  Sluice, the Sap works, a Crawler, Arrival City) or the Murmur's. Looks only to the rules: it blocks nothing. It goes
  (`bruinTidy`, every 30 ticks) when anything is built or laid on its footprint (a site, a road, track), its ground turns
  to water, a chasm or lava, or its rubble pile is salvaged down (`s.n < 1`: the Alloy was the rubble, as before);
  on War scars Off after `BRUIN.off` (1500 s). Saved with the game and hashed (id, tile, time, pile). Drawn
  (`js/ruins.js`, display state in `R.ruinfx` only): among the buildings and robots by its foot (`ruinItems`, `drawRuin`),
  from its art (ART_GUIDE Batch 56: `ruin-industry`, `ruin-plant`, `ruin-fort`, `ruin-tower`, `ruin-depot`, `ruin-mega`
  and the Command Base's, Keep's and Bot Foundry's own; the oil buildings' are their burning-oil ruins, which then stay
  for good), sized as the building was drawn (`ruinPlace`: its art's scale; a megastructure's to its square), fading in
  as the building sinks and, on Off, out over its last 90 s; under it (`drawRuinGround`, one stamp) soot and rubble
  thrown out round it, from four cached sprites a time of day; thin smoke off its broken tops for `RUINFX.smoke` (300 s,
  at most `RUINFX.smokeMost` ruins smoking in view: 12/36/48/64 by Graphics step) and embers after dark for
  `RUINFX.embers` (900 s). Zoomed far out, the ruin alone. `tools/ruins-test.js` checks the rules headless (made, saved,
  loaded in step, a bad save refused, cleared); `tools/ruins-e2e.js` checks it in the browser (a base
  destroyed, save and load, building over, salvage, Off) and times a field of 320 ruins in view.
- **Saves and lockstep.** `crater` and `ash` are saved sparse (`SPARSE_LAYERS`: tile and value pairs), the lists as they
  are; `checkSave` checks them all; `hashState` takes the blast count (`S.scarN`), every pile and the count of bones.
  `scarLevel()` is 0 for Off (no layers: `S.crater` and `S.ash` are null).

## Project layout

```
index.html, style.css     page, HUD and menus
js/util.js                RNG, noise, heap, helpers
js/defs.js                all game data and balance numbers (costs, timings, ranges)
js/world.js               map generation, game state, territory, placement rules, save/load
js/path.js                A* pathfinding
js/sim.js                 simulation: logistics, workers, production, combat
js/ai.js                  rival AI
js/contingency*.js        Contingency: the atlas table and outlines, the campaign's engine, the globe's drawing, its
                          screens and the bridge to battles
js/missions.js            mission campaign: goals, hand-placed map features, progress
js/orders.js              every player action as an order: a name and plain arguments, checked against the player
js/lockstep.js            multiplayer: every device runs the game, only orders travel (see Multiplayer below)
js/net.js                 multiplayer: the connection to the relay (rooms, reconnecting, catching up)
js/mpui.js                multiplayer screens: host, join, the lobby, the in-game banner, pause and leave
js/coop.js                shared colony co-op: the partner's cursor, pings, who-placed-what badges and log lines, roles
js/feedback.js            Send feedback: the form (main menu and pause menu) that posts to the relay's /feedback
js/goals.js               Colony goals, Records and achievements: read from the game, kept on the device (display only)
js/photo.js               photo mode: the interface hidden, a time-of-day slider and Save picture (a PNG of the map)
js/watch.js               Observer mode: computer colonies play while you watch, with a scout report and a camera that follows the fighting
js/replay.js              Replays: each single-player game recorded (start, orders, fingerprints, checkpoints) and watched again
js/scout.js               scout reports in your own games: what a computer rival starts doing, as a message with Go
js/blueprint.js           blueprints: a block of buildings and its roads kept on the device, placed again through orders
js/qol.js                 interface helpers: camera spots, recent alerts (J), goods a minute and warnings, save slots and Continue
js/polish.js              interface helpers: reach rings, health bars switch, +N popups, panel ?, Idle (,), Surrender, Rematch
js/polish3.js             the Daily Planet, multiplayer chat, Ready and colours in the lobby, who's reconnecting
js/charts.js              line and bar charts for the statistics screen
js/economy.js             the Economy panel: each good, the whole supply chain, bottlenecks, History; its map overlay
js/routes.js              Terrain routes (Shift+R): walkable ground, cliffs, ramps; click for the way on foot from your base (looks only)
js/reshl.js               Highlight a resource (Shift+X, FIND on the minimap): one kind's deposits lit, fields tagged, edge arrows (looks only)
js/render.js              canvas renderer and placeholder art
js/daynight.js            day and night: the clock, re-lit art sets, grading, headlights, light pools
js/wildlife.js            the wildlife: animals on the map by biome and time of day, scattered by the fighting (looks only)
js/ambient.js             cloud shadows by day, remains that overgrow, the Command Bases' beacons by night (looks only)
js/sunset.js              sunsets and sunrises: each biome's dusk palette, long light, glints, motes, shafts (looks only)
js/warfx.js               the war on the land: smoke columns, creeping fires, ash and embers, shockwaves, the scars healing (looks only)
js/ruins.js               buildings' ruins (S.bruin): their art among the buildings, the soot and rubble round them, smoke and embers (looks only)
js/input.js               touch and mouse controls
js/ui.js                  HUD, build menu, info panels, objectives
js/audio.js               synthesized sound effects
js/main.js                boot and main loop
art/art-manifest.js       register custom art here
art/lore/                 the Lore guide's pictures (the planet, the atlas, the regions, the Murmur), and the menu planet's
                          face (ithaca-map.webp, the atlas made small)
art/globe/                the Contingency globe's surface (ithaca-2048.webp, ithaca-4096.webp) and clouds
art/menu/                 the Campaigns cards' pictures (tools/menu_icons.py: Missions, Contingency, Co-op scenarios; the rest 160 px crops of art/lore/) (inline in the one-file build); colony-night.webp and .js, the Colony at night menu background
art/town/                 Passenger Town's buildings (renderer/tools/install_town.py; town-art.js lists them): loaded only
                          for that map
tools/atlas/              atlas.py draws the atlas of Ithaca I (LORE.md) and the menu planet's face; globe.py its globe views;
                          globe_texture.py the Contingency globe's surface (art/globe/), globe_borders.py its outlines
tools/headless-sim.js     AI-vs-AI balance test without a browser
tools/smoke-test.js       browser test on a phone-sized screen (Playwright)
tools/menu-test.js        the main menu: every destination opens (two taps at most) and Esc / Back return (Playwright)
tools/breach-touch-test.js Breach on the selection bar under a finger: armed, then a tap on your own Earth Bank shoots it (Playwright)
tools/coop-green-test.js  co-op Colony's Goal over the lockstep: the host's Made ready (or Free play) on every device, the win on both
tools/build-single.js     bundles the code into dist/terrafall.html, and every picture into bundles beside it (so the page,
                          about 4 MB of code, stays far under its host's 16 MB a file): art-{buildings,bots,effects,other}.js
                          (loaded as the page starts: loadArt), biome-<b>.js (every biome's art but the Desert's, when
                          played: LAZY_BIOMES), murmur.js (the Murmur's, in a game with them), town.js (Passenger Town's buildings, on that map), orbital-art.js (Orbital platforms' backdrop, on that map), ring-art.js (The Ring's backdrop, on that map), tod-<time>.js (each time of
                          day's re-lit set) and lore.js (the Lore guide's pictures). Copied without its folder, the page
                          still runs, drawn in code.
relay/                    the multiplayer relay and player feedback: a Cloudflare Worker (deployed by .github/workflows/relay.yml)
```

Plain JavaScript, no build step and no dependencies. Balance tweaks mostly live in `js/defs.js`.

### Multiplayer

Two to four people play one game, each on their own phone, tablet or computer (any mix), with computer rivals
in any places left over. Everyone sees the whole map.

**The lobby's screen** (`#screen-mp`, the last block of `style.css`) fills the window over a blurred view of the chosen
region (`mpBackdrop`): the commanders' cards (`renderLobby`: each colony's colour as the game will deal it, `mpLook`, and
its Command Base, `mpBases`), the co-op scenarios and the chat, the planet with its map and rules (`mpPlanet`), and Leave,
Ready and Start along the bottom; one column under 900 px. **The countdown** (`mpLaunch`): each device shows the same 3-2-1
when the start arrives, then makes the game (`mpOnStart`). It's outside the simulation: messages that come in meanwhile are
held (`mpLaunchHold`, asked by `netIn`) and taken in once the game is made. A reloaded page, a reconnect, a game resumed
from a restore point and a page in the background go straight in.

**Playing.** Main menu → **Multiplayer**. One person types their name and taps **Host a game**: the lobby shows a
five-character room code, and **Share** sends it (with a link that opens the game straight to it). The others type
their name and the code and tap **Join**. The host can **Change settings** (the usual new-game screen: map type,
biome, size, rules, how many colonies in all and how hard the computer rivals are), picks each computer place's
**doctrine** from its card in the lobby (pointing at a card, or tapping it, says in a line how that doctrine plays, and
How it plays opens the whole of it) and taps
**Start game**. In the game:

- The menu button (top right) opens the menu without stopping the game; **Pause the game for everyone** pauses all
  of you (anyone can resume). The game runs at one speed for everyone.
- **Your colour and Ready** (`js/polish3.js`, on a relay with the `prefs` cap): each player picks one of the four team
  colours in the lobby (`mp-colors`; one taken by someone else is disabled) and taps **Ready** (`mp-ready`); both go to
  the relay as `prefs {ready, color}` and come back in the lobby's seats. The host's **Start game** waits for everyone
  here to be ready (`mpReadyGate`: a second tap within 5 s starts anyway). At the start the host turns the picks into
  `settings.look` (`mpLook`: by colony, a pick where it's free in seat order, then the usual colours), and every device
  applies it in `mpOnStart` before the game is made (`applyLook`: `PLAYER_COLORS`, `RIVAL_NAMES`, `CALLSIGNS` and
  `TEAM_ART`, so `artFor` picks the team art `@<artTeam(owner)>`). The game itself never reads it (not in `hashState`);
  any other game wears the usual look (`lookTick`).
- **Chat** (`js/polish3.js`): in the lobby (`mp-chat`, relay `chat` cap) and in the game (**Enter**, or the round Chat
  button `btn-chat` on touch; Enter sends, Esc closes, Tab or **All/Team** picks who reads it when you have a teammate
  and a human rival). Lines are plain text (escaped, control characters dropped, 140 characters) sent as `chat
  {text, id, team?, to?}`; the last 40 are kept, the last 6 fade over the map. **Mute** (`terrafall.chatMute`) hides
  the others' lines and counts them on the button. Never an order, never in the game.
- **Pings** (`js/coop.js`) are team-only: they go to the people running your colony and your allies' players
  (`mpTeammates`), never to a rival (the relay passes `mark` to its `to` only, and `coopPeer` drops one not from a
  teammate). **Alt+click** on the map or minimap, `.` under the pointer, a long press (550 ms) on the minimap, or
  **Ping** on the bar; three per 5 s (`PING_RATE`). A game with no human teammate (1 vs 1, a free-for-all, or only a
  computer ally, whose commands go through the Ally panel and its own pings) has none: `pingOn` is false, the Ping
  button stays hidden, `.` and the long press do nothing, Alt+click is a plain click, and nothing is sent. Pings never
  touch the game (`hashState`). `node tools/ping-test.js` checks it all in the browser, through the relay's Room.
- If someone's connection drops, the others' games wait for it; after 12 seconds the computer runs that colony.
  The relay's presence (its `lobby` message, in a game too) marks who is reconnecting: the waiting banner says
  *Waiting for Sam (reconnecting)*, and *Sam reconnected.* when they're back (`mpPresence3`). The dropped device shows
  **Reconnecting…** (with the try count) while `net.js` retries by itself, then catches up from the relay's log.
  When the device comes back it catches up and the colony is handed back. A page that reloads (or a phone app that
  was closed) offers **Rejoin multiplayer game** on the main menu, and gets the game from the others. Rejoining a
  paused match keeps it paused. **Cancel** keeps the seat available for another attempt.
- **Leave the game** hands your colony to the computer for the rest of the game. A multiplayer game isn't saved for
  Continue.
- **Restore points** (`js/mprestore.js`; the vote and the rollback in `js/lockstep.js`, the relay's open places in
  `relay/src/index.js`). The host's device (`mpIsHost`) keeps one every game minute, the last 5 in memory, taken at the
  start of a whole-second turn (lockstep's `MP.onPoint`, `mprPoint`), so the lockstep restarts cleanly on it. Other
  devices keep none. In the pause menu the host gets **Restore point** (`#p-mpr-group`: *3 min ago · 12:00 in game*)
  and **Ask to go back** (`mpRollAsk`): a numbered relay message `rq {id, who, time, ago}`, where `who` is the people
  still playing, worked out on the host's device (not the computer's colonies, not anyone whose colony is out and only
  watching). Each of them gets a card (`#mp-vote`: *Host wants to go back to 3 min ago*, **Agree** / **Refuse**, 30 s,
  `LS.VOTE_S`; the host's card can **Call it off**) and answers `rv {id, yes}`. One refusal cancels it on every device;
  so does `rx` (the host's 30 s ran out, or it called it off), each with a line. When every yes is in, the host sends
  `roll {id, e, data}` (the saved game, in pieces like a snap); every device takes it at the same place in the relay's
  stream (`mpApplyRoll`): the game is replaced, and the lockstep starts again from the point's turn as a new **epoch**
  (`MP.epoch`: turn packets, snaps and stall drops carry it, and one from an earlier epoch, still on its way, is let
  go). Who the computer covered for is carried over. The fingerprints are compared from the first whole second after,
  and a device that differs gets the host's game, as always. Only the host asks, and only its rollback counts: a
  message's place comes from the relay's seat stamp (`by`, via the lobby's `players` in a game), not its own claim.
- **If the whole game drops**, the host's latest point is also kept on its device (`terrafall.mpResume.v1`, a few lines:
  the game's id `settings.gid`, the room code, the start's settings, who played each place, the host's place; and the
  game itself under `terrafall.mpResume.v1.game`, as a single-player save is kept, so it's the same size). The main
  menu then offers **Resume multiplayer game from a restore point** (`#m-mpresume`, with *Teams 2v2 on Crossroads,
  minute 47, saved 1 min ago*; **Dismiss** forgets it, and a newer multiplayer game on the device replaces it). Resume
  makes a room under the old code if the relay has let it go (else a new one) and shows the places as they were. Every
  device remembers the place it played and the game's id with its Rejoin details, and sends them when it connects
  (`place`, `rid`), so the host seats each person in their own (else by name). **Resume game** sends the start with
  `settings.resume` and `open`, the places whose people aren't there yet: on a relay with the `resume` cap, such a
  place's person can join the game under way and takes it. The host loads its point and the computer runs every other
  person's colony; each other device asks for the game as a reloaded page does (`want`, a full snap) and takes its
  colony back once caught up (`rejoin`). Multiplayer games still never appear under Continue.

**Teams (2 vs 2).** With four colonies in all (Crossroads, Four Isles, Twin Valleys or Long Haul 2v2), the host can set **Teams: 2 vs 2** in the settings: the
two western colonies (south-west and north-west) play the two eastern ones (on Long Haul 2v2, where picking the map turns
Teams on, the two southern colonies play the two northern ones). The lobby shows the two teams, people
first and then computer players, and the host taps a person to move them to the other team (never more than two a
side). Allies never shoot, shell, raid or capture each other, their turrets and Flak leave each other alone, the
computer only goes after the other team. A computer ally can send spare Warbots against a raid on your land when its
own base is safe, using a garrison that can reach the raid. **Commands for a computer ally** (`js/ally.js`, the Ally panel: the bar's Ally button
or Shift+O, shown only with a computer colony on your team): Attack here (Q, then tap an enemy building, robot or
spot), Defend this area (G, then tap), Help me (H), Hold back (B), Ask for goods (a good's button) and Back to its own
plan (C), to one ally or all. Each is the order `allyCmd(to, kind, i, j, tid)` (`js/orders.js`), so co-op, 2v2 and
multiplayer stay in step; `allyCommand` in `js/ai.js` carries it out at once and answers in the ally's voice
(`ALLY_SAYS`) or says why not (no warbots to spare, ground it can't walk to, nothing of that good to spare, a supply
run sent less than a minute ago). Attack and Help me: up to 20 spare warbots on a rally flag (`rally.target`/`first` at a
building), called home when it falls or after 150 / 120 s (more on a long march); Defend: half of what it can spare
(2 to 12) for 600 s, topped up every 30 s when down to half; Hold back: 600 s of no Missiles, nukes, marches or raids
(it still answers raids, `aiCounterRaid`), its own rallies recalled; goods: 30% of its stock above 15 (3 to 40, once
a minute per ally) are taken from its stock at once for your storage nearest its Command Base that a road joins to one
of its stores (`allyRoute`). By road (`S.allyRuns`, `allyRunsTick`): up to 4 of its own free vehicles (Freight Trucks
or Road Trains, Tankers for Fuel, Haulers when no truck is free; only ones idle, going home or setting off empty) take
the task `ally` (`doAllyRun`, `u.allyRun`): load at its store, drive the roads, unload at yours, back for more, then
home. They are ordinary vehicles (traffic, guns, raids); one destroyed drops its load in crates and the run counts it
lost (`R.lost`, "lost on the road" in your messages). With no vehicle free it orders a Freight Truck (Tanker) at its
Bot Foundry after 10 s if it has none, as usual paid for; with none for 90 s, or after 3 failed routes, the rest goes by
air. No road joining them: by air (`S.allyShips`, 1 tile/s, 30 to 180 s), drawn as a crate crossing the map, and the
ally says so ("No road between our bases: ... sent by air, slower", with "Join our roads for truck deliveries" when
both stand on the same land). The Ally panel lists what's on its way, how and an ETA (`allyInbound`). State:
`P.allyCmd` (`atk`, `def`, `hold`), kept up by `aiAllyCmds`; it, `S.allyRuns`, `u.allyRun` and `S.allyShips` are in
`hashState` and the save (`checkSave` checks the runs). Test: `node tools/ally-trucks-test.js`. Numbers: `ALLY_CMD` in `js/defs.js`. Teams get one Trade Post both teams
reach with similar effort (a mirrored pair only where no such spot exists); allies trade on whichever of them holds it. Long Haul 2v2 keeps its central post.
Tied AI turns rotate across teams, and the order in which units and guns act alternates across ticks. A team game is
won by **Capture**: take both enemy Command Bases and both colonies of your team win. A colony captured while its
teammate stands is down, not out, until its team captures the base back (see Fallen allies). Teams also work in a one-person game (Versus, **4 players**: you and a computer
ally against two computer rivals). Rules: `S.teams` (`[0, 0, 1, 1]`), with `foes(p, q)`, `allies(p, q)` and
`teamOf(p)` in `world.js`; without teams `foes` is just `p !== q`.

**Co-op: one colony, two players** (shared control, no fixed roles: the owner's design, Nov 2026). Two people run one
colony against the computer (Versus) or the planet alone (Colony), each on their own device. **Starting one:** Custom
Game → pick Versus or Colony and the rest → **Host a co-op game** (`m-coophost`: opens Multiplayer and hosts at once
when the name is known); the partner joins with the room code or link as usual and is listed as *co-op: shares
Tad's colony*. In the multiplayer settings **Co-op** (`UI.menu.coop`: Own colonies / Share my colony) says whether
people who join share the host's colony, and the host taps a person in the lobby to move them across (`UI.mpCoopOf`;
not with Teams). Colony mode in multiplayer is always co-op (Colony has one colony). Each person picks a **role** in
the lobby (Both, Economy, Military; `terrafall.role` on the device), which only filters which alerts pop up
(`coopQuiet`: Economy keeps the war's news in the message log, Military the colony's everyday news; losses and the
Command Base always pop up), never what they may do.
- **Seats**: the lobby's start (`mpHostStart`) seats the colonies first (the host's colony 0, then anyone with their
  own, then the computer's) and the people sharing the host's colony after them (`settings.coop`, `cols`, `coopCol`,
  `slotsN`); the relay takes up to eight places (`MAX_SLOTS`). Every device then sets `S.crew` (by lockstep player:
  `{ n: name, c: colony }`) from the start message. A person is still one lockstep player (`MP.me`: their own
  packets, drops, rejoins, fingerprints), but `ME` is their colony (`mpCol(p)`): orders are carried out for the colony,
  with the giver passed to `applyOrder(p, name, args, by)` (`ORDER_BY` while it runs), so a construction site it places
  remembers who (`b.by`, set in `addBuilding`, checked by `checkSave`, in `hashState` with `S.crew`). A shared colony
  is the computer's only once every person running it is dropped or gone (`mpSetAI`, `mpCrewOf`); if one leaves or
  drops out, the other keeps playing it. The rivals, victory, surrender and Teams see one colony, as before.
- **The partner's cursor and pings** are not game messages: `cur` (a few times a second, only when it moved) and
  `mark` go through the relay unnumbered and unlogged to the others (`MP.onPeer` → `coopPeer`), never into the game or
  its fingerprint. `.` pings the spot under the mouse, **Ping** on the bar (`btn-ping`, co-op only) the middle of the
  view: rings and a pin on the map and the minimap for 6 s, with the `ping` sound.
- **Who did what** (`MP.onOrder` → `coopOrder`): a partner's site placed, plans, research and dismantling go in the
  message log ("Sam placed a Smelter site"), army orders (moves, attacks, rallies, Missiles) pop up as alerts, and a
  badge with their name shows where their plans and orders went for 5 s. Each construction site has a badge with the
  placer's initial in their colour (`drawCoop`), and its panel says **Placed by**. **Dismantle** on something the
  partner placed less than `COOP_CONFIRM_S` (60 s of game time, from `b.born`) ago says who and asks for the second tap.
- Like any multiplayer game, a co-op game has no Boosts menu and isn't saved for Continue (a save of one, or a
  catch-up, carries `S.crew` and the badges).

**Co-op scenarios** (`js/scenarios.js`, the owner's plan in IDEAS.md; built Dec 11 2026: all ten, Argos landing and Pathfinder salvage that night). A
multiplayer mode of its own: two people against the computer, each a colony of their own (allies, `S.teams`) with a
different job, a small different head start, two goals of their own and one they share. **Starting one:** Campaigns →
**Co-op scenarios** (`#m-camp-coop`: sets `UI.menu.scen` and opens Multiplayer) or Multiplayer → Host a game; the
lobby's **Co-op scenario** row (`#mp-scen`, `scenLobbyRow`) picks one (or None), lists who plays which seat and
**Swap roles** (`UI.menu.scenSwap`); Change settings sets the level (`m.diff`). Start needs exactly two people.
- **Settings and seats**: `mpScenSettings` sends `scen: { id, swap }` with the scenario's own map (seed, shape, size,
  biome, players) round with the lobby's settings; `mpHostStart` seats seat 0 in place 0 and seat 1 in place 1 (the
  host first unless swapped), the computer after; `mpGameOpts` passes `scen: { id }` to `newGame`, which takes the
  scenario's own options (`scenOpts`: its map, its rival's doctrine, no events, Capture), lands each place where its
  `layout(m, W, H)` puts it (`m.bases`, `scenSpot`: open level ground; `scenDry`: no deposits), makes `S.scen`
  (`scenInit`: `{ id, d, got, ... }` and the scenario's `init`) before the landing and adds the head starts after it
  (`scenSetup`). Both seats are colonies even in Colony mode (`absent`, the Murmur's slot after them: `murmurStart`).
- **Goals** (`scenGoals`): `def.shared` and each seat's `goals` (`{ key, text, n (per level, as missions'), hint (at
  most 110 visible characters), ui, count(C), hold }`); met flags in `S.scen.got` (`s` + key for the shared goal, the
  seat's number + key for its own). `scenTick` (once a second, `simStep`) runs the scenario's own `tick`, tells both
  players as goals are met, wins when every goal is met (`S.winner` 0, `S.endHow` `'scen'`) and loses when a seat's
  Command Base is out or down (`scenLose`: the rival, or the Murmur, wins). An end some other way (the rival's base
  taken, the Maw destroyed, the Holdfast battered down) is settled by `scenSettle`. In `hashState` and `checkSave`.
- **Allies charge** (co-op scenarios only, `chargeOwnerOk`): an army robot tops up its battery beside an ally's Fuel
  Station as beside its own (`rechargePoint`, the `topup` task); garrisons, Ammo and the Command Base stay each colony's.
  Teams and Versus are unchanged.
- **Interface**: the Goal card (`scenObjectiveHTML`: together, yours, your partner's, the next hint), the top bar
  (`scenTopLine`), the tutorial light (`scenCoach` from `missionCoach`, through `coachTarget`), the briefing
  (`scenBriefing`, `scenLog`) and the end screen (`showScenOver`). Horde's records and achievements are not kept.
- **Supply line** (`SCEN_SUPPLY`): Long haul, Medium, seed 11 (4417 left its rival short of Fiber, an army of five), three places: **The Front** (place 0) two fifths of the
  way up, nothing to mine within 12 tiles, 6 more warbots and 2 Bulwarks, 2 Minigun Nests and some stock; **Home**
  (place 1) at the south end with a Rail Station, Ammo and Fuel, and the railhead: an Outpost of Home's 10 tiles toward
  home from the front, the forward Depot in its land; the rival (place 2, a Salvager) at the nearer north landing site.
  Every 5 s the front's Command Base draws up to 8 of each good it's short of (`want`) from Home's storage within 13
  tiles (`scenDraw`, counted in `S.scen.sent`); every 20 s it eats a ration (1 Ammo, 1 Fuel: `scenRation`), and short
  of one its hunger grows; `starve` s of hunger (240 to 120 by level) and it falls (`why: 'starved'`). The rival's raids
  go for Home (`scenRaidFoe` in `aiRaid`) and score road and track within 6 tiles of the line from home to the front 8
  more (`scenRaidBonus`); and from 5 minutes, every 420 to 180 s by level, `scenProbe` sends a band of 3 to 7 of its own
  warbots (keeping 2 home; none if it can't spare them) with `sendToRally`, as its raids go, in turn at Home's storage
  nearest the front and at the front, kept as `P.raid` so `aiRaid` calls it home. Headless (Colonist, a road and the
  Depot's supply orders, both seats otherwise idle): the forward Depot was wrecked at minute 7 and the front starved at 19. Goals: Front, guns up (4/5/6) and rival robots destroyed (15/25/35); Home, goods sent
  (150/250/350) and a Freight Train, Road Train or Airship; together, hold for 18/22/26 minutes.
- **Relief column** (`SCEN_RELIEF`): Long haul, Medium, seed 5521, Colony mode with the Murmur on: **The Holdfast**
  (place 0) three tenths of the way down with 12 warbots, 2 Bulwarks, 2 Skirmishers, 2 Pulse Turrets, 2 Minigun Nests
  and stock, and no factory (`ban`: Bot Foundry, Barracks, Airfield, refused by `canPlace` through `scenBan`); **The
  Relief** (place 1) at the south end with a Bot Foundry and Alloy and Chips. Horde's waves (`S.horde`, made by
  `init`: `p` 0, Endless so they never end the game themselves, the Maw where the north colony would have landed, the
  first wave at 150 s; a Fuel Station that charges the Relief's warbots too; each wave 0.7 times Horde's and its Harrows 0.4 times as tough: `mul`, `hmul`) come at the
  Holdfast only; untended it falls to the first boss wave or the next (headless runs, Colonist). Goals: Holdfast, guns up (5/6/7) and army standing at the end
  (6/5/4, `hold`); Relief, warbots built (8/10/12) and armed warbots within 10 tiles of the Holdfast (6/8/10);
  together, hold out through wave 7/8/9.
- **Trade Post convoys**: Standard for three, seed 21, against a Salvager (its raids already wait on convoy lanes:
  `aiConvoyLanes`). Each seat's Trade Terminal is docked at the Trade Post, which their team holds at the start
  (`post.hold`; the Salvager comes to take it, `aiPostHold`), with Road Trains (2 and 1); the Escort lands 6 more warbots. Goals: Trader, trade
  runs (4/6/8, `P.trade.sold`) and at most 3/2/1 convoys lost (`hold`); Escort, runs (2/3/4) and rival robots destroyed
  (10/15/20); together, 8/11/14 runs.
- **Breaking the fortress** (`SCEN_FORT`): Standard for three, seed 33, against a Warden. `scenFortress` rings the
  rival's base with Walls 7 tiles out (a Gate toward each other colony and where a road crosses; ramps stay open) and puts
  4 Mortar Pits, 2 Flak Guns and 2 Pulse Turrets inside, stocked. The Sappers land a Tunneler, Fuel and 4 more
  warbots, the Battery a Missile Factory. Goals: Sappers, a tunnel broken through (`stats.tunnels`, an old save's
  `stats.sapOpen` too) and 3/5/7 warbots inside
  the Walls (`scenInside`); Battery, a Missile Silo and 3/4/5 of the fortress's guns destroyed (`guns0` less those
  standing); together, take the Command Base.
- **The Uplink race** (`SCEN_UPLINK`): Standard for three, seed 21, against a Steward, with the Uplinks victory on
  (`S.victory`, placed by `placeUplinks`: three). The scenario's `tick` runs the pair's clock (`upT`) while every Uplink
  stands in their land unjammed, and counts the Shield's jamming of the rival's (`jamT`); the rival wins as usual,
  holding two alone for `UPLINK.hold`. Goals: Signal, 2 Uplinks held and 3/4/5 Outposts; Shield, 2/3/4 guns within 6
  tiles of an Uplink and the rival's jammed 30/60/90 s; together, all of them for 3/4/5 minutes.
- **More than one rival, a shared reserve, a shared colony** (for the last three): `def.rivals` lists the computer's
  places (the lobby lists each, `def.styles` their doctrines in order); `def.reserve` ({ kind: per level }) makes a pool in
  `S.scen.res` that either seat draws on, `SCEN_RESERVE.n` at a time at its own Command Base with the order
  `scenReserve` (once every `SCEN_RESERVE.every` s per seat: `S.scen.resT`), from a link on the Goal card
  (`[data-scenres]`); `def.crew` runs one colony by both (shared colony co-op: `mpHostStart` seats the partner after the
  colonies, `S.crew`; `scenSeatOf` maps person to seat), and each seat's `menu(type)` says what it may place
  (`scenPlaceBan`, from `ORDERS.place` with the order's giver, `ORDER_BY`; alone, nothing is refused).
- **Builder and guard**: Standard for three, seed 45, against a Steward, the Great Uplink win on (`def.upWin`). The
  Builder lands with the Great Uplink's cost in store, the Guard with 2 Pulse Turrets and 6 more warbots. Goals: Builder,
  the dish raised and 3 Generators by it (`scenGens`); Guard, 3/4/5 guns within 6 tiles of it (`scenGunsBy`) and rival
  robots destroyed; together, 8 minutes of transmission (`b.gT`; contact wins: `why: 'contact'`).
- **Two fronts**: Long Haul 2v2, seed 6, four places: the North Front and the South Front back to back two fifths and
  three fifths of the way down, a rival at each end (a Vanguard north, a Salvager south: teams `[0, 0, 1, 1]`). The
  reserve: 14/12/10 warbots and 4/3/2 Bulwarks. Goals: each front 4/5/6 guns and 10/15/20 of its own rival's robots
  (`foeLost0`, `foeLost1`); together, hold 16/20/24 minutes.
- **Holdout together**: Long haul, seed 77, Colony with Horde's waves at the one colony (`mul` 1.3, Horde's for two people
  in a colony), the Maw at the far end. The Engineer (`menu`: not `war` or `mil`) starts with a Bot Foundry, the Warden
  (`war` or `mil`) with 2 Pulse Turrets and 4 warbots. Goals: Engineer, Ammo made and warbots built; Warden, guns and
  Walls and Gates; together, wave 8/10/12.
- **Argos landing** (`SCEN_ARGOS`): Long haul, Large, seed 61, on Argos (`biome: 'lunar'`: no Murmur, no weather),
  three places: **The Rim** (place 0) at the south end, **The Mare** (place 1) at the farther north landing site, a
  Warden (place 2) on open ground in the middle. The map is split in `layout`: no Crystal from 0.6 of the way down (the
  Rim's part), no Ore, oil or uranium above 0.4 (the Mare's), the middle as made, and every Ore field at half its size.
  Every 30 s each Command Base burns a ration (1 Fuel, 1 Crystal: `scenUpkeep`); short of one its hunger
  (`S.scen.hung[k]`) grows, and `starve` s of it (240 to 120 by level) and it shuts down (`why: 'starved'`, `who` the
  seat). The Rim starts with 10 Crystal (and 20 more Fuel, 10 more Alloy), the Mare with 10 Fuel (and 30 more Crystal, 8
  more Fiber). Goals: Rim, Fuel sent to the Mare (30/40/50) and warbots built (4/6/8); Mare, Crystal sent to the Rim
  (30/40/50) and Chips made (8/12/16); together, both supplied for 18/22/26 minutes. Headless, both seats idle: both
  bases ran dry at minute 8 on Colonist (9 on Settler); on Warlord the Warden took the Mare's base at minute 3½. Both
  seats run by the computer's own economy, each sending its partner Fuel or Crystal over 16: they took the Warden's base
  at minute 12½ (Colonist).
- **Sending goods to your partner** (`def.send`, Argos landing only; `SCEN_SEND`): the order `scenSend(p, good)`
  (`scenSendGoods`) loads 10 of one good (Fuel, Crystal, Alloy, Chips, Ore, Cement, Fiber; less if that's all there is,
  what's reserved left) from the sender's Command Base onto a cargo hop that lands in the partner's Command Base 40 s
  later (`S.scen.ship`: `{ p, q, g, n, at }`, landed by `scenLand` once a second; lost if that base is gone), once every
  15 s per seat (`S.scen.shipT`); what lands counts in `S.scen.tx[sender][good]` (`scenGave`). From the Goal card's
  **Send to** links (`[data-scensend]`), which show what's in flight. Off in every other game and the other scenarios
  (Supply line's front would skip its supply line).
- **Pathfinder salvage** (`SCEN_DIG`, `def.dig`): Standard, Large (70 by 70), seed 51, the desert (the Rust), against a
  Salvager (`raider`): **The Digger** (place 0, the south landing) with 2 Graders, a Bot Foundry, 16 Alloy, 8 Chips and
  10 Fuel, 2 more warbots and 2 Minigun Nests toward the rival; **The Screen** (place 1) with 6 more warbots, 2 Bulwarks,
  a Pulse Turret toward the hull and 20 Ammo; the rival (place 2) with 4 more warbots and 2 Pulse Turrets toward the
  hull. Once all have landed, `setup` finds the hull (`scenDigSites`, `S.scen.hull`): a 5 by 5 of open level ground as near
  the middle as there is, nothing built within 4 tiles and no Trade Post or Uplink within 8; then it lays the dig: four sections 4 tiles off the hull each way (the
  nearest open tile there, `hordeSpot`) with `sec` 240 of work each, and the vault on the hull with `vault` 600, in
  `S.scen.dig` (`[{ x, y, w, stop }]`). **The dig, a minimal excavation system for this scenario only** (`scenDigTick`,
  once a second): every open site (the vault only once the four are out: `scenDigOpen`) loses the summed `BOTS.grader.rate`
  (1.1) of the pair's Graders out in the open within 1.6 tiles of it (at most 3), unless an armed rival army robot is
  out in the open within 5 tiles (`scenDigFoe`: `stop`, a word to both). A section dug out leaves crates beside it
  (`addLoot`, kept: 8/7/6 Alloy and 4/3/3 Chips by level; the vault 10 Alloy, 6 Chips, 6 Crystal) that warbots carry
  home as any crates (`doLoot`, `stats.looted`), and Graders parked by hand at it go on to the next site
  (`scenDigPost`, through `orderGrader`'s `{ i, j }`). The order `scenDig(p)` (`scenDigSend`, the Goal card's **Send
  Graders**, `[data-scendig]`) parks each of p's Graders not already at an open site beside the next one; a Grader
  right-clicked there by hand digs as well. `scenBan` (from `canPlace`, now given the tile) refuses any building on the
  hull's 5 by 5 or within a tile of a site. From minute 4, every 420 to 180 s by level, `scenDigProbe` sends a band of 3
  to 7 of the rival's warbots at the hull (keeping 2; as `scenProbe`). Not open by minute `by` (on the five
  levels: 44, 39, 34, 28, 24) and it's lost (`why: 'time'`). Goals: Digger, the 4 sections out and 3/4/5 Graders;
  Screen, 6/10/14 crates home and 8/12/16 of the rival's robots; together, the vault open. Drawn in code
  (`drawPathfinderDig` in js/render.js: the hull as Seed Vault's, a sand mound per site shrinking to an open pit, a ring
  for the work done, red while stopped). Headless, both seats idle: the Salvager took the Digger's base at minute 7½
  (Colonist), 4½ (Commander), 18 (Settler), 7½ (Warlord). Both seats run by the computer with a script sending the
  Graders: every goal met at minute 24½ (Settler); they took the Salvager's base at 12 (Colonist), 19 with the vault
  open (Commander), 9½ (Warlord). The Digger run by the computer and the Screen scripted to hold the hull with its whole
  army: every goal met at minute 11 (Colonist) and 18½ (Settler); on Commander and Warlord the Digger's base fell
  at 12 and 14½ (the Screen had left it alone).
- **Test**: `node tools/coop-scenarios-test.js` plays each on two headless devices through a stand-in relay (orders
  given with `MP.order`, a reload and rejoin partway, the fingerprints compared every second): Supply line's goods
  reaching the front and its win, the front starving, Relief column's first wave, its Foundry and the ban, the
  convoys' trade runs and win, the fortress's Walls, Gates and guns and the Battery's Silo, the Uplinks victory and the
  Signal's Outpost, the Builder's dish, the shared reserve called from both devices (a call too soon refused), the
  Holdout's two build menus, Argos landing's cargo hops (one sent too soon refused, one in flight over the rejoin) and
  its map split and win, and a base there running dry; Pathfinder salvage's Graders sent and digging over the rejoin
  (the Screen, with none, refused; building on the hull refused), a section dug out with its crates and its Graders
  moved on, and its win, and the dig buried at its deadline; and every goal's hint at most 110 visible characters with a button to light.

**The relay.** The devices talk through a small relay server: `relay/`, a Cloudflare Worker with one Durable Object per
game room, free on Cloudflare's free plan. It's deployed from this repository by the **Deploy multiplayer relay**
workflow (`.github/workflows/relay.yml`, again on every push that changes `relay/`), and runs at
`https://terrafall-relay.tadellsworth.workers.dev` (`RELAY_DEFAULT` in `js/net.js`). A deploy that fails right after
the upload (Cloudflare not yet seeing a Worker it has just been sent: "This Worker does not exist on your account
[code: 10007]") is tried again after half a minute, and once more after a minute. Setting it up on another account:

1. Make a free Cloudflare account (dash.cloudflare.com/sign-up). Open **Workers & Pages** once: it asks you to pick
   your `workers.dev` subdomain.
2. Copy your **Account ID** (on the Workers & Pages overview, on the right).
3. **My Profile → API Tokens → Create Token → Edit Cloudflare Workers → Use template**, pick your account, then
   **Continue to summary → Create Token**, and copy the token (it's only shown once).
4. In this repository: **Settings → Secrets and variables → Actions → New repository secret**: add
   `CLOUDFLARE_API_TOKEN` (the token) and `CLOUDFLARE_ACCOUNT_ID` (the Account ID).
5. **Actions → Deploy multiplayer relay → Run workflow.** When it's done, its summary shows the relay's address,
   `https://terrafall-relay.<your-subdomain>.workers.dev` (opening it says *Terrafall relay: ok*).
6. Put that address in `RELAY_DEFAULT` at the top of `js/net.js` (as `wss://...`) and push: the published game then uses it. (To try
   it before that, serve the game on your computer and open it with `?relay=<address>` on the end of its web address.)

The relay runs locally too: `cd relay && npx wrangler dev`, then open the game with `?relay=ws://127.0.0.1:8787`.
**`?relay=` counts only on this computer** (a page served from `localhost`, `127.0.0.1` or opened as a file; `relayUrl`
and `relayLocalPage` in `js/net.js`): multiplayer, sign-in, cloud saves and feedback all go to that relay for that page
load, and the address is never saved (a `terrafall.relay` set by hand in localStorage stands in on such a page too). On
any other host the game always uses `RELAY_DEFAULT` and clears a saved `terrafall.relay` (older versions saved one from a
link, so a crafted terrafall.app link could have sent a player's sign-in to another server).

**Sleeping rooms and limits per address** (to make the free plan's daily Durable Object allowance last, and keep one
script from using it up; `relay/src/index.js`, the top, has the details and the named limits):
- *Sleeping rooms.* A room takes its sockets with Cloudflare's WebSocket Hibernation API (`ctx.acceptWebSocket`,
  `webSocketMessage`/`webSocketClose`), so a quiet room can sleep (out of memory, not billed for time) with its
  players still connected. Each socket carries its seat (`serializeAttachment`), and the room (code, seats, lobby,
  settings, the start, the message count) is kept in the Durable Object's storage when it changes, so a room that wakes
  carries on. Only the game's message log lives in memory alone; a room that wakes without it numbers on a million
  higher, so no device takes an old number for a new message. A room nobody is connected to is wiped 5 minutes after
  the last one left (an alarm). The wire protocol is unchanged. The runtime itself answers the exact text
  `{"t":"ping"}` with `{"t":"pong"}` without waking the room, and that is the game's keepalive (every 4 s, `netPingText`
  in `js/net.js`) in a lobby, so a lobby where nobody does anything sleeps between pings; the device times the round
  trip itself (`performance.now()`, `NET.ping`), with no clock from the relay. In a game the ping carries a field
  (`{"t":"ping","g":1}`), which the room answers itself, so a game stays awake, log and all, through a pause (its turns
  keep it awake the rest of the time). Older copies of the game send `{"t":"ping","at":…}`, answered by the room as
  before, and an older relay answers the bare ping itself: any mix works.
- *Limits per address* (the client's `CF-Connecting-IP`), checked in the Worker before a room is woken, with
  Cloudflare's Rate Limiting bindings (`[[ratelimits]]` in `relay/wrangler.toml`; free, counted per Cloudflare
  location): 20 room connections and 6 new rooms a minute (over that a new connection gets the error `busy`, which the
  game shows as "Something went wrong there: try again"; a reconnect in a game gets HTTP 429 and simply retries),
  3 feedback reports, 10 sign-ins and 120 cloud save and account calls a minute (then 429 `{ ok: false, why: 'often' }`,
  which the game already explains). In a room: at most 6 open sockets from one address, messages up to 1 MB, and per
  socket 40 messages a second with bursts of 1,200 and 1 MB a second with bursts of 64 MB (real play sends about 10 a
  second); a socket over that is closed (1008), and the game reconnects. The feedback Gate's 5 an hour and 20 a day and
  the save and account daily limits still apply behind these.

**Relay update for polish round 3 (redeploy needed).** The relay now says what it can do in `hello` (`caps:
['chat', 'prefs']`), keeps each seat's `ready` and `color` (the lobby message `prefs`; both are in the lobby's seats),
passes lobby `chat` lines to the others, and in a game passes `chat`, `mark` and `cur` unnumbered and unlogged, to the
players in `to` when given (a team's chat and pings never reach a rival's device); chat is cleaned and limited to 6
lines in 5 s a seat. Run **Deploy multiplayer relay** (or push a change to `relay/`) to put it live. Until then the game
works as before on the old relay: with no `caps` it hides Ready, the colour picker and lobby chat (the host starts as
before, everyone in their usual colours), and in-game chat goes as an ordinary numbered message (the old relay passes
anything in a game on), filtered for the team on each device. Old copies of the game on the new relay ignore the new
fields and messages. Tests: `node relay/test/room.test.mjs`.

**Player feedback.** The relay also takes the game's **Send feedback** form (`js/feedback.js`; see Send feedback above):
`POST /feedback` (`relay/src/feedback.js`, whose header has the exact contract) with JSON `{ type, text, contact?, meta?,
save?, shot?, website? }` answers 200 `{ ok: true, n }`, and each report becomes issue #n in a private GitHub repository,
labelled by type and `from-game`; an attached save is committed to `saves/` there and linked from the issue (load it
with Load a save file to play the bug back), and a picture of the map (a JPEG, PNG or WebP data URL up to 1 MB) to
`shots/`, shown in the issue. CORS is open (`*`). Other answers: 503 `{ why: 'off' }` until it is set up,
429 past 5 reports an hour or 20 a day from one address (counted by a hash of it, never stored), 400 for a text under
3 characters, 413 for a request over 9 MB, 502 if GitHub refuses it. Anything in the hidden `website` field marks a bot:
it is thanked and dropped. Setting it up: add two more Actions secrets, `FEEDBACK_REPO` (the private repository, as
`owner/name`) and `FEEDBACK_TOKEN` (a fine-grained GitHub token for that repository only, with Issues and Contents read
and write), then run **Deploy multiplayer relay** again: its summary says whether player feedback is on. Until then the
form says feedback isn't switched on yet, and keeps what the player wrote.

**Cloud saves.** The relay also keeps the games players save to the cloud (`relay/src/saves.js`, whose header has the
exact contract): `POST /save` (a gzipped save file, at most 256 KB, that gunzips to JSON with `terrafall: 1` and a
`game`) answers 201 `{ code, key, expires }`; `GET /save/<code>` (10 characters of the room-code alphabet, with or
without the dash, any case) the save file as `application/json` with `nosniff`; `PUT` and `DELETE /save/<code>` need
`Authorization: Bearer <key>`. Entries live in one SQLite-backed Durable Object (`Saves`, binding `SAVES`, migration `v3`
in `relay/wrangler.toml`): the gzipped body, a hash of the key, when it was written and its size. An entry expires 30
days after it was last written (dropped when asked for, and swept by a daily alarm). At most 20 writes and 200 reads a
day from one address (by a hash of it), and CORS for terrafall.app and www.terrafall.app (and `http://localhost` for
testing): another site gets 403, and so does a `PUT` or `DELETE` (the calls that use the key) with no Origin at all
(the game's calls are CORS requests, which always carry it). Nothing to set up beyond a run of **Deploy multiplayer relay**. Tests:
`node relay/test/saves.test.mjs` (Node 22.13 or later: the Durable Object's storage is played by `node:sqlite`).

**Accounts (Sign in with Google).** The relay keeps signed-in players' settings, progress and saves
(`relay/src/accounts.js` and `relay/src/google.js`, whose headers have the exact contract). `POST /account/signin` with
`{ credential }` (Google's ID token) checks it against Google's public keys (RS256, fetched from
`https://www.googleapis.com/oauth2/v3/certs` and cached as Google says; `iss` accounts.google.com, `aud` the game's
Client ID, `exp`; no client secret) and answers `{ token, name, expires }`: a session token `<sub>.<32 hex>` (only a hash
kept; 180 days from last use; at most 12 devices). `GET /account/sync?since=<rev>` and `POST /account/sync` with
`{ items: { key: { v, t, b } } }` read and write the items, each with the revision the device based it on (`b`): an older
one comes back in `clash` instead of being written. `POST /account/signout`, `DELETE /account`. One SQLite-backed Durable
Object per account (`Accounts`, binding `ACCOUNTS`, migration `v4` in `relay/wrangler.toml`), named `google:<sub>`. Kept:
the Google sub, the first name, when made and last used, the sessions' hashes and the items; never the email or picture.
Limits: an item 768 KB, 6 MB and 80 items an account, a body 4 MB; a day per account 40 sign-ins, 800 writes, 3000 reads.
An account unused for 400 days deletes itself. CORS as cloud saves, and every `/account` request (sign-in, the calls
with a session token, the preflight) must carry the Origin of one of those pages: one with no Origin (a script, not a
browser, which always sends it on these cross-site calls) or another site's gets 403 `{ ok: false, why: 'origin' }`, so
a Google ID token or session token can't be used from anywhere but the game. Tests: `node relay/test/accounts.test.mjs` (with a
key pair made in the test standing in for Google's).

*Owner's steps.* (1) Deploy: pushing this change to `relay/` runs **Deploy multiplayer relay** by itself (or run it from
Actions, or `cd relay && npx wrangler deploy` with a Cloudflare login); the new `v4` migration (the `Accounts` class) goes
with it, nothing else to set. Check: `https://<relay address>/` still says *Terrafall relay: ok*. (2) Try it on
https://terrafall.app once the site has published: main menu, **Sign in** at the top of the right-hand rail, Google's
button, pick the test-user account; the tile shows your first name and *Synced just now*. Change a setting (Local time,
say), then sign in on a second browser or the phone: it restarts the menu once and has the setting; play a mission to
the end on one and the other shows it finished. (3) While the consent screen is in **Testing**, only its test users can
sign in. Before letting everyone in: Google Cloud console → **Google Auth Platform → Branding**: app name Terrafall, the
home page `https://terrafall.app`, the privacy policy `https://terrafall.app/privacy.html`, authorized domain
`terrafall.app`; then **Audience → Publish app**. The game asks only for the basic sign-in (openid, profile, email are
"non-sensitive"), so no Google verification review should be needed. (4) To test on this computer: the console's
authorized origins already include `http://localhost:8765` (`python3 -m http.server 8765`, then
`http://localhost:8765/?relay=ws://127.0.0.1:8787` with `cd relay && npx wrangler dev` running).

**How it works.** Multiplayer is lockstep: every device runs the whole game, and only the players' orders go between
them.

- **Orders** (`js/orders.js`): everything a player does on the screens goes through `act(name, args, callback)` in
  `js/ui.js`, which runs one of the `ORDERS` (place a building, set a priority, send warbots, plan roads...). Each
  takes plain arguments (ids, numbers, tile lists), checks that what it's given belongs to the player who sent it,
  and gives back how it went; the screens say so in the callback. In a single-player game it runs at once.
- **Lockstep** (`js/lockstep.js`): time is cut into turns of 3 ticks (a tenth of a second). An order is sent for a
  turn a little way ahead (each device picks how far from its own round trip to the relay), and a turn starts only
  once every player's orders for it are in, so every device carries them out at the same tick. Once a second each
  device sends a fingerprint of its game (`hashState`); if they ever differ, the host sends its game to the device
  that went astray. A player who goes quiet for 12 seconds (or leaves) has their colony run by the computer, on every
  device from the same turn, until they're back (`rejoin`); a device with no game asks for it (`want`).
- **The relay** (`relay/src/index.js`): seats up to four players per room (up to eight places in a game: co-op
  partners come after the colonies), keeps the lobby, numbers every game message
  and hands it to every device in one order (that shared order is what keeps the decisions above the same
  everywhere), and keeps a log so a dropped connection picks up what it missed. Rooms sleep between messages (the
  Hibernation API) and limit what one address can do (see **Sleeping rooms and limits per address** above). **The connection** (`js/net.js`)
  reconnects by itself and sends big messages (a whole game) in pieces; **the screens** are `js/mpui.js`.
- **The same game everywhere**: no `Math.random` or clocks in the game; exact maths for angles and distances
  (`dsin`, `dcos`, `datan2`, `dhypot` in `js/util.js`, the same on every browser and phone: `tools/lint.js` turns down
  `Math.sin`, `cos`, `tan`, `atan2`, `hypot`, `pow`, `exp` and `log` in the simulation files, a drawing-only line
  marked `lint-ok`; Contingency's odds, `x^2.2`, are the one left open); `ME` is the player at
  this device (messages, sounds, what the screens show), while the rules only ask whether a player is a person or
  the computer (`human`). Saves (and a game sent between devices) are taken at the start of a whole second.
- **A save is the game exactly** (`serializeGame`, `deserializeGame` in `js/world.js`), at any tick: a loaded game
  hashes as the one it came from and plays on in lockstep with it. So a save keeps the buildings and robots that died
  this step and are not yet swept out of the lists (every 15 ticks), in their places, and carries `exact: 2`
  (`SAVE_EXACT`): such a save is taken as it is, its land (`S.owner`, worked out afresh it can differ: a tie keeps
  whoever held a tile), a person's Bot Foundry mode and the Trade Posts' ground not worked out again; an older save
  still gets those. Save → File, Load a save file, the save slots, restore points, Continue, cloud saves and the
  multiplayer snapshot all go through these two. `node tools/save-hash-test.js` checks it on Standard, the Murmur on,
  Long haul with a railway and trains, Tidal flats, The Graveyard, Long Haul 2v2, a preBuild setup and the owner's
  older Long haul save. A save from before Dec 17 2026 holding robots of the removed type `rocket` loads without them,
  their shells in flight, haulers' Ammo runs to them and Foundry orders for them, nothing refunded (`dropOldGuns`).

### Testing

```bash
node tools/headless-sim.js 12345 normal 40
```

Optional extra arguments: mode (`versus`/`colony`), map size (0–3), terrain (0–4) and resources (0–4):

```bash
node tools/headless-sim.js 11 normal 45 versus 1 3 2
```

```bash
node tools/headless-sim.js 99 normal 40 colony
```

```bash
node tools/horde-test.js normal 40 4242 fixed --fort
```

```bash
node tools/workforce-test.js
node tools/workforce-lockstep-test.js
```

The Workforce ladder: a colony set up the same way every time (a Colony game the computer plays for 10 minutes, no
rival and the Murmur off, then its raw goods topped up, two finished Cement Works with no stock limit and two building
sites added; `node tools/workforce-test.js [seed] [minutes]`, every check runs on any seed) copied into side-by-side
games with different settings (Auto untouched,
Manual order, caps, minimums, pins and Keep staffed, Rebalance, a save and load, builders kept free, minimums with
nobody free, a pinned factory at its stock limit, the player's own presets), then two devices over the lockstep
(a Versus game on a Large map the computer plays for 10 minutes first, so neither colony has captured the other)
changing the settings all game (and ordering Graders and Terraform jobs), one reloading halfway, their fingerprints compared every second.

```bash
node tools/under-fire-test.js
```

Work under fire and Collect crates under fire: a site, a repair and a site's deliveries by a held enemy warbot, without
and with the override; Workers sheltering in a Depot coming out for it; everywhere on and off; crates fetched by
Haulers and grabbed by warbots on a flag mid-fight; one message a minute for robots lost; a save mid-way plays on with
the same hash and an older save loads; a Commander rival working its Command Base's repair under fire (a Settler's
never).

```bash
node tools/containers-test.js
```

Containers (a few minutes): a yard refused where it can't go, paid, working after its build time, one to a building;
box capacity (1, 4, 7; Cargo tech 1, 5, 8), part boxes and one good to a box; handling times loose, craned and
unpacked by hand, Haulers instant; Freight Train and Road Train shuttles with no yard, a yard at either end and both
(turnaround 4–6× faster with two, more goods a minute); a save made mid-crane plays on to the same hash, two runs hash
the same, and an older save with a Road Train mid-trip loads and delivers.

```bash
node tools/depot-workers-test.js
node tools/depot-workers-audit.js "Long haul" 11 3 2 45 hard [git-ref|-] [far]
```

Workers based at a Depot (a few minutes): on a flat field 40 tiles long, a Depot set to keep 3 gets three Workers who
walk out and wait in it; a site by the Depot is built by a based one and one at home by an unbased one; with only based
Workers left a Normal site at home is left alone, and set to High one goes, builds it and walks back; a lost one is
replaced; lowering the number releases them; one low on charge charges at the Fuel Station by the Depot; a save made
mid-way plays on to the same hash; a Commander rival sets it on its far Depot and a Settler one doesn't; a Rail
Station keeps one (a forged order for 5 keeps 1, a Maglev Terminal none), its Worker walks out, charges by it, survives a
save round-trip (a save saying 2 is rejected) and is freed when the station is lost. The audit plays
an AI-vs-AI game and reports each colony's sites `far` tiles out (20 by default): how many, and the wait from goods-in
to finished.

```bash
node tools/rail-backhaul-test.js
```

Rail beside the road (about 10 s; the owner's Long haul save of Dec 6 2026): on a 65-tile line from a station by the
Command Base to a far one, with a road beside it, a truck at the far station a train serves leaves its ore for the train
and takes it home with no train on the line; played out, a truck brings the far station Cement and drives home empty
while the ore, coming in a unit at a time, goes home by train; a Tanker there leaves its Crude for a Tank Car line only;
on such a line an Oil Pump 2 tiles from the station hoses its Crude in with no Tanker sent (without one, a Tanker
comes); a station just moved with Alloy for the Ammo Plant beside it and no stock list yet gives none to the stations
stocking Alloy nearer home, and a station that finishes plans its line at once; trucks to a station with its train
parked read as trucks at work, not as its trains busy; a game saved mid-way plays on to its twin's hash, and a save
with older line records loads.

```bash
node tools/commander-test.js
node tools/commander-e2e.js [OUTDIR]
node tools/commander-bench.js [seeds=12] [only=line,fort] [style=1] [jobs=4] [verbose]
node tools/commander-bench.js only=askpush,askfort,askhold   # its requests ignored, and sent
node tools/harass-bench.js [seeds=6] [only=open,some,react,strong] [arms=raid,cmd,area] [style=1] [verbose]
node tools/commander-games.js [seeds=3,11] [arms=cmd,plain,own,ask,quiet] [min=30] [diff=normal] [verbose]
```

Commanders: the test (about two minutes) checks the orders and what they refuse, a Push from gathering to holding the
target, a Hold, taking robots over and back, dismissing, the shares, robots and targets lost, fronts merging, saves in
every phase and broken ones, requests and raids, and the hash twice over, in a replay and in the lockstep. The e2e clicks through assigning
one in the browser. The bench gives the same army and target to a plain Army Group order and to a commander, over set-ups
from an undefended Outpost to a base with seven guns, and Hold against Defend area and Hold; the games run whole matches
with a colony's army under two commanders (or two plain groups, or the computer's own generals); `ask` and `quiet` keep
back what the commanders aren't given in the Reserve, and answer every request with Send, or with Ignore. The harass bench
plays a computer game for 12 minutes to have a colony to raid, then gives the same army a Harass commander or a Raid order
for 10 more, and counts what the enemy lost against what we did.

```bash
node tools/troop-carrier-test.js
node tools/troop-carrier-audit.js "Long haul" 11 3 3 60 warlord [git-ref]
```

Troop Carriers (about 30 s): an Army Group of 24 sent 75 tiles along a road boards a Barracks' carriers by itself and
gets there sooner than walking (a mixed one with Bulwarks too), "Ride carriers" off walks, a 15-tile order walks, the
carriers come home and park; an enemy Pulse Turret by the road short of the flag: the drop is outside its reach and pad
and no carrier comes within it; enemy warbots turning up on the road mid-ride: let out short, none lost; a carrier
destroyed with riders aboard takes them with it; a save mid-ride loads and plays on exactly as the original, an old
save loads; a Commander rival's far march rides and it orders a carrier, a Settler's neither; boarding and driving by
hand. The audit plays a computer-only game and lists every far march (when it set off, how far, when it got there,
whether it rode), every ride (predicted walk and ride, how long it took, cut short or not) and carriers and riders lost.

```bash
node tools/ffa-bench.js Standard 21 3 2 60 warlord random [git-ref|-]
node tools/ffa-bench.js set OUTDIR [git-ref|-] [parallel=2] [all:3,7,11,21]
node tools/ffa-bench.js show OUTDIR [OUTDIR2]
```

The free-for-all knockout bench (the owner's three-way games, Dec 14 2026): three computer colonies, all rivals at the
level given, to the capture win. It logs every assault on a Command Base (from one foe having 5 armed army robots
within 10 tiles, to the base taken or 45 s with fewer than 3 there) and every knockout (seconds from the assault's
start, from armor under half and from 0; the armies there and in all; the guns round the base). `show` sums a set:
games won outright and to the clock, knockouts a game, the first one's minute, arrival to capture, assault success.

```bash
node tools/warlord-bench.js "Long haul" 11 3 2 75 warlord balanced [git-ref|-]
```

The Warlord bench (the owner's ask of Dec 5 2026: the rival against a player who turtles, then pushes). Colony 2 is the
rival at the level and doctrine given; colony 1, "the turtler", runs the computer's own economy and local defence as a
Warden at the rival's level rate (`TURTLER_RATE=human`: a person's plain rate and opening stock) and never strikes first
(no raids, marches or forward Outposts; it does answer raids, guns over its buildings and an army at its gates); on top
of the Warden's turrets, walls and Keeps it puts Mortar Pits, Bunkers and Minigun Nests at the way the rival comes
(`TURTLER.guns`, by minute), masses from 12 minutes and from 16 storms the rival's Command Base with all it can gather
(28 and a quarter more than the rival's army and 4, or 40, or late on as many), Bulwarks and Torches with it, and masses again after a push that fails. One JSON line a game:
the winner and minutes; the rival's attacks (size, who sent them, what they hit, lost and killed in 3 minutes, whether
they broke in: a gun, fort or a building by the turtler's base taken); the turtler's pushes (size, the rival's army and
guns at its base, how each ended); and the rival's waste (megastructure sites and whether they were finished, buildings
taken down and their Alloy and Chips, its Bot Foundry's state every 10 s, Alloy and Chips piled, minutes dry of Ammo).
`TERRAFALL_BENCH_DEATHS=1` adds where each of the rival's army fell and what stood round it. The set: Standard (Immense,
`4 2`) and Long haul (Huge, `3 2`), seeds 3, 7, 11, 21, 25, Warlord, Steward, 75 minutes. Each game also reports
steadier measures (`snaps` at 20, 30 and 45 minutes, `end` at its end), for both sides: the army, the Bot Foundry's
10-second looks so far (at work, waiting for Alloy, for Chips, at the bot limit, without its Worker, turned off) and the
Alloy and Chips made so far; and the civilians by kind (`civ`: Workers, Haulers, trucks, the rest), army robots made and
lost so far, the other side's killed, and what each lost one was doing (`lostBy`: on a march or storm, in an Army Group
such as a raid, on an attack, at home, or `f:TASK` out in the field). A rule tried for the rival goes behind a function of the player that the bench wraps off
for the turtler, which stands in for a person (see its comments). `BENCH_JITTER=k` has the rival think first k steps
into the game and changes nothing else: the noise check. `BENCH_OPP=sealed` (Dec 7 2026, from the owner's own games
against Warlord) swaps the turtler's play for the owner's: no bench guns at home and no Warden walls, Outposts out to a
line 0.3 of the way to the rival (two Mortar Pits, Minigun Nests, a Barracks, a Repair Station, then a Keep, more Mortar
Pits and Miniguns, a Bunker, turrets out to the sides, Flak, a Missile Silo, its sites first, three going up at a time),
its army waiting there (every armed robot sent to a flag behind the line), the whole line moved up to the middle from
30 minutes (the old guns taken down and put up again there), and its push from 35 minutes; each game's JSON says
`opp: 'sealed'` and lists what stands of the line at its end. `BENCH_OPP=fortress` (Dec 7 2026, from the owner's Long
haul game, seed 344771: walled in, economy up, then a Lance that took 29 of the Warlord's buildings in a shot) keeps the
Warden turtler and from 20 minutes puts a Lance of Corvane's site down near its Command Base at High priority (chosen
outright, no Uranium needed), two Generators beside it once it stands, fired by the computer's own aim (`aiLanceAim`).
(Dec 10 2026, from the owner's game where a forward base shredded the Warlord's armies) the fortress also builds a
forward base 0.4 of the way to the rival the way the sealed line goes up (Outposts out to it, its sites first): one clump
round a Barracks from 8 minutes, three Mortar Pits, two Pulse Turrets, two Minigun Nests, two Flak, a Bunker, a Disruptor
Tower and a Repair Station by 24 minutes, its army waiting there; it never moves up (its JSON lists what stands of it,
`line`, and how far out, `lineAt`; `BENCH_FORT_FLAK=1`, Dec 10 2026: two Flak Guns more there at 25 and 26 minutes, four
in all, so a rival's bombers meet a base they should leave alone). Every game also gives the Missiles each side's Silos fired (`rival.missiles`), all the
turtler's buildings the rival took or wrecked (`rival.took`), each attack's two armies at launch (`attacks[].armies`:
rival, turtler), and the rival's Silos, Missiles in them and Missile Factories by state, a look a minute (`waste.siloMin`,
`misIn`, `munMin`, `munSt`).
Every game also gives each side's goods made so far (`goods`, the statistics screen's Economy), its Rail Stations and
trains standing (`rail`) and megastructures standing (`megas`) in `snaps` (now 20, 30, 40, 45 and 60 minutes) and `end`;
when the rival placed Rail Stations (`waste.railSites`); and every Lance shot (`lances`: minute, side, the other side's
buildings it took). (Dec 9 2026) The snaps and `end` also give each side's Haulers' road time and the time lost to
traffic so far (`hl`: seconds on the road, seconds lost, by TDELAY's own measure, unfaded) and its roads (`roads`: road
tiles, traffic lights, overpasses, asphalt tiles, one-way tiles). `show` sums these: goods made by 20 and 40 minutes, the Long haul games where the rival placed a
railway and its stations and trains at 40, Lance shots and buildings taken by each side, and games with a rival Dome.
(Dec 10 2026) `BENCH_DIAG=1` adds `diag`, the Alloy and Chips ledger, for each side every 10 minutes and at the end:
its Mines, Taps, Harvesters, Smelters, Chip Fabs, Ammo Plants, Foundries, Depots and Terminals; Ore, Crystal, Alloy, Chips
(and Fiber) in store, made and used; what used each (`use`: `make:TYPE` a factory's inputs, `build:TYPE` a building
finished, `yard:TYPE` robots made at a yard, else the function that took it); each of those buildings' state at every
10-second look (`st`: its `stallWhy` or status, `off`, `nostaff`), their feed links (`st.FEED`) and what its Haulers
(`h:`) and Freight Trucks (`t:`) were doing (`st.HAUL`: `GOOD>where`, charge, crate, idle). It only watches (the game
plays the same to the second with it on); `diag` sums a game's up per side.

```bash
node tools/warlord-bench-set.js run OUTDIR [git-ref|-] [parallel=2] [all|a|b|lh]
node tools/warlord-bench-set.js show OUTDIR [OUTDIR2]
BENCH_DIAG=1 node tools/warlord-bench.js "Long haul" 7 3 2 40 > lh7.json && node tools/warlord-bench-set.js diag lh7.json
```

The big bench (Dec 6 2026): the Warlord bench over 24 games, Standard and Long haul, seeds 3, 5, 7, 9, 11, 13, 17, 21,
25, 29, 33 and 37 (`a` and `b`: every other seed, half the set), `parallel` games at a time (about an hour and a half
for the set at two at a time), one JSON file a game in OUTDIR (games already there are skipped: a stopped run picks up
where it was). `show` prints a row a game (winner and minutes, the rival's Foundry to 45 minutes: at work / waiting for
Alloy / Chips / at the limit, its army at 45) and the means: wins, minutes, each side's army and the rival's lead at 30
and 45 minutes (games still on), each side's Foundry to 30 and 45 (every game, to its end if sooner) and Alloy and
Chips made; with two runs, side by side with the change and how many games changed winner, and the rival's score as
the owner settled it (Dec 7 2026: wins and half the draws; game by game, a rival loss turned draw is better, a win turned
draw worse), with the games better and worse. `lh` runs the 12 Long haul games only (the sealed opponent's set:
`BENCH_OPP=sealed` is passed on). Two runners can share an OUTDIR (a game with its `.tmp` there is taken; delete a stale
one left by a run that was stopped). Run a change against
main as two OUTDIRs, and a paired read, game by game, of the change in each measure with its standard error. How much
is noise (main against main with `BENCH_JITTER=1`, IDEAS.md "The rival's economy on the big bench"): 9 of 24 games
change winner (rival wins 15 and 15, the turtler's 6 and 7), the mean minutes move by 1, the rival's Foundry at work
to 30 minutes by 0.2 points (± 1.6), the armies at 20 and 30 minutes by up to 5 and 9 and the rival's lead at 30 by 11
(± 5). So a change is real only if the Foundry's share moves by 4 points or more, or the wins by more than 3, the
same way; one game in three flipping proves nothing. `show` also gives the rival's civilians at 20, 30 and 45 minutes
(Workers and Haulers), the army's ledger summed over the games (made, lost, the turtler's killed, lost per kill) and
where its losses fell, paired too. (Main, Dec 6 2026: 53 civilians at 20 minutes, 29.5 of them Workers and 13.7
Haulers, to the turtler's 42; 2197 army robots made, 1778 lost, 1398 of the turtler's killed: 1.27 lost per kill.)

```bash
node tools/storm-audit.js "Long haul" 7 3 2 75 warlord [git-ref]
```

Storms (a computer-only game, about 10 minutes for 75 on a Huge map): every march and storm on an enemy Command Base
(its size, both armies, what the base takes, its garrison, armor and guns), when each storm went in or was called off
and how many of its band were left, and what destroyed its warbots (an enemy robot or building, a Mortar Pit's shell,
the Murmur); every 5 minutes each colony's army, armed warbots, Alloy, Chips and Ammo. See IDEAS, "Long late games".

```bash
node tools/naval-war-test.js
node tools/naval-war-e2e.js [outDir]
```

The naval war (Warships): a Destroyer holding its spot sinks an enemy Container Ship (about 10 s) and a Ferry in reach
and leaves one 9 tiles off alone; a Coastal Battery beats one Destroyer and falls to two (losing one) or three; the laser
shoots down a Missile flying past and a Vulcan Bomber striking a ship beside it; an escort keeps by its ship under way
and sinks an enemy ship that comes near; move, patrol and home (rearming at a Port); a save with shells in flight hashes
the same loaded. The e2e drives a Lakes game in a browser: the Destroyer's panel, Select it, right-clicks (water: move;
your own ship: escort), Patrol, its fire, the Battery's panel, no page errors.

```bash
node tools/massdriver-test.js
```

The Mass Driver line: goods both ways between two paired Drivers and one way from a Driver to a Catcher (which never
fires), pairing (a third Driver refused, Stand down and re-aiming breaking a pair), an Outpost or Keep refused (and a
save aimed at one loading stood down), automatic supply of the far end with no goods list, a 50-tile line across the sea
on Islands (allowed on Sky islands and Four Isles, not in the Hollow), a goods list overriding Auto, a rival's Flak
bursting a canister, old saves loading, the Catcher kit, a rival's line and its upgrade to a pair, and the measured pace
over 30 tiles.

```bash
node tools/terraform-test.js
```

Terraforming: Raise, Lower, Flatten, Fill shallows and Dig channel done by Graders (never Workers), the Stone each costs
and yields, the refusals (a building, a road, a rival's land, too steep), robots' routes after a raise and a flatten, a
land bridge a Worker walks over to an island, a fill dragged out to open sea stopping 6 tiles from the original shore
(and still refused past its new land, before and after a save), a canal joining two lakes that a Ferry then sails through, a robot on a
flooding tile stepping off, a save made mid-job loading and playing on to the same hash, and the same plan twice
giving the same hash.

```bash
node tools/terraform2-test.js
```

Terraforming, stage 2: a Composter taking the ground in its reach from barren to improving to rich (rich soil is
farmland), crops on rich soil growing faster and an Agribot bringing 2 Fuel from one; a Tree Nursery planting groves off
its lanes, the groves growing from saplings to young to mature and bearing Fiber the Agribot gathers, a foe's robot
slowed in one (and its owner's not); napalm burning a grove and Reclaim clearing the scorched ground; a Water Pump's water
along a pipe (a wet fringe, a sprinkler at its end), drying when the pipe is cut, along a dug canal, and a Bio Farm
planting on wet desert; the biome shift taking the Rust to the Long Grass; Reclaim clearing a crater, Spread soil;
where the buildings can't go; a save made mid-process playing on to the same hash; and the same game twice giving the
same hash. A game without stage 2 has none of its layers.

```bash
node tools/terraform3-test.js
```

Terraforming, stage 3: no seams, beds or anything else until a Seam Drill surveys; the seams made from the map's seed
(the same twice, the map untouched); a drill's survey finding the seams near it for its colony only; no drilling or
deeper survey without power, a Generator's Fuel making it drill at its rate and survey further, a seam worked out going
spent; a Seed Mast preparing and seeding its beds, sprouting with power, starving without, ripening into Crystal a
Crystal Tap gathers and the beds seeded again; a growing field drawing the Murmur; a Thermal Plant only beside hot
ground, powering a drill with no Fuel, powering a Maglev Terminal and a Mass Driver (a shot on it drawing none of
a fuelled Generator's Fuel; turned off, the Generator's half a Fuel a shot) and never a megastructure (an Orbital Lift
not boosted, a Deep Core without power); no Seed Mast on Argos; a save mid-process playing on to the same hash, a damaged
seam refused; and the same game twice giving the same hash.

```bash
node tools/terraform4-test.js
```

Terraforming, stage 4: nothing of it until it's used; an Earth Bank, a Fire Trench and Dragon's Teeth built by a
Grader along a dragged line, at their costs, nothing else planned on them; a bank and teeth closing the way to heavy
robots and not to a Warbot, a trench to no one, the slow on each; cover behind your bank and in your trench, none from a
foe's; blasts wearing a bank to worn and breached, a Grader repairing it; warbots ordered to attack an earthwork tile
(light ones at `EW.light` of a heavy robot's rate, a Bulwark at the full rate, your own with the same order) till it
breaks, a group's going back to its flag, the order saved mid-way and played on the same, a damaged one refused; a foe's heavy army robot shooting through
Dragon's Teeth, one of yours never planning through your own; a Sluice only on the bank, its flood through pouring,
spreading, under water, wet mud and silt and gone, routes closed under water, robots knocked about, buildings hurt and
knocked out, the refill; a Cave in caving a tunnel to a groove the Murmur never dig through and its cut-off exit in; a
Sap Head's route rules, its route its owner's alone, its dig rate, the tremor a rival feels, the break-out, its owner's
robots through it out of reach, a rival shooting its exit down; saves mid-flood and mid-dig playing on to the same
hash, a damaged flood refused; the same game twice the same.

```bash
node tools/terraform5-test.js
```

Terraforming, stage 5: nothing of it in a game without it; a Reservoir only on the rim of a dry, closed, clear basin
(not on flat ground, not with a road in it, not where it runs out lower down, one per colony, from 20 minutes); its
basin filling in three stages at 2, 5 and 8 minutes of power, the deepest quarter first, on a Fuel a minute from each of
two Generators; robots in the basin stepping ashore; a route across the dry basin going round the full lake; its banks
wet and rich; a Port on the new shore and a ship on the lake; a Leveller aimed only at higher ground in reach, cutting a
two-level mesa down to its own level a level every 6 s with no step of more than a level, 2 Stone a level into its
hopper and a ramp left leading nowhere gone; its full hopper waiting and Haulers emptying it; the meter matching a count
by hand by kind, counting soil, groves, shifted and graded ground and not barren soil or a built tile, worked out once a
second; the Colony goal won at 60% and not before, and not without the setting; saves mid-fill and mid-cut passing
`checkSave` and playing on the same; the same game twice the same. The ridge: raised to its planned levels (2 up in the
middle, 1 at the ends, shoulders beside it, none at an end on the plateau's edge), never a step of more than a level, a
level every 4 s and one `terrainChanged` a batch of 4, 2 Stone a level from storage, a Worker on the line stepping aside
and a route across it going round; left out on a road, resources, water, a rival's land and a building; refused too long,
broken, out of reach or by a rival; waiting for Stone without burning Fuel; a save mid-raise passing `checkSave`, in the
hash, playing on the same; the same ridge twice the same.

```bash
node tools/smoke-test.js http://localhost:8000/ .
```

```bash
node relay/test/saves.test.mjs
node relay/test/room.test.mjs     # also a room that sleeps and wakes, and the limits (stand-ins: relay/test/stand-in.mjs)
node relay/test/accounts.test.mjs
node tools/account-test.mjs
node tools/account-e2e.js   # wrangler dev + two browsers: Sign in with Google end to end (Google played locally)
```

The first two play complete AI-vs-AI games (or an AI colony) in a few seconds and print the economy
each minute. The smoke test needs Playwright and a running local server. The relay ones test its cloud saves, its rooms' chat, Ready
and colours, and accounts; the account ones the game's side of Sign in with Google (see Multiplayer, Cloud saves, Accounts).

## Ideas for next steps

See [IDEAS.md](IDEAS.md) for ideas waiting their turn.

- Multiplayer and save export/import
- Custom art for goods icons, menus and effect sprite sheets (ART_GUIDE Batch 15)

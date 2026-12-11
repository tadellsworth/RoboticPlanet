# Ideas waiting their turn

Notes on features we've talked about but not built yet. (The nuclear race, desktop RTS controls, road maintenance
and biomes started here and are now in the game.)

**Desktop first (owner, Nov 28 2026):** the game is big enough now that playability is designed and tested for desktop
(mouse, keyboard, wide screens); phones and touch are kept working where cheap but no longer a priority, and no new
touch-only features.

## Hold, and the Barracks squad that stood at its door, Dec 11 2026 (built from the owner's report and ask: calls made, open questions)

**The report:** "groups of warbots get stuck while moving to attack enemies from my barracks, half the group will move
and the other half just stays clumped and doesnt move until i command it around." **What it was:** the Army panel's
Attack and Hold ground draw on every garrison, the Command Base's free warbots first, and staggered departure
(`paceSquad`) held every robot nearer than the farthest where it stood (`task.wait`, up to 45 s) so the squad would
arrive together. A Barracks of warbots a short march from the target stood clumped on its door while a few from the
Command Base far behind walked up (in the owner's save of Dec 10, the Barracks' 24 waited 16 s for one warbot from an
Outpost behind it, 23 s with four free ones added to the Command Base, then took as long again to file out of the one
door); any new order cleared the wait. Right-click orders on the
same save (12 targets: attacks, hunts, moves) never left a robot standing 15 s, and none of the other suspects
(garrison exits, failed or throttled routes, empty routes, the door queue, rides, batteries) left one stuck for good.
**Shipped:** a person's squad keeps to its bulk (median arrival; a garrison's crowd timed by the last of it out of its
door). On the owner's save the squad got there about 22 s sooner, arriving as close together as before. The rival's
marches keep the old rule.

**Hold (Shift+H, the selection bar's Hold):** built as asked; the owner's "Hold fire" (Howitzers' stance, an Army
Group's Stance) and Army → Hold ground (a flag they guard, chasing within about 6 tiles) didn't do it. **Calls made
(say if you want them otherwise):** hurt, out of Ammo or flat, a held robot holds on (no repairs trip, no reload or
recharge trip; flat fires at half strength, as anywhere): Hold means hold, only your next order moves it. It still
wears its battery standing in enemy land (`BATTERY.warbotWait`), as any warbot does. Those inside a garrison stay in.
Held robots count as idle for the Idle button (`,`), as robots on a flag do. **Open questions:** should a held robot
leave its tile to reload when a garrison with Ammo is next to it? Should Howitzers in the selection dig in where they
stand on Hold? Should the rival ever hold a chokepoint this way (not now: the owner said no change to the rival)?

## Underground roads and rail: a Tunneler drill unit (owner's idea, Dec 10 2026; not started)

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
- *v4:* think 0.5 s only. *v5:* v4, and its marches go round the foe's Mortar Pits (the owner's saves: their shells on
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
- Going round the Mortar Pits (v5) did best against the turtler, 6/4/2 against 4/7/1 (Long haul 7 and 9 to wins), but
  worse against the forward fortress (a clump of Mortar Pits round a Barracks, R R R to d R T) and the sealed line (R d T
  to T R T). Over the 18 games: 8 wins, as Warlord's, and a draw more (9.5 against 9). By the score rule (no draws
  added without wins) it does not beat Warlord, so the level was not shipped: harder in name only would be worse than
  none.
- **Open:** v5 against the fortress loses its marches' way: with the guns clumped round the base, going round them
  leaves the band out longer. Round the Mortar Pits only on the way, not at the target, is the next try, then a
  head-to-head of v5 and the 18 games again.
- Only on the way (v6) did mend the fortress (d R T to R R d) but lost most of what v5 had won against the turtler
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

## The rival fights smarter, Dec 10-11 2026 (six ideas tried one at a time; field repairs shipped)

The owner beats two Warlord rivals at once. New baseline first (main e42f1fff, the turtler on its 4 sites), then each idea
alone on the same 12 games: the turtler (`warlord-bench-set.js ... s3,7,11`, both maps), sealed and fortress
(`s3,7,11/lh`). R the rival wins, T the turtler, d a draw at 75 minutes; score = wins + half the draws. Branches
`fight/*` (local WIP commits).

| Game | main | 1 mend | 2 focus | 3 mortar | 4 raid | 5 silo | 6 bomb | 1+2+3 |
|---|---|---|---|---|---|---|---|---|
| fort LH 11 | d | R | d | d | d | d | R | R | R |
| fort LH 3 | R | R | R | R | R | R | R | T | R |
| fort LH 7 | T | R | R | T | d | d | T | R | d |
| seal LH 11 | R | R | R | R | R | R | R | R | T |
| seal LH 3 | R | d | R | R | R | R | R | T | R |
| seal LH 7 | R | T | R | R | R | R | R | T | T |
| turt LH 11 | T | T | T | T | T | T | T | T | d |
| turt LH 3 | T | R | T | T | T | T | T | T | T |
| turt LH 7 | T | T | T | T | T | T | T | T | d |
| turt Std 11 | d | R | d | T | T | d | d | d | T |
| turt Std 3 | T | R | T | R | T | T | T | T | T |
| turt Std 7 | R | R | R | R | T | R | R | R | R |
| **R / T / d, score** | 5/5/2, **6** | 8/3/1, **8.5** | 6/4/2, **7** | 6/5/1, **6.5** | 4/6/2, **5** | 5/4/3, **6.5** | 6/5/1, **6.5** | 4/7/1, **4.5** |

A check of the one that led, on 6 more turtler games (seeds 5, 9, 13, both maps): main LH 5 d,
LH 9 T, LH 13 d, Std 5 T, Std 9 d, Std 13 R (2.5); field repairs LH 5 d, LH 9 T, LH 13 T, Std 5 T, Std 9 T, Std 13 T
(0.5). Over the 18 games: field repairs 8 / 8 / 2, **9**, main 6 / 7 / 5, **8.5**: two wins more and three draws fewer,
so it passes the score rule, but only just, and the bench's noise (a game in three flips between near-identical rivals)
is bigger than that. **Shipped on the rule; it wants watching** (the owner's games are the real test).

- *1, field repairs* (`aiMend`, shipped, README): a Repair Station by the front fort (the rival had one, by its Command
  Base, 30 to 60 tiles back on Long haul) and hurt warbots out at half health, not 35%. Before, a hurt warbot walked the
  length of the map to be mended or died at the front. Lost per kill goes up a little (1.30 against 1.20: more marches,
  more fights), the wins up by 3 in the 12 games. Sealed took the worst of it (two wins lost); the fortress gained 3 of 3;
  the turtler gained on seeds 3, 7, 11 and lost on 5, 9, 13 (above).
- *2, focus fire* (`aiFocus`, `fight/focus`): once a march's first gun is down, its next target is the gun firing on the
  band worth the most for the armor it has left (a player's attack order on each in turn), not the nearest building to
  the flag. One win more (fortress LH 7), no draws added: it passes the rule, but by one game; with 1 and 3 together the
  12 games came out 4/7/1 (lost per kill 1.59), so it was not shipped with 1. Worth another look on more seeds.
- *3, Mortar Pit blind zone* (`aiMortarRush`, `fight/mortar`): with a Mortar Pit's shells reaching a march's flag, the
  Pit is its first target and its warbots run in without stopping to fight (u.march, as a player's move order) until
  inside its 3 tiles. Rarely fires (10 of the 12 games as main); Standard 3 a loss to a win, Standard 11 a draw to a loss. Not shipped
  (see 1+2+3).
- *4, far raids* (`aiFarSpots`, `fight/raid`): raid spots beside far Mines, Taps, Depots and Rail Stations (25 tiles or
  more from the foe's Command Base, clear of its guns). Worse: 0 of 6 against the turtler (it lost Standard 7, a win,
  and Standard 11, a draw): the bands it sent so far out were missed at home. Dropped. (Skirmisher-only bands not tried:
  sendToRally takes what the garrisons have.)
- *5, Silos forward* (`aiSiloForward`, `fight/silo`; the owner's addition): a Silo with a Missile and no foe's gun,
  Barracks, Keep, Outpost or Silo in reach is moved (startMove, the player's Move order) to its own land in reach of the
  foe's forward clump worth the most, three tiles clear of every gun's reach. Builds on the Dec 10 *Silos at the foe's
  guns* try: no new Silo, no Foundry rest, only the Silos it has. The rival seldom has a Silo (missiles fired: 8 against
  6 in 12 games); one game changed, fortress LH 7, a loss to a draw. Adds a draw and no win: not shipped by the rule.
  In the owner's save (v-1209, minute 57) the rival's only Silo stood full and idle at y 38 while every building of the
  owner's was past y 132: nowhere on its own land reaches them (Long haul is 200 long), so the move only matters once
  the front comes to it; by minute 118 (v-1229) neither rival has a Silo.
- *6, bombers on forward positions* (`aiBombFwd`, `aiFlakOn`, `fight/bomb`; the owner's addition): Mortar Pits, guns,
  Barracks and forward Silos worth 7 to 12 (half a point more for each in a clump), a target left alone with 3 Flak Guns
  or more reaching it or the straight way from the Airfield, 2.5 points off for each one fewer (main left any target
  with one Flak Gun within 7 tiles alone, and valued only economy buildings, Keeps and Silos). The fortress builds 2 Flak
  in its base; `BENCH_FORT_FLAK=1` (shipped, tools) adds two more. 12 games: a draw to a win (fortress LH 11); with 4
  Flak (3 fortress games): main d R d, the change d R T. Even over the 15 games (8 against 8): not shipped. In the
  owner's saves the rival's bomber at y 4 had nothing it was allowed to hit: the owner's forward base kept 4 to 5 Flak
  Guns round it (v-1229), which the 3-Flak rule leaves alone too.
- **What the owner's saves show** (v-1229 played on 20 minutes, the owner's side idle; main and 1+2+3): the rival's
  hurt warbots die 0 to 3 seconds after falling under 35%, mostly to the owner's Mortar Pits (110 of about 150 damage
  taken was shell splash), during its marches (hold tasks); it lost 10 of its robots on main, 6 with 1+2+3, the owner 10
  on both. Colony 1 had no Repair Station left there, so no warbot pulled out on either.
- **Open:** focus fire and the blind-zone run on more seeds (each moved only one or two games); the Silo move once a
  rival keeps Silos (the doctrine that builds them, the Architect); the bombers' targets logged in the bench JSON (not
  done: whether the bomber flew at the fortress's base is not measured, only the outcomes).

## Power Tools and Long-life Cells rebalanced, Dec 10 2026 (the owner's ask; docs/upgrades-plan.md Status)

- **Call made: Power Tools 15% → 10%, and research and refits go at their own pace** (`TOOLS_MUL`, `labPace`). It sped
  everything, its own research and every later one too, so it was every economic doctrine's must-have first pick. Cost and
  time unchanged: still the broadest and dearest tech. Old saves: the 1.15 in `P.mult` becomes 1.1 on loading (`P.tools`).
- **Call made: Long-life Cells is a Fuel tech.** Robots spend only about 3% of their time on charging trips with no Cells
  (40-minute Colony games), so no drain number makes it matter for time alone. Now: drain 30% slower running a building
  too (it was missing there), and Fuel Stations get 50% more charge from each Fuel (`CELLS.fuel`). Charging trips 3.4% →
  1.6% of robots' time (the old Cells 1.9%), Fuel burnt at Fuel Stations 165 → 75 (the old Cells 107). Cost unchanged.
- Bench (Warlord, Lab only, the Steward, seeds 3, 7, 11 on both maps, the turtler still on 2 sites as before the change
  below): main 4 wins 2 draws, the change 6 wins 0 draws. Open: a bigger bench
  with the Architect and the Salvager (who takes Cells), and whether Cells wants a time effect too (a lower `BATTERY.low`
  with it, so robots work longer before going to charge).

## The Steward's losses and the Architect's research, Dec 10 2026 (bench results, what shipped, open questions)

**The Steward: the side, not the doctrine.** Colony 1 run by the computer was held to 2 building sites at a time
(`maxSites` in `aiThink`, an old rule for the menu's backdrop game, which is Colonist and has 2 anyway), half a Warlord's
4: at 5 minutes it had 14 to 18 buildings to colony 2's 22 to 26 in every doctrine game. That hit every bench colony 1 (the
doctrine games' opponent and the turtler) and COBALT in Observer mode at Commander and Warlord. **Shipped:** the rule is
gone, so every computer colony gets its level's sites. The bench's turtler kept 2 at first (`P.siteCap`, set by the
bench only); the owner's call the same day: it plays on its level's sites from now on (4 at Warlord), so earlier turtler
results are not comparable (`BENCH_TURTLER_SITES=2` brings back the old limit to compare). Warlord, 75 minutes, Off, seed 3 (R: colony 2 wins, T: colony 1 wins, d: draw):

| Game | Standard | Long haul |
|---|---|---|
| Steward vs Steward, colony 1 held to 2 sites | R 31.7 | R 26.2 |
| Steward (colony 2) vs Herald (colony 1), held | R 26.8 | R 31.3 |
| Steward vs Steward, the rule gone | R 39.0 | T 37.7 |
| Steward rival vs the turtler on its level's sites | T 44.5 | T 47.1 |

The Steward on colony 2 beat the Herald that beat it 4 of 4 on colony 1; with the cap gone, Steward against Steward
splits. So the phase 4 doctrine table (all games with the Steward as the held colony 1) says nothing about doctrines.
The turtler on its level's sites beat the Steward rival on both seed-3 maps it had lost (R R before): the turtler bench
was a weaker opponent than meant. **Decided (owner, Dec 10):** 4 sites from now; new baselines come first in the next
rival work ("the rival fights smarter"). **Open:** the doctrine games want a re-run with each doctrine on both sides.

**The Architect rests its Foundry for research when merely level** (`AI_LAB.aheadBy`: tycoon 1, others still 1.25):
**shipped,** score-neutral. Architect vs Steward, Full, seed 3 (the Steward still held to 2 sites, as in phase 4):
Standard R 17 both ways (the game is over before its Lab is up); Long haul a draw both ways, but it now researches Power
Tools at 30.7 minutes and Cargo Racks at 34.2, where before it researched nothing. Not tried for the Steward (no sign it
needs it, now that its losses are explained).

## Upgrades, phase 5 (rollout), Dec 10 2026 (calls made; every open upgrades question, listed once here)

Shipped: How to play's Upgrades section, the guide and README brought together and current; a mission goal for the
Refit Works; docs/upgrades-plan.md has a Status section (what each phase shipped, what's left).
- **Owner's call: Versus keeps defaulting to Upgrades Off.** Full stays a pick in Custom Game, Observer and the lobby.
- **Call made: the mission is War's *Standing Orders*,** not a First Contact one: an army mission with a passive rival and
  no clock, after Supply Lines has taught the Defend tab's Repair Station and Barracks. Its own `refit` flag (as
  Breakthrough's `lab`) puts the Works in; two goals at the end, "Build a Refit Works" and "Refit your Warbots to Mk II",
  and the goods for both in its setup. A save of it from before loads with the Works on. Test: `tools/refit-mission-test.js`.
- **Call made: no rival refits in a mission** (`aiWorksWant`, `aiRefit` skip `S.mission`): the Works is the player's
  lesson there, and a Commander-level rival would otherwise put one up in Standing Orders.

**Open (all phases):**
- **Versus on Full by default** (phase 4's bench: about even with Off for the rival, but more draws and longer games when
  both sides refit; 18 games can't tell a draw or two from noise). More games first, or look at the draws (two colonies
  refitting their defences turns a lost game into a stand-off).
- **The Steward's 15 losses** and **the Architect's research:** answered above (colony 1 was held to 2 sites; the
  Architect now rests when level).
- **Research still comes late** for the rival (the first at 14 to 20 minutes, where it does at all): start with a cheap
  upgrade (Rapid Paving) so research matters earlier?
- **Balance:** Power Tools (strongest) and Long-life Cells (weakest), the plan's section 2: resolved Dec 10 2026, see
  the entry at the top. The tiers' numbers (phases 2 and 3) are untested for balance,
  and the colony's tiers had no economy and logistics measurement on and off.
- **The Works' art:** the Repair Station's bay with a gantry, claw and lamp drawn over it (ART_GUIDE Batch 52); a real
  render from `renderer/` would read better.
- **Refits at the next dock** (the plan's optional "later"): not built; every refit holds for every unit at once.

## Upgrades, phase 4, Dec 10 2026 (the rival's research, refits and freight upgrades; bench results, calls made, open questions)

Shipped: the rival builds a **Refit Works** on Full and refits by doctrine (`AI_REFIT`), takes **container yards** on its
two rail stations and **Long Trains** where its railway runs (`AI_LOGI`, any Upgrades setting), and its Lab goes up
sooner and its saving for research works. Bench: `tools/warlord-bench.js` takes `BENCH_UPGRADES` and `BENCH_OPP=rival:DOCTRINE`, and logs every research,
refit, yard and Long Train (`ups`).
- **Why research came late (phase 1's 15 to 20 minutes; up to 28 on Long haul):** the Lab site waited behind the plan's
  cap on sites (it now gets a site of its own, `upCap`); a Lab site short of Alloy was cancelled as stuck after 2
  minutes and placed again, over and over (now kept 7 minutes, as a Silo's); and while it "saved", its Foundry still
  made Bulwarks, Torches and Arc Casters (the specialists' orders ignored the rest), so nothing was saved. The Lab is
  now wanted from 6 minutes (was 8). **Now:** the Lab goes up at 6 to 13 minutes; the first research at about 14 to 20
  in games where the rival gets ahead, the first refit at 18 to 30; in many games it is never far enough ahead and does
  neither (by design: its army first). Research is about as early as before on the bench, not earlier: what was won by
  the fixes went back to the stricter rest rule below.
- **Call made: the Foundry rests for an upgrade only when well ahead** (army ≥ 8 and 1.25 × its rival's; was "no more
  than 2 behind"). With the old gate (and the fixes above, so the rest really saved) the first Full bench round turned
  won games into draws: the saving stalled its army while level (Standard 11 against the turtler, 38 robots at 10
  minutes in Off, 20 in Full). While it rests, no site that costs Alloy goes up but forts and defences. Research and
  refits are saved for one at a time.
- **Tried, not shipped: research from what lies in storage** when it may not rest (Long-life Cells take no Alloy): the
  first research came at 14 minutes instead of 15 to 46, but the turtler bench lost a game it had drawn (3 against 3.5).
- **Call made: two Labs.** The rival builds one Lab and one Works; one it captures counts too (that is how a rival ended
  up with two in phase 1: it took its rival's). The player may build a second, as the rules always said. No change.
- **Call made: what the rival refits** (only kinds it fields: 4 Warbots, 2 of a specialist, 4 Haulers, 2 trucks, a train,
  aircraft or ship, 3 defences; and `refitShown`): the Herald Warbots (to Mk III) then Skirmishers and Arc Casters; the
  Salvager Skirmishers to Mk III; the Warden defences and Railgunners; the Architect Haulers, trucks, trains and Workers
  (its Works only once its Lab stands); the Steward Warbots, Haulers, defences and so on in turn. Counters first: against
  a Bulwark clump Arc Casters then Railgunners, against a foe's Vulcan Bomber or Airfield its defences. Never while
  losing ground: settled, an army of 6 and at least ¾ of its rival's.
- **Call made: freight.** Yards only on its rail stations (a yard saves a Freight Train seconds a run; on its trucks'
  Depots half a second, not worth 3 Alloy), from 15 minutes; then Long Trains one at a time. Ships take no yard (yards
  serve trucks and trains only); they get the Ships refit when an Architect fields them. Off games were unchanged by it
  in the 4 run both ways (the same winner at the same minute).
- **Bench** (Warlord, 75 minutes; R the rival under test, as colony 2, wins; d a draw at 75; T the opponent wins). The
  turtler and the computer rival opposite are on the same AI code, so on Full they research and refit too, as a player
  would. Seeds 3 and 11, Standard and Long haul (sealed and fortress: Long haul only):

  | Opponent | Off | Full | Full, the rival not refitting | Full before (research only) | Minutes Off / Full |
  |---|---|---|---|---|---|
  | turtler | R R R d | R R R d | R d d d | R R R R | 47 / 50 |
  | sealed | R d | R d | R R | R R | 59 / 48 |
  | fortress | d d | R d | R R | R d | 75 / 55 |
  | Herald vs a Steward rival | R R R R | R R R d | | | 31 / 46 |
  | Salvager vs Steward (seed 3) | R R | R R | | | 29 / 29 |
  | Warden vs Steward (seed 3) | R R | R R | | | 32 / 55 |
  | Architect vs Steward (seed 3) | R R | R d | | | 28 / 46 |

  **The ship rule:** the rival's refits, against the same Full game without them, score even (5 wins and 3 draws each
  over the 8 turtler, sealed and fortress games): two of the turtler's draws turned to wins, two sealed and fortress
  wins to draws. No draws added without wins, so they ship; with them off it would also be the one side not refitting.
  **Off against Full:** 16 against 15.5 points over 18 paired games; Full adds draws against other rivals (the Herald on
  Long haul 11, the Architect on Long haul 3: in both the Steward opposite researched and refitted first and held) and
  games run longer, as the loser holds out longer. **Against Full as it was** (research only, the turtler not refitting):
  7 wins and a draw then, 5 and 3 now; the turtler's own refits are most of that (without the rival's, 2 wins and 6
  draws).
- Open questions (Versus on Full, the Steward, the Architect): under phase 5 above.
- No tier was clearly out of line (too few refits a game to tell); no costs or numbers changed.
- (Bench note: one stray `pkill -f warlord-bench.js` here may have stopped another session's bench games once.)

## An Airship deploys a Mooring Mast, Dec 10 2026 (built as the owner asked: calls made, open questions)

The owner: "Make it so an Airship can deploy a Mooring Mast, similar to how the Cargo Plane drops an Outpost." Built
(README, Airships and Mooring Masts; `tools/mast-drop-test.js`). Calls made:
- **Cost and time as the Drop Outpost's:** the Mast's own 6 Cement, 3 Alloy from storage when ordered; the kit loads for
  `PLANE_LOAD` (3 s), and the Mast goes up finished as the Airship moors (no Worker, no build time).
- **Linked at once** to a free Mast (on no line): one joined to home by road first, then the one the Airship sets out
  from, then nearest the Command Base. With none it refuses rather than put up a lone Mast: a Mast is on one line at
  most, so a second far base needs a second Mast at home. The Airship that brought it serves the new line and leaves
  its old one (whose other Airship, if any, keeps it). Open: should a home Mast take several lines (a hub, like a
  Maglev Terminal's `MAGLEV.hub`), so one home Mast serves every far base? That would change the rail plan's two-station
  view of a line.
- **Ordered in the air** it takes the kit from the Mast it lands at next. **Call off** refunds only before it sets out
  (as a Cargo Plane's drop can't be recalled once flying); lost on the way, the kit is lost.
- **The rival doesn't use it:** it builds no Masts or Airships at all (README), so there's nothing trivial to hook it to.
  If the rival ever flies Airships, a far Drop Outpost of its own (`AI_SPACE_POST`, the Graveyard's) is where it would.

## Upgrades, phase 3, Dec 10 2026 (the colony's refits, Sentry Optics on the Works, refit marks; calls made, open questions)

Shipped: Mk II and Mk III on the Refit Works for **Workers, Haulers, Trucks** (Freight Truck and Tanker), **Freight
Trains, Aircraft** (Cargo Plane, Vulcan Bomber, Airship), **Ships** (Container Ship, Tanker Ship, Ferry) and
**Defences**, the same costs and times as the army's; **Sentry Optics moved** to the Works on Full; **refit marks**. The
"from" numbers in the plan's table all matched the code (Worker and Hauler health 5, Walls 40, Gates 32, Ferry seats 6).
- **Calls made where the plan gave no number:** Worker Mk III "faster off road" is a quarter faster (pace off roads 0.4 →
  0.5); Truck Mk II "wear roads less" is 3 → 2 a tile; the smaller Tanker blast is 60% (as the Torch's); Train Mk II
  "25% cheaper" rounds each good (armor 6/3/3 → 5/2/2, never under 1); "bombers hit buildings harder" is 25% (14 →
  17.5, the bomb's target only, not its splash); ships' 30% more health is rounded (Container Ship 39, Tanker Ship and
  Ferry 34). Defences Mk III's "+25% armor" is every `DEFENCE_TYPES` building (Missile Silos, the Lance and the Dome
  too), and it is Mk II's reach +0.5 for Minigun Nests, Mortar Pits and Flak Guns, not the Point-Defence Turret or
  Disruptor. All untested for balance.
- **Call made: what "Trucks" and "Aircraft" cover.** Trucks are the Freight Truck and Tanker (not the Road Train or the
  Troop Carrier); Aircraft the Cargo Plane, Vulcan Bomber and Airship (not spacecraft). Open: give the Road Train the
  trucks' refit too, or the train's? (The owner: the trucks', below.)
- **Call made: Sentry Optics.** With Upgrades on Full the Lab no longer offers it: it is Defences Mk II on the Works
  (which also sets the old Sentry Optics flag, so the Pulse Turret code, the "every upgrade" Colony goal and old saves
  all read it as before). A save that had it, loaded on Full, gets Defences Mk II free (`sentryRefit`). With the **Lab
  only** (and in Colony and missions) it stays the Lab's: there is no Works there, and dropping it would take a turret
  upgrade away from those games. The rival's doctrine lists are unchanged: on Full it skips Sentry Optics (the Warden
  goes on to Nanite Repair), on Lab only it researches it as before.
- **Call made: refits on train upgrades already on order.** The cheaper cost holds for orders placed after the refit;
  calling off an older order gives back what Mk II prices it at now (a little less than was paid). Rare; not worth a save field.
- **Call made: the marks.** One gold chevron per tier (Mk II one, Mk III two, a Warbot's Mk IV three), at the robot's
  lower left (an aircraft's by its health bar, a defence's at its lower left corner), for every colony's units (a rival's
  refits are worth seeing); hidden below 14 px tiles and in clean screenshots.
- **Owner's calls (Dec 10):** Road Trains take the Trucks refit (wear a third less, half again the health: 14 → 21). The
  Works' lists hide the Freight Train, Aircraft and Ship refits on maps where a Rail Station, Airfield or Port can't be
  built (`refitShown`; one already done or under way still shows).
- (The mission goal came in phase 5, the rival's refits in phase 4, its Truck and Train refits with them.)

## Upgrades, phase 2, Dec 10 2026 (the Refit Works and army tiers, as docs/upgrades-plan.md; calls made, open questions)

Shipped: the **Refit Works** (Defend tab, after the Repair Station, key E), the Mk II and Mk III tiers (Warbot Mk IV) for
Warbots, Bulwarks, Torches, Skirmishers, Arc Casters and Railgunners, **Full** on the Upgrades setting (the only way to
get the Works; Versus still starts Off), and the **Upgrades panel** (Shift+I). Every "from" number in the plan's table
matched the code.
- **Key: Shift+I, not U.** U is Your robots and Shift+U the Trains panel; Shift+I was free.
- **Calls made where the plan gave no number:** the Warbot's Mk IV costs 10 Chips, 12 Alloy, 10 Crystal, 150 s; Bulwark
  "recharges faster" is 4 → 6 a second; "shield back sooner" is 8 → 5 seconds down; Torch "wider flame" is a cone of
  0.5 → 0.62 radians either side, "smaller blast" its fuel blast at 60%; Arc Caster "more charge" is 10 → 14 bolts.
  Warbot "15% faster fire" is its reload ÷ 1.15, on robots and buildings both. All untested for balance.
- **Call made: health goes up at once.** A finished Warbot or Skirmisher health tier adds the 3 or 2 health to every one
  out (hurt ones too), not only to their maximum.
- **Call made: no Refit Works in missions** (refitOn was false in any mission). Phase 5 gave Standing Orders its own
  `refit` flag and the mission goal.
- The art: open, under phase 5.
- Markings on refitted robots, Sentry Optics on the Works and the colony's tiers came in phase 3 (above). The rival's
  refits are phase 4: it never builds a Works.

## Upgrades, phase 1, Dec 10 2026 (built as the owner approved: docs/upgrades-plan.md; calls made, open questions)

Shipped: Cargo Racks and Turbo Motors say what they do (the text changed, not the code); research under way is in the
sync check; the **Upgrades** setting (Off / Lab only) in Custom Game, Observer and the lobby (Colony and Horde start on
Lab only, Versus on Off, as before); the rival researches with the Lab on (`AI_LAB`).
- **Call made: the rival saves for research.** Its Alloy and Chips never lie in storage (the Foundry takes them), so a
  plain "goods to spare" gate never fired. It now saves for up to 150 s (`P.labNeed`): the Foundry rests only while its
  army is no more than 2 behind its rival's. In Hard test games its first upgrade (Power Tools, a Steward's) started at
  15 to 20 minutes; most short games end before it does. (Phase 4 made it save properly; how late it still is: open,
  under phase 5.)
- **Call made: no research on Easy** (Settler keeps the plain rules).
- A second Lab: settled in phase 4 (fine, no change). Power Tools as the strongest pick: resolved Dec 10 2026 (the entry at the top).
  Doctrine win rates with upgrades on: the phase 4 bench.

## Pressing a lead, forts and Missiles, Dec 10 2026 (three of the owner's asks tried, none shipped; the bench's fortress grew a forward base)

From the owner's game g2108 (104 minutes, lost by the Warlord): 41 army robots to the owner's 26 at 25 minutes and it
never converted (164 of its robots lost to their 57, nothing captured); a forward base, a Barracks with five kinds of
gun round it and two or three Mortar Pits, shredded army after army; it built Silos and hardly fired. The bench's
`BENCH_OPP=fortress` now builds that forward base (README, the Warlord bench). Each change alone against main
(e9d8b344) on the fortress (12 Long haul) and the 18 games (12 Long haul + 6 Standard, seeds a, the plain turtler);
score = rival wins + half the draws; "in a lead" = launches of 15+ while its army was 1.3× the turtler's and 6 more.

| Rival (Warlord) | fortress R/T/cap, score | 18 games R/T/cap, score | lost per kill (fort / 18) | turtler buildings taken (fort / 18) | Missiles fired (fort / 18) | launches of 15+, in a lead (18) |
|---|---|---|---|---|---|---|
| main | 10/1/1, 10.5 | 11/5/2, 12 | 0.99 / 1.25 | 58 / 102 | 0 / 7 | 41, 16 |
| 1, press a lead (`rival-experiments/press-lead`) | 10/1/1, 10.5 | 10/3/5, 12.5 | 1.01 / 1.24 | 57 / 101 | 0 / 11 | 51, 24 |
| 2, guns in a clump priced (`rival-experiments/fort-clump`) | 10/1/1, 10.5 | 11/5/2, 12 | 1.01 / 1.25 | 56 / 110 | 2 / 9 | 42, 17 |
| 3, Silos at the foe's guns (`rival-experiments/silo-forward`) | 10/2/0, 10 | 8/10/0, 8 | 0.95 / 1.32 | 78 / 92 | 7 / 8 | 27, 15 |

- *1, press a lead* (`aiPress`): with 1.3× its rival's army and 6 more (twice its attack threshold at least), its Foundry
  not dry of Alloy or Chips a minute and its base not threatened, its marches go as a Warden's push (all it can gather,
  up to 30, its threshold the floor) and a minute apart instead of two. It did push more in its leads (24 big launches
  in a lead against 16) but the leads were spent on draws: 1 win fewer, 3 draws more (Standard 7 and Long haul 9 better,
  Standard 25 and Long haul 25 worse). Adds draws without wins: not shipped. A lead it can convert seems to want the
  storm, not more marches on forts: a next try could lower `strong` (1.5× and 4) to the press's lead only when the
  base's guns are light.
- *2, guns in a clump* (`aiClumpWorth`): in `aiRoutePrice` and at the flag in `aiMarch`, a gun is worth 10% more for each
  other gun of its owner within 6 tiles (5 at most), a Mortar Pit 35% more again. No game's winner changed on either
  bench (a few more buildings taken): the rival seldom weighs one fort against another there, it is the army's lead that
  decides. Not shipped (no gain). Not tried: rushing a fort inside the Mortar Pits' 3-tile blind zone, spread out
  (unit micro in sim.js's march code, a bigger job).
- *3, Silos at the foe's guns* (`AI_SILO`): Silos placed where the most of the foe's guns lie in a Missile's reach (not
  nearest its Command Base), a ready one firing first at a gun in a clump; its missile programme starting with 1 spare
  Worker, not 4; and its Foundry resting only for a Missile Factory or Silo site short of Alloy or Chips, 90 s from when
  its army is 2 ahead. Why it seldom fires on main: its Silo sites starve of Alloy (the Foundry takes it) and are given
  up after 7 minutes (aiThink's stuck sites), so on the fortress 2 Silo-minutes stood in 12 games and its Missile
  Factory stood paused 98% of the time (no Silo with room). With the change Silos stood (98 Silo-minutes) and it fired
  7, took 20 buildings more and lost fewer per kill on the fortress, but the Alloy went from the army: 12 → 8 on the 18
  games (7 worse, 3 better). The same lesson as the Dec 6 `counter-1to4` try: at the Warlord's Alloy, a Missile costs
  more army than it is worth. Not shipped.

**The call made: nothing shipped in the rival.** The bench's forward base and measures shipped. The fortress bench
(with the forward base) is near saturated for the Warlord (10 of 12 won on main), so it tells little; the owner's own
forward bases beat it because a person converts and the bench's Warden does not (its push waits for 1.25× and 4).

## The rival's carrying, Dec 10 2026 (three of the owner's ideas tried, none shipped)

The follow-up to the Alloy and Chips job below (the Warlord's chain is carrying-limited: Smelters at work ~20%, Chip
Fabs ~10%, Mines and Taps "Storage full" 35 to 40%, every carrier busy at the 90-bot limit). The owner's three ideas,
in order, each against main on the same 18 games (12 Long haul, 6 Standard, seeds a) with the ledger on
(`BENCH_DIAG=1`); score = rival wins + half the draws. Ledger columns are the rival's shares of 10-second looks over
the whole game, averaged over the 18.

| Rival (Warlord) | R / T / cap | score | goods by 20 / 40 | Foundry at work / Alloy / Chips to 30 | Smelter at work / waiting Ore | Fab at work / waiting Crystal | Taps full | carriers on Outposts |
|---|---|---|---|---|---|---|---|---|
| main | 11 / 5 / 2 | 12 | 1582 / 2320 | 30.8 / 22 / 25% | 19.3 / 47.5% | 9.8 / 27.9% | 40.8% | 10.1% |
| 1, land waits while the Foundry starves | 9 / 8 / 1 | 9.5 | 1535 / 2195 | 30.7 / 22 / 24% | 20.7 / 46.2% | 11.5 / 27.9% | 34.9% | 9.3% |
| 2, Mines and Taps by the far Rail Station | 10 / 5 / 3 | 11.5 | 1575 / 2307 | 30.6 / 23 / 26% | 19.4 / 48.1% | 9.9 / 27.7% | 39.8% | 10.0% |
| 3, Crystal and Chips by trade, the Terminal first | 9 / 5 / 4 | 11 | 1584 / 2327 | 31.6 / 22 / 23% | 17.7 / 50.7% | 8.9 / 24.3% | 39.9% | 10.6% |

- *1, fewer Outposts while the Foundry starves* (`rival-experiments/alloy-fewer-outposts`): the share of the last 2 to 4
  minutes its Foundry waited for Alloy or Chips (two buckets of looks, whole counts: lockstep-safe); at 40% or more no
  expansion Outpost (the P.short one, and the plan's) but where it takes Ore or Crystal (3+ deposits within 5 tiles)
  within 22 tiles of a Smelter or Fab, and Mines and Taps scored by their distance to the nearest Smelter or Fab (6
  tiles better touching one: a feed link). It holds most of the game (the Foundry waits ~47% of the time on main).
  The chain moved a little (Smelters +1.4, Fabs +1.7 points at work, Taps 6 points less full) but the Outposts' share of
  carrying only fell 10.1 → 9.3% and the Foundry not at all; less land cost goods (-47 by 20, -125 by 40), the army at
  30 fell 4, and it lost 2 wins more than main. The land was worth more than the carrying it saved.
- *2, more per trip* (`rival-experiments/alloy-rail-fields`): Road Trains only run storage to storage (a far Depot), which
  the Dec 10 field-Depot try already showed doesn't help (the Haulers, not the distance, are short), so the existing
  Long haul rail: Mines and Taps touching its far Rail Station (its conveyor takes their goods to the trains, no
  Hauler), the line's far end leaning to Ore and Crystal, and once the line is laid one placed there (3+ deposits in
  reach, up to 2). It seldom fires (the far end is at an Outpost or Depot cluster with little Ore or Crystal touching
  it, and the line is laid from ~15 minutes): 16 of 18 games played the same to the second, Long haul 7 won 14 minutes
  sooner, Long haul 25 a win → draw. The ledger didn't move. A real change here would put the far station by a field
  on purpose (or a Smelter/Fab at the home station), a bigger change for a line that stands in 8 of 12 Long haul games.
- *3, Crystal and Chips by trade earlier* (`rival-experiments/alloy-chip-trade`): with its Foundry waiting for Chips 30%
  of the last 2 to 4 minutes, the Trade Terminal goes first (from 8 minutes, `aiTermExposed` kept) and its route buys as
  when Crystal runs low (Crystal, then Chips). The Foundry waited for Chips 2 points less but its Smelters 3 points
  more for Ore (the route sends what it makes), 2 wins became draws, Long haul 29 lost: score 11. Adds draws without wins.

**The call made: nothing shipped.** Three tries on the chain itself (above and below) and three on the carrying here
have each moved the ledger by a point or two and the score down: the Warlord's economy is in a balance where the land,
the Alloy and the carriers all trade off at the bot limit. (The owner's Long haul game of Dec 10, 104 minutes: the
Warlord matched the player's goods to 25 minutes, then fell behind as its army, 41 to 26 at its peak, never converted
and it lost 84 buildings, ending with 12 Outposts, 1 Smelter and 1 Mine: what loses it there is the war after 25
minutes, more than the carrying before it.)

## The rival's Alloy and Chips, Dec 10 2026 (the ledger shipped; three supply changes tried, not shipped)

The owner's ask: make the Warlord's Alloy and Chips supply better (its Foundry waits on them, not on Haulers; on their
Long haul game it held twice the land and made about a third fewer goods). Diagnosed first with the bench's new Alloy and
Chips ledger (`BENCH_DIAG=1`, shipped, README Testing), four games to 40 minutes (Standard 3 and 9, Long haul 7 and 11)
and Long haul 7 against the fortress:
- **Spending is not it.** Of its Alloy, 73 to 78% goes into the chain itself (Chip Fabs 37 to 39%, the Foundry 34 to
  40%), the Ammo Plant 3 to 8%, buildings, yards (Barracks, Airfield, Rail Station) and repairs the rest; of its Chips
  81 to 91% to the Foundry. Ore all to the Smelters, Crystal 92 to 100% to the Fabs. Nothing to cut.
- **The chain at home is right**: its Smelters feed the Chip Fab and the Foundry by conveyor, Harvesters the Smelters.
  It has 3 Mines, 3 Taps, 3 Smelters and 2 to 3 Fabs by 20 minutes, like the turtler.
- **Carrying is the limit.** Its Smelters work a fifth of the time and wait for Ore 40 to 60%; its Fabs work a tenth
  and wait for Crystal 14 to 59% and Alloy 14 to 44%; its Mines and Taps stand "Storage full" 30 to 59% and without
  their Worker 8 to 29% (benched while full). Its Foundry to 30 minutes: at work 23 to 37%, waiting for Chips 24 to 42%,
  Alloy 11 to 19%. Its 9 to 16 Haulers and Freight Trucks are never idle (1 to 2% of looks): Cement 18 to 22% of their
  time (to Outposts 3 to 6%, Depots 2 to 5%, Mortar Pits, the Terminal), Fiber 12 to 18%, Crystal 12 to 13%, Ore 10 to
  11%, Alloy 8 to 11%, charging 7 to 8%, crates 6%; Outposts alone (Cement, Fiber, Ammo) 7 to 12%. The land costs
  carrying, and the carrying the Ore and Crystal waiting at the far fields.
- **The turtler** (the same code, turtling): fewer Mines and Taps, near home (gathering 63 to 98%, rarely full), half
  the goods, its Smelters off or waiting for Fiber 40 to 80% (Fiber, not Ore, is its shortage) and its Foundry waiting
  for Alloy; 47 to 67 robots to the rival's 78 to 90, yet a bigger army at 30 minutes on Long haul (39 to 46 against 30
  to 35).

**Tried** (each against main, the 12 Long haul and 6 Standard games of the set, seeds a; score = rival wins + half the draws):

| Rival (Warlord) | R / T / cap | score | goods by 20 / 40 | Foundry at work / Alloy / Chips to 30 | Alloy / Chips by 30 | lost per kill |
|---|---|---|---|---|---|---|
| main | 11 / 5 / 2 | 12 | 1582 / 2320 | 30.8 / 22.3 / 25.2% | 369 / 140 | 1.25 |
| 1, the chain at High | 9 / 6 / 3 | 10.5 | 1539 / 2231 | 31.4 / 22.2 / 19.0% | 372 / 143 | 1.40 |
| 2, Harvesters rest on Fiber | 11 / 4 / 3 | 12.5 | 1581 / 2310 | 30.9 / 23.2 / 25.2% | 370 / 141 | 1.26 |
| 3, a Depot by the far fields | 11 / 5 / 2 | 12 | 1568 / 2212 | 30.7 / 22.7 / 23.9% | 362 / 135 | 1.22 |

- *1, the chain at High* (its Mines, Taps, Smelters, Chip Fabs and Foundry set to High, as on the panel, so their
  Workers, inputs and pickups come before a site's Cement): the Foundry waits for Chips 6 points less, but the Alloy and
  Chips made don't move (the same carriers, in another order), fewer goods in all, 2 fewer wins.
- *2, Harvesters rest while Fiber is 90 or more* (all but one, back below 45): fires in 3 games of 18 (most rivals never
  pile Fiber that high); goods the same; Long haul 9 lost → draw (the only change in score), 21 and 7 won later. Adds a
  draw without a win: not shipped.
- *3, a Depot by its far Mines and Taps* (16 tiles or more from any store of its own; Haulers drop there, trucks take it
  home): its Mines still stood full (Ore made by 20 the same: the Haulers, not the distance, are short), fewer goods by
  40, Long haul 9 lost at 20 (58 on main).

**The call made: nothing of it shipped to the rival;** the ledger (tools only) did. Branches:
`rival-experiments/alloy-chain-high`, `alloy-fiber-rest`, `alloy-field-depot`. Nothing above repeats the Dec 6 tries (Trucks for far fields, more
Haulers, the counting fix, the lean economy): those raised the goods a little and not the army (the bot limit on Long
haul).

**Still open, and what I'd try next:**
- *More carried per robot, not more robots*: every carrier is busy all game and the bot limit holds the count. A Road
  Train on a trunk road from a far Depot (32 a run) or the railway it builds already (8 of 12 Long haul games), with
  its far Mines and Taps put beside a Rail Station, would carry Ore and Crystal home without Haulers.
- *Less carrying for land*: Outposts take 7 to 12% of its carriers' time (their Cement, Fiber and Ammo). Fewer Outposts
  while its Foundry waits on Alloy and Chips, or Outposts only where they take Ore or Crystal, would leave carriers for
  the chain; it changes how it takes land, so wants the 24 games and the fortress set.
- *Chips before Alloy*: its Foundry waits for Chips more than Alloy and its Taps stand full more than its Mines; a
  Crystal-for-Fiber route at a Trade Terminal earlier (it builds one only at 30 to 40 minutes) is worth a try.

## The rival's traffic: lights, asphalt, overpasses, roads to build against, Dec 9 2026 (tried, not shipped; lights from surplus Alloy shipped Dec 10)

The traffic audit found rival Haulers losing a large share of road time (unlit T-junctions from a spur to every
building, oncoming traffic, give-way stops), and the rival using none of the player's fixes. The owner's plan, tried in
order on the Warlord bench (Long haul 12 games, 75 minutes; a quick set of 8 games to 30 minutes for the traffic
measure; score = rival wins + half the draws). Code on branch `rival-experiments/traffic` (one commit a step):
1. Every 60 s a light (`placeLight`, 1 Alloy) on its 4 worst unlit junctions by `S.tdel` (4 s a minute or more),
   keeping 6 Alloy. 10 to 25 lights by 30 minutes.
2. From 15 minutes a Roadworks (two Pavers ordered at the Foundry), an Asphalt Plant once it has Crude, and the busiest
   30% of its roads marked for asphalt (`setPaveMark`, by `S.heat`). Up to ~75 asphalt tiles by 30 minutes where it has
   oil; none where it hasn't.
3. An overpass on its worst four-way crossing waiting 6 s a minute or more. Seldom fires: its roads have few four-way
   crossings.
4. Spots against a road it has (3 off a spot that needs a spur) and no Depot beside a junction (4 off).

| Rival | Hauler road time lost (quick set) | goods by 20 / 30 (quick set) | LH 12: R / T / cap | score | goods by 20 / 40 (LH 12) |
|---|---|---|---|---|---|
| main | 28.7% | 1636 / 2220 | 8 / 2 / 2 | 9 | 1708 / 2597 |
| 1 lights | 24.6% (LH 12: 22.9%) | 1598 / 2001 | 6 / 3 / 3 | 7.5 | 1728 / 2523 |
| 1+2 asphalt | 24.1% | 1598 / 2066 | – | – | – |
| 1-4 all | (LH 12: 20.5%) | – | 7 / 4 / 1 | 7.5 | 1700 / 2516 |

The traffic gets better (a fifth to a quarter less Hauler road time lost) but goods made don't move and the score
drops 1.5 both times, so nothing shipped. The bench's new traffic measure (`hl`, `roads` in its snaps) shipped. Open:
- Road time lost isn't what holds its economy back: its Foundry waits on Alloy and Chips (mines, Crystal), not on
  Haulers. A traffic fix may pay only once supply is right, or on maps with longer hauls (Immense Standard untried).
- The Alloy for lights (10 to 25 by 30 minutes) and the Roadworks' chain compete with the Foundry early on; from
  30 minutes, or only once Alloy piles up, might keep the gain without the cost.
- Layout (step 4) was never measured on its own.

**Dec 10 2026, rebuilt and shipped (`aiTraffic`, README):** the owner saw a Warlord's base jammed at unlit T-junctions
(his Versus save at minute 57: rivals losing 21% and 41% of road time, worst junctions at 23 and 141 s a minute, no
lights; his own colony 10% with 16). One fix every 30 s at most, by the road panel's sums (a light by the junction
crawl, an overpass on an advisor-level four-way crossing). Measured (quick set: 8 games to 30 minutes, Standard and Long
haul, seeds 3 to 9; LH 12: Long haul, 75 minutes; road time lost to 30 minutes on the quick set, to the end on LH 12):

| Rival | road time lost | goods by 20 / 30 (40) | R / T / cap | score |
|---|---|---|---|---|
| main, quick | 28.6% | 1635 / 2173 | 2 / 0 / 6 | 5 |
| V1 lights from 8 min whenever it has 3 Alloy (Foundry not waiting), quick | 23.5% | 1662 / 2151 | 1 / 2 / 5 | 3.5 |
| V2 = V1 + buildings fronting a road (2 off a spot that needs a spur), quick, 4 games | 24.1% | – | 0 / 2 / 2 | 1 (main 2 on those) |
| main, LH 12 | 26.2% | 1708 / 2228 (2597) | 8 / 2 / 2 | 9 |
| V3 = V1 but only on piled-up Alloy before 20 min, LH 12, 4 games | 23.4% | – | 1 / 2 / 1 | 1.5 (main 2.5 on those) |
| **V4 shipped: only out of piled-up Alloy (20, Foundry not waiting), LH 12** | **24.3%** | 1722 / 2232 (2590) | 8 / 1 / 3 | **9.5** |

- Lights whenever it can pay (V1, V3) cut the most but lost games to the turtler's pushes (16 to 36 minutes), as on
  Dec 9; V4 spends only surplus, so 5 of the 12 games play exactly as main (no Alloy to spare) and the other 7 go
  27.2% to 24.4%. On the owner's save it lit 9 and 11 junctions in ten minutes (none left above 12 s a minute).
- V2 (fronting the road) lost two of four and made the save-hash test's Long haul game end early: dropped.
- Oncoming traffic: one-way roads for the rival tried Dec 11 2026, not shipped (below). Asphalt (Dec 9 step 2) untried
  with the surplus gate.

**Dec 11 2026, one-way roads for the rival (built, benched, not shipped; branch `oneway-rival`):** step one shipped:
`roadStretch(t, p)` and `roadPairOf(st, p)` are now in js/world.js for any colony (the road panel calls them for `ME`,
unchanged; `tools/traffic-cost-test.js` checks them). The rule, `aiOneWay` on the branch, sent the player's own
`roadDir` orders (`applyOrder`), gated like `aiTraffic` (Medium and up, from 8 minutes, piled-up Alloy, its Foundry not
waiting for Alloy), at most one change a minute, where the oncoming loss (`tdelRate` part 3) of the tiles turned was 6 s
a minute or more:
- a **pair**: a straight stretch and its `roadPairOf` partner, all of each one stretch, joined at both ends within 8
  road tiles (a loop: going round is short, nothing fronting either is cut off), one way each;
- a **ring**: its road closed all the way round a Depot, Bot Foundry or Command Base (24 tiles at most), one way
  clockwise.

What came of it:
- **Rival roads have no pairs.** Its layout is spurs off a trunk, packed round its buildings; on the owner's saves and
  the bench no pair qualified once. The oncoming loss sits on one- and two-tile bits between junctions by its Command
  Base (v-1209's colony 2: 30 s a minute on one tile beside the Base).
- **The only ring is the Command Base's own** (the 8 tiles round it). Set one way it fired in 6 of the 18 games. Its
  traffic goes *to* the Base, not round it, so the ring is a detour as much as a fix. On v-1209 (minute 57, ten minutes
  on; colony 2 the jammed rival, worst junction spot 236 s a minute at the save): main 19.2 s a minute at its worst
  junction after ten minutes, Haulers losing 26.4% of road time; the rule (it set the ring at 58.3) 30.1 s and 26.9%;
  the ring forced at once 22.7 s and 24.4%. With lights held off in both (a controlled pair), the ring cut road time
  lost 29.3% to 27.0% but the Base's own spot got worse (50 to 63 s a minute) and the average Hauler trip longer (21.8
  to 28.0 s). v-1229 never had the Alloy to spare: no change (its rivals' worst junctions 69.8 to 41.4 and 18.3 to 27.2
  s a minute in both).
- **Bench** (the 18 games: turtler s3-13 both maps, sealed and fortress s3,7,11 Long haul; main re-run, the same 8/8/2;
  road time lost to 30 minutes, the bench's `hl`; one-way tiles and lights the rival held at the end):

| Game | base | one-way | rival road time lost, 30 min (base / one-way) | to the end | one-way tiles, lights (end) |
|---|---|---|---|---|---|
| turt LH 11 | T 41.8 | T 41.8 | 28.6 / 28.6 | 28.5 / 28.5 | 0, 0 / 0, 0 | d |
| turt LH 13 | T 35.7 | d 75 | 26.4 / 27.9 | 25.7 / 25.1 | 0, 0 / 0, 0 | T |
| turt LH 3 | R 11.1 | R 11.1 | 25.7 / 25.7 | 25.7 / 25.7 | 0, 0 / 0, 0 | T |
| turt LH 5 | d 75 | d 75 | 29.6 / 33.0 | 24.1 / 26.9 | 0, 30 / 8, 20 | T |
| turt LH 7 | T 48 | T 48 | 29.6 / 29.6 | 30.7 / 30.7 | 0, 0 / 0, 0 | d |
| turt LH 9 | T 49.5 | T 28 | 23.5 / 24.1 | 22.9 / 24.1 | 0, 0 / 0, 0 | R |
| turt Std 11 | R 61.7 | R 61.7 | 28.2 / 28.2 | 25.8 / 25.8 | 0, 0 / 0, 0 | T |
| turt Std 13 | T 43.3 | T 72.1 | 27.6 / 28.0 | 28.0 / 25.6 | 0, 0 / 0, 0 | R |
| turt Std 3 | R 47 | R 51.6 | 31.8 / 31.8 | 34.1 / 29.9 | 0, 0 / 8, 1 | T |
| turt Std 5 | T 37 | T 37 | 36.1 / 36.1 | 35.7 / 35.7 | 0, 0 / 0, 0 | T |
| turt Std 7 | R 22.7 | R 22.7 | 28.1 / 28.1 | 28.1 / 28.1 | 0, 0 / 0, 0 | R |
| turt Std 9 | T 37.6 | T 37.6 | 24.7 / 24.7 | 24.6 / 24.6 | 0, 0 / 0, 0 | T |
| seal LH 11 | R 42 | d 75 | 29.3 / 29.1 | 25.6 / 23.3 | 0, 16 / 8, 13 | T |
| seal LH 3 | d 75 | d 75 | 33.2 / 33.2 | 28.9 / 29.7 | 0, 19 / 8, 21 | R |
| seal LH 7 | T 28.3 | T 28.3 | 29.5 / 29.5 | 29.5 / 29.5 | 0, 0 / 0, 0 | T |
| fort LH 11 | R 29.1 | R 29.1 | 27.9 / 27.9 | 27.9 / 27.9 | 0, 2 / 8, 2 | R |
| fort LH 3 | R 19.5 | R 19.5 | 32.4 / 32.4 | 32.4 / 32.4 | 0, 0 / 0, 0 | R |
| fort LH 7 | R 53.6 | R 64.4 | 29.1 / 29.1 | 28.1 / 27.5 | 0, 0 / 8, 0 | d |
| **R / T / d, score; road time lost to 30 min** | **8/8/2, 9; 29.2%** | **7/7/4, 9; 29.6%** | | | |

  The score holds at 9 but a win (sealed Long haul 11) and a loss (turtler Long haul 13) became draws: two draws more
  with no win more, and no traffic gain, so by the score rule it was not shipped.
- **Open:** what would help is what a player does first, a second road: lay a parallel road 2 to 3 tiles off a busy
  trunk, joined at both ends, then make the pair (a real `road` plan, paid in Cement, the surplus gate). Rival bases are
  packed tight round the Base, so room for it is the question. Short of that, the junction lights (`aiTraffic`) already
  take the worst of the jam.

**Dec 11 2026, routes that weigh traffic, retried (Traffic 4; built, benched, not shipped; branch `experiments/traffic-route`):**
the Dec 9 attempt (no payoff in AI games) rebuilt on main after the rival's lights (`aiTraffic`). Road vehicles' routes
(`routeOpts` sets `opts.traffic` for all but the army, the Murmur, aircraft, ships and trains) cost an unlit junction
`TROUTE.crawl`/32 of its going more (the `JUNCTION_SLOW` crawl; lit or an overpass nothing), and every `TROUTE.every`
(45) s `trafficRoute` turns each road tile's measured hold-ups (`S.tdel` less the crawl, over the flow `S.heat`) into a
congestion cost `S.tcg` (f / (1 − f) of its going, f held to 0.75, under 0.06 or thin traffic left out, half the old cost
kept and rounded down so a cleared road fades to 0). A sparse save layer, its sum in `hashState` and `checkSave`.
`tools/traffic-route-test.js` (on the branch) shows a Hauler taking a free parallel road once the trunk's jam is measured,
back on the trunk two refreshes after it clears, round eleven unlit crossings but not lit ones, the army not weighing it.
Cost: path time 0.40 → 0.42 ms a tick (a 30-minute Warlord Long haul game, 27k → 32k searches as the game diverges;
less per search), a 45 s table pass. Bench, the 18 games against main (the same runs as the one-way table above):

| | R / T / d | score | rival road time lost to 30 min (18 games) | quick set (8 games, 30 min) |
|---|---|---|---|---|
| main | 8 / 8 / 2 | 9 | 29.2% | 29.3% |
| routes weigh traffic | 7 / 7 / 4 | 9 | 29.0% | 28.7% |

Single games swing both ways (sealed LH 3 draw → won at 13.7, fortress LH 3 and 7 won → lost and drawn; turtler LH 11
and 9 lost → drawn, Std 3 won → drawn), the traffic hardly moves: two draws more with no win more, so by the score
rule not shipped. Why it doesn't pay: rival roads are spurs off a trunk round the Base with no second way to take (the
one-way finding above), so a detour is seldom there, and a longer way round isn't counted as time lost by the measure
either way. Open: it is a player-side tool more than a rival one (a player who lays a bypass gets it used); worth a look
again with a player-facing measure, or once the rival lays parallel roads.

## A forward base planted by rail, Dec 9 2026 (built; open questions)

Shipped: Haulers based at Depots and Rail Stations (Keep N Haulers here, 0 to 4), Haulers riding the Troop Car (two seats,
and out to a base their roads don't reach), the Track Layer car (lays track planned on from the end of its line, from its
own hopper) and Deploy station (it puts up a Rail Station at the end of the line itself). Open:
- **The rival doesn't use any of it** (unchanged on purpose). A Warlord on Long haul could push a line out with a Track
  Layer and base a crew at the far station; worth a bench run before building.
- **Bridges:** the Track Layer leaves a bridge tile to storage (paid at once, as track always was) and waits. Should it
  carry the bridge's cost too? (A rail bridge has no Worker step to keep.)
- **Laying pace:** about 3 s a tile in all (1.5 s laying, the rest stopping and starting). A faster "rolling" lay that
  doesn't stop the train between tiles would read better on long runs.
- **Art:** the Track Layer car is drawn in code (ART_GUIDE Batch 51).

## The rival's think kept light; the Lance answer and the Terraform tab tried, Dec 9 2026 (the first shipped, the rest not)

Measured against main (c5bbdb0) on `BENCH_OPP=fortress` and `BENCH_OPP=sealed` (12 Long haul each) and the 24 games,
scored as rival wins and half the draws.

| Rival (Warlord) | fortress: R / T / cap | score | sealed: R / T / cap | score | 24 games: R / T / cap | score | lost per kill (24) | think past min 50 (median / p90) |
|---|---|---|---|---|---|---|---|---|
| main | 6 / 3 / 3 | 7.5 | 9 / 1 / 2 | 10 | 10 / 12 / 2 | 11 | 1.28 | 9.0 / 24.6 ms |
| the light think (shipped) | 8 / 2 / 2 | 9 | 7 / 3 / 2 | 8 | 15 / 7 / 2 | 16 | 1.22 | 6.1 / 16.3 ms |

- *The light think* (README, *The rival's think, kept light*): no new rule, only fewer searches; it changes which march
  targets get priced when, so games go otherwise. Sealed lost 2 (seeds 5 and 21 to the turtler, 17 a draw, 3 a win),
  inside the noise of 12 games; the 24 games gained 5 and its army at 30 minutes is up 4.8. Shipped: 33 against 28.5
  over the 48 games.
- *1, the Lance strike* (`rival-experiments/rival-next-wip`, 618fcc5; `AI_LANCE_STRIKE`): a foe's Lance, site or built,
  first target of attacks, marches, Missiles and the bomber. On the fortress set (whose Lance fires once in 12 games
  on today's main) it only moved when three wins came; with `FORTRESS_KIT=1` (a stress test that gives the fortress
  Lance its goods) one win became a draw. A Lance deep in a walled base is priced as dear as the base, so the strike
  seldom goes. Dropped.
- *2, a Dome once shot at* (103ec86; `aiDomeCall`): a Dome by the Generator guarding most of its buildings once a Lance
  cut passes within 3 tiles or a nuke flies. In 12 kit games it never finished one: the fortress wins 10 to 15 minutes
  after the first shot and the Dome's goods never came. Dropped.
- *3, the Terraform tab for rivals* (`rival-experiments/rival-next-wip`, b1e64cf and 8636f7d; the Sap Head on
  `rival-experiments/sap-v1`): Seed Masts and Seam Drills by a rival (it never placed a Thermal Plant; the Sap Head
  siege was never built in a game). Mixed: fortress 8 against 7.5 (by draws), sealed 9.5 against 10, robots lost per
  kill up. Its full 48-game check was not run (about 8 hours a set); dropped, open if the tab gets a cheaper use.

## The Warlord on Long haul: rail, a foe's Lance, siege, lean land (Dec 7-8 2026: the rail fix shipped; the rest tried or not built)

The owner's game (Long haul 63×200, seed 344771, Warlord): walled in with Graders, built up, then a Lance of Corvane whose
first shot took 29 of the rival's buildings (87 → 31 in 14 minutes). From the save's history: the rival held twice the
land but made a third less (goods made 1424 / 2445 / 3177 at 20 / 40 / 56 minutes to the player's 1568 / 3606 / 4824),
lost 154 robots to 13, built no railway, and had a Reactor but never a Lance or a Dome.

**Why no railway:** `aiRail`'s check for room under the bot limit for two trains. Its army kept it at 88 to 90 robots from
minute 15, so the check never passed. **Shipped** (`aiRailRoom`, Warlord on Long haul only): the check is passed, and
while the line's first two trains are still to come the Bot Foundry turns off at the limit less those trains; and a line
whose far station is refused calls the home station's site off (a lone station had stopped every later try: Long haul 5).

**The bench** (shipped, tools only): `BENCH_OPP=fortress` (the Warden turtler, and from 20 minutes a Lance site at High
priority with Generators, fired by `aiLanceAim`); goods made, Rail Stations and trains, megastructures standing in each
game's snaps (now also 40 and 60 minutes), Lance shots and what they took; `show` sums them.

| Rival (Warlord, vs 8e98bd4 main) | 24 games: R / T / cap | score | lost per kill | goods by 20 / 40 | LH railway (games, stations / trains at 40) | sealed (12 LH): R / T / cap | score | sealed railway | fortress (12 LH): R / T / cap | score | Lance shots on it (buildings) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| main | 10 / 12 / 2 | 11 | 1.34 | 1523 / 2153 | 10 of 12, 1.6 / 2.2 | 10 / 1 / 1 | 10.5 | 8 of 12, 1.4 / 0.8 | 6 / 3 / 3 | 7.5 | 5 (110) |
| rail room (shipped) | 10 / 12 / 2 | 11 | 1.28 | 1528 / 2145 | 10 of 12, 1.7 / 2.2 | 9 / 1 / 2 | 10 | 10 of 12, 1.8 / 1.3 | | | |
| + Lance answer v1 | | | | | | | | | 6 / 4 / 2 | 7 | 1 (19) |
| + Lance answer v2 | | | | | | | | | 5 / 3 / 4 | 7 | 4 (75) |

(The 24 games: the change reaches only Long haul; 4 Standard games run came out identical to the second, so main's
Standard games stand for it. The sealed and fortress runs of the rail room are with v2's Lance code, which neither
opponent but the fortress sets off. Sealed: one game changed, Long haul 3, a win to the cap.)

**Tried, not shipped** (`rival-experiments/lance-answer-v1`, `lance-answer-v2`; `AI_LANCE_STRIKE`):
- *v1:* from the moment a foe's Lance site goes down, the Lance (site or built) first target of attacks (+30), marches
  (−12, sites too), Missiles (+10) and the bomber (15); a Shield Dome at once as a High-priority site, no half its cost
  needed, kept (not given back when starved); with the Dome up, nukes it has no Silo for give way to a Lance of its own,
  with Generators. The fortress Lance fired once in 12 games (19 buildings) where main's fired 5 times (110), but the
  Dome and its own Lance starved the Foundry (Long haul 3 lost at 29 minutes; 17, a draw on main, lost at 70).
- *v2:* the Dome only once the foe's Lance stands or is half built, one try every 20 s and not under attack, by the
  Command Base when no Generator has room; its own Lance with half its cost, as any rival's. 4 shots (75 buildings), score
  7 of 12: Long haul 11 and 25 wins became draws, 17 a draw became a win. Neither helped the score; both cut the Lance's
  harm. Worth another look: the strike priorities alone, or the Dome only once the Lance has fired.
- *Played on from the owner's save* (minute 70.7, its Lance fired every reload by `aiLanceAim`, 20 minutes): main lost 19
  buildings to 4 shots, v2 21: it put a Dome site up but, with 37 buildings and no Chips left, never finished it. The
  save is past saving; the answer has to come before the first shot.
- *Siege instead of waves, and Graders to open walls* were not built: the rival orders no Grader (the owner's call of Dec
  6), a Ramp goes up only on its own or no-one's land, and the marches that bleed (fortress: 46 marches, 649 sent, 344
  lost in their first 3 minutes) already price the way in (`aiRoutePrice`). *Leaner land* was not tried again: the lean
  economy (below) added draws, and on these sets the rival's land and goods led the turtler's anyway (goods 1.35 times
  at 20 minutes).

## The sharper Warlord: counters to the owner's sealed line, Dec 7 2026 (counters 1 and 2 shipped; the rest tried, not shipped)

The owner's ask: a tough, efficient Warlord, fair, smarter, no bonuses (`MAX_BOTS` stays 90; Howitzers off for everyone;
Mortar Pits hit buildings only when aimed). Their own way of beating it (Long haul and Standard, seed 302492; their saves at
19 and 57 minutes): one gun belt across the narrow map (Mortar Pits do the killing, under a Keep, Miniguns, Railgunners, a
Repair Station and a Barracks), the army waiting behind it, then the whole fortress moved up to the middle with Missile
Silos and a Nuclear Silo, the rival's forward forts rolled one at a time, the home nearly empty; the rival lost 168 robots
to 9, and played on from minute 57 it lost 42 in 12 minutes to their 0.

**The bench now has an owner-like opponent** (`BENCH_OPP=sealed`, README Testing; run on the 12 Long haul games,
`warlord-bench-set.js run OUT REF 2 lh`: a line seals a narrow map, not Standard's wide one, where the scripted line lost
by minute 15 to 21 before it mattered). As the owner settled it on Dec 7: the line sealed first, then crept forward 0.04
of the way at a time (its Mortar Pits, Keep and Repair Station taken down and put up again together), and a real attack
only with 1.5 times the rival's army near the front (and its whole army), or once the rival's last army was wiped. Draws
are scored as the owner settled: a rival loss turned draw is better, a rival win turned draw worse, totals as wins and
half the draws (`show` prints it), and a counter that adds draws without adding wins doesn't ship.

**Baseline (origin/main 46786de, with the rail logistics fix):** the 24 games came out 11 / 6 / 7 (the rival's wins / the
turtler's / to the cap), against 15 / 6 / 3 on the main before the rail fix. All 7 to the cap are Long haul (3, 5, 7, 9,
17, 25, 33): the half run's 3 was not noise (4 more draws is past the bench's noise of 3), so the rail fix's main does
draw more Long haul games. Owner-like (12 Long haul games): 6 / 2 / 4.

| Rival (Warlord) | 24 games: R / T / cap | score | lost per kill | Foundry busy to 30 / 45 | sealed (12 LH): R / T / cap | score | lost per kill | shipped |
|---|---|---|---|---|---|---|---|---|
| main | 11 / 6 / 7 | 14.5 | 1.31 | 31.6 / 29.5 | 6 / 2 / 4 | 8 | 1.49 | |
| 1+2 (A) | **18 / 5 / 1** | **18.5** | **1.16** | 31.4 / 29.3 | **9 / 0 / 3** | **10.5** | **1.07** | **yes** |
| 1-4 (AB) | 13 / 9 / 2 | 14 | 1.14 | 31.0 / 29.0 | 8 / 3 / 1 | 8.5 | 1.04 | no |
| 1-4, Foundry rest only with a lead (AB2) | 13 / 9 / 2 | 14 | 1.18 | 30.9 / 29.1 | | | | no |
| 1+2 and 5, 7, 8, band home (AC) | 15 / 5 / 4 | 17 | 1.19 | 30.9 / 28.6 | 5 / 1 / 2 (8 games) | 6 of 8 (A 7) | 1.18 | no |
| 1+2 and the lean economy (AL, stopped at 18 + 6 games) | 9 / 5 / 4 (A: 12.5 of these 18) | 11 of 18 | 1.33 | 33.3 / | 6 / 0 / 0 (6 games) | 6 of 6 (A 5.5) | 0.41 | no |

**Shipped, counters 1 and 2** (`aiSharp`, `aiRoutePrice`, `aiTermExposed`; README, "The sharper Warlord"): the way to a
target is priced (every gun whose reach the route crosses and the foe's army out along it), and too dear it masses, or
marches on the first gun on the way when that alone can be taken; a gun covering nothing worth an army (only its forts,
walls or guns, or a Trade Post's ground) is no threat, the army a gun asks for is capped at what the bot limit leaves,
and no Trade Terminal stands past the middle or beyond the foe's guns. Against main on the 24 games: 9 games better, 3
worse (Long haul 3 draw to a loss, Standard 13 and 21 wins to losses), draws 7 to 1; on the owner-like set 3 better, none
worse. The 20-game sample's 10 Warlord games (Commander can't change: it is Warlord's alone): draws 2 to 2 (Standard 25 to a
win, Long haul 21 from colony 1's win to the cap; Long haul 25 at the cap on both); the 27-game set's 6 Warlord games:
no draws on either. **The owner's save** played on 12 minutes from minute 57 (their side idle): main loses 42 robots to
their 0, the shipped rival 1 to 0 (41 army robots made, its army 10 to 48, nothing sent into the line; it doesn't yet break it either).

**Tried, not shipped** (on origin as `rival-experiments/counter-*`):
- *3, Missiles as the tower-breaker* (`P.breakAt`: a gun or held target dearer than its army and 4 marked; a Silo in a
  Missile's reach of it on its own land, the Missile Factory fed with the Foundry resting half of every two minutes, the
  Missiles into the Turrets, Miniguns and Mortar Pits there first) and *4, specialists while behind* (one in three when the
  foe fields a blob or holds a gun over it): in the owner's save it put a Silo up and fired, but on the bench the rested
  Foundry and the dearer specialists left a thinner army (its Foundry 'off' 7% to 24% of the looks to 30 minutes in Long haul
  17, its army 29 to 4 by 35 and the turtler's push won); 4 more games lost than with 1 and 2 alone. With the rest only
  while 2 ahead of the rival's army (AB2) the same 14. Counters 3 and 4 were not tried apart.
- *5, a forward Nuclear Silo* (placed where its reach takes in the most of the foe, army robots counted, and counted in
  `aiFireNuke`), *7, bombers clear of Flak on the way* (`aiAirFlak` there and back), *8, forward defence* (a Bunker and two
  Mortar Pits by its fort within 25 tiles of a foe's Keep or Barracks) and *a band coming home together* (a march or storm
  called back walks to its fort nearest the flag on the home side and holds it 90 s): 3 more draws than 1 and 2 alone and
  fewer wins; dropped. (6, the aimed Mortar siege, rode on counter 3's mark and went with it; 9, stopping dead spending,
  was not built.)

- *The lean economy from lean-v3 on top of 1 and 2* (`aiLean`: Workers for the buildings that have work, Haulers out on
  a job and 2, idle spares recycled, 40 of the 90 kept for the army): 4.9 ± 1.2 fewer civilians at 20 minutes and its
  Foundry 1.9 points busier, and it crushed the owner-like opponent (6 of 6, 0.41 lost a kill), but on the big bench 4
  draws in 18 games (1 for 1 and 2 alone in all 24) and fewer wins (Long haul 7, 9, 11, 17, 21 worse): the bigger army
  that no longer marches into guns sits at the cap. Stopped there; as lean-v3 found, it wants a rival that can break a
  turtle first.

**Still open:** breaking a sealed line once the rival stops feeding it (it now masses, and on Long haul 5, 17 and 25 the
owner-like games still reach the cap); counters 3 and 4 apart, with the Foundry rest tied to a Silo that is actually in
range and loaded; then the lean economy again.

## A lean, careful rival, Dec 6 2026 (tried on the big bench; not shipped, the bench's new measures shipped)

The owner's "do your recs" on the rival they beat on Warlord by defending then pushing: lean civilians, Trucks where they
pay, a share of the bot limit kept for the army, and no more warbots fed into their guns; fair, no bonuses, `MAX_BOTS`
left at 90.

**The evidence, their game** (Long haul, Warlord, desert, seed 302492, minute 19): the rival had 31 Workers, 17 Haulers,
6 trucks and 4 more civilians to their 21 and 8, 18 in its army to their 26, had made 35 warbots and had lost 40 robots
to their 3. Run on headlessly from that save (`probe.js`, their side played by the computer, so a probe only), main to
minute 36: Workers 31 → 31, Haulers 17 → 17, 38 warbots made, 40 lost, 17 of theirs killed, its army 16. Of its 24
staffed buildings 5 to 8 stood waiting for goods (Chip Fabs and the Ammo Plant for Alloy, Cement Works for Stone, a Mine
and a Quarry full). Every robot is a round of parts (an Alloy and a Chip, a Chip an Alloy and a Crystal): the extra 20
civilians cost what 20 warbots cost.

**The bench's new measures** (shipped, `tools/warlord-bench.js` and `-set.js`, README Testing): each side's civilians by
kind at 20, 30 and 45 minutes; the army's ledger (made, lost, the other side's killed); and what each lost one was doing
(on a march or storm, an Army Group such as a raid, an attack, at home, or out in the field by its task). Main on the 24
games: 53 civilians at 20 minutes (29.5 Workers, 13.7 Haulers) to the turtler's 42; 2197 army robots made, 1778 lost,
1398 of the turtler's killed (1.27 lost a kill); of the losses 503 on marches and storms, 205 in raids, 105 at home and 965
out in the field, most of them on their way to be mended or back to a garrison (the march's wounded and leftovers).
Origin/main moved during the job (Break Ramp); its first six bench games came out the same to the second as before
(the rival orders no Grader), so the 24-game main run stands as the baseline.

**Tried** (each against main, the same 24 games; the rival's wins / the turtler's / to the cap; the rules behind
`aiLean` and `aiCareful`, kept off for the turtler):

| | main | v1 | v3 | Lm (12 games) | v4 (11) | v5 (9) |
|---|---|---|---|---|---|---|
| Result | 15 / 6 / 3 | 12 / 6 / 6 | 13 / 5 / 6 | 6 / 6 / 0 (main 7 / 3 / 2) | 7 / 4 / 0 (main 7 / 2 / 2) | 4 / 1 / 4 (main 5 / 2 / 2) |
| Rival's civilians at 20 min | 52.8 | 45.9 | 46.2 | 47.2 | 46.5 | 47.4 |
| Rival's army at 20 min | 26.9 | 33.9 | 33.8 | 29.7 | 28.5 | 31.4 |
| Army lost per turtler army killed | 1.27 | 1.21 | 1.15 | 1.49 (main 1.23) | 1.47 (main 1.17) | 1.22 (main 1.21) |

- *Lean civilians and the reserve* (`aiLean`, Commander and Warlord): Workers for the buildings that have work (one that
  can't work now, `stallWhy`, counting half) and 2 spare, not every staffed building and 3; Haulers for those out on a job
  and 2 more (4 at least, the usual count at most); spares idle 2 minutes recycled whatever the room under the limit;
  40 of the 90 kept for the army (the usual rule kept what its army target asked, 36 at most). It works as meant: 6 to 9
  fewer civilians at 20, 30 and 45 minutes (paired −6.4 ± 1.1 at 20), 7 more in the army at 20 and 10 more at 30 and 45,
  the rival's lead at 20 +10.8 ± 1.9; the Foundry no busier (−1 point), the Alloy and Chips made the same. In the owner's
  save: Workers 31 → 24, Haulers 17 → 12 by minute 36, 40 warbots made, 30 lost, its army 28 (16 on main).
- *The careful army* (`aiCareful`): a march sized by the enemy's armed army out to 30 tiles too (three quarters each),
  not 16; a march or storm bleeding (3 and a quarter of it dead, twice what the enemy lost and one more) comes home and
  no other goes for 90 s; v1 also held a storm of a crushed base to 85% of what it takes.
- *v1, all of it* (on the old main): **3 more draws and 3 fewer wins.** The bigger army stopped the turtler's pushes (it
  pushes only when well ahead), so the turtler stopped losing its army in them, and a gunned turtle base can't be taken
  by numbers alone: Standard 9 sat 42 to 13 for 30 minutes, Long haul 17 47 to 52 with no march at all (the wider count
  made every target too dear, and its army was at the limit).
- *v2* (no bleeding recall with a crushing lead) played as v1 in its first five games; stopped for *v3*: storms of the
  base sized as before. 13 / 5 / 6: the turtler's wins one fewer, the draws still 3 more (Long haul 7, 17, 21, won on
  main at 45 to 68 minutes), losses a kill 1.27 → 1.15.
- *Lm, the economy alone* and *v4, without the wider count*: worse on Long haul at once (Long haul 5, 7, 9 and 13 lost
  to the turtler at 21 to 43 minutes): the bigger army marched as on main into the answering army and lost, 1.47 to 1.49
  lost a kill; stopped at half.
- *v5, the wider count only under 40 warbots*: 4 draws in 9 games (main 2); stopped.
- *Trucks for far fields* (the recs' second point) were not tried again: F1 and F3 ("The rival's economy on the big bench", below) put them in, they did the
  work and the army was no bigger; the rival places factories for feed links already (`AI_FEED`, `feedPreview`).

**The call made: nothing of it shipped to the rival.** None was clearly better: the lean economy gives the bigger army it
was for, but on this bench a bigger army either feeds the turtler (marching as on main) or holds it off and ends at the
cap. The rival plays as on main; the 20-game, 27-game, doctrine and rail sets were not run again (nothing shipped to the
rival: main's numbers stand). The variants are on origin as `rival-experiments/lean-v1` (on the old main), `lean-v2`,
`lean-v3`, `lean-v4`, `lean-v5` and `lean-Lm`.

**Still open, and what I'd try next:**
- *Breaking a turtle is the real wall.* With the turtler's army gone or held, the rival's 30 to 40 warbots still can't
  take a base behind Mortar Pits, Minigun Nests and Bunkers; on main it wins those games when the turtler throws its
  army away in a push. Lean plus careful is worth having once it can break guns (Torches and Bulwarks leading at the
  outer guns, the guns first, a Silo's Missiles), and the bench would then show it.
- *Lean alone with marches sized to answers that can reach in time* (the march's walk, not a radius), so it neither
  feeds nor freezes.
- *Field losses*: 965 of 1778 die out in the field, most on their way to be mended or back to a garrison after a march;
  a band that comes home together (a rally at home, not one by one) may save many.
- *Calls for the owner*: whether a draw counts as better than a loss here (the careful army turns two turtler wins and a
  rival win into draws); and whether the bench's turtler should push less readily (a person who sees a 40-strong army
  rarely pushes into it, and then the stalemate above is the owner's game too).

## Game recordings to make the rival smarter (owner's idea, Dec 6 2026: step 1, local recording and Replays, built Dec 10 2026; the upload proposal follows)

Record human games, anonymously and opt-in, to compile data and tune the computer rivals.
- **Recording:** the sim is deterministic lockstep, so a game is its seed, settings, game version and the order log
  with timestamps (about 20-100 KB an hour, far smaller than a save), plus a summary (winner, length, difficulty).
  Replaying the orders on the same version rebuilds the game exactly. Step 1 is recording plus a **Watch replay**
  button: useful at once, and the owner can send a replay instead of a save.
- **Upload (step 2):** a one-time opt-in prompt ("Share anonymous game data to help improve the computer players?") and
  a setting to turn it off; no name, account or email, only a random install id made on the player's machine; the
  server keeps no IP addresses; sent through the existing Cloudflare relay (as the feedback button) into cheap storage.
  A short privacy note next to the setting.
- **Versions:** each recording carries its game version, and the analysis replays it on that version's code.
- **Use:** the rival is hand-written rules, so "training" means tuning them: replay the rival's losses and pull out
  where its warbots die, what it loses first, human openings and push timings (the owner's-save analyses, automated);
  turn common winning human plays into scripted bench opponents (e.g. the owner's sealed mid-map line); tune attack
  size, retreat and worker counts against recorded openings; later perhaps learn build orders from the best games.
- **Open:** worth it only with dozens of games; until then the owner's own games are the data.

## Proposal: anonymous opt-in uploads of game recordings, to tune the rival (Dec 10 2026: for the owner to decide; nothing built)

**The owner's decision (Dec 11 2026): not for now; nothing is built.** If it's picked up again, the owner's answers stand:
a settings switch only (off by default, no one-time card), no upload key, no install id, Cloudflare R2 for storage, and
retention long enough for periodic scans that gather playing data to tune the rival (about 180 days). Until then,
the owner's own exported replays (More → Replays → File) can feed the same analysis by hand.

Step 1 of "Game recordings to make the rival smarter" is in the game: every single-player game is recorded on the
device (`js/replay.js`, More → Replays: watch, seek, export a `.tfreplay` file). Measured: a 60-minute game on a Large
map is about **0.7 MB** with a checkpoint every two game minutes; without the checkpoints (which can be rebuilt by
replaying) it is the start save (4 KB gzipped for a new Large map, ~25 KB for one loaded mid-game) plus about 10 KB an
hour of orders and fingerprints: **under 60 KB an hour**. This is step 2, for the owner to decide on.

**What's sent.** The recording only, and only of a finished single-player game of 5+ minutes (Versus, Colony, Horde,
Daily Planet; not Missions or Contingency, which aren't recorded): the start save, the orders, the fingerprints, the
marks and the meta (planet, mode, rival level and doctrines, result, length, `recVersion`, a build id). Checkpoints are
dropped before upload (the analysis rebuilds them by replaying), so an upload is under ~60 KB.
- Nothing personal: no name, email, account id or device details. The one thing a person types that a save holds, as far as I
  found, is Army Group names (camera spots are numbers): the upload blanks them (`agroups[].name`), and the
  server re-checks that a body is a recording (`recDecode`'s checks) and refuses anything else.
- **No IP stored.** The relay counts requests by a one-way hash of the address with a daily salt (as cloud saves and
  feedback do today, `cf-connecting-ip` hashed, never kept) and stores nothing about the sender beside the recording.
- An optional random **upload key** made on the device (like a cloud save's key: only its hash is stored) lets the
  player delete their uploads later ("Delete what I've shared" in the setting). Not a tracker: it's never sent with
  anything else, and the owner can decide to drop it (then no deletion is possible, which the setting would say).
- Decision for the owner: a random **install id** (to tell 50 games from one player apart from 50 players) is useful
  for weighting, but is a stable pseudonym. My suggestion: no install id; the upload key's hash, kept per recording
  only for deletion, is not exposed to the analysis.

**Opt-in UX.** Off by default. One switch, **Share my games to help improve the rival** (on the Replays screen beside
Record my games, and in Settings), with one line under it: "Finished games are sent without your name or address, to
tune the computer players. Off by default; turn it off any time." Options for the owner: (a) the switch only; (b) also
a one-time, dismissable card after the third finished game ("Help tune the rival? …" Yes / No thanks), never shown
again either way. I'd do (b) once: (a) alone will get almost no data. The privacy page gets a "Shared games" section
(what, where, how long, how to delete). Recording itself stays local-first: turning sharing off never deletes local
replays; a shared one is marked "shared" in the list.

**Where it goes.** The existing Cloudflare Worker (`relay/`, already serving rooms, feedback, cloud saves, accounts):
a new route `POST /rec` (gzipped body, at most 1 MB; same origin rules and per-address hash limits as `/save`: say 20
uploads a day) and an owner-only `GET /rec?since=…` (a secret bearer token in a Worker secret) to pull them down.
Storage options:
- **R2 bucket** (recommended): object storage, one object per recording (`rec/<yyyy-mm>/<random id>.tfrec`, the meta
  as custom metadata to list without downloading). Free tier (as I understand Cloudflare's published pricing; check
  before building): 10 GB-month stored, 1M writes and 10M reads a month, no egress fees; beyond that about $0.015 per
  GB-month. At 60 KB a game, 10 GB is over 150,000 games: free for the foreseeable future.
- **The Saves Durable Object pattern** (SQLite rows, as cloud saves): no new product, but rows are better small, the
  whole store lives in one object, and listing/exporting big blobs is clumsier. Fine for a first 1,000 games.
- **Workers KV**: no (eventually consistent, low free write quota, nothing it does better than R2 here).

**Retention.** A recording only replays exactly on the code it was made with, so keep each for **180 days**, or until
its build is more than two releases old *and* its metrics have been extracted (the metrics, a few KB of JSON, are
kept). A daily alarm sweeps out the expired ones; a delete by upload key is immediate.

**Prerequisite: a build id.** Exact replay needs the exact code. `recVersion` is only a fingerprint of the defs; the
deploy should stamp the git commit into the page (`BUILD = '<sha>'`, written by the Pages workflow and
`tools/build-single.js`), recorded in each recording's meta. The analysis checks that commit out (a git worktree per
build) to replay. Cheap to add; worth doing even without uploads (a local replay could then say which version it needs).

**How the recordings tune the rival.** The rival is hand-written rules, so this is measurement, not machine learning:
1. **Exact replay, headless, on the recorded build** (`tools/rec-analyse.js`, the replay-test harness): for each game
   pull out what the bench already measures (the warlord bench's JSON line): the rival's attacks (size, target, what
   they hit, lost, killed, whether they broke in), what it lost first and when, its economy curve against the
   player's, its shortages (S.log `dry`), the player's opening (first 10 minutes of orders: build order, first
   turret, first warbot) and push timings. Aggregated over all games: where the rival loses, by doctrine, level and
   map type. This is the owner's-save analyses we do by hand now, automated.
2. **The rival from the same positions, new code against old.** A recording's checkpoints are saves, and saves from
   older versions load on newer ones. Take the positions where the rival went on to lose (e.g. the checkpoint 4
   minutes before its first big loss), load each on the *new* code and on the *old* code, hand the human's colony to
   a stand-in, play N minutes, and compare the rival's results from identical positions: buildings lost, army trade,
   Command Base held, time to fall. The stand-in, in order of fidelity: the human's own orders replayed open-loop
   (exact for a while, but they answered the old rival, so they drift: valid for a few minutes, and orders that no
   longer apply simply fail, as applyOrder already handles); the bench's scripted turtler; the computer at
   Commander/Warlord with the player's doctrine. A new rival version ships when it does better across the corpus,
   not just on our two benches.
3. **New bench opponents from real play.** Common winning human patterns (the owner's sealed mid-map line, early
   turret creep, rail rushes) become scripted opponents in `tools/warlord-bench.js`, so the rival is tuned against
   what people actually do.
Limits: an exact replay of a whole game under a new rival is impossible by construction (the human would have played
differently), so (2) measures positions, not whole games. And it's worth building only once there are dozens of
uploads a week; until then, the owner's own exported `.tfreplay` files feed the same tools (step 1 already allows it).

**If approved, the build:** relay route + R2 binding + tests (`relay/test`), the switch and the one-time card, the
upload at game end (retried at the next launch if offline), Delete what I've shared, the privacy page section, the
build id, then `tools/rec-pull.js` and `tools/rec-analyse.js`. About two evenings.

**Owner to decide:** sharing at all; switch only or the one-time card; upload key yes/no; install id no (my
suggestion); R2 or the Durable Object; 180 days retention.

## Rail beside the road: fixes from the owner's Long haul save, Dec 6 2026 (built; calls made, open questions)

**What was built** (measured on the owner's save, minute 70, 8 minutes on with the owner idle): a truck's or Tanker's
backhaul now skips a far station a train serves, as trunk runs did (`lineTakesHome`; Crude and Fuel only on a Tank Car
line; Mooring Masts and Maglev Terminals too); automatic stock never comes back up the line from a farther station, and
a station that finishes plans its line at once; on a Tank Car line a station hoses in the Crude or Fuel of a maker up
to 2 tiles off (`STATION_PIPE`); a Rail Station's line traffic counts its trains on their own (busy, at red) with trucks
and Tankers apart. Rail 19.4 → 28.1 goods a minute, 9.7 → 14.1 a train trip, road loads home along the track 19 → 0,
long road vehicle-tiles 3030 → 1370, Tankers on the road 97% → 36% of their time, Ammo and Warhead trips up and down the
line 6 → 0. `tools/rail-backhaul-test.js`.

**Calls made:**
- *The hose reaches 2 tiles* and only on a Tank Car line, only for output (a maker's Crude or Fuel into the station),
  not inputs to a Refinery or Generator 2 tiles off: those still need to touch it. Not drawn (render.js untouched): the
  maker's panel says *joined by hose*.
- *"Busy" at a station is the line's trains*, the share of their time out on runs, red signals apart; it is the same
  figure on every station of one line. On the owner's line it now reads 28% busy and 38% at red: the four trains wait
  for each other on the single track, and the panel says a passing loop or double track would carry more.
- *Catchment (farApart):* not changed. With backhauls fixed no truck drove a far station's goods home along the track,
  so the mismatch between the 12-tile `farApart` and `STATION_REACH` no longer costs anything measurable.

**Open questions for the owner:** should the hose be drawn (a short pipe between pump and station)? Should a station's
busy figure be its own share of the trains' time rather than the line's?

## Break Ramp: Graders dig Ramps out, Dec 6 2026 (built, as the owner approved)

**What was built.** A sixth Grader tool, **Break Ramp** (Build → Terraform, **Y**; `rampBreakJob`, `rampBreak` in
`js/sim.js`): mark a Ramp (the map's or one built in Paths), yours anywhere or a foe's (in its land too); a Grader drives
there and digs it out in a level's work (`TERRA.time`, 24 s) for `TERRA.dug` (2) Stone, nothing paid. The cliff edge is
back (`S.ramp[t] = 0`, the tile in `S.tfTiles`, so the hash and the save cover it), and zones, territory, the road and
rail networks, route caches (`roadVer`, `railVer`, `planVer`, `terrainChanged`) and robots' routes follow; a robot on it
steps off. The mission *Cut and Fill* gains a goal (Break a Ramp), How to play, README and the guide describe it, and
`tools/break-ramp-test.js` checks it (own and foe's Ramps, the refusals, the rival's mend and sortie, save mid-job,
determinism); the Workforce lockstep test now sends Break Ramp orders too (own and the rival's Ramp).

**Calls made (the owner may want them otherwise):**
- *The plan stands off the building layer* (`S.bAt` stays 0; `rampBreakAt` finds it, a tap selects it): a site on the
  tile would have closed the Ramp the moment it was planned, a remote removal. So the Ramp stays open to both sides
  until it is dug out, and the plan is not lost to the foe's land it stands in (`computeTerritory` skips it).
- *Outside your land, yes*: a foe's Ramp in its own land can be marked (that's the point), not an ally's. On a foe's
  Ramp the site is set to **Work under fire**, or the Grader (which keeps clear of enemies like any Worker) would never
  go; it is slow and has 12 hp, so it needs an escort. The plan shows to both sides like other plans (faint red for a
  rival's) and its stakes can be shot down.
- *What stands on it*: no building can stand on a Ramp anyway. The **road on it comes up with it** (a built Ramp is a
  road tile: the road is the slope's paving); **a foe's track is torn up with it** (no refund; the rival re-lays as after
  a rail raid); **your own track must be taken up first** (refused with a message), as Terraform refuses your own track.
- *The key*: **Y** (the Terraform tab's free letters were B, J, Y and WASD; B toggles Build and J jumps to alerts,
  which matter mid-fight; Y, the Economy panel, matters least while terraforming).
- *The rival* (`js/ai.js`, one hook in `aiThink`, the rest new functions at the end): **mends** a Ramp it needs that was
  dug out (`P.rampLost`: its own, one in its land or within 16 tiles of its buildings, one it broke itself after 90 s),
  on the tile or up or down the step, once no enemy gun covers it and no armed enemy is within 8 tiles; given up after
  10 minutes. **Commander and Warlord break** (`AI_UNRAMP`, from 8 minutes): with 6+ enemy warbots within 30 tiles of its
  base, the Ramp 3+ of them are routed over (`u.path`), within 22 tiles of its base, not in a foe's land and no enemy
  within 7 tiles of it, with its own Grader (ordered at the Foundry when it has none and the parts) and an escort of up
  to 4 (2 spare at least), one at a time, called off if not begun in 150 s. No bonuses.

**Measured** (75-minute cap; main at 8ef52b9; the games where no Ramp was broken, mended or a Grader ordered play
exactly as on main, since nothing else in them changes):
- *20-game big-map sample* (`tools/troop-carrier-audit.js`, Standard Immense and Long haul Huge, Rugged, seeds
  3/7/11/21/25, Commander and Warlord): **draws 3 → 3** (Long haul 7 and 25 Commander, Standard 25 Warlord: undecided
  at 75 on today's main as well, run again to check; IDEAS' "0 draws, 30.63" was an older main), mean 37.89 → 38.47.
  One game changed: Long haul 7 Warlord, colony 2 at 31.4 → 43.1 (a rival ordered a Grader and never found a sortie
  that fit). No rival broke or mended a Ramp in these 20 games: the sortie's conditions (an army routed over a Ramp near
  home, the Ramp clear of it, warbots to spare) are rare, as asked ("modest").
- *27-game set* (`tools/late-attack-audit.js`): its 16 Settler to Colonist games can't change (no Ramp is broken below
  Commander, and none was broken in them to mend); the 11 Commander and Warlord games (Standard 3/7/11/21/25, Long haul
  11 Warlord): **draws 0 → 0**, mean 18.32 → 18.36; one game changed, Standard 11 Commander, colony 2 at 22.1 → 22.5 (a
  Grader ordered, no sortie). Again no Ramp broken or mended.
- *Open question for the owner*: the rival's sortie almost never fits in AI-vs-AI games (its test sets one up and it
  goes). Looser conditions (Ramps further from home, or behind an army already past them) would make it bite more often
  but send a 12-hp Grader into the fight; left modest, as asked. A rival that orders a Grader and finds no sortie keeps
  it idle (3 rounds of parts).
- *The owner's calls (Dec 6 2026)*: keep the sortie as modest as it is; and the rival **orders no Grader** for it, only
  uses one it already has (`aiOrderGrader` removed), so the two games above that changed only by an idle Grader play as
  on main again.

## The rival's economy on the big bench, Dec 6 2026 (bench shipped; the economy changes tried, not shipped)

The owner's "do your recs" on the section below: a bigger, steadier bench first, then the `AI_THIN` counting bug alone,
then hauling for the far fields, each shipped only if it measures better.

**The big bench** (`tools/warlord-bench-set.js`, README Testing): the Warlord bench over 24 games (Standard Immense and
Long haul Huge, Rugged, seeds 3, 5, 7, 9, 11, 13, 17, 21, 25, 29, 33, 37, Warlord, Steward, 75 minutes), two at a time,
about 75 minutes a run. Besides the winner each game now gives, for both sides, at 20, 30 and 45 minutes: the army, the
Bot Foundry's 10-second looks so far (at work, waiting for Alloy, for Chips, at the bot limit, without its Worker,
turned off) and the Alloy and Chips made so far; `show` sets two runs side by side with a paired, game-by-game change
and its standard error. `BENCH_JITTER=k` (the rival's first think k steps in, nothing else) is the noise check. (A
first try at it shifted the first think by one step, which the one-AI-a-step rule swallows: that run came out the same
to the second, a check that the bench itself is deterministic.)

**Main, and main against itself:**

| | main | main, jittered |
|---|---|---|
| Rival / turtler / to the cap | 15 / 6 / 3 | 15 / 7 / 2 |
| Mean minutes | 42.4 | 41.3 |
| Games that changed winner | | 9 of 24 |
| Rival's Foundry to 30 min: at work / Alloy / Chips / limit / Worker / off | 32 / 22 / 24 / 4 / 6 / 11% | 32 / 23 / 24 / 2 / 7 / 11% |
| Turtler's Foundry to 30 min, the same | 28 / 34 / 11 / 2 / 6 / 19% | 29 / 35 / 14 / 2 / 5 / 16% |
| Armies at 30 min, rival / turtler (games still on: 15, 17) | 24.4 / 25.7 | 25.1 / 19.1 |
| Rival's Alloy / Chips made by 30 min | 384 / 145 | 390 / 153 |

Paired, game by game, main → jittered: the rival's Foundry at work to 30 minutes −0.2 ± 1.6 points; the rival's army at
20 minutes −0.9 ± 2.1; the turtler's −4.7 ± 2.1; the rival's lead at 30 +10.8 ± 5.3 (12 games). **So the noise:** one
game in three changes winner and the win count moves by one or two; the Foundry's share is the steady measure (within
2 points); the armies at a given minute swing by 5 to 10 (one battle more or less). A change is real when the Foundry
moves 4 points or more, or the wins by more than 3, the same way.

**What main shows** (the per-game rows are in the run): Standard games end at 13 to 56 minutes, Long haul at 21 to the
cap. The rival's Foundry works a third of the time to 30 minutes and waits for Alloy and Chips about equally (22% and
24%); the turtler's (the same economy code, turtling) waits for Alloy a third. On Long haul both hit the bot limit from
about 14 minutes: a probe of Long haul 7 had 25 to 31 Workers, 10 Haulers, 2 Trucks, Tankers, Agribots and Carriers, 31
to 40 in the army; its Mines and Taps 5 to 41 tiles from storage stood full 2 to 5 of 5 at a time, its Ore in storage 0
to 6, while Fiber piled up to 189.

**Tried** (each against main, the same 24 games):

| | main | fix: counting | F1: fix + trucks + full gate | F3: trucks + full gate |
|---|---|---|---|---|
| Rival / turtler / to the cap | 15 / 6 / 3 | 12 / 9 / 3 | 15 / 9 / 0 | 11 / 9 / 4 |
| Mean minutes | 42.4 | 43.2 | 38.3 | 41.7 |
| Games that changed winner | (9 by noise) | 8 | 13 | 13 |
| Rival's Foundry at work to 20 / 30 / 45 min, paired change | | −3.4 ± 1.1 / −2.7 ± 1.1 / −2.6 ± 1.3 | −0.3 / +1.4 ± 1.3 / +1.1 | −1.0 / −0.3 ± 1.4 / −0.1 |
| Rival's Foundry to 30: Alloy / Chips / limit waits | 22 / 24 / 4% | 18 / 29 / 3% | 21 / 25 / 4% | 23 / 22 / 7% |
| Rival's Alloy / Chips made by 20 min, paired | | −6 / −5 | +12 ± 8 / +4 ± 3 | +22 ± 7 / +9 ± 3 |
| Rival's army at 20 min, paired | | +0.4 ± 2.4 | −0.4 ± 2.9 | −1.8 ± 2.9 |

- *fix, the counting bug alone* (`aiThinStored`, every level): `AI_THIN`'s rules and Crystal running low (`crLow`) went
  by the goods in storage, not `playerGoods` (which counts what waits in full Mines, Taps, Harvesters and Quarries).
  Worse, a little beyond the noise: its Foundry worked 3 points less from the start, waiting for Chips 5 points more, 3
  fewer wins. With the carrying short, counting right only adds Mines and Taps that stand full far out, each taking a
  Worker under the bot limit (a probe of Long haul 7 with the fix and four Trucks: 9 to 11 Mines and Taps up to 59
  tiles out, nearly all "Storage full", 32 Workers, Ore in storage 0). Not shipped: it fails "not worse".
- *F1, the fix and Freight Trucks for far fields* (`aiFarFields`, Commander and Warlord): a Truck for each Mine or Tap at
  work 12 or more tiles (across plus down) from every store that takes its goods, 6 at most (each counts as one and a
  half Haulers, so no more robots in all), and no Mine or Tap added by `AI_THIN` while one stands full. The Trucks did
  the work (all four out on runs at every look), more Alloy made, but the Foundry no busier and the wins the same, with
  3 more for the turtler and none to the cap. The probe: mines 5 tiles from storage stood full too, the Trucks having
  taken the place of Haulers that did the short runs; Chips then the shortage (Taps full far out).
- *F3, the Trucks and the gate without the counting fix*: the most Alloy and Chips made by 20 minutes (+22 and +9,
  three standard errors), the Foundry no busier (at the bot limit 4% → 7%, 9% to 45), 4 fewer rival wins. More goods,
  no more army: on Long haul the bot limit, not the goods, caps the army once past 15 minutes.

**The calls made:** the big bench is shipped (tools only, nothing a player sees changes). None of the three rival
changes is: the bug fix measures worse, the hauling no better beyond the noise, and the acceptance asks for clearly
better. So the 20-game, 27-game, doctrine and rail sets were not re-run (nothing shipped to the rival; main's numbers
there stand, the shipped column of the Dec 5 section). The variants are pushed as `rival-experiments/econ-fix`,
`econ-f1` and `econ-f3`.

**Still open, and what I'd try next:**
- *The bot limit on Long haul is the real cap*: 90 robots, 25 to 32 of them Workers (one a staffed building, and three
  spare), 10 Haulers. More carrying costs robots the army needs. Ways out on the same rules: fewer staffed buildings
  standing idle (a Mine or Tap standing full keeps its Worker inside; Harvesters piling up 100+ Fiber), recycling the
  Workers of buildings that wait, and Trucks only where they replace more than one and a half Haulers' work.
- *Chips more than Alloy* once Ore moves: Taps are fewer and further; Crystal by trade (the Trade Terminal) when Taps
  are far.
- *War side next*, now that the bench can tell: attack and defence again on the big bench, starting from e2/e6's bombers
  on the guns and guns at home (`rival-experiments/e2`, `e6`), measured paired and against the noise above.

## A sharper rival, Dec 6 2026: feeding the Foundry, breaking guns, guns at home (tried, not shipped)

The owner's follow-up to the Warlord bench (below): fix the rival's Alloy and Chips starvation, have it break the guns
covering its way in before it storms, and put guns at its own Command Base sized to the army it sees massing, on the
same rules. Two corrections from the owner first: **Howitzers are not in the game** (switched off for everyone,
`BOTS_OFF`), and **Mortar Pits don't target towers** (they shell robots; only a Mortar Pit aimed by hand hits a
building). What does hurt a gun in the game as it is: warbots, Torches (fastest) and Bulwarks leading them, a Vulcan
Bomber's bomb (14 off a building; it skips anything a Flak Gun covers), and a Missile (24, from a Silo within 22 tiles).

**The bench, re-taken.** `tools/warlord-bench.js` never built a Howitzer (none in any game's pushes; `BOTS_OFF` held for
it as for everyone): only its comments and the README said so. Fixed in words, and the baseline re-taken on main
(d0348b8) came out to the second as the shipped table below: turtler 1, rival 7, 2 to the cap. Its comments now also
note that the turtler runs the rival's own AI code: a change to the rival that should not be the turtler's too (it
stands in for a person, whose play doesn't change with the rival's code) has to be kept off for colony 1 there. The
variants below were (all their rules behind one switch, `aiSharp`, wrapped off for colony 1 by the bench).

**Why the Bot Foundry waits** (probes on Standard 7 and Long haul 7 and 11, every 10 s):
- Its Smelters waited for Ore about half the time and its Chip Fabs for Crystal about half, while its Mines stood
  "Storage full, waiting for pickup" a third of the time and its Taps half. The raw goods were made; they waited at far
  gatherers (15 to 50 tiles from the Smelters and Fabs, and from storage) for a Hauler's two-at-a-time run. Freight
  Trucks (8 a run) only went to forward Depots, and the rival had none for its mines.
- `AI_THIN`'s rules for another Mine or Tap went by the goods in hand, and `playerGoods` counts what stands in full
  Mines and Taps, so with Ore waiting at the mines it never added one (two or three Mines, five Ore a minute each at best,
  against three Smelters that take 24 a minute).
- Fiber: Smelters rest for Fiber while sites want it (`AI_THIN`), and Harvesters ran out of groves (a third of the time
  on Standard 7 with more Smelters busy).
- On Long haul, from 20 minutes: the bot limit (90) with 30 to 36 in the army and 55 Workers, Haulers and the rest; and
  Fuel: with more Haulers (e1 below), late on 6 to 9 of its 15 stood charging at dry Fuel Stations (its Fuel at 0 to
  13 all game), so the carrying stopped with them.
- Spending is not the cause: of its Alloy, 70% went into production (Chip Fabs, the Ammo Plant, the Foundry), 13% into
  buildings, the rest into roads and repairs.

**What was tried** (the bench, 10 games each; T turtler, R rival, – to the cap; Foundry: share of 10-second looks at
work, waiting for Alloy, waiting for Chips, at the bot limit):

| Game | main | e1 | e2 | e3 | e6 |
|---|---|---|---|---|---|
| Long haul 3 | – 75 | – 75 | T 25.4 | R 44.4 | R 41.9 |
| Long haul 7 | R 45.1 | – 75 | R 38.1 | R 54.4 | R 55.9 |
| Long haul 11 | R 71.8 | R 73.8 | R 69.6 | R 64.5 | T 72.3 |
| Long haul 21 | R 66.2 | R 52.3 | R 34 | T 24.9 | – 75 |
| Long haul 25 | – 75 | – 75 | – 75 | R 44.4 | – 75 |
| Standard 3 | R 38 | R 28.7 | R 32.3 | T 37.1 | R 32.4 |
| Standard 7 | R 39 | R 12.1 | R 12.1 | T 26.6 | R 12.1 |
| Standard 11 | R 22.8 | R 24.2 | R 47.6 | R 22.4 | R 53.9 |
| Standard 21 | R 25.1 | R 22.1 | T 22 | T 21.4 | T 22 |
| Standard 25 | T 35.7 | T 23.1 | R 41.5 | T 41.7 | R 41.5 |
| Result | T 1, R 7, – 2 | T 1, R 6, – 3 | T 2, R 7, – 1 | T 5, R 5, – 0 | T 2, R 6, – 2 |
| Mean minutes | 49.4 | 46.1 | 39.8 | 38.2 | 48.2 |
| Foundry: at work / Alloy / Chips / limit | 25% / 30% / 21% / 8% | 24% / 22% / 17% / 16% | 27% / 29% / 20% / 5% | 26% / 23% / 29% / 10% | 26% / 31% / 22% / 4% |

- *e1, the chain fed*: `AI_THIN` counting only stored goods, Mines to 6 (2 a Smelter), Taps to 2 a Fab, Harvesters to
  one a Smelter and one, each while none of its kind stands full; a Freight Truck for every two far Mines or Taps; a
  Hauler for every two buildings (22 at most, not one for every three, 16 at most). Waiting for Alloy 30% → 22%, but at
  the bot limit 8% → 16% and unstaffed 9% → 14%: on Long haul the room went to Haulers and the Foundry's Worker was off
  charging. Standard 7 won at 12 minutes (39 on main); Long haul 7 lost its win (– 75).
- *e2, e1 and the rest*: guns at home (`aiHomeGuns`: from 10 armed robots in its rival's army, the guns within 7 tiles of
  its Command Base kept at three tenths of that army in warbots' worth, a Mortar Pit, a Minigun Nest or a Pulse Turret at
  a time on the side its rival lies), a bigger army under the limit (42, half the limit kept for it), bombers on the guns
  covering a march or a storm (`AI_SOFTEN`: two bombers, a sortie a minute, guns within 9 tiles no Flak covers, the one a
  bomb finishes first), peeling a gunned base (`aiPeel`: with the lead for a storm but too many guns round the base, a
  march on the gun round it that takes fewest to knock out, counting what covers it and what would answer), and a
  march's time at its flag counting the walk past 40 tiles on any map (Long haul's far forts). Long haul 21 won at 34
  (66 on main), 7 at 38; but Long haul 3 lost at 25 (the rival had 9 warbots at 10 minutes to the turtler's 15) and
  Standard 21 at 22.
- *e3, without the extra Haulers, guns at home only out of spare Alloy*: Standard 3, 7 and 21 lost (turtler 5). The
  guns hardly went up (none in a 60-minute probe).
- *e4, guns at home while its rival's army is four fifths of its own or more (else out of spare Alloy)*: stopped after
  four games (its Long haul 21 the same to the second as e3's).
- *e5, Haulers only with 24 robots' room under the limit*: its first two games Long haul 3 T 41.0 and 7 – 75 (the Foundry
  unstaffed a quarter of the time); stopped. *e6, the same without the far-march clock*: turtler 2, rival 6, 2 to the
  cap; and in the 20-game sample two new draws in its first nine games (Long haul 7, Commander and Warlord: colony 2 at
  13.2 and 41.8 on main): both sides on these rules in an AI game, both with bigger armies behind guns at home.
- *e7, e6 without the guns at home and the bigger army* (the chain fed, the carrying, bombers and peeling): the bench's
  first two games went the rival's way (Long haul 3 R 51.5 where main runs to the cap, 7 R 65.0), but the 20-game
  sample's Long haul 7 Warlord ran to the cap (41.8 on main): a new draw with the economy rules alone. Stopped there.
- *Peeling* never found a gun it could take in a 60-minute probe of Long haul 25 (26 looks): the answer count
  (`aiAnswerNeed`) at a turtler's base is its whole home army. Bombers were built (two by 27 minutes) but the turtler puts
  two Flak Guns by its base once its rival has an Airfield, so only guns out at its forts can be bombed.
- Looked at and not tried: a Smelter beside a far Mine (Ore by conveyor) moves the carrying, not less of it (2 Fiber out
  and 3 Alloy back for 2 Ore); a Depot by the far fields (Haulers to it, trunk runs home) needs Road Trains or Trucks
  for the trunk, which the rival has few of.

**The noise.** On this bench one game in three flips between variants that differ in a rule that game hardly uses (e3
and e4 differ only in when guns at home go up; their Long haul 21 is the same to the second, T 24.9, where e2 won at
34). Ten games can't tell a 10% change; a variant has to be far ahead to show. The variants that kept the extra
Haulers made the rival's army a little bigger through the first half hour (its mean lead in army robots at 10, 15, 20,
25 and 30 minutes, a game won counting 20: main 2.4, e1 3.0, e2 3.8, e6 3.9; e3, without them, 0.3) without turning that
into more wins.

**The call made: nothing of it shipped.** No variant was clearly better on the bench than main (the best, e2, won 7 of
10 as main does, with one more loss and one fewer draw, faster), and each one checked in the AI-against-AI sample made
new draws there, which the acceptance rules out. The rival plays as on main; the bench's words are fixed. The code of
each variant is kept locally as the git tags `t-e1` to `t-e7` in the owner's clone (not pushed).

**Still open, and what I'd try next:**
- *A bigger bench before a war-side call*: ten games can't separate the variants; 20 to 30 seeds (both maps), or each
  game run to 45 minutes with the armies' sizes and the Foundry as the measure, would.
- *The carrying on far fields*, the root of the starvation: a Depot by the far Mines and Taps with a Truck or Road Train
  for the trunk run home (the game's own answer to long runs), or Mines and Taps where the rival already has storage.
- *Fuel on Long haul*: Haulers standing at dry Fuel Stations late on stop everything else; Fuel sized to the carrying
  (`AI_FUEL.perBot` is 0.13 a robot, and a Hauler on a 40-tile run burns more).
- *Breaking a turtle's guns*: Flak by its base stops the bombers; what's left is the army (Torches and Bulwarks leading,
  the outer guns first) and Missiles from a forward Silo within 22 tiles, which needs land that close.
- *Guns at home* in an AI game make both sides turtle; if they come back, only while the rival's army masses within reach
  of the base (as `aiBrace` looked at), not by its size anywhere.

## The Warlord bench, Dec 5 2026: the rival against a player who turtles, then pushes

The owner plays the rival on **Warlord** on Long haul and Standard and wins nearly every time by defending, then pushing:
its attacks looked weak (small, badly timed) and its defence poor. They want it as tough and efficient as it can be, on
the same rules (no bonuses). War-side changes measured in AI-vs-AI games have tended to move draws around (above and
below), so this one is measured against a player-like opponent first.

**The bench** (`tools/warlord-bench.js`, README Testing). Colony 2 is the rival (Warlord, Steward: the lobby's default
doctrine); colony 1, "the turtler", runs the computer's own economy and local defence as a Warden but never strikes
first, adds Mortar Pits, Bunkers and Minigun Nests at the way the rival comes, masses from 12 minutes and from 16 storms
the rival's base with everything (Bulwarks and Torches with it: Howitzers are switched off for everyone, and the bench
never built one) once it is 28 strong and well ahead, or 40, and
masses again after a push that fails. The set: Standard (Immense) and Long haul (Huge), Rugged, seeds 3/7/11/21/25,
75-minute cap. Calls made building it:
- *The turtler's economy runs at the rival's level rate* (`TURTLER_RATE=level`; `human` is kept as an option). At a
  person's plain rate and opening stock the computer's economy code loses to a Warlord early (trial games: Standard 3
  taken at 8.5 minutes by a 2.4-minute rush, Standard 7 at 22.6, its army 1 to 3 from 10 minutes), which is not the
  owner's experience: a person's economy wastes less than the computer's, and the level rate stands in for that.
- *Massing from 12 and pushing from 16 minutes*: massing from the start it had 32 warbots at 5 minutes and pushed at 5,
  a rusher, not a turtler.
- *A push takes its field army too* (what a person drag-selects), *and its form-up clock is held* while most of it is
  still walking: the computer's storm gives up forming after five minutes, too short across Long haul (a push of 36
  against the rival's 4 called off on the way). With neither, 4 of 10 games ran to the cap with the turtler sitting on
  30 to 40 warbots.
- *Its pushes fizzle on Long haul* (still): they arrive short of Ammo after the long walk and the storm is called off at
  two in five armed. A person would bring Ammo. Most of the "held" pushes below are that.

**What the baseline showed** (main): the turtler won 5, the rival 3, 2 ran to the cap (the rival won only Standard 3,
by an early rush, and two Long haul games). Its marches went at forts and Command Bases sized by the garrison, the guns
and the guards within 7 tiles, and met a turtler's whole home army (the garrisons within `AREA_DEFENCE` of a building
that is hit all send theirs). On Long haul its marches on far forts were called home (150 s) before they got there,
again and again. Megastructures: Arrival City placed 11 times in 10 games and finished once, a Deep Core 15 times and
finished never: each site at High took the Alloy and Chips first, then was taken down when the army fell to half its
rival's (`aiBreakout`) and put up again; 274 Alloy and 172 Chips were in buildings it took down. Its Bot Foundry worked a
quarter of the time, waiting for Alloy a third and Chips a fifth. Its Command Base had 0 to 3 guns when the pushes came.

**Shipped** (README "Sizing attacks by what answers them", "Megastructures only with parts to spare"):
- *Attacks sized by what answers them* (Commander and Warlord, `aiAnswerNeed`): every armed warbot within 16 tiles of
  the target, in its garrisons or out, a quarter more, the guns that reach it and two; short of that it masses.
- *A losing march comes home* (Commander and Warlord, `aiMarchLost`): under half of it armed and as many enemy round it.
- *Megastructures only with parts to spare* (every level, `aiMegaSpare`): Arrival City outside Domination, the Orbital
  Lift and the Deep Core only with their whole Alloy and Chips in hand, the army 20 and 4 more than the rival's, and the
  base not under attack. (Domination keeps the old rule for Arrival City: its land counts twice there.)

**The bench, main → shipped** (winner: T turtler, R rival, – none; minutes; pushes held of pushes; times the rival
broke in: took a gun, fort or a building by the turtler's base):

| Game | main | pushes held | broke in | shipped | pushes held | broke in |
|---|---|---|---|---|---|---|
| Long haul 3 | T 43.4 | 2 of 3 | 0 | – 75 | 1 of 1 | 9 |
| Long haul 7 | R 34.2 | 1 of 1 | 1 | R 45.1 | 1 of 1 | 2 |
| Long haul 11 | – 75 | 5 of 6 | 1 | R 71.8 | 13 of 13 | 3 |
| Long haul 21 | – 75 | 3 of 3 | 0 | R 66.2 | 2 of 2 | 3 |
| Long haul 25 | R 57.2 | 3 of 3 | 2 | – 75 | 3 of 3 | 6 |
| Standard 3 | R 20.4 | 0 of 0 | 2 | R 38.0 | 0 of 0 | 4 |
| Standard 7 | T 19.5 | 0 of 1 | 1 | R 39.0 | 0 of 0 | 6 |
| Standard 11 | T 47.5 | 1 of 2 | 0 | R 22.8 | 0 of 1 | 1 |
| Standard 21 | T 18.7 | 0 of 1 | 0 | R 25.1 | 0 of 1 | 3 |
| Standard 25 | T 39.3 | 1 of 2 | 1 | T 35.7 | 1 of 2 | 2 |

Turtler 5 → 1, rival 3 → 7, to the cap 2 → 2; the turtler's pushes held 16 of 22 → 21 of 24 (5 → 1 took the base);
the rival broke in 8 → 39 times; the turtler's army lost 509 → 640. Megastructure sites 26 → 0 (none was worth it in
these games); Alloy and Chips in buildings taken down 274 and 172 → 80 and 24. The Bot Foundry still works a quarter of
the time (waiting for Alloy 34% → 30%, Chips 23% → 21%).

**The other sets** (main → shipped):
- *20-game big-map sample* (`tools/troop-carrier-audit.js`, Standard Immense and Long haul Huge, Rugged, seeds
  3/7/11/21/25, Commander and Warlord, 75 minutes): **draws 3 → 0**, games of 55 minutes or more 3 → 3, mean 36.26 →
  30.63. Long haul 7 Warlord – → 41.8, 21 Commander – → 32.2 (colony 1), 21 Warlord – → 21.7; the longest: Long haul 11
  Commander 46.0 → 63.0, 3 Commander 39.2 → 55.1, Standard 21 Commander 15.1 → 55.5.
- *27-game set*: **draws 1 → 0** (Standard 3 Settler – → 21.2), mean 25.91 → 23.58, median 21.1 → 22.1.
- *Doctrine audit* (Long haul 21, Warlord, Steward against each, 60 minutes): Steward 11.2 → 10.7, Salvager 9.4 → 7.2,
  Architect 5.4 → 7.4 (all colony 1, as before); Herald colony 2 at 28.5 → colony 1 at 47.1; **Warden 5.7 → no winner
  at 60** (colony 1 at 72.0 with a 75 cap). On main the Warden's first march (6 of its 6, at 4 minutes) left its base
  empty to a storm; now that march waits for the army it takes, and the war runs long.
- *Rail audit* (Long haul 11, Colonist, 45 minutes): colony 2 at 44.1 → no winner at 45 (colony 2 at 46.7); its lines
  as before (16 to 21 tiles, laid at 14 and 24 minutes).

**Arrival City outside Domination (the owner's question, Dec 5)**: three rules for Arrival City alone, each on main
with nothing else changed (the bench, then the 27-game set):
- *As it was* (from 12 minutes, its site at High): bench turtler 5, rival 3, 2 to the cap; 11 City sites in 10 games,
  one finished. 27-game set: 1 draw, mean 25.91.
- *Never outside Domination*: bench turtler 5, rival 2, 3 to the cap (Long haul 7, the rival's at 34.2, ran to the cap;
  the rest within a minute or the same); no City. 27-game set: **0 draws**, mean 25.20, median 19.1.
- *Only with its Alloy and Chips spare and the army at strength* (as shipped, with the Lift and the Deep Core): **the same
  to the second as "never"** in all 37 games: no rival ever had 30 Alloy and 15 Chips in hand and an army 4 ahead of its
  rival's. Alone, the City changes little (the gains above come from sizing attacks); with the Deep Core and the Lift
  under the same rule it stops the place-and-tear-down churn (274 Alloy and 172 Chips → 80 and 24 on the bench).
  **The call made**: the spare rule, not "never", so a rival far ahead and rich still builds one, and Domination keeps
  the old rule. The Atmosphere Engine (only with Planetary events on, not in these sets) is unchanged: not measured.

**Tried and set aside:**
- *Bracing for a push* (`aiBrace`): enemy army within 34 tiles of the Command Base with its flag or target within 18 of
  it, 8 at least and two fifths of their army: the base under siege at once, its march and a storm still forming called
  home, a Mortar Pit on the way they come. On the bench with the rest: turtler 3, rival 5, 2 to the cap (without it 1, 7,
  2); in the 20-game sample a new draw (Standard 11 Commander), with the rest. It holds AI bases that should fall.
- *A march's clock from when it reaches its flag*, and storms forming for up to 8 minutes (Long haul's long walks): the
  bench no better (turtler 2, rival 5, 2 to the cap), and Long haul 11 Warlord (25.7 on main) a draw.
- *Answers alone* (without the megastructure rule): bench turtler 2, rival 4, 4 to the cap.

**Still weak / open:**
- The economy: its Bot Foundry waits for Alloy or Chips three quarters of the time in these games, on both sides; that
  caps every army. (The far-Tap finding above: late on, 1 to 4 free Workers, far Taps never built.)
- Its wins on Long haul come late (45 to 72 minutes): it breaks in often but takes the base slowly. (Knocking the guns
  out from range is not to be had with Howitzers, switched off, or Mortar Pits, which shell robots: see Dec 6 above.)
- On Long haul its marches on far forts are still called home (150 s) before they get there; the arrival clock tried
  above turned a game into a draw. Worth another try with the storm part left out.
- Its own base: 0 to 3 guns at the Command Base when a push comes (the Steward's turrets go by its plan); the pushes are
  held by its army now, not its guns.
- The Warden doctrine game above runs long.
- Calls for the owner: whether the turtler should stay at the level rate (the human rate makes the bench a rout); and
  whether the Warden game's length is acceptable.

## Late draws, Dec 5 2026: Seas landings fixed; "pave this first" tried and not shipped

The owner's goal stays about one-hour games against a relentless rival, no stalemates. Two fixes were tried in order.

**1. Long Haul: Seas, seed 21 Commander (shipped; README, Long Haul: Seas, "Finishing across the sea").** The brief's
reading (its landings reject beaches covered by guns) was only part of it. Watched minute by minute on main: colony 2
held 12 to 18 warbots against colony 1's 3 from minute 38 to the cap, but **eight of them stood under a landing flag on
an empty island** (a beach band that had taken everything there, with no Port of its own on that island and so no way
home), its home Port had **two warbots to spare** for a landing (it needs four), and its founding kit for a Port out
there never loaded: the kit's 3 Alloy went to the Bot Foundry (High) and other sites every time, 5 minutes, called off,
again, for 40 minutes. What the rival does now (all behind `seasOn()`):
- a landing band with nothing left to fight on an island goes home by its ferry line, or into its own fort there
  (`aiSeaStrand`);
- warbots stranded on a Port-less island (3 or more) are **fetched by a spare Ferry with the players' own Ferry orders**
  (Sail to the shore, Board, Sail home: `aiSeaFetch`); and its next island Port is founded beside them first, on its own
  land if need be (`aiSeaSpot`);
- **far ahead** (three times its rival's warbots and 9 or more, `aiSeaLead`): landings draw on every fort at home, its
  home guard too, go ashore whatever guns cover the beach (the least covered spot), and the Bot Foundry rests for a
  founding kit's Alloy whatever Workers it has.
Checked it uses them: in seed 21 Commander colony 2 is far ahead from 27.3 minutes, makes 13 landings from every fort,
its Ferry fetches six stranded warbots at 38.7 and it wins at 43.8; in seed 25 Warlord a Ferry fetches six at 16.1.
*The 10 Seas games* (seeds 3/7/11/21/25, Commander and Warlord, 75-minute cap, `tools/late-attack-audit.js`; minutes,
"–" no winner): main at 24b641c → v4 (all but the fetch) → **as shipped**:

| Game | main | v4 | shipped | | Game | main | v4 | shipped |
|---|---|---|---|---|---|---|---|---|
| 3 Commander | 24.5 | 37.2 | 37.2 | | 3 Warlord | 18.4 | 18.4 | 18.4 |
| 7 Commander | 35.2 | 35.2 | 35.2 | | 7 Warlord | 68.6 | 68.6 | 68.6 |
| 11 Commander | 29.4 | 26.9 | 30.6 | | 11 Warlord | 33.3 | 37.5 | 18.4 |
| 21 Commander | **–** | **–** | 43.8 | | 21 Warlord | 57.5 | 35.8 | 35.8 |
| 25 Commander | 22.6 | 27.6 | 29.5 | | 25 Warlord | 18.5 | **–** | 18.1 |

Draws 1 → 0, games of 55 minutes or more 3 → 1, mean 38.3 → 33.6. Tried and dropped on the way: resting the Foundry for
any founding kit (seed 21 Commander won at 61.6, but 3 Warlord, 18.4 on main, drew: it slowed every early army); v4
without the fetch turned 25 Warlord into a draw (the band sent home from the island by `aiSeaStrand` defended, and the
war then stalled like seed 21's). *Other maps*: every change is behind `seasOn()` (`aiSeaLead` is false elsewhere, so
`orderLanding` is called as before); the 27-game set: 1 draw, mean 25.91 → the same, every game to the second.
*Still open*: 7 Warlord still runs to 68.6 (unchanged); 3 Commander and 25 Commander run 5 to 13 minutes longer.

**2. "Pave this first" for far Mines and Taps (tried; not shipped: no fewer draws).** On main (Long haul 7 Warlord,
probed every minute from 27) the diagnosis held in part: colony 1's far roads stood planned 11 to 42 tiles for minutes
with 0 to 2 Workers on them, its free Workers mostly ones based at a far Depot that may not leave it, and Taps 40 to 70
tiles out mostly never went up (eleven Tap sites from minute 28 on, seven never built), Chips at 0 to 4. Built: `P.paveFirst`
(tile → site, hashed and saved), the rival marking the road it plans to a Mine's or Tap's site 30 tiles or more from its
Command Base (`aiPaveFirst`, Commander and Warlord), and the next free Worker's pick (`nextPaveTile`) putting that
stretch before any other (200 tiles' worth). It works as meant (marks of 2 to 17 tiles cleared within 2 to 3 minutes)
but the games don't follow. *20-game big-map sample* (`tools/troop-carrier-audit.js`, Standard Immense and Long haul
Huge, Rugged; minutes, "–" no winner; v2 and v3 only the Long haul draws and the games v1 changed):

| Game | main | v1 | v2 | v3 | | Game | main | v1 |
|---|---|---|---|---|---|---|---|---|
| Long haul 7 Warlord | **–** | **–** | **–** | **–** | | Standard 3 Commander | 14.9 | 14.9 |
| Long haul 21 Commander | **–** | 56.1 | **–** | **–** | | Standard 3 Warlord | 24.2 | 23.4 |
| Long haul 21 Warlord | **–** | **–** | **–** | | | Standard 7 Commander | 17.6 | 14.9 |
| Long haul 11 Commander | 46.0 | **–** | | 46.6 | | Standard 7 Warlord | 7.9 | 7.9 |
| Long haul 11 Warlord | 25.7 | 24.7 | | | | Standard 11 Commander | 35.7 | 45.1 |
| Long haul 3 Commander | 39.2 | 39.2 | | | | Standard 11 Warlord | 28.0 | 22.4 |
| Long haul 3 Warlord | 27.8 | 27.8 | | | | Standard 21 Commander | 15.1 | 15.1 |
| Long haul 7 Commander | 54.2 | 56.2 | | 54.2 | | Standard 21 Warlord | 9.2 | 26.3 |
| Long haul 25 Commander | 50.4 | 50.4 | | | | Standard 25 Commander | 21.9 | 21.9 |
| Long haul 25 Warlord | 50.9 | 33.1 | | | | Standard 25 Warlord | 31.4 | 24.3 |

v1 (as above): draws 3 → 3 (21 Commander ended, 11 Commander drawn), games of 55 minutes or more 3 → 5, mean 36.26 →
36.43. v2 (a Worker based at a Depot also goes for a marked road, whatever its distance from the Depot): all three
draws stay. v3 (v1 only from 25 minutes; stopped after four games): 11 Commander ends again, 21 Commander and 7 Warlord draw. Not shipped (the
acceptance was fewer draws). **What the probes say instead:** in Long haul 7 Warlord the marked roads were down within
minutes and the far Taps still came to little: between 30 and 50 minutes 11 to 19 of colony 1's Workers ran buildings
and only 1 to 4 were free (most of those based at a far Depot), and a road that goes first only moves which game runs
long, as the war-side changes did. *Open, for the owner:* a late rival that takes a Worker off a building for its far road (rather
than waiting for a free one), or fewer, richer far sites, would be the next economic thing to try; or a hard finish.

## The Streamliner and rail raids (built Dec 5 2026 as the owner approved: calls made, open questions)

**The Streamliner** (README "The Streamliner", How to play "Freight rail", Iron Road's new goal, `tools/train-cars-test.js`
10–14). Calls made (the owner can change any):
- **Fitted like armor**: **Refit as Streamliner** (L) on the train's panel, 6 Alloy 6 Chips, refitted at the next station
  with its load off (12 s). Armor and the Streamliner exclude each other.
- **Speed**: 1.95× a Freight Train's top speed (7.96 tiles/s against 4.08; a Maglev Pod 12.2), 2.2× the acceleration and
  2× the braking; a Ramp still slows it to RAIL_GRADE of that (scripted: 72 tiles in 11.1 s against 19.9 s; 13.7 s with
  20 tiles of Ramp).
- **Trade-off**: two goods wagons off (28 goods), 20 health instead of 30, no armor, and **one car at most** (my call:
  with both cars and the Streamliner's two wagons gone it would carry nothing, so it keeps one wagon: Streamliner + Troop
  Car = 14 goods and 24 seats). Kept as specced at 6 Alloy 6 Chips; nothing in testing argued for another price.
- **Taking upgrades off** (new for all four: armor, Streamliner, Troop Car, Tank Car): an order (`trainStrip`), done at the
  next station with the load and riders off, 8 s, **half the cost back** (rounded down, to the storage nearest). Buttons
  under **Remove** (called **Take off** until Dec 6 2026, the owner: "remove" everywhere); U for the Streamliner refit or armor (only one of them can be on), the cars without a key.
- **The ride rule**: rides are now timed at each train's own speed, and a train ride needs a fifth saved and 12 s, or just
  the fifth on a trip under a minute (the 12 s alone made short rides impossible however fast the train). The owner
  expected rides to pay from ~30 road tiles; measured on the scripted strip it is **less than that**: the walk to the
  station, boarding and getting off cost about 10 s on their own, so on a road (2.4 tiles/s on foot) a group of 12 rides
  a Streamliner from 60–70 tiles (at 70 it gets there in 19 s against 35 s), a plain train not within 76. **Off the
  road** (warbots at 1.2 tiles/s) a Streamliner's Troop Car carries them from about **36 tiles** (40 tiles: 16 s against
  33 s walking), a plain one from about 56. Workers ride from 32 tiles either way (TROOP.min). **Open:** the ride
  estimate is about 5–10 s pessimistic for train rides (boarding is counted as if riders came one after another); tuning
  it would make rides pay a little earlier for both kinds of train. Recommend leaving it until players ask.
- **Art**: drawn in code (a pointed silver locomotive with a light bar, two capsule wagons); ART_GUIDE Batch 50 is the brief.
- **The rival**: its check now also counts rides that would pay only at a Streamliner's speed (`P.trWouldS`); after three
  it would refit a train (not an armored one nor its Tank Car train) and give it the Troop Car. **Measured: it never
  does.** Not one hypothetical Streamliner ride paid in 47 games (its lines run 10–19 tiles inside its home ground), so
  its trains stay freight, as with the Troop Car. The 20-game big-map sample (3 draws, 3 of 55 min or more, mean 36.2),
  the 27-game set (1 draw, mean 25.91), the five doctrines and the rail audit: **the same as main, every game to the
  second.**

**Rail raids** (README "Raids", How to play "Fighting and the army" and "Freight rail", Army Groups' Raid hint,
`tools/rail-raid-test.js`). Calls made:
- Raiders tear up enemy **track** as they do roads, junctions first, at the same pace (one tile per 12 warbot-seconds);
  rail bridges, tunnels and track under a building (a Ramp) are too solid; on a level crossing the road goes first. The
  owner hears "Raiders from … are tearing up your railway", at most every 25 s, with the alert sound.
- **Trains**: one whose way is cut takes another way if there is one, otherwise stops at once on the track short of the
  gap (as when the player takes track up: no derailing, no damage), lets any Troop Car riders out, and runs on once the
  track is re-laid. It stops dead rather than braking over a distance (my call: simplest and safe; a braking stop would
  need trains to keep a half-route with no job).
- **Re-laying**: the player from Paths → Rail as now; a rival keeps its torn-up tiles (`P.railCut`) and re-plans them at
  its next rail look once no gun or armed enemy is within 7 tiles (not under the raiders' noses: track goes down as soon
  as it's paid for, so re-laid at once it would be torn up again at once).
- **The rival's raids** weigh enemy track alongside roads: a stretch with the foe's trains on it, its junctions and the
  track within 6 tiles of a station first, kept clear of guns and garrisons as road spots are; an Army Group's Raid
  (players' too) weighs track as a target like a road junction.
- **Measured** (with the Streamliner): the 20-game sample 3 draws, 3 games of 55 min or more, mean 36.2 → 36.3 (one
  game, Long haul 11 Commander, the same winner 24 s later); the 27-game set, the doctrines and the rail audit the same
  to the second. **Track was torn up in none of the 47 games**: the rivals' own lines are short and sit inside their
  guarded home ground, so no raid spot on them is clear of guns and garrisons. Against a player's long exposed lines it
  will raid them (scripted: the junction by a station ranks first). Open: if the owner wants rivals to raid each other's
  railways in AI games, their raids would have to accept a guarded spot, which costs bands.
- **Open, the owner wants to revisit later (Dec 5 2026):** Workers lay track tile by tile like roads (instead of track
  appearing once paid), so raided track needs a Worker to walk out and re-lay it; it would slow the rival's railways too,
  so measure. Owner: revisit after rail raids are in.

## Long Haul: Seas (built Dec 4 2026, from the owner's answers of Nov 28: calls made, open questions)

The new map (README, "Long Haul: Seas"; How to play, Maps): Long haul with a deep sea across the middle, thin home land
at each end with two rivers running inland, two rich islands side by side in the middle with the Trade Posts. Built as
the owner's notes asked; no Destroyer, coastal guns or Port container yards (the next job, containers phase 2).
**The owner's calls of Dec 4 2026:** all confirmed as below (no bridge, track or pylon over the deep sea; Large the
smallest size; 1.05 by 1.75; Mass Drivers unchanged; no rival Cargo Planes or Airships yet), and the three
recommendations approved and built (see "Seas follow-up" below): the rival guards its island Port, builds its industry
there and adds a second Container Ship; players get Keep N Workers here on a Port.
**Calls made (confirmed by the owner, Dec 4 2026):**
- **The deep sea takes no bridge, track or Maglev pylon** (water 3 tiles or more from land, `DEEP_SEA`): the owner's
  first sketch said "no bridges, Viaducts, rail or Maglev over it". Rivers and the shallows by a shore bridge as anywhere.
  Ropeways (14 tiles) can't reach across either; Mass Drivers are left as they are (50 tiles: they reach an island).
- **Large or bigger** (`minSize`: Small and Medium are greyed out on the size row, and a smaller size asked for, by the
  Daily Planet, Random or an old setting, plays as Large): at Medium the islands, the sea and the home land don't fit.
  53×122 at Large, 63×148 Huge, 88×206 Immense; Planetary fits the 20,160-tile budget like Long haul's. The proportions:
  1.05 wide, 1.75 long (Long haul is 0.75 × 1.7, Islands 1.15 × 1.45).
- **Under Water**, two players only, naval (the Shoals biome is allowed), the Murmur allowed (its default is the menu's,
  as on Long haul and Islands; nests land on the home lands).
- **How sparse the home land is:** measured within 40 tiles of a base at Large, Normal resources, seeds 3/7/11/21/25:
  179–266 Ore and 125–164 Crystal (Islands at Medium: 233–377 and 117–230; each island here 1,500–1,900 Ore and
  600–700 Crystal). That pays for the first Port (8 Cement, 3 Alloy), the founding kit (12 Cement, 4 Alloy), a Ferry and
  some twenty warbots, not a war. `haulRich` (half as much again) only off the home land. First version had home Ore
  and Crystal half of this, and the rivals starved before they crossed: the home's second Ore and Crystal fields are now
  a little bigger than on other maps, and two stalk groves were added (Fiber ran out first: Smelters need it).
- **Trade Posts all stand on the islands** (placePosts puts them there unchanged); **Uplinks** (Uplinks victory) come as
  a pair on the islands and a pair on the home lands, from the general rule (one is fair to both only out there).
- **No mission goal:** Found a Port is taught already (Missions, the naval chapter); the deep sea is a map rule.

**The rival** (`aiSeas`): Port at home first, a Ferry at once, the Ferry founds a Port on the richest free island shore,
a ferry line home, supply orders and four Workers based at the island Port, roads on the island to that Port, a second
island Port on the other island from 15 minutes. It lands only on the islands until 15 minutes, then anywhere. No railway, bridge or Viaduct on this map.
**The 10-game set** (seeds 3, 7, 11, 21, 25 at Commander and Warlord, 75-minute cap, `tools/late-attack-audit.js`, Large):
- before the rival work (the map alone): seed 3 Commander ended at 13.8 (a landing on a home that had never crossed);
  seed 7 Warlord undecided at 75. Rivals sat at home, spent their Cement on an Outpost every 40 seconds there and ran out.
- v1 (founding, lines, island roads): 8 of 10 decided, mean 42.6, median 33.5; seed 7 ended at 11–13 minutes by early
  landings on a rival's home.
- v2 (landings on the islands only until 25 minutes): 6 of 10, mean 58.0: too long, armies starved meanwhile.
- **v3, as built** (until 15 minutes; more home Crystal): 8 of 10, mean 46.7, median 44.6 (3 Commander 43.8, 3 Warlord 25.1,
  7 Commander 68.7, 7 Warlord none, 11 Commander 44.6, 11 Warlord 42.9, 21 Commander 17.1, 21 Warlord 51.2,
  25 Commander none, 25 Warlord 23.6).
- tried and dropped: past 15 minutes, finishing a rival with no army by any three warbots that could land: the same
  ten results to the second (in seed 7 Warlord the leader, down to 5 or 6 warbots, never had a Ferry load free to land).
Watched (seed 11 Commander): both found an island Port by 9 to 12 minutes, both lose it to the other's landings by
about 18 to 30 minutes, and the war ends by a landing at the loser's home at 44.6. Other maps: the rival changes are all
behind `seasOn()`; Standard 3 Commander (18.06), Long haul 11 Warlord (29.67) and Islands 7 Commander play the same to the
second as on main.
**Open, with my recommendation:**
- **Island footholds don't hold**: a founded Port has no guard but what lands with it. Recommended next: the rival
  stations warbots at its island Port (a Bunker or Outpost by it, garrisoned) before it builds there.
- **Both economies still run dry in the long games** (Chips at 0 from about 35 minutes in both draws, armies under 20):
  the islands' Ore and Crystal come home slowly (one Container Ship, Haulers only at the island Port's roads). Next step,
  recommended: the rival builds its Smelter and Chip Fab on the island by its Port (the goods are there), and a second
  Container Ship once an island Port holds 40 of anything.
- **Should players get "Keep N Workers here" on a Port** (it is a Depot's today; the rival sets it on its island Ports
  directly)? Recommended yes, it's what an island foothold needs.
- **Cargo Planes and Airships:** the rival doesn't fly across on this map (only on The Ring and Sky islands); its crossing
  is by sea. Recommended to leave until containers phase 2 brings the Destroyer and coastal guns, which change landings.

## Seas follow-up: the island foothold, island industry, Port crews (built Dec 4 2026, as the owner approved)

- **The rival guards its island Port first** (`aiSeaIsle`): an Outpost beside it at High priority, kept at 3 warbots
  whatever its marches want (`b.seaGuard`); nothing else of its goes up on that island till the guard stands.
- **Island industry:** then a Smelter and a Chip Fab beside the island Port (one site at a time), so Alloy and Chips
  are made where the Ore and Crystal come in; a second Container Ship once an island Port holds 40 of anything.
- **Keep N Workers here on a Port** for players (`ORDERS.keepWk` takes a Port now, `crewHome`; the panel's **Workers
  based here** on a Port; already hashed and saved as a Depot's was, so old saves load). The rival uses the same setting
  on its island Ports. Harbour (the naval mission) gains a last goal, **Base 2 Workers at the new Port**, and an intro line.
- **Measured** (the 10 Seas games, against the first build's 8 of 10 decided, mean 46.7, median 44.6): **9 of 10
  decided, mean 37.7, median 33.3** (3 Commander 24.5, 3 Warlord 18.4, 7 Commander 35.2, 7 Warlord 68.6 (was a draw),
  11 Commander 29.4, 11 Warlord 33.3, 21 Commander none (was 17.1), 21 Warlord 51.2, 25 Commander 22.6 (was a draw),
  25 Warlord 18.5). Watched (seed 7 Commander): the colony that crossed had its guard, a Mine, a Smelter, a Chip Fab, a
  Tap and a Terminal up on the island by minute 33. Chips: in the long games they stay above 0 most of the time now but
  low (2 to 9): the island industry helps but production is still slow late on.
- **Still open, then:** Seed 21 Commander ran to the cap with colony 2 at 12 to 18 warbots against colony 1's 3 for 50
  minutes. Fixed Dec 5 2026 (above, "Late draws": warbots stranded on an empty island, not the guns, held it up).
- **Other maps:** the rival changes stay behind `seasOn()`; the Keep N Workers order is shared code, so the whole 27-game
  set was rerun: 26 decided, 1 undecided, mean 25.91, median 21.1, the baseline's numbers (m27's stated 1 draw, mean 25.9);
  the games that differ from the older m27 files play the same to the second on main (Standard 21 Pioneer
  14.27, Standard 25 Colonist 26.4, Long haul 11 Colonist 44.09); the five doctrine games the same to the second.

## Long late games: what stalls them, and what didn't fix it (investigated Dec 2-3 2026; no change to the rival yet)

The owner's goal: about one-hour games against a relentless rival that keeps fighting and finishes, never stalemates. The
Troop Carrier audit had Standard 25 Commander (Immense) go from a win at 22.2 minutes to no winner at 60.
**On main now** (953da8a, `tools/troop-carrier-audit.js`, both colonies the computer, 75-minute cap): that game ends at
**57.3** (colony 1). The six Troop Carrier games: Standard 11 Warlord 33.2, Standard 25 Commander 57.3, Long haul 11
Commander 57.5, 7 Commander 48.7, 21 Warlord 51.2, 11 Warlord 61.3 (no winner at the audit's 60). A wider sample
(Standard on Immense and Long haul on Huge, Rugged; seeds 3, 7, 11, 21, 25; Commander and Warlord: 20 games) **all
end**, mean 38.6 minutes; five run past 55: Standard 25 Commander 57.3, Long haul 11 Commander 57.5, 11 Warlord 61.3,
**7 Warlord 68.4, 3 Warlord 70.3**. It was worse before: at 0598d57 (before Troop Carriers) Long haul 3 and 7 Warlord
had no winner at 75 and 11 Warlord ended at 73; at 29da926, 7 Warlord had none.
**Why they run long** (watched minute by minute; `tools/storm-audit.js` shows the storms):
- *Both economies run dry.* On Huge and Immense maps the Ore and Crystal near home are gone by about 20 minutes. Far
  Mine sites (40 to 80 tiles out) are given up after 4 minutes with no road yet (`aiRoads`) and placed again: on Standard
  25 one colony had a single Mine all game, five Mine sites torn down in 25 minutes. On Long haul 7 and 11, Chips stood
  at 0 for half an hour (Taps worked out) with Alloy piling up. Armies of 25 to 30 shrink to 3 to 15.
- *What Alloy there is goes to megastructures first.* Arrival City's and the Deep Core's sites are at High priority (on
  purpose: the rival's Alloy never piles up), ahead of the Bot Foundry, and "war first" tears the Deep Core down and it
  goes up again; the Ammo Plant is at Low (it gives up its worker first) and gets nothing: on Long haul 3 colony 1's had
  no Alloy and no worker from minute 14 to 45. The armies march with 0 to 3 shots each.
- *Storms bleed out before they go in.* A storm is only the spare warbots (the forts keep theirs): 8 to 12 of an army of
  28 to 31. They walk to where they form up one by one, and warbots on the move only shoot back at robots: on Long haul
  7 five storms in a row (33 to 48 minutes) never went in; of their warbots destroyed, 13 were shells from one Mortar Pit
  25 tiles short of the enemy base, 6 by its warbots. A game ends when a lead grows big enough for a storm of 11 to 19.
**What was tried** (each measured; the six games above with Long haul 3 and 25 Commander, or the 20-game sample; none
kept, because each turned at least one game that ends today into a draw):
- Ammo Plant at Normal while Ammo is short (Commander and Warlord): 20 games, **3 draws** (Long haul 7 and 21 Warlord,
  25 Commander), mean 39.8. With Ammo flowing the bases hold: it helps the defender more than the attacker.
- That and megastructure sites at Normal while the army is under half what it wants: Long haul 3 and 7 Warlord draws.
- Late storms (from 25 minutes) drawing on every fort: Long haul 3 Warlord 70.3 to 60.8, but 7 Warlord a draw.
- That, sized for the enemy warbots in the open round their base too: 3 Warlord 61, 11 Warlord 52.9, 11 Commander 53.3,
  25 Commander 45.5, but 7 Warlord a draw.
- That, with the first gun on the band's way (the Mortar Pit) as its first target: 7 Warlord 61.5, but 3 and 11 Warlord
  draws. With the Ammo Plant change too, 20 games: mean 35.3, three past 55 instead of five, but **2 draws**.
- From 55 minutes, storming with a lead of 4 (not half as many again and 4) from every fort: 3 Warlord a draw.
Late games between two computer rivals are chaotic: any change to who goes where turns some games one way, some the
other. Single games mean little; the 20-game sample is the measure.
**Calls for the owner:**
- *Ship nothing yet* (done): main has no draw in the sample; the long ones end at 57 to 70 minutes.
- *Next, the economy* (recommended): far Mine and Tap sites kept while Workers pave their road, instead of given up after
  4 minutes, so a rival on a big map keeps mining late; then measure again. The war-side changes all fought over the
  trickle of warbots two starved economies make.
- *Or a hard finish* (a rule the player would see): e.g. from an hour in, a rival ahead in warbots gathers everything for
  one storm. Tried as above (from 55 minutes) it made a draw of a game that ends at 70; it would need its own design.

**The far-site fix: tried and dropped (Dec 3 2026).** The diagnosis above (far Mine sites given up after 4 minutes with
no road) did not hold on main at 9ba6e52. Every Mine and Crystal Tap taken down was logged (who called `demolish`, the
site's road, goods and deposits) in Long haul 7 Warlord, Long haul 11 and 25 Commander and Standard 25 Commander:
- *Far sites torn down for want of a road are rare:* 0 to 2 a colony in a 60-minute game. Nearly every Mine or Tap taken
  down is a worked-out one being retired.
- *Mines go up where the Ore is gone.* On Long haul 25 Commander colony 2 made no Ore from minute 40 to 55. All four far
  Mines it finished were useless: two read "No ore veins left in reach" as soon as they stood (the few nodes counted when
  placed were dug out in the 3 to 6 minutes the goods took to come), two were the Nuclear race's Uranium Mines. Its
  spot search counts deposit tiles, not what is left in them. A 5-node rich field (61 Ore each) lay untouched 4 to 10
  tiles' walk from its Outposts.
- *Far Taps sit full.* Its Taps 50 to 70 tiles out read "Storage full, waiting for pickup" for minutes on end, with
  Murmur scuttlers camped 4 to 6 tiles away ("Enemies are about: its worker waits inside").
- *Far roads are paved slowly.* The one far site the 4-minute rule did take down (72 tiles out, by that rich field)
  waited 5 minutes for a single road tile even when held; paving goes to the nearest free Worker, and the rival has no
  way to make a road go first. Built at minute 54, it stood on ground the enemy then took, and crumbled.
- *What was tried* (`aiGatherHold`: a Mine's or Tap's site kept while its good is short, it has deposits in reach and
  is safe; the 4-minute and can't-pay road rules, the idle rule and "waiting for goods we have none of" skipped for it
  while something moves, 15 minutes at most; its road planned with the working buildings'). 20-game sample, main: 3
  draws, 6 past 55, mean 39.7. v1 (held from the first look): Long haul 7 Warlord (67.3 on main) a draw after 11 games,
  stopped; holding one far Tap 4 minutes longer, a Tap that never got its road, was the only difference in that game.
  v2 (clock from when the site was placed) and v3 (only less left to do counts, not planning the road): both **4 draws**
  (Long haul 7 Warlord added, none of the three resolved), 6 past 55, mean 39.7. Not shipped.
- *Next* (the owner's call, Dec 3): better Mine spots (not where the Ore will be gone by the time it stands; deposits
  scored by what's left in them, Taps the same), and far full Taps and Mines emptied.

**Shipped (Dec 4 2026): Mine and Tap spots by what's left, more Haulers for full gatherers** (Commander and Warlord;
README, the rival's Mine and Tap spots). Why the far ones sat full: in Long haul 11 and 25 Commander, 97 to 98% of the
time a Mine or Tap stood "Storage full, waiting for pickup" nothing threatened it (Murmur or enemy): every Hauler was
out. So `aiHaulMore` wants up to 6 more while 2 or more stand full with none free, and `aiSearchSpot` counts deposits by
what is left in them (`AI_DIG_SPOT`), and Taps skip crystal its own Taps work.
- *20-game sample* (Standard on Immense, Long haul on Huge, Rugged; seeds 3, 7, 11, 21, 25; 75-minute cap; minutes,
  "–" no winner):

  | Game | main | after | | Game | main | after |
  |---|---|---|---|---|---|---|
  | Standard 3 Commander | 17.5 | 14.9 | | Long haul 3 Commander | 30.6 | 39.2 |
  | Standard 3 Warlord | 17.4 | 24.2 | | Long haul 3 Warlord | 22.6 | 27.8 |
  | Standard 7 Commander | 23.9 | 17.6 | | Long haul 7 Commander | 44.4 | 54.2 |
  | Standard 7 Warlord | 7.9 | 7.9 | | Long haul 7 Warlord | 67.3 | **–** |
  | Standard 11 Commander | 35.4 | 35.7 | | Long haul 11 Commander | **–** | 45.6 |
  | Standard 11 Warlord | **–** | 28.0 | | Long haul 11 Warlord | 68.6 | 25.7 |
  | Standard 21 Commander | 25.0 | 15.1 | | Long haul 21 Commander | 34.2 | **–** |
  | Standard 21 Warlord | 34.8 | 9.2 | | Long haul 21 Warlord | 62.9 | **–** |
  | Standard 25 Commander | 25.9 | 21.9 | | Long haul 25 Commander | **–** | 50.4 |
  | Standard 25 Warlord | 25.8 | 31.4 | | Long haul 25 Warlord | 25.2 | 50.9 |

  Draws 3 → 3 (the three ended, three others drawn), games of 55 minutes or more 6 → 3, mean 39.7 → 36.2. Either half
  alone also moved the draws to other games (spots only: Long haul 21 both draws, 11 Commander still one; Haulers only:
  all three ended, Long haul 21 Commander drawn). **The owner's call (Dec 4): accepted on the whole**; draws moving to
  other games is all right.
- *27-game set* (main → after): 1 draw → 1, mean 26.8 → 25.9, median 24.5 → 21.1. Applied from Colonist up it was 2
  draws and mean 30.4 (Colonist and Pioneer games ran much longer: Standard 3 Colonist 38 → 68, 25 Pioneer 26 → 64), so
  it is Commander and Warlord only. *Doctrine audit* (Long haul 21, Warlord, balanced v each, 60 minutes): balanced 9.1
  → 11.2, raider 10.6 → 9.3, turtle 11.0 → 5.7, tycoon 16.4 → 5.4, all colony 1 as before; rusher 19.1 (colony 1) →
  28.5 (colony 2).
- *Still open:* Long haul 7 and 21 now draw. Far roads still wait for a free Worker (no "pave this first" for the rival).

**The owner's calls (Dec 3 2026):** the rival's container yards (branch containers-ai, 5dec15a) stay held until re-tested
on the new main; container loading times stay as they are (`CONTAINER.loose` 0.06 s, `lift` 0.18 s); the far-site fix
was tried and dropped (above).

## Work under fire and Collect crates under fire (built Dec 2 2026, the owner's Horde ask)

The owner, in Horde: "there needs to be a way to force a worker to collect goods or build or repair stuff even when
enemies are around as i am under constant attack", and "a way to make either war bots or haulers collect dropped
supplies even under fire as the murmur drop lots of nice goods". Built (see README, Work under fire):
- **Work under fire** on a site's or building's panel (U), and **Work under fire: everywhere** in the Workforce panel.
  Workers build, repair and run it, Haulers bring and fetch its goods, Workers sheltering in storage come out for it;
  routes still go round danger where they can; robots can die (one message a minute).
- **Collect crates under fire** (Workforce panel, or any rally flag's panel; one setting for the colony): Haulers fetch
  crates with enemies about, and warbots on a flag carry crates home mid-fight, one each, up to half the squad, not
  stopping to shoot on the way.
- **Measured** (Horde, Hard, three defence sites 7 to 13 tiles toward the Maw placed at minute 14, goods in; seeds 4242
  and 77): without, done at 135 / 135 s and the third destroyed at 146 s; 27 / 29 s and the third still at 48% after 8
  minutes (the colony fell). With it on the sites: 24 / 19 / 43 s and 19 / 24 / 30 s, no robot lost either game.
- **The rival** (Commander, Warlord: `aiUnderFire`): its Command Base, or a fort or gun within 12 tiles, below 60% armor
  with enemies within 8 tiles is put up for repair at once and worked under fire, with its defence sites there, two at
  a time, never under an enemy gun but the Command Base's, with 5 Workers or more, and it stops for 90 s after losing 3
  Workers under fire in a minute. In AI games it sets it 1 to 8 times a game. *The 27-game set*: Settler to Colonist
  (16 games) can't change (gated; Standard 7 Settler checked identical); the 11 Commander and Warlord games (main at
  5602d33 → after): the same winner in all 11, median 13.85 → 13.54 minutes, mean 14.50 → 14.27 (Standard 7 Commander
  16.7 → 23.4, Standard 21 Warlord 20.2 → 10.7: the defender holds longer, or the attacker's base does). *Doctrine audit*
  at Commander (Standard 3, 11, 21; turtle v raider, rusher v tycoon, 60 minutes): 4 of 6 the same; on seed 11 both
  flipped (turtle now beats raider at 18.7, raider won at 21.5 before; rusher beats tycoon at 26.9, tycoon won at 28.2).
  At Settler a doctrine game is identical.
- **The owner's calls (Dec 2 2026, as recommended):** Horde starts with Work under fire off (one key per site); no
  drag-a-box area version for now (the colony-wide crates switch and the flags' areas cover it); the U key toggles it
  only while a building's panel is open, else it opens Your robots. The rival's flags and Haulers still don't use
  Collect crates under fire (their loot rules were tuned on their own).

## Bombers that wait to load: Airfield Fuel and Ammo (fixed Dec 1 2026, from the owner's Versus save)

The owner: bombers "take forever to load up and go strike; even when a fuel line is connected they don't load any
fuel". Traced on their save (Warlord, 4 colonies, minute 116; Airfield 50 tiles from the Command Base, two bombers, a
napalm strike waiting 629 s for 6 Fuel). Four causes, all fixed:
1. **An Airfield was plain storage to a pipeline**, and storage never pipes Fuel to storage: their pipe joined the
   Airfield to the Command Base and a new Refinery, and brought it nothing (the Refinery's Fuel went to the Command
   Base). It is now a Fuel user like a Mooring Mast: piped Fuel fills it up to what it keeps, it gives none out, and it
   has **Pipe Fuel to it**. The rival pipes an Airfield with planes within 20 tiles (Fuel Stations: 10).
2. **What an Airfield kept for its planes was anyone's**: Tankers brought it Fuel and other Tankers carried it straight
   back out to Fuel Stations (seen four times in ten minutes on the save). Now held (`planeHeld`; a Mast's and a
   Launch Pad's too).
3. **Its Fuel and Ammo were a supply order's last turn.** With a plane waiting on the ground for them they now come as
   urgently as a Bot Foundry's parts, and a long run of its Ammo doesn't wait for a Freight Truck. What it keeps grows
   to what the waiting planes need (two napalm sorties at once).
4. **The Ammo Factory's stock limit counted locked Ammo**: three Command Bases' guard reserve (30) was past its limit of
   24, so it never ran again, and the Airfield sat at 4 Ammo for good. A stock limit now leaves out what Command Bases
   keep for guards and Airfields for planes, and its status says so.
The bomber's (and Cargo Plane's) status says what it waits on: "waiting for Fuel at its Airfield: 2 of 6, coming by
pipe / a Tanker is bringing 4 / every Tanker is busy / no Tanker / no Fuel in storage".
**Measured on the owner's save** (headless, from the save's moment): the waiting napalm strike took off at 168 s → 71 s;
a bomb strike ordered at once 209 s → 23 s. Ordering a strike whenever a bomber was home, for 15 minutes: 1 sortie →
14 (waits 23 to 158 s, median about 57 s). Left alone after the first sorties, the Airfield's Fuel refilled to 12 and
stayed (before: 0 to 7, Tankers carrying it off), and its Ammo went 4 → 12 in three minutes (before: 4 for good). (The first napalm still waits about a minute: the colony had no Fuel in storage at all,
and a new Refinery's Fuel reaches the line's Fuel Stations and Generators first.)
**The 27-game set** (main at 96d6845): 15 / 12 / 0, median 20.95, mean 23.64 → the same winners, median 20.95, mean
23.82; 23 games byte-identical, four changed late (each after the rival's Airfield was up): Standard 3 Pioneer 41.9 →
46.2, Standard 11 Pioneer 33.7 → 35.5, Long haul 11 Colonist 57.5 → 55.1, and one Settler game, Standard 7 Settler
54.2 → 55.2 (traced: at 38 minutes the rival's Airfield got its Fuel by pipe, 12 instead of 11).
*Doctrines* (Long haul 21, Warlord, a Steward against each, 60 minutes): every game byte-identical (they end by 21
minutes, before a rival's Airfield).
Open for the owner: the first napalm on a Fuel-starved colony still waits behind the Fuel Stations on the same line (a
bomber waiting could take the pipe's Fuel first; built Dec 1 2026, below). The guards' Ammo reserve still isn't lent to
an Airfield (settled Dec 1 2026, below: a Command Base keeps none unless you ask).

## Pipes and the Command Base's Ammo (built Dec 1 2026, as the owner approved)

Three changes, the owner's asks after the bomber fix:
1. **A plane waiting for Fuel takes the pipe's Fuel first** (`pipeUrgent`). While a plane at an Airfield (or an Airship
   at a Mast) waits on the ground for Fuel to take off, its pipeline feeds it before the Fuel Stations and Generators on
   it; every line does that before the rest, since lines share storage (a Command Base piped three ways is on three
   lines). Otherwise the order is as before.
2. **Storage shares Fuel along a pipe** (the owner: "pipelines move fuel between buildings as long as those buildings
   can accept fuel"; `pipeStores`). After what burns Fuel: a store short of its Fuel supply order is filled from the
   others' Fuel beyond their own orders (and then sent no Tanker while they can cover it); then plain storage (Command
   Base, Depot, Drop Outpost, Crawler, Port, Rail Station) evens out toward the emptiest while two differ by more than 4
   (`PIPE_EVEN`), at most half the gap a step, so it can't swing back. Never past a Hold at most, never an Airfield's,
   Mast's or Launch Pad's reserve. Calls made: a **Fuel Tank** fills first as before and is left out of evening out (it
   is the line's reservoir: otherwise a Refinery's Fuel would go into the Tank and straight out to the Command Base);
   **Crude** is unchanged (it only matters at Refineries, which already draw it from any store on the line).
3. **The Command Base keeps no Ammo unless you ask** (the owner: "seems like a waste most of the time"). It used to ask
   for and lock 10 for its guards; now **Keep Ammo here** on its panel (`b.ammoKeep`, `ORDERS.ammoKeep`, −5 / +5 up to
   40, 0 by default) holds what you set, locked as before (no supply order, Airfield or other storage takes it, a stock
   limit doesn't count it). Its guards reload from whatever Ammo is there; guards inside under half a load with too
   little there (and not covered by Keep Ammo here) get 2 each, up to 10, brought first, like an empty Fuel Station's
   Fuel (`guardsShort`; `tools/guard-ammo-test.js`: 4 dry guards, the first Hauler trip goes to them, all reloaded in
   17 s). Calls made: **Drop Outposts and Crawlers keep their 4** (forward bases far from storage, where the reserve is
   what their guards live on; the owner spoke of Command Bases only); **Outposts, Keeps, Bunkers, Barracks** were
   never locked this way (they ask 2 a warbot inside) and are unchanged. **The rival keeps its 10** (`AI_LANDER_AMMO`,
   set from the start and whenever it has none: a colony handed to it), so its defence doesn't weaken. New goal in
   **Supply Lines**: Hold Ammo at your Command Base.
**Measured on the owner's save:** its three Command Bases held 30 Ammo locked, no guard in any of them; now none
locked (what a stock limit counts: 0 → 30). The waiting napalm strike took off at 40.5 s → 16.5 s (today's main; the
71 s above was before the later fixes). Ordering a strike whenever a bomber was home, 15 minutes: 14 sorties → 15,
median wait about 63 s → 53 s (Ammo, not Fuel, is now what most of them wait for).
**The 27-game set** (main at 7848a0b, 75-minute cap): 18 / 13 / 0, median 18.22, mean 22.16 → the same; 26 games
byte-identical, one changed late (Long haul 11 Colonist, 55.08 → 55.13). *Doctrines* (Long haul 21, Warlord, a
Steward against each of four, 60 minutes): all four identical. (A first try kept the rival's 10 as a supply order on
its Command Base; that made it order a Freight Truck at once and changed every game, so it is a setting of its own. A
second applied the guards' urgent Ammo to the rival too: Standard 11 Settler went from a win at 26 minutes to no
winner in 75, so a Command Base whose Keep Ammo here covers its guards asks as before.)
`tools/pipe-fuel-test.js` (storage to storage, no swinging over three and four minutes, Hold at most, reserves, a waiting
bomber first on a line with four dry Fuel Stations and Generators: 1.4 s, never before), `tools/guard-ammo-test.js`,
`tools/bomber-supply-test.js`.
Open for the owner: the rival rarely has two stores on one pipe, so storage sharing almost never runs for it (the set
shows it); and the Airfield's own Ammo now waits on the Ammo Plant rather than on the guards' reserve.
The owner's calls (Dec 1 2026, as recommended): the rival keeps its 10 Ammo at its Command Base; Drop Outposts and
Crawlers keep their 4.

## Workers based at a Depot (built Dec 1 2026 as the owner approved; the owner's calls made)

The owner's problem: on huge maps with far Outposts and bases, Workers trekked from the main base to every far job and
back, and big jobs at home pulled them back. Built (README, "Workers based at a Depot"; `tools/depot-workers-test.js`,
`tools/depot-workers-audit.js`): a Depot's **Keep N Workers here** (− / +, 0 to 12, 0 the default); based Workers wait
in it, take jobs within 16 tiles of it, charge at a Fuel Station near it, are replaced when lost and released when N is
lowered or the Depot is lost; new goal in **Long Haul** (Industry and Trade).
**Measured:**
- *Scripted* (a flat field, the Depot 40 tiles out with a Fuel Station by it; 6 Workers; every 30 s for 6 minutes two
  sites at home and one by the Depot): the far sites' wait, goods in to finished, mean 45 s (the first three 88 to 121 s)
  → 22 s with 2 based (max 24 s); the home sites 27 → 27-28 s. With 10 Workers and one home site a step: 43 → 22 s.
- *Rivals, forked* (Long haul seeds 3, 7, 11, 21, Huge, rough 2, Commander and Warlord: each game played until a rival
  first had Workers based at a far Depot, saved, then 12 minutes twice, with and without): the sites within reach of
  that Depot finished 26 (in) vs 20 (out), wait mean 58 s vs 77 s; all sites 20+ tiles from home 84 s vs 98 s (46 vs 45
  finished). Per game, near / far: seed 7 104 vs 164 / 143 vs 150; 11: 27 vs 55 / 58 vs 72; 3: 47 vs 64 / 73 vs 93; 21:
  58 vs 31 / 70 vs 89 (there fewer near sites were finished without: 3 against 5).
- *Whole games* (`depot-workers-audit.js`, Long haul Huge, 40 minutes): a game changes as soon as one Depot site goes
  up, so single games are noisy (seed 11 Commander: colony 2's far sites 77 → 60 s, colony 1's 69 → 73 s).
- *The 27-game set* (75-minute cap; main at 29da926): 14 / 13 / 0, median 25.65, mean 24.0 → 14 / 13 / 0, median 25.65,
  mean 23.75; the same winners. Changed: Standard 11 Warlord colony 2 at 11.99 → 8.88, Long haul 11 Warlord colony 2 at
  30.53 → 26.86, Standard 3 Warlord 5.24 → 5.26; every Commander game and the Settler, Pioneer and Colonist games rerun
  (Standard 3 and 21 Settler, 11 Colonist, Long haul 11 Colonist) the same to the second (below Commander nothing new
  runs).
- *Doctrines* (Long haul 21, Warlord, a Steward against each, 60 minutes): Warden, Salvager, Architect the same to the
  second, Steward 9.09 → 9.07; against the Herald the winner changed: the Herald at 17.76 → the Steward at 16.63.
Calls made, for the owner:
- **Reach 16 tiles** round the Depot (`DEPOT_CREW.reach`): about two Outposts' land. Bigger and based Workers walk far
  again; smaller and the jobs round a base fall outside it.
- **Urgent rule**: a based Worker leaves its reach only for a repair or a High-priority site or building, and only when
  every Worker on that ground is based somewhere. A Normal site at home with only based Workers waits (the Depot panel
  and Workforce panel show where they are); raise it to High, or lower a Depot's number.
- **Where they come from**: the nearest free Workers; with none free, the game frees one off the least useful building
  as it does to keep builders free (based ones don't count as free for building at home). Based Workers are never
  "spare" (Recycle spare Workers and the rival's scrapping leave them be).
- **The rival** (Commander and Warlord only; Settler to Colonist unchanged): it had no Depots out far, so it now puts one
  by its busiest far Outpost (22+ tiles out, 2+ sites or staffed buildings round it; at most 3, one at a time) and bases 2
  there (3 while 3+ sites wait), at most a third of its Workers, none below 7 Workers.
The owner's calls (Dec 1 2026, all as recommended): keep the urgent rule, the fixed 16-tile reach (no per-Depot
setting), and freeing a Worker off the least useful building; the doctrine audit's flip (the Steward now beats the
Herald, 16.6 min, where the Herald won at 17.8) is accepted; no Keep N on Outposts for now.

## Troop Carriers (built Dec 1 2026 as the owner approved; the owner's calls made)

The owner's problem: on a huge rugged map, 30 to 40 warbots in Army Groups crossing long distances in single file on
winding mountain roads was "extremely slow and cumbersome", and "I don't want to have to do everything manually". Built
as approved (README, "Troop Carriers"; `tools/troop-carrier-test.js`, `tools/troop-carrier-audit.js`): a Barracks'
vehicle bay holds 3 Troop Carriers (8 army robots each, army only); Army Groups ride them on their own when the game's
timing of walk against ride says it is clearly quicker (recruits marching out and recalls home too); carriers never drive
into enemy guns, warbots or the Murmur, let the group out short of them, and let everyone out where they are if danger
turns up on the way; a per-group **Ride carriers** switch; manual control optional (right-click a carrier, Drive
somewhere); the Commander and Warlord rivals use them; new mission **Motor Pool** (War).
**Measured** (against main at 0598d57; the code at 2473bd6):
- *Scripted* (`tools/troop-carrier-test.js`; Long haul Huge, a plain road 78 tiles): 24 warbots 49 s walking → 37 s riding;
  18 warbots and 6 Bulwarks 65 → 43 s. 15 tiles: they walk. No carrier lost in any check but the one destroyed on purpose.
- *A real game state* (an AI-vs-AI game played to the given minute, then a Barracks with 3 carriers and a group of 24, every
  4th a Bulwark, given Defend area along the way to the rival; time until 75% of it stands within 8 tiles of the flag):
  Long haul 11 Huge Rugged, 80 path tiles (61 of them road): walking 95 s → riding 57 s (24 warbots: 94 → 58).
  Long haul 21 Huge Rugged, 110 tiles (9 of them road; enemies about): 50% there 178 → 136 s, but 75% 179 → 208 s: the
  convoy saw enemies ahead and let them out short, and the rest walked and fought. Standard 25 Immense Rugged, 100 tiles:
  132 → 140 s: an enemy warbot came within 8 tiles of the convoy as it set off, so it let them out at once (safety first,
  costing 11 s). No carrier and no rider lost in any of them.
- *Rivals* (`tools/troop-carrier-audit.js`, 60 minutes, both colonies at the level; Long haul 11 and 21 Warlord, 11 and 7
  Commander, Huge Rugged; Standard 11 Warlord and 25 Commander, Immense Rugged): 9 carriers built, 4 rides (15 riders),
  2 of them let out short, **0 carriers and 0 riders lost** in about 4.7 hours of game. They use them little: a rival
  needs a Barracks (colony 1 of Long haul 11 never got one), its marches are small squads drawn from several garrisons,
  and most march routes run past Murmur nests or into the foe's guns, so the drop comes early and riding is rarely a fifth
  quicker. Results moved where carriers were built (any change to a rival's build order changes the game): Long haul 11
  Warlord colony 1 at 40.6 → colony 2 at 48.6; Standard 11 Warlord colony 2 at 22.0 → colony 1 at 11.3; Standard 25
  Commander colony 1 at 22.2 → undecided at 60; the other three the same winners.
- *The 27-game set* (75-minute cap): 15 / 12 / 0, median 20.9, mean 23.6 → 14 / 13 / 0, median 25.6, mean 24.0. One
  game changed: Long haul 11 Warlord, colony 1 at 20.9 → colony 2 at 30.5. **Every other game the same to the second**,
  every Settler game included (the Standard bases are under 50 tiles apart: no carriers).
- *Doctrines* (Long haul 21, Warlord, a Steward against each, 60 minutes): the same winners; against the Steward 9.09,
  the Salvager 5.69 and the Architect 5.39 the same; the Herald colony 2 at 20.83 → 17.76, the Warden colony 1 at 15.99
  → 13.19.
Calls made (the owner can change any):
- **Numbers**: 3 Alloy and 3 Chips (3 rounds, like a Bulwark), hp 22 (a Road Train 14, a Bulwark 30), about twice a
  warbot's pace on any road (it is light: no `TRUCK_ROAD` penalty on concrete, which made it barely faster than marching
  warbots there), Express lanes at the trucks' 4.5×, open ground a little faster than a warbot (0.55 of its speed). It
  rides when the ride takes 80% of the walk or less and saves 12 s or more; 28 tiles at least.
- **Safety over speed**: the drop is cut 2 tiles before the first tile on the carriers' own route that an enemy gun
  reaches or enemy robots bite, then backed off till nothing is within 2 tiles; on the way the convoy watches 12 tiles
  ahead, and an armed enemy robot (or roaming Murmur) within 8 lets everyone out at once. A Murmur nest on the only road
  through a valley cuts rides short there (the group walks past it), and a march into a rival's base is let out at the
  edge of its guns, by design.
- **Barracks only**: carriers live in a Barracks' bay and come home to it; a rival with no Barracks has none (a Warlord
  on Long haul 11 wanted one from 6 minutes and, its sites full, never put it up: an old limit, not new).
- **The rival** (Commander, Warlord) orders one at a time, only with an army of twice its threshold and a carrier's parts
  to spare: ordering two at once took a Warlord's Chips from its Foundry for minutes (Long haul 11). Settler to Colonist
  never build them.
The owner's calls (Dec 1 2026, all as recommended): the rival's use stays as it is for now (revisit once its marches
are bigger); speed and cost kept (at a plain truck's pace the walk-or-ride check almost always said walk); Workers ride
the train passenger car, not road carriers; no escorts (none lost).
- **Art**: done (Dec 1 2026). Three directions; the owner picked B, "Drover" (a troop carrier, not an armoured
  vehicle), reworked to read apart from the Freight Truck (dark olive canvas, a team band down the roof, the rider lamps
  on it, six evenly spaced wheels, a brush guard) and installed (ART_GUIDE, "The Troop Carrier"). Open: its own
  headlight image (it borrows the truck's beams, the same cab) and a Barracks drawing with the bay built in.

## Train cars: passenger/troop car and Tank Car (built Dec 4 2026 as the owner approved; calls made, open questions)

**Built** (README "Train cars", How to play "Train cars", `tools/train-cars-test.js`, Iron Road's new last-but-three
goal). The owner's words and questions are kept below. Calls made (the owner can change any):
- **Fitted like armor**, on the train's panel (**Fit a Troop Car**, P, 6 Alloy 4 Chips; **Fit a Tank Car**, K, 5 Alloy 4
  Cement), coupled on at the next station it stops in (12 s). One of each to a train, one on order at a time, **each in
  place of a goods wagon** (56 → 42 → 28 goods; boxes 7 → 5 → 4). A train keeps carrying goods with either or both.
  **Recommend** keeping it; open: no way to take a car off yet (worth adding if players want to switch a train back). Added Dec 5 2026: **Take off** (now **Remove**), half the cost back (see "The Streamliner and rail raids").
- **Who rides:** Army Groups (any order but a Raid), recruits, recalls, a rival's marches; **Workers** setting off for a
  far site, a far building to staff or repair, and a based Worker going back to its far Depot. The same rule and
  numbers as the Troop Carrier (28 tiles, a fifth quicker and 12 s saved), riders walking to the station nearest them,
  getting off at the one nearest where they're going. **Job choice stays by the walk**: the nearest Worker by walk gets
  the job, and only then is the ride checked (simplest; weighing rides into the choice would mean timing a ride for every
  candidate). The group's **Ride carriers** switch covers trains too.
- **The train comes for them:** only a train with nothing aboard (idle, or on its way to a pick-up, which is called off);
  a ride still boarding takes more riders with seats left. Rail signals keep it apart from freight as ever.
- **Safety:** no ride from or to a station in danger or along a line through danger; on the way, danger 12 tiles ahead or
  an armed enemy within 8 and it stops on the line and lets them out (stopping at the last safe station would need a
  second route plan; the walk on is short either way). Riders die with the train.
- **Tank Car:** 24 (a Tanker 10), one liquid at a time, beside the goods; pumped (no handling time, never boxed: the
  containers rules leave it out, and riders aren't cargo). A line with a Tank Car stocks Crude and Fuel like any good
  (the far station keeps twice what its buildings hold, the home station keeps that), spare Crude and Fuel go home, and
  Tankers leave those runs to the train; on such a line Fuel Stations and Generators touching a station get Fuel by
  conveyor. A loaded one explodes when destroyed (BLAST.tankcar: 0.9 + 1.1 tiles × how full, 6 to robots, 4 to
  buildings), with chain reactions.
- **The rival** (Pioneer and up, on its own line): a Troop Car once three rides would have paid had it had one (checked now and then as if a train with one were coming), a Tank Car
  where two or more of the buildings the far station serves burn or refine Crude or Fuel (or a load waits there), each only with its cost
  and a little more to spare. See "Measured" for how often it does.

**Measured** (main at a344ce3 → this):
- *Scripted* (`tools/train-cars-test.js`, a 77-tile line): a Worker sent to a site 70 tiles off 141 s walking → 36 s by
  train; an Army Group of 24, 62 → 38 s (all 24 aboard); with an enemy gun over the far station no ride is offered; enemy
  warbots on the line mid-ride: the train stops and lets them out, none lost; a train destroyed with 12 aboard takes all
  12; a far station with a Fuel Station beside it gets its Fuel by Tank Car, no Tanker.
- *Big maps* (`tools/troop-carrier-audit.js`, Standard Immense and Long haul Huge, Rugged, seeds 3/7/11/21/25, Commander
  and Warlord, 75-minute cap): 3 draws, 3 games of 55 minutes or more, mean 36.2 → **the same, every game to the second**.
- *The 27-game set*: 1 draw, mean 25.91 → the same, every game to the second; doctrines the same; `tools/rail-audit.js`
  (Long haul 11, Colonist, 45 minutes) the same as main.
- **How often the rival used them: never, in these 47 games.** Its Long haul lines run 10 to 19 tiles between the
  stations, too short for a ride to beat walking (a first version that fitted a Troop Car on any line of 12 tiles or more
  took 473 ride checks in one game and accepted none), and its far clusters have no Fuel Station or Generator to stock.
  Two earlier versions that fitted cars anyway did harm: the cars cost Alloy the rival never has spare and a wagon of
  goods each, and moved little (a Tank Car carried 9 Fuel in 50 minutes; a Troop Car 1 Worker, let out short), and Long
  haul 25 Commander went from colony 2 at 50.4 to a draw. So the rival now fits a **Troop Car only once three rides would
  have paid** (it checks as if a train with one were 30 s off) and a **Tank Car only where two or more buildings round the
  far station burn or refine Crude or Fuel** (or a load of it waits there): it will use them where they pay, and leaves
  its trains whole where they don't.
- **Owner:** for the rival to use the Troop Car for real, its railways would have to change: a longer line toward the
  front (its marches) or to far Outposts and sites, not just to its nearest busy cluster. **Recommend** that as its own
  job (rival railways to the front, then Troop Cars on them), measured on the same sets.
- **Tried, Dec 5 2026, and dropped by the owner's call ("do C").** Four versions had Commander and Warlord lay a second,
  longer line (24–34 tiles) to a far fort on Huge and up and Long haul, one also fitting a Troop Car at once. Not one ride
  paid in any game (Long haul 7 and 21 Warlord, 75 min): a train does about 4.1 tiles/s against 2.0–2.4 on a road, so with
  the walk to the station, the wait and boarding a ride only wins past about 60–70 road tiles, and the rival's home
  ground (base plus forts 30–45 tiles out, all on roads) is smaller than that; its long trips are marches through enemy
  country, where no line would last. The fitted Troop Car went unused and the game stayed a draw. **Decided:** the rival's
  trains stay freight; it keeps the rule above and fits a Troop Car only if rides would ever pay. Still open if wanted
  later: (a) quicker rides (shared with players' Troop Carriers), or (b) a rival that gathers at home and sends its army
  by rail to a forward station. The work is kept unpushed on a local branch (`rival-rails`).

Two new cars for the Freight Train, approved by the owner to be built together (the original note):

**The passenger / troop car.**

"I definitely want to add a train car version later so an entire 24 unit army can be transported quickly by rail too."
And (same day): "trains should also be able to carry worker bots when we add the car for war bots so they can more
easily move around the network and it will make trains more useful." So: a **passenger / Troop Car** for the Freight
Train seating up to **24**, **army robots and Workers alike**, boarding and getting off at Rail Stations by the same
automatic rule as the Troop Carrier: whoever's walk would be clearly slower than walking to a station on the line,
riding to the station nearest where they are going and walking on from there, rides. For the army: an Army Group (or a
march, recruits, a recall). For Workers: those heading to far jobs (a far site, a far building to staff or mend), Workers
based at a far Depot going out, moving round the network. The same safety (the train never runs into an enemy gun's reach
or warbots on the line: it stops short, at the last safe station or on the line, and lets them out), a per-group switch
for the army, riders lost if the train is destroyed. (The road Troop Carriers stay army-only for now, as agreed.)
Questions for then: fitted at a station's rail yard like armor (a car in place of a goods wagon) or a train of its own;
whether a train with a Troop Car still carries goods; how it shares the line with freight (rail signals already keep
trains apart); how Workers' job choice (by the walk) weighs a ride; and the rival's use of it on Long haul, where it
already builds railways.

**The Tank Car** (approved the same day). Today Crude and Fuel are liquids that only Tankers, pipelines, Tanker Ships and
Airships move (`LIQUID` in js/defs.js); trains carry none. A Tank Car lets a Freight Train carry Crude or Fuel between
Rail Stations, and stations holding Fuel then refill trucks and Fuel Stations round them like any store: rail becomes the
long-distance way to move liquids on huge maps. A loaded Tank Car explodes when destroyed, like a loaded Tanker or a Fuel
Tank (chain reactions included), so fuel trains are worth raiding and worth guarding. The rival should use it (its
Long haul railways first). Questions for then: a car fitted at the rail yard (like armor) or a tank train of its own;
how much it holds against a goods wagon's share; whether a train mixes a Tank Car with goods wagons and a troop car; how
station stocking (`farStation`, the line's automatic stocking) treats Crude and Fuel; and its look (ART_GUIDE).

## Fuel for a squeezed rival, step 2 (built Nov 29 2026; the owner kept all three calls the same day)

Built as the owner approved from *Surrender later, and Fuel for a squeezed rival* below (README, "Fuel crews first",
"Lean on Fuel", "A deadly road"). Pioneer and up; Settler unchanged.
- **Fuel crews first** (`crewFirst`, `fuelCrew` in `js/sim.js`): while the rival is short of Fuel (`P.fuelShort`), its
  Fuel Stations charge its Fuel makers' crews (a Bio Farm's Agribot, an Oil Pump's or Refinery's worker) first: the
  other robots inside wait while one charges. Only a rival's (`P.ai`): the player's stations still charge first come,
  first served (see Calls).
- **Lean on Fuel** (`AI_FUEL.lean`, `P.fuelLeanAt`, `P.fuelBackAt`): short for two minutes more with no Fuel maker's site
  going up, it keeps Workers for the buildings that have one or want one now and 2 more (one a site, 2 at most) and half
  the Haulers it wants (4 at least); its Foundry makes no more, and the rest are recycled once idle 20 s, until its Fuel
  (its stations' too) has stood at twice the short mark for 3 minutes. Its warbots charge free in their garrisons: the
  army lost nothing (the recycled parts went into warbots).
- **A deadly road** (`AI_TRADE_LOSS`, `b.lostN`, `b.aiDown`): a Terminal that loses 2 convoys within 10 minutes stands
  its route down for 10. Escort was already on for every rival's Terminal.
**Measured** against main at 12b30a4 (the final code 08cfc7a, before its docs):
- *Long haul seed 11, Warlord, squeezed* (its foe an AI working 1.6 times as fast): captured at 59.9 → **it captured its
  foe at 47.3**. After minute 25: robots flat (average, every 20 s) 14.8 of 44 → 1.6 of 39, Fuel Stations dry 62% →
  4% of the time, Fuel made from 25 to 45 minutes 97 → 119, moves every 10 minutes 3.2 → 5.8 (marches 1.7 → 4.0); its
  army at 30 / 40 / 50 minutes 27 / 14 / 6 → 24 / 27 / (won).
- *Seed 11 from its 35-minute save, the war on* (25 minutes): captured at 59.9 → still fighting at 60; robots flat 20.5
  → 1.0, stations dry 83% → 2%, moves every 10 minutes 2.4 → 6.8, its army at 45 / 55 minutes 5 / 2 → 15 / 20, convoys
  lost 4 → 2. *From its 40-minute save*: captured at 59.9 → still fighting at 65; flat 25.1 → 4.4, dry 95% → 26%.
  *From 35, the other side passive* (20 minutes): flat 25.9 → 1.7, dry 80% → 1%, Fuel made 45 → 142.
  Each alone, from 35 with the war on: crews first only, flat 18.4 and dry 83% (no help: with the stations empty there
  is nothing to give first); lean only, flat 1.3, dry 6%, and it captured its foe at 51. Lean does the work: fewer
  robots draw on the stations, so the Agribots find charge; crews first keeps them first in line while it's thin.
- *Seed 11 against other foes*: 1.4 times as fast, undecided at 70 (flat 23.7, dry 96%, 2 warbots from 50 minutes) → it
  won at 47.2 (flat 1.7, dry 3%, 34 warbots at 40, 10.4 moves every 10 minutes); 1.5, the same (it wins at 21.6, before
  Fuel matters); 1.7, captured at 37.2 → 40.8 (flat 23.8 → 15.6, dry 90% → 87%: squeezed that hard, it still runs dry).
- *The other squeezed seeds* (817697, 3, 7, 21, 25): the same to the second (no lean: their Fuel never ran short).
- *The owner's save, the player idle* (30 minutes): lean from about 11 minutes in, Workers 20 → 16, Haulers 12 → 6;
  Fuel made the same (37 → 36: its two farms give out, so nothing helps), robots flat 4.6 of 37 → 8.9 of 27 on average
  (the same Fuel shared by fewer, busier robots), its army 8 → 12 (the parts back). Handed to a rival AI (15 minutes):
  the same to the second.
- *The 27-game set* (75-minute cap): 15 / 12 / 0, median 20.95, mean 23.72 → 15 / 12 / 0, median 20.95, mean 23.64;
  every Settler game the same to the second; changed, same winners: Long haul 11 Colonist 58.9 → 57.5, Standard 21
  Pioneer 28.8 → 26.6, Standard 21 Colonist 27.2 → 28.7.
- *Doctrines* (Long haul 21, Warlord, a Steward against each, 60 minutes): the same winners and times.
Calls made (the owner, Nov 29 2026: keep all three as they are):
- **Crews first is the rival's only.** For the player it would be a hidden rule changing who charges when Fuel runs thin;
  their Fuel Stations are as before. Worth offering the player as a Fuel Station setting? Not now (owner).
- **Lean's numbers** (2 minutes, 2 spare Workers, half the Haulers, 3 minutes of Fuel back before it makes Workers
  again) are from these games. Ending it as soon as it wasn't short (making enough for the robots it kept) had it
  rebuild 15 Workers and recycle them again minutes later.
- **The deadly road stands the route down; it doesn't reroute.** The squeezed seed 11 Terminal still lost 2 convoys in 25
  minutes (each loss after a stand-down starts the count again).
Left for later:
- **Squeezed harder, it still runs dry** (seed 11 against a foe 1.7 times as fast): its farms lost, nothing left to make
  Fuel with. A breakout to soil or a seep, as there is to Ore? Not now (owner): rare outside these test games.
- **Idle robots burn nothing**, so lean doesn't stretch the Fuel when the farms themselves give out (the owner's save):
  it only helps when there is Fuel to share. Fine as it is.

## Bomber supplies (built Nov 29 2026, as the owner approved from the bomber audit)

The audit (`docs/vulcan-strike-readiness-audit.md` on the codex branch) found a strike waiting minutes with the goods
in the colony. Three fixes: **Fuel never waits for a Freight Truck** (the long-run hold-back now applies only to what a
truck can carry; a Tanker on the route still takes liquids first); **automatic bomber picks** (Strike: tap a target, Bomb
it, Napalm) send a bomber whose own Airfield can launch it now (`sortieShort`, the same check it takes off by), else
the one least short, and say what it waits for and how much is on its way (a bomber picked by hand is unchanged); and
a bomber **waiting for Ammo while the Command Base holds only its guards' 10** says so (the rule stays).
**Measured** (`tools/bomber-supply-test.js`, Standard seed 25, Airfield 12 tiles out, 80 Fuel at base): Fuel 1, Haulers
only 8.9 s (8.9 before); Fuel 1 + Freight Truck 8.9 s (never before, 120 s watched); + Tanker 12.9 s, by Tanker (the
same); Fuel 0 + Freight Truck 10.1 s (never before: one Fuel came, then none). A far Fuel Tank was stuck the same way
(never → 8.9 s); a Generator and a Fuel Station weren't (their Fuel isn't a supply order) and aren't changed. Cement
on a 12-tile run still waits for the truck. **The 27-game set** (main at 9155ae4): 16 / 11 / 0, median 20.9, mean 24.8
→ the same, every game byte-identical: the rival brings its Fuel by Tanker, so the stall never touched it. The rival
builds one bomber, so its pick (`aiBomber`) has no choice to make and is unchanged.
Open: a Command Base at its reserve still starves an Airfield of Ammo by design; if bombers often wait on it, a
"lend the guards' Ammo to the Airfield" switch could be offered (not built; the owner's call).

## Workers choose jobs by the walk (built Nov 29 2026, as the owner approved)

Workers (yours and the rival's) took the straight-line-nearest job with charge 30 plus half a point a straight tile, so
one just over a ridge walked the long way round and ran flat. Now a site, a building to run or a repair goes to the
idle Worker with the shortest real walk (`walkTimes`, js/path.js: round cliffs and water, roads five times quicker) that
has the charge to walk there and on to the nearest charger it could use; the walk-nearest that could on a full charge
goes to charge first; a site out of everyone's reach says *too far to walk to and back on a charge*; a builder or
repairer heads back with the walk's charge left (`task.back`, saved and hashed). Searched afresh each dispatch pass from
the job's tile, bounded (a full charge's walk, 40000 tiles a search, 160000 a pass), nothing cached: the same on every
machine. Haulers already rank by their planned route's time (`cargoPickupTime`) and were not running flat (0 to 1 in
the measurements below), so they are left as they were. README "Batteries", How to play, the guide, the Recharge
mission's intro; `tools/walk-dispatch-test.js`.
**Measured.** The test's ridge (a site 4 tiles over it, ~147 s' walk round): before, the Worker over the ridge went, ran
to 0 and built it at 212 s; after, the one 10 tiles down its own side went and built it at 29 s, nobody below 50%. One
Worker at 60% with the far site first in the queue: before it went there (down to 15%); after it built the near one,
charged, then the far one, never below 28%. Huge, 4 rivals, rough 4, 10 minutes: 37.5 → 36.8 ms a tick, dispatch 5.0 →
4.9 ms a tick (the same). The owner's Long haul save, 15 minutes, player idle: the rival's Workers 18 → 18 before and
after (none lost); the batteries that hit 0 are Workers staffing buildings with no Fuel to be had and ones turned away
from dry Fuel Stations, the same kind in both (6 events before, 8 after), none out on a walk to a far job.
**The 27-game set** (main at 6af9e55 → 85e8078): colony 1 / colony 2 / undecided 19 / 8 / 0 → 15 / 11 / 1, median 20.7
→ 23.1 minutes, mean 22.6 → 24.8 (decided games); every game changed (any change to dispatch reshuffles these computer
games), Standard 7 Settler went undecided at 75. The colonies' economies are the same on average: buildings 26.6 → 26.8
at 10 minutes and 36.5 → 36.4 at 20, army 8.2 → 7.9 and 11.2 → 10.9. **Doctrine games** (Standard 25, the Architect
against each, both ways, 40 minutes): 6 undecided → 3; the Raider still wins both against the Architect, the Tycoon and
Turtle split, the Rusher won both before and splits now.
Calls left for the owner:
- **A site past everyone's walk and back on a charge is left waiting** (it says why) rather than a full Worker going
  anyway and running flat. Recommended as is: a road or a Fuel Station nearer brings one, and Call a builder still sends
  one by hand. If you'd rather a full Worker always went in the end, that's a one-line change in `walkPick`.
- **Paving, crates and a Ramp site keep their old picks** (paving already checks its walk back, `paveShort`).

## Saves are the game exactly (fixed Nov 29 2026: what was found, calls made)

A multiplayer catch-up or rejoin loads the host's save on another device, so a loaded game must hash (`hashState`) as
the one it came from and play on in lockstep with it. On main it didn't always:
- **The dead not yet swept.** Buildings and robots that die stay in `S.buildings` / `S.bots` (marked `dead`) until the
  sweep every 15 ticks (`simStep`); `hashState` counts them, a save left them out. A save at any other tick with a death
  in it hashed differently once loaded (a Long haul game at 6.29 minutes, one dead robot). The multiplayer snapshot is
  taken at whole seconds (on a sweep tick), so lockstep itself was spared, but saves from the menu, slots and restore
  points were not. Now a save keeps them, in their places; the load leaves them off the map (`byId`, `bAt`).
- **The land worked out again on load.** `deserializeGame` ran `computeTerritory`: where the saved land wasn't what a
  fresh count gives (a tie keeps whoever held the tile; land not yet counted again after a change, as with a mission's
  `preBuild`), the loaded game differed at once (the note under Logistics gaps). Also run every load, and changing a
  current game: a person's Bot Foundry set back to `off`, the Mass Driver rules of Nov 28 and the Trade Posts' ground.
  Now a save carries `exact: 2` (`SAVE_EXACT`) and such a save is taken as it is; older saves still get all of those.
- **A Bulwark's cover** (`covIds`, a Set rebuilt each step) was written as `{}`: dropped as it loads.

`node tools/save-hash-test.js` (about 15 minutes on a busy machine): Standard, the Murmur on, Long haul with a railway
and Freight Trains running, Tidal flats, The Graveyard, Long Haul 2v2, a `preBuild` setup and the owner's own older
Long haul save; at off-sweep ticks and at a tick with the dead not yet swept, the loaded save hashes the same (saved and
loaded twice too), and loaded at the fork it plays on 1.5 to 3 minutes in lockstep with the un-saved twin; the same save
as the older version wrote it loads and plays. On main before the fix it fails the Long haul and `preBuild` checks.
Nothing in a game that isn't saved and loaded changed (AI-vs-AI games play as before).
Calls made, for the owner to confirm or change:
- **Older saves keep the old load** (land counted afresh, the Foundry and Mass Driver fix-ups), so they load as they
  always have; only saves made from now on load exactly.
- **Version counters** (`roadVer`, `planVer`, `pipeVer`, `territoryVer`) still step up on load: they only tell
  caches to start again, nothing in the rules or the hash reads their value.

## Rail on Long haul, and a Dropship that fetches stranded bands (built Nov 29 2026: calls made, open questions)

Two rival jobs the owner approved (README: "The rival" under rail, "Dropship", "The Graveyard"; How to play: Freight
rail, Space, The Graveyard; the guide; `tools/graveyard-test.js` 9, `tools/space-test.js` 12).
**Rail on Long haul** (`AI_RAIL_HAUL`, `aiRailSaving`, `P.railSave`). A first version saved goods in storage for the
stations, the track and the trains (aiAffordable leaving them alone, the Foundry resting): in war games storage never
filled (Long haul 3, Colonist: Alloy 0 to 6 for five minutes on end with the Foundry off; every bit went to sites, a
megastructure site, the Chip Fab and the Ammo Plant), so no line went down. Built instead: on a Long haul shape a far
cluster counts from 13 tiles (three working buildings, 14 tiles of track or more); the rival puts both stations up at once
as High-priority sites (not while its Command Base is under attack), lays the plan, orders its two trains as soon as the
home station stands, and for 10 minutes keeps back what the unlaid track and those trains' parts cost (no new
non-military site may take it, no second of anything costing Alloy goes up). Its Bot Foundry rests for it only with a
clear lead (8 or more, a quarter and 3 more than its rival's army), and the Ammo Plant and Chip Fab with it. The bot-limit
check is as before. **Measured** (`tools/rail-audit.js` war games, Long haul seeds 3, 7, 11, 21, 25 at Colonist and
Warlord, 75-minute cap; main at 6af9e55 before): before, no line in any of the 10 games. After: a line laid in 7 games
(10 colonies of 20), at 11 to 25 minutes (median 17.6); the short Warlord games mostly end first (11, 21 and 25
Warlord: none). **Used little:** trains carried loads for 2 colonies, 5 trips and 50 goods in all (Long haul 3
Warlord: 4 trips, 40 goods); the rest never carried a load before the game was decided. Probing showed why: the track takes 5 to 8
minutes to pay off in a war, and the far clusters a rival holds then are small (an Outpost with a Harvester and two
Farms; a Mine, two Fuel Stations and a Depot): their output mostly goes into the Depot beside the station, the far
station holds 10 to 20 goods, and its trains (three, on Long haul 11) stood idle at the home station for 14 minutes,
the far end never filling a load. No passing loop or double track was needed (no train waited at red), and the line's
collisions are as before (one robot hit in two games). **Winners:** the same in 9 of 10 (Long haul 25 Colonist: colony
2 at 39.2 before, colony 1 at 45.1 now); Long haul 11 Colonist, the 27-game set's, colony 1 at 72.8 → 36.8; 11 Warlord
the same to the second. The 27-game set's 25 Standard games can't change (the change is for Long haul shapes only;
Standard 21 Commander and 7 Warlord were run before and after and are identical).
**The Dropship fetches** (`orderFetch`, `fetchGround`; player and rival). For the player: pick warbots out on ground
no walk from the Dropship's pad reaches, then its panel's **Fetch the selected** (or Shift-click its Launch Pad to add
the Dropship and right-click; see the follow-up below): it flies out, lands beside them, they climb aboard (6 a trip, 40 s at most), and it lands them where you
tap, or tap its Launch Pad to bring them home (they go back to their posts). It is the old `squad` and `command` orders,
no new order: cheap, so built. The Graveyard mission's last goal teaches it (three warbots stranded on a wreck).
For the rival (`aiStranded`, `AI_STRAND`, The Graveyard only): every 10 s its army robots on other ground, idle or
under a flag that leads nowhere now, go for the nearest enemy building there; with nothing there to fight and no armed
foe, two or more standing 45 s are fetched by a parked Dropship (to a band it is gathering, else home); ones still idle
twice that long beside something they can't get at are fetched too. **The Graveyard sweep** (Medium, Normal, Capture,
seeds 1 to 12, 75-minute cap; main at 6af9e55): before P0 6, P1 5, 1 undecided (seed 8: 11 to 37 warbots each side
from 40 minutes on), decided games 25.8 to 66.0 (median 34.7; seed 1 stood still from 50 to 66 minutes, 35 warbots
against 14); after P0 6, P1 6, **none undecided**, 23.9 to 46.6 (median 32.2), and a Dropship fetched a band 6 times
in 5 games (seeds 2, 3, 6, 7, 10). Seed 5 (the stall in the brief) and seed 2 were already decided on today's main
before this (P0 at 35.6, P1 at 30.9); now P0 at 37.0 and P1 at 25.0. Seed 1: P0 at 66.0 → P1 at 45.8; seed 8: undecided
→ P1 at 38.7. Each seed's winner flips easily here (see the Graveyard section): the change is fewer stalls, not a side.
Calls made, for the owner:
- **Rail on Long haul as built lays lines that carry little in a war.** Keep it (the rival uses what the player has;
  it costs it a few Cement and Alloy and hasn't changed who wins), or narrow it to a rival well ahead, or go further:
  a far hub built round its station (its Mines and factories touching the station, joined by conveyor) so the trains
  have loads. Recommendation: keep it, and try the hub next if you want rail to matter in war games.
- **The rival's fetching is on The Graveyard only** (where the stalls were measured). Tried on The Ring and Orbital
  platforms and left off (follow-up below).
- **A fetched band goes home**, unless a band of its own is gathering; it is never flown straight at a target.

**Follow-up (Nov 29 2026, the owner approved both).** *Selecting a parked Dropship*, checked in Chromium (The Graveyard
mission's setup): a Dropship parked on its Launch Pad could not be clicked, click-cycled or box-selected (a robot inside
a building is skipped by `tapStack` and `onSelectBox`), so the tip "select robots and a Dropship together and
right-click" could not be followed; only its panel's Fetch the selected worked. Now (`parkedPick`, js/ui.js): a click on
the pad opens the pad, the same spot again the Dropship (on a wide screen the pad's panel usually covers that spot, so
**Shift-click on the pad adds the Dropship** to the selection, past the pad); a box takes it with Shift, or round the pad
with nothing else of yours in it. A plain box round army and base leaves it out: with it, a right-click on ground would
load six of them aboard and leave the rest standing. Box the stranded warbots, Shift-click the pad, right-click the pad:
fetched home (all 3 in the mission, 32 s). Other robots inside buildings stay unpickable. Gunships parked on a pad are
still unpickable the same way (their panel's buttons work); not changed here.
*`aiStranded` on The Ring and Orbital platforms* (Colonist, Capture, 75-minute cap, seeds 1 to 12, main at efb7605
before and after; `late-attack-audit.js`): **Orbital platforms: no change at all** (12 identical games, 9.2 to 34.8
minutes, none undecided, no fetch: its games end before a band is ever stranded). **The Ring: worse, and never a
fetch.** Before: P0 6, P1 5, 1 undecided (seed 10), decided 15.3 to 72.0 (median 35.7). After: P0 6, P1 5, 1 undecided
(seed 6, a new one: 1 warbot against 27 from 40 minutes on), decided 12.3 to 63.4 (median 25.7), **0 fetches** in 12
games. All the change is the other half of `aiStranded`: a band landed by Dropship in the rival's base and left holding
its flag (its `P.air` over) is sent at the nearest building, the Command Base, and takes it (seed 3: at 12.3 minutes
instead of 35.7; seed 5: 15.4 instead of 34.8). Seven of twelve games changed, two winners flipped, one stall cleared
(seed 10) and one made (seed 6). **Left off on both**: the Ring's games got much shorter with no fetching to show for
it, and on Orbital it does nothing. If the owner wants a rival's idle landed bands to press on, that is its own call
(with a home grace like The Graveyard's `aiGraveHomeShut`, or games on The Ring will often end by 15 minutes).

## A squeezed rival's overreach, and a rival that keeps fighting (fixed Nov 29 2026: calls made, open questions)

The owner (Long haul, Warlord, Steward): late on, the rival sent its Workers round mountains and through little passes
to build roads and Ore Mines deep in the player's land, they ran flat, and it became easy to surround. Then: games should
be a long, hard struggle against a rival that fights every minute, not one that peters out once squeezed.
**What the save showed** (minute 37, `tools/fixtures/long-haul-warlord-min37.json.gz`): the rival held the top 18 rows,
the player nearly all the rest. 11 of its 18 Workers stood flat out in the field (rows 52 to 72, half of them in the
player's land), a Mine site 67 tiles' walk away (24 in a straight line) had waited minutes with nothing delivered, and 77
tiles of road plan ran 50 to 80 rows deep. Played on 15 minutes with the player idle, it put an Outpost site at (13, 89),
74 tiles straight and 147 to 153 tiles' walk away in the player's half, eight times (the forward-Outpost push in
`aiThink`: "the reachable tile nearest the enemy base", reachable meaning within 10 tiles of its own roads, which crept
down the east edge; it ignored `P.avoid` and gun cover), and a Trade Terminal and the Mine again 70 tiles round; three
Outpost sites down that long road sat ten minutes with 2 Fiber "on the way" that never came (a Hauler turned back each
time, and goods on the way reset `aiHotSites`' clock); 5 Workers died flat at rows 37 to 46; it made one robot in 15
minutes (no Ore, and no Foundry or Fab standing at minute 37). Handed to a rival AI at the same level, the player's side
took the base in 15.4 minutes; raids had taken up the rival's core roads and its Kiln, Quarries, Smelters and Taps stood
cut off while its few tiles of Cement went to far sites (`aiRoads` linked sites before built buildings), so no Stone
reached the Kiln and no Cement came: goods piled up, Haulers idle.
**Changed** (README, "Where the rival's Workers can walk" and "Taking back what was taken"):
- `aiWalkMap`: a real walk from its Command Base, Fuel Stations, forts and stores (roads count half, round cliffs, never
  through a foe's land, buildings or gun cover), from the game as it stands (no state). Sites no further than 26
  (`AI_WALK.site`); far sites given up past 34 and road plans called off past 38 (`aiFarSweep`). Pioneer and up.
- The forward-Outpost push held to the same walk (gun cover open: the army goes with it), Commander and Warlord only.
- A site nothing reaches for five minutes while its goods lie in store is given up, goods on the way or not (Pioneer up).
- Cut-off working buildings get their roads before new sites (Pioneer up).
- `aiRetake`: a fort captured from a Commander or Warlord rival (`b.takenFrom`, `b.takenAt`, hashed) scores first in its
  attack and march choice for five minutes, while it stands at 40% armor. How to play says so (Rivals).
**Measured.** The owner's save, 15 minutes on, player idle: Workers 18 → 13 before (5 died flat), 18 → 18 after; sites
placed 33 (max walk 153, 13 outside its land, 17 given up) → 25 (max 88 by a path through the player's land, 8 outside,
10 given up); new flat Workers 6 → 4; its economy is dead either way at that point (no Ore). Handed to a rival AI: taken in
15.4 minutes before; 30+ (not taken in 30) with the walk fix alone, 12.2 with everything (that one is chaotic: whether the
attacker storms decides it). **Squeezed rival** (Long haul as the owner's game, size 2, rough 4, rich 2, savanna; colony 1
an AI working 1.6 times as fast, colony 2 a Warlord; 70-minute cap; seeds 11, 817697, 3, 7, 21, 25): the rival's end,
before → after: lost at 35.5 → undecided at 70; won at 25.3 → lost at 16.1; lost at 32.0 → lost at 65.9 (4.6 attacks, raids
and marches every 10 minutes after minute 25, none before; army 25 / 13 / 20 at 30 / 40 / 50 minutes); won 21.9 → won 20.2;
lost 11.2 → 11.3; lost 22.5 → 19.2. Two games became the long struggle the owner wants, one flipped the other way, three
are the same. **The 27-game set** (main at ab7dd2a): 19 / 8 / 0, median 22.9, mean 21.6 → 19 / 8 / 0, median 20.7, mean
22.6; every Settler game the same to the second; Long haul 11 Colonist: colony 2 at 42.8 → colony 1 at 72.8 (the
pre-Barracks winner, now after a far longer game); Standard 21 Warlord: colony 1 at 12.6 → colony 2 at 14.1; the rest the
same winners. (A first version held Settlers to the walk too: Standard 21 and 11, Settler, went undecided; their forward
push spot stood on a shelf only the enemy's side reaches.) Long haul Warlord with colony 1 holding from minute 25 (seeds 3,
7, 21): undecided at 75 → colony 2 at 23.2; 24.7 → 20.1; 9.1 → 12.4 (most end before the hold).
Calls made, for the owner:
- **The limits** (26 / 34 / 38 tiles' walk) are a guess from this save and the set. Workers' job choice now uses the real
  walk too, for you as for the rival (the owner approved it: "Workers choose jobs by the walk", above).
- **Settlers keep the plain rules** (no walk limit); Commander and Warlord alone hold their push to it and retake forts.
Open then, built since (see *The relentless rival* below): a squeezed rival with no Ore in reach had nothing to build an
army from, didn't fight its way out to Ore, nor answered a parked army sniping its core with more than its Flak.

## The relentless rival (built Nov 29 2026: calls made, open questions)

The owner: "a huge, long struggle... a relentless AI that struggles every minute to fight against you, even as you
encroach", not one you dodge a few armies of and then creep up on. Commander and Warlord, from 15 minutes
(README, "The relentless rival"; `AI_RELENT` in `js/ai.js`):
- **Breakout** (`aiBreakout`, `aiStarved`): no Ore (or Crystal) to work, little in store and fewer than 4 free deposits
  within 33 tiles' walk: it marches on the fort of yours whose ring holds most of it for the least fight, the forts
  touching its land first (a step at a time: in the owner's save the first Outpost it took that way was an island in the
  player's land, its 5 Ore deposits beyond any road), never one needing more than its army and 6; short of the army it
  masses. Taken, a Bunker or Pulse Turret goes up by it.
- **War first** (`P.starved`): starved, dry of Alloy or Chips for 3 minutes, or under half its rival's army, it starts
  no megastructure and takes down a megastructure's site holding Alloy or Chips it can't finish. (The owner's save: a
  Deep Core site held 40 Alloy and 4 Chips, and no Foundry stood; Long haul seed 11: an Arrival City site held 30 Alloy
  and 10 Chips with its army at 2 to 5 against 17 to 31.)
- **Restart** (`aiRestart`): no Foundry and nothing to build one from for a minute: a site, then an Airfield, gun,
  Reactor... that holds what it lacks comes down, one a minute (the owner's save: Foundry back in 8 minutes).
- **Sally** (`aiSally`): an army parked within 14 tiles of its base or 8 of its core, or shooting at it, is met by every
  armed warbot it can gather when that and its guns beat theirs (the whole band, and all within 10 tiles) by a third and
  one; the flag follows them on its own land only; home after 90 s, or when outnumbered. Too strong: a Bulwark, and an
  early raid on their roads.
- **Pressure** (`aiQuiet`): from 25 minutes, 4 quiet minutes and its raid keeps one warbot home, not two.
- **Cement**: no Cement, 12 Stone in store, every Cement Works working: another (3 at most). Late in these games the
  Armory and every site stood "Waiting for Cement" with 20 to 30 Stone in store.
- **A Settler late in a long war** (the coordinator's extra item, after Workers chose jobs by the walk): Standard 7 at
  Settler went undecided at 75. Both Settlers ran one Smelter each the whole game (an Easy rival never had the "chain
  too thin" rule, `AI_THIN`, which needs the opening only Pioneer and up make), Ore piling up by it, Foundries "Waiting
  for Alloy" or "Chip", armies of 5 to 18 armed that never pulled apart. Now from `AI_THIN.easy` (30 minutes) a Settler
  widens its chain too, and its finishing march also goes with twice the enemy's army and two more when the enemy has
  under three quarters of its buildings (`AI_EASY_FINISH.ahead`). Standard 7 Settler: undecided at 75 → colony 1 at 54.2
  (its finishing march with 10). The other Settler games of the set (main at f77239f → after): 3 colony 1 at 25.65 →
  the same; 11 colony 2 at 26.07 → the same; 21 colony 1 at 29.47 → the same; 25 colony 1 at 43.68 → 40.99.
**Measured** against main at f77239f (Workers by the walk; the rival's rail and Dropship fetch in), the final code 8ba0f53.
*Squeezed rival* (Long haul as the owner's game, colony 1 an AI working 1.6 times as fast, rival Warlord, 70-minute cap):
seed 11: lost at 48.5 → undecided at 70, the rival's attacks, marches, raids and sallies every 10 minutes from minute 25
1 / 2 / 0 → 6 / 5 / 3 / 1 / 0, its Ore mined 89 / 18 / 4 → 72 / 64 / 28 / 37 / 12, its army at 30 / 40 minutes 19 / 4
(the player's 15 / 26) → 28 / 16 (12 / 32), and 12 / 4 / 0 at 50 / 60 / 70 (16 / 35 / 30): it wore down in the end; seed 817697: the rival won at 54.8 → lost at
55.5, as long a game, 5.4 → 5.2 moves every 10 minutes after 25; seed 3: lost at 17.8 → the same (over before the
changes start); 7: won at 27.0 → won at 21.4; 21: lost at 8.0 → the same; 25: lost at 23.1 → 20.1. Before the merge
(main at 6af9e55 and 7389171) the same changes took seed 3 from a loss at 65.9 (28.2 on 7389171) to undecided at 70, the
rival ahead at the end, and seed 11 from the 40-minute standoff (army 3 to 7, one raid) to a fight lost at 51.2.
*The 27-game set*: of the games the changes can touch (the eleven Commander and Warlord games and the five Settler
games; Pioneer and Colonist play as before, checked on Standard 7 Colonist and 21 Pioneer, the same to the second) every
winner is the same but Standard 7 Settler (undecided → colony 1 at 54.2): undecided 1 → 0. Times that moved: Long haul 11
Warlord 23.06 → 20.95, Standard 25 Commander 30.4 → 28.5, Standard 21 Warlord 18.3 → 20.2, Standard 25 Settler 43.7 → 41.0.
*Doctrines* (Long haul 21, Warlord, a Steward against each, 60 minutes): against the Warden colony 1 at 15.99 → the same; the Salvager 5.69 → the same; the Architect 5.39 → the same;
the Herald colony 2 at 20.54 → 20.81 (Warlord wars there end before the 15 minutes these changes start at; `tools/doctrine-audit.js`
takes a difficulty now).
*The owner's save* (`tools/ai-relentless-test.js`): the Deep Core site comes down at once, its 40 Alloy and 4 Chips back
in store; with the warbots for it the rival marches on the Outpost at its one gateway (the Ore lies 30 rows past it),
never the Ore Outposts beyond, which would be islands in the player's land; a sally meets 3 at its gates, not 30. With
the player idle, 15 minutes: its Bot Foundry stands again 8 minutes in and its land grows 330 → 677 tiles, but it mines no
Ore (all of it lies past the player's Outposts) and its Fuel runs dry: its army stays at 8. Handed to a rival AI the
player's side won in 12.2 minutes before and 3.9 after: both by the surrender rule (20 buildings left of its peak,
against four times its strength), not a capture, and both sides play by the new rules there.
*Tried and dropped*: calling home a march outnumbered at its flag (`aiLosing`): the band was shot down on the way home
(seed 817697 lost at 33.5 with it, 55.5 without). Holding marches back while the enemy's whole army is half as big again
as its own: 817697 lost at 37.3.
Calls for the owner:
- **Should a Commander or Warlord surrender at all** while it still has a Foundry and an army? The surrender rule ends
  the owner's save in 4 to 12 minutes whatever it does. Recommended: not before it has lost its Foundry or its army.
  (Approved and built: see *Surrender later, and Fuel for a squeezed rival* below.)
- **Fuel is the next wall**: late in these Long haul games every Fuel Station of a squeezed rival is dry and half its
  robots wait to charge (one Bio Farm for 40 robots; it buys Fuel only with no Fuel source at all). Worth a pass.
  (Approved and built: see below.)
- **A Trade Post past its walk** (49 tiles in the owner's save) is still out of reach; a breakout to a Trade Post's
  ground was not built (only to Ore and Crystal).
- The breakout fires in the owner's save and the test, not in the six squeezed games (free Ore was always within its walk
  there): its numbers (4 free deposits, 33 tiles, 24 Ore in a ring) are a guess.

## Surrender later, and Fuel for a squeezed rival (built Nov 29 2026: calls made, open questions)

The owner approved both calls from *The relentless rival* above: ~1-hour games against a rival that fights to the end.
**Surrender later** (README, Ways to win; `fightsOn`, `SURRENDER.fightFrom` / `army` / `rate`): a Commander or Warlord
that the old rule calls beaten fights on while it has a Bot Foundry, or the Cement, Alloy and Chips for one (in store,
at its site, or being made), and more than 2 warbots or a Foundry with Alloy and Chips to make more. Settler to Colonist
keep the old rule: in the 27-game set no rival surrendered at any level, before or after, so the problem never showed
there (every game ends by capture).
**Fuel** (README, "Fuel sized to its robots"; `AI_FUEL`, `P.fuelShortAt` hashed): Pioneer and up, from 15 minutes, a
rival with a Fuel Station dry, under a quarter of a Fuel a robot in store and making less than its robots burn (0.13 a
minute each) for a minute is short: it adds a Fuel maker (an Oil Pump for a Refinery with none at work, a Bio Farm up to
one for every 10 robots and one more, a Refinery for its pumps, up to 3 pumps), one site of each kind at a time; keeps
its Bio Farms and Refinery when Cement runs short; wants a Tanker for every 3 Fuel buildings (5 at most); its Terminal's
route brings Fuel, paid with what buys most of it (Alloy brings 8 a run, Cement 2); short for 2 minutes, it docks a
Terminal first. **What the squeezed game showed** (Long haul seed 11, minutes 35 to 45, before): four Bio Farms on 5 to
10 tiles of soil each making 4.5 Fuel a minute against 6 to 7 burned, a Refinery and Fuel Tank with no Oil Pump though
two seeps lay in its land, one Tanker left, the far farm full and waiting for pickup, the Terminal trading Fiber for
Chips; by 50 to 65 minutes 15 to 35 of its robots stood flat.
**Measured** against main at 9155ae4 (the final code c88f9df, before its docs):
- *Seed 11 from its 35-minute save, the other side passive* (fuel alone, no war): robots flat (average, every 20 s)
  18.8 → 3.2 (43 of 52 flat at 55 minutes → 8), Fuel Stations dry 77% → 15% of the time, Fuel made in 20 minutes
  61 → 159 (bought Fuel, then a fifth Bio Farm), Fuel in store at the end 7 → 14.
- *The owner's save, the player idle, 15 minutes*: robots flat 4.7 → 4.2, Fuel made 21 → 26 (no Terminal there).
- *The six squeezed seeds* (rival Warlord, its foe an AI working 1.6 times as fast, 70-minute cap): 817697, 3, 7, 21,
  25 the same to the second (lost at 55.5, 17.8; won at 21.4; lost at 8.0, 20.1: only 817697 goes past 25 minutes, and
  its Fuel never ran short); seed 11: undecided at 70 → lost at 59.9. After minute 25 its moves every 10 minutes 3.3 →
  3.2, army at 30 / 40 / 50 minutes 28 / 16 / 12 → 27 / 14 / 6, robots flat 13.1 → 14.8, stations dry 64% → 62%.
  **In that war the change did not help:** its Terminal stood at the Trade Posts in the south, 55 rows from its base,
  and the convoys bringing Fuel were lost on the way; its best Bio Farm (10 tiles of soil, also in the south) was lost
  as before; the farms left lay on 5 to 7 tiles of soil each, their Agribots ran flat, and from 40 minutes it made 1.6
  Fuel a minute for 44 robots.
- *The owner's save handed to a rival AI*: surrendered at 4.8 minutes → captured at 21.5 (its Foundry back up at 7.5
  minutes from the Deep Core's Alloy; 3 to 8 warbots to the end against 36).
- *The 27-game set* (Standard 3, 7, 11, 21, 25 at five levels; Long haul 11 Colonist and Warlord; 75-minute cap): 16 /
  11 / 0, median 20.95, mean 24.76 → 15 / 12 / 0, median 20.95, mean 23.72; every Settler game the same to the second;
  changed: Long haul 11 Colonist colony 1 at 66.7 → colony 2 at 58.9, Standard 21 Colonist 42.8 → 27.2, Standard 21
  Pioneer 31.5 → 28.8, Standard 25 Commander 28.5 → 26.6 (same winners). A first version (every level, from 10
  minutes, no dry station needed) changed 12 games, Settler ones too, and left Standard 21 Settler and Long haul 11
  Colonist undecided at 75 (the second ended at 78.8 by capture).
- *Doctrines* (Long haul 21, Warlord, a Steward against each, 60 minutes): the same winners and times, the Herald 20.81
  → 20.83.
Calls made, for the owner:
- **Surrender's "army"**: more than 2 warbots, or a Foundry with Alloy and Chips (or making them at half a unit a minute).
  A Commander or Warlord with a Foundry and a trickle of parts now never surrenders: it is captured.
- **Fuel's numbers** (0.13 a robot a minute, a quarter of a Fuel a robot in store, a farm for 10 robots) are from these
  games. Settler keeps the old rules: the first version changed Settler games a lot (one went undecided).
Open:
- **A squeezed rival in a war can still run dry**: its Fuel help is a Bio Farm where there is soil, an Oil Pump where
  there is oil, and a Terminal at a Trade Post, and in seed 11 all three lay where the enemy's army was. Worth a next
  pass? Recommended, in order: when Fuel stays short with no maker it can add, recycle spare Workers and Haulers and
  make no more (its warbots charge in their garrisons for free); then Fuel to Agribots first.
  (Approved and built: see *Fuel for a squeezed rival, step 2* above.)

## Rail signals, double track and level crossings (built Nov 29 2026: calls made, open questions for the owner)

Built as the owner approved (README, "Rail signals, double track and level crossings"; `tools/rail-signals-test.js`,
`tools/rail-audit.js`): one train to a section of track (sections end at junctions, platforms and Signals; a single
line between junctions carries trains one way at a time); track dragged beside track is a second line joined at its
ends (passing loops, double track), trains keep right; trains that meet nose to nose sort it out (one backs into a
loop, siding or station and lets the other by); Paths → Signals (Shift+N, 1 Alloy); level crossings are traffic
lights with barriers; robots and vehicles left on the track are wrecked and the train damaged by their size. A Missions
goal in Iron Road teaches loops and crossings. Old saves load: their track gets its automatic signals.
**Throughput** (54-tile line, trains shuttling between its two ends, trips a minute for 2 / 4 / 6 trains): before, when
trains ran through each other, 7.2 / 14.4 / 21.6 on any track; now single track 3.6 / 3.6 / 3.6, two passing loops
5.8 / 7.1 / 5.2, double track 6.8 / 6.8 / 6.8, double track with a Signal every 10 tiles 7.0 / 13.8 / 16.9.
**The 27-game set** (75-minute cap): before (main at f6694e6) 18 / 8 / 1, median 22.9 minutes, mean 22.2; after the
same, every game the same winner at the same second (no rival builds a line in them, and no track means no change).
**The rival's railway** (`aiRail`): in the war-paced AI-vs-AI games it never builds one (it never has a far busy
cluster and the Alloy for it before the war is decided), so the set is untouched by it. With both rivals passive
(`tools/rail-audit.js ... peace`, Long haul, Colonist, 70 minutes): seed 11, colony 2 builds a 40-tile line at 24
minutes and runs 3 trains on it (250 goods by train, 5.5 a minute; 1.4 s a minute waited at red a train; it gave way 3
times, longest wait 51 s, none stuck, no collisions); seeds 3 and 7, no line (no far busy cluster, or a colony at its
bot limit, which now keeps it from starting one: it had built lines it couldn't put a train on). Before the rival's
track was kept off roads lengthways, its trains ran over 44 of its own robots in one game
(track laid along its road: traffic drove on the line); now none. Its loops and double track were checked only in a
set-up game (`rail-signals-test.js` section 10): its trains never waited enough in these games to need a loop.
Calls made, for the owner to confirm or change:
- **Section granularity:** junction tiles, each platform tile and each Signal start a section; a long line with no
  Signal is one section (one train on it at a time). Trains claim sections within braking distance and 4 tiles.
- **A branch running into a double track joins both lines** there (a crossover); a one-tile gap in one line makes a
  crossover. Three tracks side by side join like a ladder: only double track is supported.
- **Head-on:** after 2 s of two trains waiting on each other, the one with the shorter way off the other's route
  backs off (4 tiles clear, or into a station of its own), waits until the other has passed (60 s at most) and goes on.
  A train held 45 s on the track drops its job; in a station it waits as long as it takes, the trains there leaving
  one way in the order they began to wait.
- **Collision damage** (of a Freight Train's 30 health): Worker or Hauler 1.5, warbot 4, Bulwark, Torch or siege gun
  7, Freight Truck or Tanker 9, Road Train or Crawler 16 and a 2.5 s stop; armour takes 60%. Wild creatures and
  aircraft aren't hit. Trains don't brake for what's on the track.
- **Crossings** show red about 2.4 s before a train at full speed (10 tiles, in sections it holds); a robot already on
  the track carries on off it and never queues to a stop on it. Robots on foot pay 2 a tile to walk along track, so
  they cross it rather than follow it; Route to (and the rival) pay 6 a road tile to lay track along a road.
- **Signal piece:** 1 Alloy, refunded; not on a junction or platform tile (they have their own).
- **The rival** builds rail only with goods to spare (the stations, the track's Alloy, 30% of its Cement, 10 Cement,
  12 Alloy and 4 Chips more), never saving up for it. Should it save up on Long haul maps? (The owner: yes. Built Nov 29 2026: see "Rail on Long haul" above.)
- Signals and crossing lamps are drawn in code (ART_GUIDE has a brief should they become art).

## The Barracks (built Nov 29 2026: calls made, open questions for the owner)

Built as the owner approved (README, "The Barracks"; `tools/barracks-test.js`): a cheap hall for 25 army robots (6 Cement,
2 Fiber, 10 s, armor 20), no guns, no aura, no land, anywhere inside your border, wrecked not captured (the robots inside
walk out), a garrison for every army tool (rally point, Station here, Keep here, supply orders up to 30 Ammo, Army
Groups' home, Move, Dismantle). From Medium up a rival builds one when the army it gathers (what it masses for a march,
or its whole army once that is twice its attack threshold) is more than 4 past the room of the garrisons within 12 tiles
of its front fort: 4 tiles behind that fort, at most 2, one site at a time (`aiBarracks`).
**The 27-game set** (Standard 3, 7, 11, 21, 25 at five difficulties; Long haul 11 at Colonist and Warlord; 75-minute
cap): before (main at d34b984) 19 / 7 / 1, median 23.4 minutes, mean 22.4; after 18 / 8 / 1, median 22.9, mean 22.2.
A rival put up a Barracks site in 7 of the 27 games (none at Settler; 20 games are the same to the second):
- Long haul 11, Colonist: colony 1 at 24.4 minutes (finished at 26.1, 5 warbots in it at most). **The winner changed:**
  colony 1 won at 38.2 before, colony 2 wins at 42.8 now. Not looked into further; the one game the Barracks changed
  the outcome of.
- Long haul 11, Warlord: colony 1 at 6.5 (finished 7.5, 10 inside at most) and a second site at 22.6 (the game ended at
  22.9 before it went up). Colony 1 wins as before, 22.9 instead of 24.0.
- Standard 25, Pioneer: colony 2 at 14.4 (finished 15.6, 7 inside at most); colony 2 wins as before, 27.8 instead of 30.9.
- Standard 11, Warlord: colony 2 at 18.6 (a site that never went up) and 19.3 (finished 23.1, none inside before the
  end); colony 2 wins as before, 23.3 instead of 27.8.
- **Wanted, never built:** Standard 11, Hard: colony 1 placed a site at 23.5 and won at 24.3 before it went up. Standard
  25, Warlord: colony 2 placed one at 6.1 and lost at 9.9 with it unbuilt (colony 1 won at 9.9 instead of 11.5). Early
  Warlord rivals are short of Fiber: on Standard 21, Warlord, a separate run showed colony 1 wanting one from 5½ minutes
  on (an army of 15 to 21 against room for 10) and never affording it before the game ended at 12.6. Left as is, not
  tuned further.
Calls, with the owner's answers (Nov 29 2026):
- **A Barracks' warbots go out against enemies close by**, like an Outpost's (or Hold inside). The owner: "fine as is".
- **No Barracks for Easy rivals** (Medium and up only). The owner: "idk, maybe not". Left as is for now.
- **It costs Fiber** (6 Cement, 2 Fiber), though early Warlord rivals are short of it. The owner: "nah fiber is good and
  cheap". Kept.
- **The art:** decided. The owner picked the Rack Yard (concept C, refined for 45 px) over a Prefab Hall and a
  quonset Hangar, which reads too much like the Foundry. It is installed (`renderer/b/barracks.js` v=c, ART_GUIDE
  Batch 47), and the Field Manual has its picture.

## Accounts: progress across devices (built Dec 2 2026: calls made, open questions for the owner)

**Built** (README: Sign in with Google, and the relay's Accounts; `js/account.js`, `relay/src/accounts.js`,
`relay/src/google.js`; tests `relay/test/accounts.test.mjs`, `tools/account-test.mjs`, `tools/account-e2e.js`). Calls
made, for the owner to confirm or change:
- **Storage:** one Durable Object per account (`Accounts`, migration `v4`) rather than more tables in the Saves object:
  each account's data is in its own place, so no request can reach another account's, and one busy account can't slow
  the others. Still only a relay redeploy (the push does it).
- **Session:** the relay checks Google's token once at sign-in and gives the device its own token (180 days from last
  use), so the player isn't sent back to Google every hour. No secret to set on the Worker.
- **Kept:** Google's account number (sub), the first name, the game data. Not the email or picture. An account unused
  for 400 days deletes itself; **Delete my account's data** in the game deletes it at once.
- **Settings both changed:** the newer change wins; on a device's very first sign-in the account's settings win (a new
  device takes your setup rather than pushing its defaults over it). Progress always merges. A save changed on both
  sides always asks; a deleted save never beats a changed one.
- **When changes come in:** only on the main menu, and the page reloads itself once to take them (the game reads its
  settings at start); never during a game.
- **Contingency campaigns** (owner approved, Dec 2 2026): synced slot by slot (`camp.slot.1`..`5`, gzipped, a few KB
  each), by the saves' rule: changed on both, the player chooses; two different campaigns in one slot can both stay
  (**Keep both**: this device's moves to a free slot). A battle kept beside a campaign (one left mid-way to play another
  campaign) stays on its device; the battle under way is in the Autosave, which syncs. No relay change was needed.
  **Ironman** (the owner's call, Dec 3 2026): never offered as a choice; the copy played further stays (more turns, then
  more territories held, then the later), so two devices can't undo a turn (`acctIronPick`; tools/account-test.mjs).
- **Not synced (yet):** restore points (IndexedDB, big), cloud-save codes, the relay address, the Missions' last-used
  tab and other one-device conveniences.
Open questions: should the Graphics level sync (a phone and a desktop may want different ones)? Should the Autosave sync at all, or only the slots (it changes every minute while playing; today it
goes up at most every 2 minutes and when the page closes)? Before leaving Testing mode in Google's console, the owner adds
the privacy page (https://terrafall.app/privacy.html) and publishes the app (README has the steps).
**The owner's calls (Dec 3 2026):** the Graphics level does not sync (each device keeps its own); the Autosave keeps
syncing as built. The Lore guide's two lines that quoted LORE.md with "wreck" now say "Ships destroyed in failed
landings" and "what was destroyed" (LORE.md itself unchanged).

The plan as approved: **the owner's Google setup is done** (Nov 29 2026): project Terrafall, consent screen in Testing (the
owner as test user), a Web application OAuth client with origins https://terrafall.app, https://www.terrafall.app and
http://localhost:8765. Client ID (public, safe in code):
`108641087540-22v6g1t3jd0dd30dkpdtj3a5sem12if4.apps.googleusercontent.com`. No client secret is used (sign-in in the
browser with Google Identity Services; the relay verifies the ID token). Storage: reuse the relay's existing Saves
Durable Object rather than a new R2 bucket or D1 database, so the owner only redeploys the relay. The proposal:
- **Sign in with Google** (Google Identity Services button on the main menu). The game sends Google's ID token to the
  existing Cloudflare Worker (the multiplayer and feedback relay), which verifies it and keys the player by Google's
  account id. No passwords, no second backend.
- **Storage** in Cloudflare R2 or D1 beside the Worker (free tiers cover it; KV's ~1,000 free writes a day is too few
  for autosaves).
- **What syncs:** first settings, mission progress, saved map seeds, stats and manual saves; then recent autosaves
  (compressed). A newer save from another device asks which to keep, never overwrites silently. Signed out, the game
  works as today, and save export/import stays.
- **Owner's one-time setup:** a Google Cloud OAuth client id (with the game's site allowed), the consent screen (app
  name; a privacy-policy page for public use, which we'd write), and an R2 bucket or D1 database bound to the Worker.
- **Weighed and not chosen:** Firebase or Supabase (a second backend; Supabase free projects pause after a week idle);
  a no-account sync code (simplest, but lost codes can't be recovered: could come later as an extra); Apple sign-in
  (needs a paid developer account).

## A rival's road outside its land (fixed Nov 29 2026: calls made, open questions for the owner)

The owner: "I can't add pavement to a road between two areas I control because the enemy controls that road even though
I took all their outposts around." Rule built: a rival's road only holds you back while the rival holds the ground under
it. Another colony's road on your land, or an enemy's out on no-one's land, can be marked for asphalt (Pave) or as an
Express lane, and the mark makes it yours (`roadClaimable`, `claimRoad`); on the rival's own land it stays theirs. Calls
made: it's read off the land as it stands (no new state, so capturing or losing an Outpost changes it at once); the
road changes hands when you mark it, not when the Paver finishes (marking is the order to pave, and the Roadworks only
works on its owner's roads); an ally's road on no-one's land stays the ally's. Not chosen: handing no-man's-land roads to
whoever's land borders them once their owner's network no longer reaches them (roads stay joined to the owner's network
more often than not, so it wouldn't fix the case, and it would need a network walk every territory change).
Open questions: **both sides may do it**, so a road out in no-man's land can be marked back and forth (a rival AI marks
nothing and builds no Roadworks today, so in practice only people do); should a free mark take a live enemy highway
just outside its border, or should it need the road cut off from its owner's land first? Should the arrows tool and
ripping up follow the same rule (they still need your own road or your land)?

## Plans never block another colony (the owner's rule, Nov 28 2026: built)

The owner: "I can't plan/build a road when an enemy has one planned in the same spot. I should be able to no matter who
plans what." Decided: a plan (road, bridge, tunnel, track, pipe) never blocks another colony; only what is built does
(roads, track, pipe, buildings and building sites, which are real buildings). Two colonies may plan the same tile; the
first to build it has it and the others' plans there are called off and refunded; a rival plans again round a tile you
took. Calls made, **agreed by the owner (Nov 28 2026)**: a building site (a Wall or Ramp site, say) still blocks even with nothing
delivered yet; an Express lane drawn over a tile a rival planned first is planned as plain road (the lane mark is the
first plan's); a rival's plan under a building you put up is refunded to the rival.

## Removed maps (Nov 28 2026)

Removed at the owner's request (Nov 28 2026): Fault Line, Canyon Maze, Pinwheel (never played). Their slots in
`SHAPE_PRESETS` stay (marked `removed`, with a stand-in: Rift, Chokepoint, Crossroads), because saves, saved planets,
multiplayer and the Contingency store a map type as its index; they are gone from the map picker, Random, the Daily
Planet and Survey complete, and their generators are gone. **Old saves on them still load and play on** (a save holds the
whole map; Fault Line's earthquake still runs from the save). A new game, rematch or remembered setting asking for one
gets its stand-in; a saved planet on one is left out of Saved planets. Final Descent (the last mission) moved from Canyon
Maze to Grand Canyon; the Contingency's Rust battles use Chokepoint instead of Canyon Maze, the Cinderlands' Rift instead
of Fault Line. (The lava note below about Fault Line is moot now.)

## Logistics gaps (built Nov 28 2026: calls made, open questions for the owner)

Built as the owner approved (README, "Logistics gaps"; `tools/logistics-gaps-test.js`): High priority is delivery
order for every carrier (a far Depot or station stocking for a High building asks as High; Cargo Planes fly to High
places first); **Hold at most** caps on storage; supply orders on Outposts, Bunkers and Keeps; **Why short?** in the
panel of a building that uses goods up; shortage warnings after 45 s, clickable (camera there, its panel open); line
traffic (goods a minute, how busy, how long it waited) on each Rail Station and Depot and in the Economy panel's Lines
tab. The rival stocks its Keeps (16 Ammo) and Bunkers (6) while it has Ammo to spare (30 or more, until under 12),
caps Ammo at 20 in a forward Depot, and puts a fort under attack and low on Ammo on High until no enemy is near.
**The 27-game set** (Standard 3, 7, 11, 21, 25 at five difficulties; Long haul 11 at Colonist and Warlord; 75-minute
cap): before (main at 836dc8d) 19 / 7 / 1, median 22.3 minutes, mean 22.3; after 19 / 7 / 1, the same winner in every
game, median 23.4, mean 22.4 (only Long haul 11, Warlord moved more than half a minute: 22.3 → 24.0, which moves the
median). Two versions on the way were measured and changed: garrison orders from the first Ammo Plant on cost a Settler
rival a won game (Standard 21, undecided at 75), and 20 Crude in a rival's Fuel Tank made a won game 15 minutes longer.
Calls made, for the owner to confirm or change:
- **Outposts take supply orders too** (Ammo, up to 20), not only Keeps and Bunkers: the same garrison, and Supply
  Lines teaches it on the Outpost it starts with. Keep 40 Ammo / 15 Crystal, Bunker 12.
- **Fuel Tanks already had supply orders** (Keep at least, since Nov 21): unchanged. **The rival sets none on its
  Fuel Tanks:** tried 20 Crude, its Tankers shuttled Crude to and fro and a won game (Standard 21, Pioneer) ended 15
  minutes later; its pipes and Refineries fill the tank anyway. Whether a rival should keep Fuel there is open.
- **The Command Base can't be capped**, nor a Fuel Tank (its size caps it): everything else that stores can. Caps step
  150, 80, 40, 20, 10, 5, none; a cap never goes below that store's own supply order.
- **No per-truck routes:** trucks have no fixed routes to give stats to, so a line is a Rail Station or Depot, and
  trucks (and Tankers) count towards the line of the Depot or station they load or unload at.
- **Warnings:** 45 s without, nothing on the way; at most one a good every 5 minutes and one every 30 s in all; storage
  warns only for the player's own supply orders, not for what it stocks by itself. A whole warning is clickable with a
  mouse only; under a finger only its Go chip, so taps still reach the map.
- **Found while testing (on main before this), fixed Nov 29 2026:** a game with a building put down by `preBuild`
  (missions' setups) hashed differently once saved and loaded: the load worked the land out afresh. See "Saves are
  the game exactly" below.

## Queued: the owner's logistics plan (Nov 28 2026)

In order, after the leftovers batch (Settler 11, Graveyard tuning, landed warbots as a foothold, Void Fleet Crystal):
1. **Logistics gaps:** built (above).
2. **Rail signals and double track:** trains block each other; passing loops and double track by dragging;
   automatic signals at junctions and stations; an optional Signal piece. **Level crossings are traffic lights**
   (red with barriers while a train comes, green otherwise; bots queue at red). **Collisions:** whatever is on the
   track when a train arrives is destroyed, and the train is damaged by what it hit (a Worker a dent, a Freight Truck
   heavy damage, a Road Train or Crawler heavier and the train stops briefly; armoured trains take less).
3. **Containers, phase 1** (docs/containers-design.md, approved with its recommended answers: 8 goods of one kind a
   box, a yard as an upgrade on Depots and Rail Stations with the crane on the footprint, about 2–3× faster
   turnaround, Haulers stay loose): trucks, Road Trains and Freight Trains. Phases 2–3 (sea, air, polish) after the
   owner plays it. **Core built (Dec 3 2026, job 1 of 3; see "Containers, phase 1: the core" below).**

**Every step must be used well by the rival AI**, checked with AI-vs-AI games, not just built.

**Next map idea (the owner will detail it after this system is built):** a 1v1 Long haul, but extra long: land at
each end, deep sea across the middle (no bridges, Viaducts, rail or Maglev over it), with one or two large islands in
it. **Owner: the islands are rich, the home lands sparse** (Nov 28 2026): the players start on thin land and must
cross to grow. Home land must still hold enough to build the first Port and Ferry and defend it (to be measured). A first sketch to react to: each side builds up on its own land half first; the islands hold the richest fields,
a Trade Post and maybe an Uplink, and are the contested prize; crossing is by Ports and Container Ships (bulk),
Ferries (robots, trucks), Cargo Planes and Airships (fast, small, Flak can down them), and Mass Drivers only by hopping
through an island (sea wider than their 50-tile reach); mirror-symmetric. **Owner's answers (Nov 28 2026): two
islands, side by side in the middle (both contested; the map made wide enough for them); rivers let ships sail
inland; named **Long Haul: Seas**.** Mass Drivers: left as they are for now (no special rule; the owner will decide
later whether the sea should be wider than their 50-tile reach).
**Owner, Nov 28 2026: later, add a warship / gunboat and coastal defence guns** (today nothing armed sails: ships
are only sunk by land guns, Missiles and bombers). To design with Long Haul: Seas: a gunboat built at a Port that
escorts convoys, hunts cargo ships and shells the shore; a coastal battery, long reach over water, to guard Ports
and landing beaches; the rival AI escorts its shipping and guards its Ports with them. **Owner: the warship is a modern
destroyer** with a main gun turret (ships and shore) and a **laser anti-aircraft gun** (shoots down aircraft and
Missiles near it), so it can cover a convoy or a landing from the air too. Needs containers phase 2 (Ports and ships),
so build them together. Open: one island or two (and where); Drivers by island hop or not at all; rivers that let
ships inland or coast only; its name (Deepwater? The Wide Water? Long Crossing?).

## Containers, phase 1: the core (Dec 3 2026)

Job 1 of 3 (the simulation; job 2 is the yard's look, its panel button, How to play, the guide and a mission; job 3 the
rival building yards and the balance pass). README "Containers, phase 1" has the rules and constants (`CONTAINER`).
- **Found first:** loading was instant. Trucks, Road Trains and Freight Trains took and dropped their goods the moment
  they arrived, so a crane at "4 s a box" could only have been slower. **The owner chose a middle way:** a small loose
  handling time everywhere, so yards matter without being needed. Tuned so rail without yards loses about 10–15% flat
  out: `loose` 0.06 s a good (a full Freight Train 3.4 s at each end, a Road Train 1.8 s, a Freight Truck 0.5 s), and
  the crane `lift` 0.18 s a box (2.5–2.7× faster turnaround at a yarded end). The design's "about 4 s a box" became
  0.18 s: with handling this small, a slower crane would be no gain. Haulers and Tankers stay instant.
- **A yard** is an upgrade (order `yardAdd`: 4 Cement, 3 Alloy from storage, working 20 s later) on a Depot, a Rail
  Station **or the Command Base**. (The owner's answer named Depots and Rail Stations; the Command Base is added because
  Road Trains and trucks load at it for every Depot run, so without it a road line could never have a yard at both
  ends. Owner: keep it, or leave the Command Base out?)
- **Boxes:** 8 of one good; the last of a good a part box (a slot and a lift like a full one); Freight Truck 1 box,
  Road Train 4 (32 goods, the design's small bump), Freight Train 7; with the Cargo tech 1, 5, 8 (a truck with Cargo
  carries 8 boxed against 10 loose). A mixed load from a yard leaves out a kind with no box left. Boxes going to an end
  with no yard are unpacked by hand at the loose rate.
- **Measured** (50 tiles, shuttling flat out, `tools/containers-test.js`): Freight Train 105 goods a minute before →
  90 loose now → 95 between two yards (handling 6.7 → 2.5 s a round trip, 2.66×); Road Train 60 → 54 → 61 (3.6 → 1.5
  s, 2.45×); Freight Truck 17.6 → 16.5 → 17.1. On a 25-tile line the loose cost is bigger (rail 172 → 127, −26%; Road
  Train 98 → 82, −16%) and a yard pair gets back about half (149, 90).
- **Not in phase 1:** one crane per yard and no queue (vehicles never wait for the crane), no stack of boxes to raid,
  no crane upgrades (phase 3); Ports, Airfields, ships and aircraft (phase 2).
- **What the handling time costs games without yards** (main at 3996a40 → this, the rival builds no yards yet):
  *the 27-game set* (75-minute cap): colony 1 / colony 2 / undecided 11 / 15 / 1, median 23.43, mean 25.30 →
  13 / 13 / 1, median 24.49, mean 26.76; 6 games the same to the second (Standard 3 Settler, Commander, Warlord;
  21 Commander; 25 Warlord; 7 Pioneer), 4 winners changed (Standard 11 Pioneer and Colonist, 21 Settler, 3 Colonist:
  both sides play by the same rules, so this is the usual knock-on of any change), the biggest shifts Standard 21
  Settler 30.6 → 63.2, Standard 11 Settler 26.1 → 42.3 and Standard 7 Settler 55.2 → 26.8. The colonies' economies
  barely move: over all 54 colonies, buildings standing at 10 / 15 / 20 minutes 27.1 / 32.7 / 36.5 → 27.0 / 32.2 /
  36.3, warbots made 9.1 / 13.7 / 20.8 → 9.2 / 14.1 / 20.2 (early hauling is mostly Haulers, which stay instant).
  *Doctrines* (Long haul 21, Warlord, a Steward against each, 60 minutes): Steward and Salvager the same to the second;
  Warden 15.65 → 10.97 and Herald 16.68 → 19.11 (the Steward wins both, as before); **the Architect lost**: it won at
  32.76, now the Steward wins at 16.36. The Architect (economy first, long lines) made 1045 goods by 15 minutes before,
  982 now (−6%). **For job 3:** the rival pays the loose handling time and can't build yards yet; give the Architect
  (and any rival with a rail line or a far Depot) yards first, and recheck this game.

**Job 2, what the player sees and uses (Dec 3 2026).** The yard's panel section (Add container yard, Y; working or
going up, boxes handled), the vehicles' handling text and Boxes aboard, the boxed share of line traffic (station and
Depot panels, Economy → Lines), the yard and boxes drawn in code (README "Containers, phase 1"; ART_GUIDE Batch 48 is the
brief for proper art), How to play "Containers and yards", the guide, and two goals in Iron Road (a yard on both
stations, then 14/21/28 boxes craned). No simulation numbers changed. Open:
- **For job 3:** the rival builds no yards yet (see above). The stack shown in a yard is only the store's stock drawn as
  boxes: phase 3's real stack (boxes waiting, raids on them) would replace `yardStack`.
- **Owner:** is a yard on its building's own tile enough to read at normal zoom, or should a yard take a tile beside it
  (more room for the crane and stack, but a placement step)? The crane's boom covers part of the building's art.
- **Owner:** the panel key is **Y**, which elsewhere opens the Economy panel (only while a Depot's, station's or Command
  Base's panel without a yard is open does Y buy one). Keep it, or another letter?
- **The owner's calls (Dec 3 2026, as recommended):** the yard stays on its building's own tile for now (judge it in
  play; proper art can fix the crowding later); Y stays the key; yards stay allowed on the Command Base.

## Rivals that peter out late (review of the two codex audits, Nov 27 2026)

The four findings of `docs/standard-rival-persistence-audit.md` and `docs/warlord-recovery-audit.md` (on the codex
branch) were checked against main and fixed in `js/ai.js` (`docs/rival-persistence-review-nov27.md`,
`tools/ai-persistence-test.js`): a loaded Smelter finishes its batch while the colony is out of Alloy (`b.drain`), a
depleted-economy march goes with the band `finish` allows, the Storm Front has its own clock (`P.wxT`), and unsafe
stalled gatherer, Depot and Outpost sites give way (`aiHotSites`). Seen while measuring, and fixed the same day in a
follow-up (the owner: "fix all 3"; the review's "Follow-up" section has the numbers):

- **A Murmur Scuttler parked by the Harvesters** (Standard seed 11, Settler, rival on hold: Fiber stopped at 28). It was
  one of a nest's guards; the only way up to the groves crossed the padded ring kept round them by one tile. Done: robots
  turn back only from where the guards bite (`GUARD_BITE`, bit 4 of the danger map), Workers pave the ring, a gatherer
  that turns back waits longer each time in a row and passes over that node (`GATHER_SHY`), and a rival with a small
  army sends two warbots at a lone Murmur or two keeping its gatherers in (`aiRoadGuard`).
- **Down to one Hauler.** Done: triage keeps one Hauler for every four working buildings that make goods (2 to 4), and
  one more while goods wait with none free (`aiTriageHaulers`).
- **Roads on paper through danger** (Standard seed 25, Warlord). Done: after 45 s the road is planned again round what
  its Workers won't pave, or with no way round the site is given up and its spot avoided (`aiRoadDetour`).
- **Standard 11, Settler, regular game: undecided at 75** after the follow-up (C1 won at 22 before). Both armies wore
  down to nothing late; colony 2 made no robot after minute 30 with Ore in store. **Found and fixed (Nov 28 2026):** raids
  that killed Workers by its Command Base left danger marks (`noteDanger`) there, 15 minutes each, renewed by each raid;
  its Workers would not pave the core's roads, so its Smelter was cut off from its Mines (and 67 Ore lay in an Airfield
  off the roads). Robots shot down in a rival's own core (within 6 tiles of its Command Base, no enemy gun in reach of the
  spot) leave no mark now (`dangerHome`; ai-persistence-test check 8). Colony 2 then builds 34 army robots, not 16, and
  makes Alloy to the end; the 27-game set is unchanged (19 / 7 / 1, the same winner in every game, median 22.5 minutes).
  **Still open:** the game itself is still undecided at 75 (colony 2 wins at 83 with a longer cap). Both Settler rivals'
  planets run dry of Crystal by 60 minutes, and colony 1, with 20 warbots to colony 2's 3 at minute 60, never marches: an
  Easy rival keeps one warbot in each of a dozen Outposts and draws its march from the spares near the flag only, too few
  for the guns round colony 2's Command Base. Tried: letting a crushing Easy rival march on its rival's nearest fort when
  the base is too well gunned, and draw on every garrison from 30 minutes (as a storm does): it marched at 54 minutes,
  lost its 14 warbots to the guns, and the game ended at 79.7 instead of 83; not kept.
  **Done (the owner approved a gentler finish, Nov 28 2026): an Easy rival's finishing march** (`aiEasyFinish`,
  `AI_EASY_FINISH`). From 50 minutes, with 2.5 times the rival's army and four more armed (ten at least), it gathers its
  spares and its forts' last warbots and marches on the rival's least-defended building: what it takes, plus twice the
  fire of any gun reaching the band's real way there (`findPath`) or the flag, so it keeps out of gun reach unless it far
  outnumbers the guns; once that is down, the flag moves on to the next one the band can take from there (`aiEasyRoll`),
  and the band comes home after 4 minutes with nothing new, leaving crates be. Two things seen while building it: a band
  sent at a far Crystal Tap walked round the far side of the map past the Keep (a straight line said the way was clear,
  so the real path is checked now), and a band called home went back for crates under the Keep and was shot down a few at
  a time (`RECALL_NO_LOOT` on the way home now). Tried and dropped: going out by day only (the Murmur's night) kept the
  band home on the one evening it could have won. Standard 11, Settler (on today's main colony 1 has 11 to 18 warbots to
  colony 2's 2 to 5 from minute 50): it takes the Minigun Nest and an Outpost at 53, the Keep at 55.6 and the Command
  Base at 58.4, **colony 1 wins at 58.4** (undecided at 75 before). The 27-game set (75-minute cap), on main at 836dc8d:
  before 19 / 7 / 1, median 22.3, mean 22.3; after 20 / 7 / 0, median 22.3, mean 21.7. Only Standard 11, Settler moved
  (every other game is the same to the tick: no other Settler game reaches 50 minutes, and nothing changes for Pioneer
  and up). Merged with the Barracks (main at 2b52e94: 18 / 8 / 1, median 22.9, mean 22.2) the five Settler games were run
  again before and after and are as above (Standard 11 undecided before, colony 1 at 58.4 after; the other four the same
  to the second), so the set there is 19 / 8 / 0, median 22.9, mean 21.6. How to play (How rivals fight), the guide and
  README describe it.
- **One-sided measurements.** `tools/late-attack-audit.js` holds colony 1 only; the seed that showed the Warlord
  collapse now plays out differently (the attacker wins at 15½ minutes), so each fix is checked with its own test,
  and the holds were compared over several seeds instead.

## The Void Fleet: the owner's decisions of Nov 28 2026 (built)

Decided (the owner, Nov 28 2026), on the follow-ups' open questions below:
- **The rival's Flagship closes in at 45 % of its hull, not 60 %.** A separate `AI_VOID.duel` (0.45): with the enemy out of
  Line Ships and its hull at 45 % or more, it closes to its battery's reach. `follow` (60 %) still says when it trails its
  Line Ships at all; below that, and not duelling, it waits at home.
- **Crystal: a reserve on each home station.** `VFLEET.reserve` (4 tiles at least, 10 east and 3 south of the Command Base, by
  the second Ore field and the twin of the second Crystal field's place, turned half round for colony 1): about 49 Crystal, a
  station's Crystal 132 → 181 at Medium. A Line Ship's round is 1 Chip (1 Crystal) and it takes 5, so that is enough for a few
  rebuilt Line Ships next to everything else Chips go to, and it lies as far out as the second field, so the opening doesn't
  change. map-symmetry and map-audit pass.
- **The wing fills first.** A new Gunship from a pad joins its Flagship's wing while there is room; only with the wing full
  does an Army Group set to Reinforce take it (`gunshipNew`; `tools/void-fleet-test.js` checks both ways).
- **Hollowgate's surface colonies keep no Ore near them**, by design (Ore in store, fetched through the cave mouths); the
  map stays as it is, and `tools/immense-map-test.js` compares each colony with its own kind.

**Found while measuring: Fiber, not Crystal, was why seed 1's rival never built a Line Ship.** With the reserve in, colony 1
on seed 1 still had 49 to 82 Crystal and 30 to 66 Ore in store at minutes 9 to 24, but 0 to 6 Fiber: its Smelters stood
paused, its Fab waited for Alloy, so no Chips. Each home station has only about 15 stalk grove tiles (about 45 Fiber), cut
out by minute 4, so a colony lives on its Grove Planters; colony 1's two were boxed in by buildings and roads (a Planter
plants only bare ground with no building beside it, `findPlantSpot`) and planted nothing. Colony 0's, the twin spot, had
room. Fixed in the rival, not the map: on The Void Fleet, `aiFindSpot` puts a Grove Planter only where the deck still has
`AI_PLANT_ROOM` (6) tiles it could plant (`aiPlantRoom`), the more the better. On seed 1 colony 1 then had 22 groves
growing by minute 6, Fiber flowing and its Smelters working, and it was short of Ore and Crystal later on (so the Crystal
reserve earns its place). Only this map; other maps' Planters are placed as before.

**The sweep** (Medium, Normal, seeds 1–12, 70-minute cap). Before: 6–6, 23.8–42.9 min (median 31.6). Crystal reserve alone (seeds 1–9): P0 4, P1 5, 27.7–33.8 min. Final, with the Fiber fix (seeds 1–12): P0 4 (seeds 2, 5, 8, 12), P1 8, every game won by destroying a Flagship, 27.0–38.8 min (27.0, 29.4, 29.5, 31.7, 31.8, 31.9, 31.9, 32.1, 32.1, 35.6, 36.9, 38.8; median 31.9), all inside 24–40. Seed 1 (23.8 before, its P1 never launching a Line Ship) now runs 38.8 with P1 launching 4 and winning. Still open: the 8–4 lean (6–6 before; on a mirrored map more likely noise than a side advantage, but watch it), and seed 2, where P1 launched no Line Ship from a pad. Checked: that was a misreading. The sweep logged Crystal in the Command Base only; across all its storage P1 held 15–59 Crystal through minute 27, and it built its Line Ships on its Flagship's deck (4 by minute 27), which the pad count misses. Its real limits were Fiber (most Harvesters "No stalk groves left in reach"), Alloy and, late, Fuel for its pad. One small gap seen: each station's far corner Crystal field (about 49) is left untapped by the rival until late or never.

**Follow-up (Nov 28 2026): the far fields tapped, the sweep again.** `aiVoidTap`: once its nearer fields are tapped and it holds under 40 Crystal, or it is short (under 20), the rival puts a Tap where the most Crystal no Tap reaches lies (one site past its limit; a tie its twin's spot). Seed 2: colony 0's far corner was first reached at minute 20 and colony 1's at 26 before; both by minute 8 to 9 now (void-fleet-test check 14). A first version that placed it whenever the near fields were tapped, however much Crystal was in store, left seed 7 with no Line Ship on either side for 70 minutes (both short of Ore, the Tap's Worker and Cement elsewhere), and the strike rule needed a Line Ship to go: now past 30 minutes, with no Line Ship on either side, the Flagships go at each other. Sweep (seeds 1 to 12, Medium, Normal, 70-minute cap; Line Ships counted as built, launched from a pad or the deck): before (this branch, before the change) P0 4, P1 8, 27.0 to 38.8 min (median 31.8), Line Ships 25 / 32; after P0 7, P1 5, every game decided by a Flagship, 26.6 to 34.3 min (median 32.2), Line Ships 27 / 26, and every seed's far fields first reached by minute 8 to 15 (before 2 to 28, three seeds with part of them never). With the split now 7 to 5 the earlier 4 to 8 lean reads as seed noise; not widened past seed 12.

## The Void Fleet follow-ups (built Nov 28 2026 from the owner's brief: calls made, open questions)

Built: the Flagship's main battery (two heavy turrets, `CAPITAL.flagship.battery`: 5.5 tiles hull to hull, 8 a shell, a
shell each every 5 s, capital ships only); Gunships from Launch Pads join the Flagship's wing (a Gunship's panel: **Join the
Flagship's wing** / **Leave the wing**, or a right-click on your Flagship; new ones join by themselves while it has room);
an Army Group's **Reinforce** (off by default: new Gunships go to it instead of the wing, new warbots fill it first); all
orders (`wing`, `agReinf`) in js/orders.js, `g.reinf` in `hashState` and `checkSave`. The siege: Line Ships reach 8 tiles at
a building (`bldRange`), past Point-Defence (4.5) and a Disruptor, and on an attack or hunt shell those first from just
inside their own reach (`lineSiege`). Formation headings: escorts (Line Ships and the wing) near their slot hold the
Flagship's heading with smoothed turning, and turn a broadside only while firing, never while the fleet is under way. The
mission *The Void Fleet* moved to War, after Siege Breakers, with a siege goal. `tools/immense-map-test.js` passes
again: it compared Hollowgate's (`caves`) surface colonies, which by design have no Ore at hand (Ore in store, fetched through
the cave mouths), with the cave colonies; it now compares each colony with its own kind, skips three colonies there (never
seated) and checks Hollowgate's no-Posts, no-Uplinks rules; with four colonies its Ringfall gives each side the strikes of
both colonies on it. The test changed, not the map: say if Hollowgate's surface should get Ore near its colonies instead.

Calls made:
- **Battery reload 5 s** (tried 4: the same results but for one long game). It beats a lone Line Ship, never an escorted
  fleet: three Line Ships destroy a Flagship alone (`tools/void-fleet-test.js`).
- **The rival's Flagship duels.** With the enemy out of Line Ships and its own Flagship sound, the striking rival's Flagship
  closes to its battery's reach and joins in (`aiVoid`): the battery had made a lone Line Ship's late strike hopeless, and
  one seed (5) ran to 70 minutes with the loser's Line Ships gone and its economy out of Chips.

Measured (AI-vs-AI, Medium, Normal, seeds 1 to 12, to 70 minutes): **P0 6 wins, P1 6, none undecided**, every game ended by
the Flagship victory, **23.8 to 42.9 minutes** (median 31.6, mean 31.1: 23.8, 24.6, 27.8, 28.5, 29.4, 31.0, 32.2, 32.6, 32.9,
33.4, 33.9, 42.9). Before the duel fix (reload 5): 6 to 5 and one stall to 70 minutes; with reload 4: 6 to 6, 23.8 to 43.8.
The two edges: seed 1 (23.8) is one rival that never got a Line Ship out (Chips short), seed 5 (42.9) the duel waiting
while the hurt Flagship mends to 60 %.

Open questions (all four decided by the owner, Nov 28 2026: see the section above):
- Seed 5 still runs a little past 40 minutes: should a Flagship duel sooner (at 45 % of its hull rather than 60 %)?
- A rival short of Crystal can't make Chips and so can't rebuild Line Ships for the rest of the game: more Crystal on the
  home station, or a cheaper Line Ship round?
- Reinforce takes new Gunships from the wing even when the Flagship's wing is empty: should the wing come first?

## Space expansion, phase 3: The Void Fleet (built Nov 28 2026: calls made, open questions for the owner)

Built from the approved plan and the space canvas's capital-ship, shield and Void Fleet boards
(https://claude.ai/artifact/FrQDjBZCg84NA1mcfXRxSz): a new map for two, each colony's Flagship (a vanguard Carrier's
tender), Line Ships, shields on capital ships, Gunships in Army Groups, a rival that fleets up and strikes. README ("The
Void Fleet"), How to play ("The Void Fleet"), the guide, ART_GUIDE.md (Batch 45), a mission (*The Void Fleet*, last in Into
the Void), `tools/void-fleet-test.js`.

Decided (the owner, Nov 2026): the Flagship is a vanguard Carrier's **tender** (option a); capital ships have **shields on
top of health** in the Shield Dome's blue, soaking hits first and recharging after 6 s without a hit, drained three times as
fast by the Disruptor; Gunships stay the Lancet and join **Army Groups** on every map; air units stay banned out in space
(capital ships are space craft, not aircraft). Losing your Flagship on The Void Fleet loses the game, alongside Capture.

Calls made, to confirm:
- **The art**: the canvas held one concept of each (the Tender, the Line), so both are built as drawn; the capital hulls a
  paler Accord grey than the small craft's gunmetal, as the canvas drew them. Extra frames for the animations the art carries
  (the Flagship's rails lit as a Gunship goes up; the Line Ship's turrets trained to port or starboard, firing); the engines'
  glow, the shield, the shells and the launch streak in code. The shield has no team tint (the canvas's recommendation).
- **The name**: the unit is the **Flagship** everywhere; its description and panel call it "your vanguard Carrier's tender"
  (LORE: a vanguard is a Carrier in orbit; the tender is the smaller ship it sends down). No new canon.
- **The map**: tall like every other map (1.15 × 1.6 the size's tiles: Medium 46 × 90), colony 0 at the bottom, rather than
  the canvas sketch's wide layout; a home station each (an Accord deck painted as Orbital's, two berths on its far edge), a
  small rock each side, the middle rock (its own twin), Ore, Crystal and plain asteroid orbits and the three derelict pairs,
  phase 1's rules. Mirror-fair by the half turn (map-symmetry, map-audit and the void-fleet test). No Uplinks here: Victory:
  Uplinks becomes Capture (the Flagship victory is always on as well).
- **The Flagship**: hull 800, shield 400 (recharging 15 a second), its crews mending the hull 1 a second when quiet; about a
  third of a Worker's speed. It starts 4 tiles off its station over the void. Its deck builds Line Ships and Gunships from the
  colony's stores (the Command Base first, then Depots and Launch Pads: a ship can't take a Hauler's delivery), one round of
  parts every 8 s like a yard. Its Gunships fly as its **wing** (6 at most) rather than being based on a pad. Its aura (5½
  tiles of its hull) mends, refuels and rearms. Light point-defence only (1.2 a burst, about three a second, 4½ tiles).
- **The Line Ship**: hull 240, shield 140; broadsides of 2 shells every 3 s out to 7 tiles (9 off a capital ship, 6 off a
  building, 4 off a robot, 3 off a small craft); a 30-shell magazine rearmed by the Flagship (or slowly over a Launch Pad);
  5 rounds of 2 Alloy, 1 Chip and 1 Fuel; **four to a colony**. Gunships are its bane, Point-Defence and Disruptors its
  answer at a station. A Command Base or Keep is held at a third of its armor under shellfire, as under lasers, so Line Ships
  alone never win by Capture.
- **Line Ships on the other space maps: yes** (a Launch Pad builds them on The Ring, Orbital platforms and The Graveyard too).
  Why: they are dear (and burn Fuel), can't take a Command Base, and are slow and Gunship-bait, so they don't decide those
  maps; but they give a long, stuck game (The Graveyard's one-in-eight 70-minute game) a way to break a fortified hold. The
  rival builds them only on The Void Fleet; on the other maps it has no use for them yet.
- **Reach to a hull**: every weapon measures its reach to a capital ship's hull, not its middle (a Flagship is 6 tiles long).
- **Recycling**: a capital ship can't be recycled (a Flagship lost loses the game).
- **The rival** (`aiVoid`): a pad once its Smelter stands; Line Ships by the clock; Point-Defence and Disruptors round the spot
  over its station where its Flagship holds; its Line Ships escort the Flagship and hunt intruders; it strikes with three Line
  Ships and the edge (or after 30 minutes with what it has), its Flagship following 12 tiles behind; hurt Line Ships pull back
  to be mended; short of Fuel it builds more pumps first. Every order is renewed every 8 s, a strike that has not dented the
  enemy Flagship in 7 minutes is called off: no waiting on a state that never comes (the persistence audit's lesson).
- **The mission** *The Void Fleet* sits last in Into the Void, a Versus game against a rival that only defends itself, so the
  chapter's first fight is a fleet action; the War chapter is unchanged.
- **The canvas**: a board of the installed art (the sprite sheet and the in-game shots) was prepared but not published to the
  design canvas from this session (the publish was not allowed here); the art is in the repository and ART_GUIDE.

Measured (AI-vs-AI, Medium, Normal, seeds 1 to 12, games to 70 minutes, on the code as merged with the rival stall fixes):
**P0 7 wins, P1 5, none undecided**, every game ended by the Flagship victory, in **24 to 36 minutes** (median 32½, mean
31½: 24.1, 24.4, 31.1, 31.9, 32.2, 32.4, 32.5, 32.9, 33.4, 33.5, 33.6, 35.6). 7 of 12 is well inside seed noise, and the
layout, the Flagships and the rival's guard spot and defence sites are exact twins. Numbers changed on the way, and why:
the Flagship's hull 420 → 600 → 800 and shield 240 → 300 → 400 (two Line Ships killed a 660-point Flagship in about a minute:
games ended at 20 to 26 minutes, decided by whoever had two Line Ships first); the Line Ship 6 rounds → 5 (rivals, short of
Chips and Fuel, had one Line Ship by 20 minutes); the rival strikes with three Line Ships (not two) and, past 30 minutes, with
whatever it has (one seed stalled to 70 minutes with both sides out of Fuel and one Line Ship); the Flagship's deck takes
parts from every store (only the Command Base starved it: Alloy goes from the Smelter to the Foundry); the Flagship mends
its own hull when quiet (a hurt rival Flagship never struck again). Before the fixes: 9 games, 21 to 36 minutes, one stall.

Not run: the three tests that load the page from a local server (breach-touch, menu, smoke: this session could not start
one); immense-map fails the same way on main (Hollowgate's opening deposits), not from this work.

Open questions:
- Should the Flagship have any real guns against capital ships (now only light point-defence: it relies on its escorts)?
- Gunships built at a Launch Pad don't join a Flagship's wing, and new Gunships don't reinforce an Army Group by themselves
  (warbots do, from the Foundry). Wanted?
- A Flagship over its own station is covered by Point-Defence and Disruptors, which makes the defender strong. Is that the
  balance wanted, or should the station guns reach less far up?
- The Void Fleet's mission is Versus in a peaceful chapter: keep it there, or move it to War?

## Space expansion, phase 2: The Graveyard (built Nov 27 2026: calls made, open questions for the owner)

Built from the approved design (the space canvas's Graveyard board, https://claude.ai/artifact/FrQDjBZCg84NA1mcfXRxSz): a
wreck field of dead Accord ships, landable hulks drawn as decks of torn hull plating, salvage towed in for Alloy and Chips,
debris lanes, the derelict modules of phase 1, and the Arbiter in the middle. README ("The Graveyard"), How to play
("The Graveyard"), the guide, ART_GUIDE.md (Batch 44), a mission (*The Graveyard*, in Into the Void).

Decided (the owner, Nov 27 2026, follow-ups):
- **Two players only**, for good. The layout (a home hulk at opposite corners, a bridge wreck and a far wreck each, the
  Arbiter in the middle) is built round the half turn, as The Ring's and Orbital's are.
- **Longer games**: the map is taller (1.45 × 1.45), the gaps 5 tiles of space on Medium and up, a Viaduct here costs 4 Cement
  and 1½ Alloy a tile spanned (three times the Alloy), and a rival spans only once its Smelter and Launch Pad stand.
- **Salvage trimmed** to 8 Alloy and 5 Chips a wreck, the Arbiter's payout to 3 Alloy and 2 Chips every 30 s.
- **Rivals jam** a rival's hold of the Arbiter: a Dropship lands spare warbots beside its relay.
- **Rivals land Drop Outposts by Shuttle on The Ring and Orbital platforms** too, beside a derelict they can't walk to.
- Art: the Arbiter's mast array tied by a lattice frame with crossed yards (it reads from above), faint deck scorch, salvage
  in a tow harness while towed.

Calls made, to confirm:
- **Salvage is broken down at the pad at once**, 8 Alloy and 5 Chips a wreck, into the pad's store (Haulers take it from
  there); it drifts back 2½ minutes later. Four salvage lane pairs. No new good, as decided.
- **Fuel is home oil**: three oil fields on each home hulk (as on The Ring and Orbital) and one on each far wreck; no Fuel-tank
  salvage.
- **The Arbiter: both.** Held (land over its relay, jammed by rival armed robots within 4 tiles), it always sends its holder
  3 Alloy and 2 Chips every 30 s; and the Victory row's Uplinks choice is **The Arbiter** here: it is the one Uplink, on
  the Uplinks clock (online at 8 minutes, 5 minutes held in all wins). The holder is the colony with the *most* land over its
  16 relay tiles (a tie keeps the holder it had), so a single tile can't tip it.
- **A Shuttle lands a Drop Outpost** (6 Cement, 3 Alloy), on every space map: the way to a hulk no Viaduct reaches yet, and
  the rival's way to the Arbiter. It unfolds beside the Shuttle, never on the relay.
- **Hulks are joined for Viaducts where it makes sense**: home to bridge wreck to Arbiter, 3 to 5 tiles of space each (as the
  map's height allows), the far wreck 8 tiles out (a long span, or fly). On Small there are no bridge or far wrecks: the home
  hulk lies a span from the Arbiter.
- **Debris lanes are a light hazard**: three shard clouds a lane, phase 1's asteroid rule (2 damage, at most every 3 s).
- Past home there is a small Ore and a small Crystal field (spilled cargo) on each bridge and far wreck: scarce, not absent.

Open questions:
- **Tuned (Nov 28 2026; the owner asked for 24 to 40 minutes, an even split, every game decided).** Medium, Normal, Capture,
  seeds 1 to 12, 75-minute cap. Before (main at f90924c): P0 8, P1 2, 2 undecided (seeds 2 and 7), 13.2 to 68.9 minutes
  (median 27.6; five ended by 25, seed 9 at 13.2). After: P0 7, P1 4, 1 undecided (seed 5), 22.5 to 61.2 (median 30.9; ten of
  twelve in 22.5 to 39.3: 22.5, 27.3, 27.5, 28.4, 28.5, 30.9, 31.4, 34.6, 36.0, 39.3, then 61.2). Three fixes in js/ai.js:
  bands by Dropship that ended left their warbots holding the flag for good (seed 7: 16 warbots in the rival's home for 40
  minutes, 36 against 7, undecided), and so did the squads landed to jam the Arbiter after it became their own (seed 2: ten
  by the relay for 50 minutes, 40 against 3, undecided); both now stand down (`aiAirEnd`, `aiGraveJam`). And the rush:
  for its first 22 minutes a rival leaves a rival's home hulk alone (`aiGraveHomeShut`, `AI_GRAVE.home`; the wrecks and the
  Arbiter are the war till then). The split: P1's Launch Pads were built later than P0's in 10 seeds of 12, and a Pad site's
  road was counted as joined from the tiles east and south of its corner, its own (fixed, `aiSearchSpot`); after that the
  same 12 seeds with the two colonies' starting places swapped gave P0 7, P1 5, so over both runs the bottom-right corner won
  12 and the top-left 11, and seat 0 (which thinks first) 14 of 23: no side of the map is favoured, and seat order is within
  noise. Each seed's winner often flips with the swap: the games are chaotic. **Still open:** two seeds stall late (seed 1
  ends at 61, seed 5 runs out the clock): a colony's Viaducts knocked down, it has too little Cement left on its home hulk
  to span again (13 to 22 against the 35 a span and the Cement Works' reserve take), and neither side's army can reach the
  other's base on foot; tried and not kept: Dropship bands that go with an even army after 35 minutes (both seeds still
  undecided). Whether the Graveyard's home hulks should hold more Stone (or Viaducts cost less Cement here) is the owner's call.
  **Done (the owner: more Stone on the home hulks, Nov 28 2026):** `GRAVE.stone` is 600, twice `HOME_STONE` (graveMap tops
  each home hulk up to it: 240 Stone on the deck became 480 at every size). Same sweep (Medium, Normal, Capture, seeds 1 to
  12, 75-minute cap), on today's main: before P0 6, P1 4, 2 undecided (seeds 1 and 5), decided games 22.5 to 39.3 (median
  31.0); with 450 Stone P0 7, P1 4, seed 5 still undecided, median 26.7 (the extra Stone went into a faster build-up and
  was gone by 55 minutes); with 600, kept: P0 3, P1 8, 1 undecided, 24.7 to 68.4 (median 32.6), **seeds 1 and 5 decided**
  (P1 at 53.3 and 55.6), the home hulks still hold Stone at 55 minutes, and Cement stays near 40. Seed 2 runs out the clock
  instead, two even armies (39 against 37 from 40 minutes on, both with Cement): not a Stone stall. The split leans to P1
  in this one run; the starting-places swap above showed each seed's winner often flips, so that is likely noise, to
  watch. Run again once merged with the Barracks (main at 2b52e94, which changes these games): before P0 7, P1 1, 4
  undecided (seeds 1, 2, 7 and 8), decided games 23.4 to 60.2 (median 30.2); after P0 6, P1 4, 2 undecided (seeds 5 and 6),
  25.1 to 56.7 (median 35.8). Seed 1 is decided (P0 at 37.9) but seed 5 now runs out the clock (P1 with 25 to 33 warbots
  against 3 from 40 to 55 minutes, twelve of them on P0's home hulk standing by a Launch Pad they took, never going for
  its bare Command Base: a Dropship band's leftovers again, not Stone). Fewer stalls and a fairer split there, and no
  faster. map-symmetry and map-audit pass.
  **Seen on seed 5 before the change, still open:** each side had a Dropship band stranded on the other's far wreck (11 of
  colony 1's warbots, 6 of colony 2's), with nothing there to attack and no way home on foot (`aiAirEnd` frees them to
  attack what is there, and there is nothing), for the last 35 minutes. A Dropship that fetches a stranded band home would
  free a third of an army; not built here. (Built Nov 29 2026, player and rival: see "a Dropship that fetches stranded bands" above.)
- **The 22-minute grace on a home hulk applies to a human player too** (`AI_GRAVE.home`, `aiGraveHomeShut`; the owner kept
  it as it is, Nov 28 2026): for its first 22 minutes no rival attacks, marches on, storms or flies a band at anything on
  a rival's home hulk, a human player's included. It binds the rivals only: a player may go for a rival's home hulk at any
  time. How to play (The Graveyard), the guide and README say so.
- Capital ships (the canvas's Tender and Line) and The Void Fleet: built in phase 3 (above).

## Space expansion, phase 1 (built Nov 27 2026: calls made, open questions for the owner)

Built from the owner's picks on the space canvas (https://claude.ai/artifact/FrQDjBZCg84NA1mcfXRxSz): the Launch Pad
(Cradle Ring), the Shuttle (Frame Tug, with its tow claw), the Dropship (Clamshell, its stern ramp), the Gunship (the
Lancet, with purple lasers), the Point-Defence Turret (Twin Rotary), drifting asteroids (plain, Ore, Crystal) and three
derelict modules, on The Ring and Orbital platforms only. README ("Space"), How to play ("Out in space"), the guide,
ART_GUIDE.md (Batch 43), the mission *Into the Void* (its own chapter, after Sea and Sky).

Decided (the owner):
- **Salvage gives Alloy and Chips.** There is no new "Accord parts" good: the Salvage Hulk's haul is 18 Alloy and 10 Chips.
- **"The Arbiter"** is the approved name of the Graveyard's prize (built in phase 2).
- The Gunship is the Lancet over the designer's Halo; it was reworked so it never reads as the Vulcan Bomber (an
  arrowhead, cannon prongs, four round lift pods, no wings, nozzle or fins).
- **Gunship lasers hold a Command Base or Keep at a third of its armor**, like bombs, so Gunships can't win a game alone.
  Kept as built.
- **Only Point-Defence and Gunships hit craft in the air.** Pulse Turrets, warbots and Missiles don't. Kept as built.
- **Gunships stay out of Army Groups for now**: they join them later, with the Void Fleet. (Done in phase 3: they join Army Groups on every map.)
- **Curved orbits, not straight lanes** (followups, Nov 27 2026). Each asteroid goes round an ellipse: a whole loop where
  one fits, else the longest clear arc of it, swung along and back. Worked out from the time alone, every point a clear tile
  or more off any ground (two tiles' steps, as the lanes were), mirrored by the half turn; mining, towing and bumps as
  before. Whole loops are preferred, then rounder ones; The Ring's open void gets mostly loops, Orbital platforms' narrow
  gaps between decks more arcs (over 8 seeds: The Ring 38 loops of 64 orbits, Orbital 18 of 48). Old saves keep their
  straight lanes.
- **Rivals go after derelicts** (followups): a stronger Outpost pull toward them, and a grab of its own from 9 minutes:
  an Outpost site beside the module (the Salvage Hulk first), and on a rock its Workers can't walk to a Dropship lands two
  Workers there and its Shuttle flies the site its goods. No warbots go, and not while it is short of Workers or of an army.
- **Space art loads only on the space maps** (followups): `ensureSpaceArt` (The Ring, Orbital platforms and The
  Graveyard; its salvage, shards and relay too), and in the one-file build its own bundle, `space-art.js` (about 2.8 MB,
  the day art and the three re-lit sets), that a planet map never fetches (checked in Chromium, web and one-file: none of
  it requested on a planet map, all 50 sprites in on The Ring).

Calls made, to confirm:
- **Derelicts float in the void, moored off a deck** (as the designer drew them), not on the decks. The void is no one's
  land, so a module is held by whoever's land takes in its *shore tile* (the deck tile nearest it), as an Uplink is held by
  land; armed rivals within 3 tiles jam it. One pair of each kind, placed alongside the Trade Posts and Uplinks, not
  instead of them.
- **Two craft to a pad**, of any kinds. The rival keeps a Dropship and a Shuttle on its first pad and Gunships on its second.
- **Gunships are not warbots** (no garrison, march, flag or Army Group): they take the same tap and right-click orders
  (attack, hunt, hold, home) through `command`, and guard their pad when idle.
- **Point-Defence costs what Flak does** (4 Cement, 3 Alloy; no Chips, so the rival's goes up in time).
- **A towed rock becomes a field beside the pad** (up to 6 deposit tiles), not a rock you mine in the void.
- **Mining in passing** needs a staffed Mine or Crystal Tap within 5 tiles of an orbit: such a gatherer is never "dry"
  while one passes, even with no deposits of its own.
- Missions: one, not a chapter of several (Launch Pad, Shuttle run, Dropship landing past a stuck drawbridge, a derelict
  taken). Gunships and Point-Defence aren't taught in it (Colony, no war); a War-chapter mission could.
- **Workers landed by Dropship give a foothold** (followups, a rule the derelict grab needed): out in space, a deck or rock
  where your Workers stand is one you can build on, so an Outpost can go up on a rock no Viaduct reaches (still within 10
  tiles of your land), its site supplied by air. Before, nothing could be built on such a rock at all (there is no Drop
  Outpost in space), so a Dropship's Workers had nothing to do there. Space maps only; How to play and Into the Void's
  intro say so.
  **Decided (the owner, Nov 27 2026): any building, not Outposts only.** The land rules still hold (within 10 tiles of
  your land, and the building's own placing rules), so in practice an Outpost goes up first.

Measured (followups, AI-vs-AI, Medium map, Normal, seeds 1 to 12 of each map):
- **Fairness** (the follow-ups' code, games to 50 minutes): The Ring, P0 7 wins, P1 5, none undecided, decided in 16 to 42
  minutes (median 21, mean 27); Orbital platforms, P0 5, P1 7, none undecided, 13 to 33 minutes (median 22, mean 21).
  12 to 12 in all: no P0 bias. The phase 1 code (games to 30 minutes) had 11 to 7 with 6 undecided (The Ring 4, 4, 4;
  Orbital 7, 3, 2), well inside seed noise (11 of 18 is about even odds); its lean went away with nothing done about it.
  Checked for a cause all the same: the maps, the orbits and the modules are laid out on colony 0's side and turned half
  round (the map-symmetry test and the twin checks pass), both seats play the Steward at the same speed (`mult`), and the
  only seat order left is the rival's thinking (P0 first, P1 five ticks later when both are due: `simStep`), which makes no
  measurable difference. Nothing changed for it. Hard not run (the machine was shared and slow).
- **Derelicts taken** (any module ever held, by 30 minutes): before, 22 of 72 on The Ring and 11 of 70 on Orbital
  platforms (33 of 142, 23%), Salvage Hulks 2 of 24, in 19 of 24 games; after, 27 of 72 and 25 of 72 (52 of 144, 36%),
  Hulks 9 of 24, in 22 of 24 games, both seats alike (P0 26, P1 26). By the end of the longer games 56 of 144, Hulks 10.

Open questions:
- **Thin loops on The Ring.** Its gaps between rocks are narrow, so many of its loops are long thin ellipses; rounder ones
  only fit out by the map's edges. A smaller `DRIFT.clear` (one tile's step) would allow rounder loops nearer the rocks.
- **Warbots landed as a foothold: yes** (the owner, Nov 28 2026; built): warbots landed by Dropship count as Workers do, while
  they stand there (`footLanded`; space-test check 11). A rival doesn't put a site where only its warbots stand (no Worker of
  its would get there to build it) and still lands Workers for a derelict.
- The Graveyard's deck plating (`ground-grave-*`, baked into the map) still loads on every map; its salvage, shards and
  relay load with the space art.
- Phase 2: the Graveyard map (the Arbiter) is built (above); capital ships and Gunships in Army Groups came with phase 3 (The
  Void Fleet, above); more derelict kinds wait.

## Clear ground (built Nov 27 2026: calls made, open questions for the owner)

The owner asked for a small tool to have a Worker clear a resource, instead of laying a road over it and taking the
road up. Built as Paths → **Clear ground** (Shift+C). Calls made:

- **Where:** Paths, beside Ramps, not the Terraform tab: Workers do the job, not Graders. Every plain letter is taken
  (W A S D pan), so it's Shift+C, as the other late Paths tools are Shift and a letter.
- **Nothing comes back**, not even a boulder's Stone (a Worker never gathers; clearing must not beat mining). Open
  question: should a boulder drop its last Stone as a crate?
- **Not cleared:** a Bio Farm's crops and a Seed Mast's beds (they're meant to be there), and decor (trees, rocks), which
  never blocked building. Open question: should Clear also pull up crops?
- **Who:** free Workers, after planned road, inside the Road crew limit (the Workforce row is now "Paving and clearing").
  Open question: a crew limit of its own?
- **Free**, and no warning beyond the red tint and the "destroys N Ore" note. Open question: confirm before destroying
  a rich Ore or Crystal field?

## Terraforming stage 5: big projects and greening (built Nov 27 2026: calls made, open questions for the owner)

Built from the owner's picks on the stage 5 canvas (https://claude.ai/artifact/VHV4A3euU7amL1QHzfrif1): the Reservoir
(Dew Towers, condensation; no ice from orbit), the Leveller (Bucket Wheel), the meter in the top bar's land chip (ring
A), the Greening panel on Shift+G (it was free), the minimap's Green layer, and the greening win in Colony only (no
Versus option, as the owner said). README "Terraforming, stage 5", ART_GUIDE Batch 42, `tools/terraform5-test.js`, the
mission Made Ready.

**Calls made (for the owner's approval):**
- **The Colony goal is 60% of the open land** (the owner's figure, after 40% and then 80%). Open land leaves out
  everything that can't be greened or counts for no one: rock, chasms, the void, lava, tidal flats, water (the map's
  and the Reservoir's), buildings, roads, track and ramps, and deposits to dig (Ore, Crystal, Stone, Oil, Uranium).
  Measured with a scripted focused game (Composters and Tree Nurseries across the land from 10 minutes, the
  Atmosphere Engine at 20, goods handed in free, buildings placed finished): **32 minutes** on Medium, Large and Huge
  maps with about 30 Composters, **48 minutes** on Medium with half as many (the Engine's Green and the biome shift
  carrying the rest). A real game, building and supplying it all (about 4 Fiber and 4 Stone a minute a Composter), takes
  longer: an hour or more is a fair guess. Worth watching in play: if it's too quick, raise it, or stop counting
  graded ground and soil short of rich.
- **Made ready is the default Colony goal** (the setup's new Goal row: Made ready or Free play). Reaching it wins, and
  Keep playing goes on as Colony did, so nothing is lost for a player who only wanted to build; one who wants no end at
  all picks Free play (remembered). `newGame` only sets it when asked, so missions, the tests and older saves are as
  before. **Co-op Colony: DONE (Nov 27 2026).** The lobby's settings carry the Goal (`greenWin`: the host picks Made
  ready or Free play in the multiplayer settings; the lobby's line says which) and every device makes the same game
  from them. Call made: the shared colony's land counts the same way as alone (it is one colony, colony 0, whoever
  greened a tile), not each person's land added up, since in shared co-op nobody has land of their own. The win is
  everyone's (they all run colony 0). `tools/coop-green-test.js`.
- **What counts as green:** improving or rich soil, any grove, wet ground (pumps, the Engine's rain, the Reservoir's
  banks), shifted ground and an Engine's Green, and **graded ground** (anything the Graders or the Leveller changed, the
  "reclaimed ground" of the brief: the narrator's "prepared to Accord standard"). Scorched ground never counts. In
  Versus a tile is the colony's that holds the land (else the grove's planter's, else the banks' Reservoir's).
- **The meter is a pass over the map once a second**, like Domination's (about 0.1 ms on a Medium map), worked out from
  the layers as they are: not saved state that could drift, not hashed, the same on every device.
- **The basin rule:** each stretch of lower ground beside the Reservoir's square (all the ground at its level joined
  to it) is tried; the biggest that is closed in (no lower ground beyond it), 20 to 120 tiles (20: the least water a
  Port's dock needs) and clear of buildings, roads, track, pipes, ramps and rivals' land is the one it fills. Water at
  its edge closes it too (a lake can join the sea). What grows or lies in it drowns; crates float ashore.
- **The water comes in three steps** (a quarter, 60%, all of it: puddling, half, full at 2, 5 and 8 minutes of
  power), the deepest tiles first: one `terrainChanged` a step. The first frame after a step re-bakes the changed tiles
  (about 50 to 105 ms once, measured): a single hitch, as the Dam's.
- **The Leveller cuts in batches of four levels** (one every 6 s, a batch every 24 s, one `terrainChanged` a batch),
  the highest first and the nearest of those, never a step steeper than stage 1 allows.
- **Ports on a made lake on any map** (`navalOk`), so ships use the lake as the brief asked; the Foundry and the build
  menu then offer ships and the Port. Rivals keep to `navalMap` and never build for a lake.
- **Done (Nov 2026): the Leveller's ridge mode, Raise a ridge** (`H` on its panel; `ORDERS.levelRidge`, `ridgePlan`,
  `updateRidge`, `ridgeCommit`; `LVL.ridge*`). A line dragged in the Terraform mode (tool `ridge`), 2 to 12 tiles in its
  reach, previewed tile by tile with each tile's new level and what it leaves out crossed in red. 2 levels up in the
  middle, 1 at the ends, the ground beside the crest raised a level as shoulders (stage 1's rule run the other way: the
  crest is capped by the ground it can't raise, then the shoulders take the least earth that works). The earth is Stone
  taken from storage as it piles (2 a level, a Wall's way, not a Hauler's: the Leveller's own hopper is a source like any
  store, so what it cut goes back into a ridge), a level every 4 s, in batches of four (one `terrainChanged` a batch,
  about 15 ms). Robots on a rising tile step aside; routes go round. Rivals don't use it.
- **Done (Nov 2026): the boom slews toward its work**, both modes: three more renders of the whole Leveller with the
  upper works turned a quarter at a time (`hd=1..3` in renderer/b/leveller.js: north-north-east, south-east, south-south-
  west; the plain art is west-north-west), every time of day and their work frames, and `t5Heading` picks the one
  nearest the tile it works (it stays put when it stops). It snaps from one to the next; south-east is a little short of
  a quarter so the wheel stays in the frame.
- **The lore line:** "Reservoir, settlement plan phase 3. Capacity: a town of forty thousand. Condensing. Filling." The
  Leveller: "Grade the site to standard. Standard: level." The win: "Region prepared to Accord standard. Settlement
  priority: ours. Arrival clock: T+31 years. Ready." Nothing says who it is ready for.

**Not built (for later):**
- The ridge's open questions: a **ridge that curves** (a line a tile at a time, like a sap, rather than straight); a
  **ramp left at an end** on its own (now the player builds one); whether the rival AI should ever **raise one across a
  choke**; the lore line "Embankment, to standard. The standard did not say against whom." (for the owner); the boom
  **turning smoothly** between its four headings (more renders) instead of snapping.
- **Contingency: greened territories carry over to the globe** (the canvas's World view: the globe painted green where
  a won campaign battle greened its territory, a GREENED row on the territory card, the planet's share in the top bar,
  a campaign goal such as "green a quarter of Ithaca I"). Not now.
- Versus greening (the canvas's optional "Also win by" chip, held 5 minutes): the owner said Versus doesn't need it.
- The Greening panel's History series beside the Statistics graphs (it keeps its own last hour for now).
- Should the banks reach further, or the lake raise the water table round it? (2 tiles deep now.)

## The Build menu's tabs on a phone (fixed Nov 27 2026)

At 390 px the tab bar cut off "Terraform" (six tabs since Mega). DONE: on screens up to 480 px wide the tabs tighten
their letters and padding (and shrink a little more under 360 px) so all six fit across at 390 and 430 px without
scrolling sideways, full names kept; the desktop look is unchanged.

## A lighter dusk on slow devices (built Nov 27 2026, Auto only: open questions)

On Graphics Auto, dusk and dawn frames averaging over 33 ms across 2 s bring in a lighter grade (`duskWatch`,
`DUSK_LITE` in js/sunset.js; ART_GUIDE "The light dusk grade"): one soft-light pass over the ground for the three, no
heat shimmer, one soft-light gradient on the sun's half for the sky's tint and glare; back under 20 ms, at most every
6 s, faded over 1.5 s. High and Ultra always full, Saver unchanged. Measured in headless Chrome (software drawing):
13 to 24 ms saved a dusk frame on desktop 1600x900 and on a phone 390x844. Open:
- The thresholds (33 and 20 ms) are a guess: a device that draws the light grade at just under 20 ms goes back to the
  full one, slows past 33 and comes back again; the back-off (the wait doubling to 48 s) keeps that rare. Tune on a real
  phone.
- The light grade's sun side is a little less bright than the full grade's colour dodge (about 8% less red at the
  height of the dusk on the Rust). Fine by eye; the owner may want it closer.
- What's left at dusk is mostly not the grade: the long shadows and the evening's re-lit art. A lighter set of those
  for slow devices would be the next step if dusk still drags.
- Nov 30 2026 (the owner's Colony save lagged at every dusk): Auto now also changes over when dusk frames run 1.4 times
  the day's, after 1 s, and starts every sunset light where the day already takes 20 ms; the gradients are drawn from a
  quarter-size canvas and the long shadows' layer is kept between frames. Measured headless (software drawing) on that
  save: see the commit. Still open: High and Ultra keep the full grade by design, at about 2.5 to 3 times a day frame
  without the graphics chip; and the evening's lights (night pools, the re-lit sets) cost as much again as the sunset
  itself from 6:30 to 8:30 of the day, light grade or not.
- Dec 2 2026 (the evening still lagged): profiled function by function across the whole day, the evening's extra cost
  was not the re-lit art (drawn once a sprite, cheap) but the soft layers stretched over the screen, every one at full
  cost whether anything was in it: the city's haze (10 ms a frame on the owner's save), the night sky's light (7), the
  night glow map (4), the cloud shadows (8, by day too), and the land beyond the map (9 to 12, at every hour, on a map
  narrower than the screen), with the sunset's own passes on top. Now each soft layer is laid over only where there is
  something in it (`blitMarked`, the same picture to the pixel), the Ring's light is folded into the ground's grade,
  and the land beyond the map is kept between frames (README: "The evening drawn for less", "The planet view").
  Screenshots before and after differ by a shade or two at most (the Ring's light, now the same across the screen).
  Median frame, headless Chrome without the graphics chip, 1920x1080, z20, the lower of two runs, Auto:

  | | morning | day | dusk | evening (6:30-8:30) | night | dawn |
  |---|---|---|---|---|---|---|
  | owner's Colony save | 51 → 40 | 29 → 19 | 51 → 42 | 77 → 54 | 52 → 29 | 73 → 50 |
  | the same on High | 63 → 53 | 30 → 20 | 67 → 57 | 91 → 68 | 54 → 30 | 92 → 69 |
  | a new Colony game | 61 → 48 | 40 → 28 | 58 → 44 | 85 → 55 | 60 → 35 | 75 → 49 |
  | 37-minute Long Haul (fixture) | 71 → 51 | 36 → 25 | 63 → 53 | 97 → 69 | 61 → 36 | 78 → 53 |
  | owner's save zoomed out (z8) | 61 → 49 | 41 → 30 | 59 → 47 | 86 → 58 | 61 → 34 | 81 → 52 |

  Open (the owner's call): the evening is still about twice the night and the day's frame and a half again: what's left
  is the sunset itself (its two soft-light passes, about 13 ms, the long shadows 3, the Ring's arc 2) and the cloud
  shadows (still there at a third of their strength till night). On a desktop with a graphics chip those passes are
  close to free; without one, the next step would be a lighter evening for Auto only (say, the cloud shadows gone once
  the light grade is in), which changes the look. Recommendation: leave it, and check a real frame rate on the owner's
  machine in the evening (Chrome's DevTools: Rendering, Frame Rendering Stats) before changing the look.

## Economy balance audit to-do

1. **Resource bottlenecks.** [First pass](docs/economy-balance-audit.md#resource-bottlenecks); [the Ore pickup stalls](docs/economy-balance-audit.md#why-ore-pickups-stall) were Haulers giving way to Murmur Scuttlers roaming by the road to the Mine (1,005 of 1,154 trips given up on `d9bf339`, none to guns). Done (the owner's call, [third pass](docs/economy-balance-audit.md#murmur-on-supply-roads)): turn-backs to one building back off 5 → 10 → 20 → 40 s, output pickups honour the wait (they never did), the panel says why, and a rival sends three warbots to clear the road. On `d9bf339`'s first 28 minutes Mine pickups turned back fell from 69 to 20.
2. **Opening fairness.** [Long Haul spot check](docs/economy-balance-audit.md#opening-fairness-spot-check). Compare time to reliable Fuel, Alloy and Chips across mirrored starts. Include route length and ramp cost on Islands, Long haul and team maps. The doctrine games showed colony 1 winning 25 of 39 on Standard 25 and Long haul 21. Checked on six seeds ([side lean](docs/economy-balance-audit.md#side-lean)): no consistent lean, colony 1 50 and colony 2 58 of 120; only Standard 25 favours colony 1 (16–4), the starts are exact mirrors. Left: a 1v1 game always updates colony 1's units first (Teams alternate).
3. **Recovery after setbacks.** [First pass](docs/economy-balance-audit.md#recovery-after-losing-a-building); [road link cut](docs/economy-balance-audit.md#losing-a-key-road-link): the rival relays it in 20–45 s, output dips a minute at most. Still to run: a cut held under enemy guns or raiders.
4. **Investment payback.** [Production buildings](docs/economy-balance-audit.md#investment-payback) repay their cost within two minutes of their own output (the Ammo Plant five); the [Mass Driver](docs/economy-balance-audit.md#mass-driver-against-maglev) was tuned against Maglev, then slowed to a shot every 10 s over walkable land with two Drivers a Catcher at most ([the owner's call](docs/economy-balance-audit.md#mass-driver-overland-lines-and-two-drivers-a-catcher)). Still to do: roads with Trucks, Express and rail, and trade, on routes suited to each.
5. **Doctrines and snowballing.** [40 swapped games](docs/economy-balance-audit.md#doctrines-and-snowballing): Herald 11–4, Salvager 10–6, Architect 8–8, Warden 6–9, Steward 4–12; the leader in goods made at 10 minutes won 65%. The owner: the Herald stays; the Steward, the default rival, made stronger ([third pass](docs/economy-balance-audit.md#the-steward): bots 10% faster, army 15% faster from a minute sooner): 6–8 with 2 undecided on the same 40 games (from 4–12), and third of five on six seeds (20–22). Next: the Architect went 13–31 on six seeds (5–23 on the four new ones); look at what its Missile programme costs its army. **Done ([economy audit, Nov 26 2026](docs/economy-audit-nov26.md#2-the-architect)):** the cause was its build order (its extra Smelter, Tap and Fab ahead of the Mine, Harvester and Grove Planter that feed them) and its Fuel, not the Missiles; its inputs now come first and its programme waits for a Mine and a Harvester at work: 10–22–4 → 16–15–5 in 36 games, about even with every doctrine but the Herald; on the two-seed tournament (Standard 25, Long haul 21) Steward 9–6, Salvager 9–6, Architect 8–7, Herald 7–8, Warden 4–10 (was 7–8). Open: is the Warden's drop these two seeds only, or does it need the push the Steward had? Include human replays when available.
6. **The late Chip and Crystal shortage on Long haul** (for a later audit): in undecided Long haul games both sides sit at 0 Chips from about minute 20 (seed 15 to 45 minutes: both Foundries "Waiting for Chip", colony 1 out of Ammo from minute 26; the before-merge stalls look the same). Where do the Chips and Crystal go, and why does neither side expand to new Crystal? **Done ([economy audit, Nov 26 2026](docs/economy-audit-nov26.md#1-chips-and-crystal-late-on-long-haul)):** not the ground (hundreds of Ore and Crystal outlast every game) nor a demand spike (the Foundry takes nine Chips in ten): the rivals kept one Mine, one Smelter and one Fab at work as their fields worked out. A thin chain now gets its next Mine, Smelter, Fab, Tap or Harvester first (`AI_THIN`), and Long haul's Ore and Crystal hold half as much again (`haulRich`): Chips a colony-minute 2.29 → 3.03, Crystal 1.88 → 3.29. Open: two of four Long Haul 2v2 games now reach the hour.

## The Economy panel (built Nov 26 2026: calls made, open questions for the owner)

Built from the owner's ask: goods flow, like the Workforce panel, replacing the Goods panel. Calls made:
- **Y** (Goods' old key) toggles it and a tap on any good opens it on that good; **I** and the pause menu's Statistics
  open History. Shift+E was taken (Express), and Y already meant "goods". From the pause menu it pauses to plan so the
  panel can be used; the end screen and Observer mode keep the old Statistics screen (there's no colony to act on).
- **Rates are the last two minutes** (`goodRates`, the same as the old Goods panel); the flow along a link is an
  estimate from the recipes (made rate × recipe, shared among that good's makers), not a counter: nothing new was
  added to the simulation or the save.
- **The Bottleneck causes are Why idle?'s** (`goodWhy`, `outWhy`), so their words match a building's own panel.
  On the owner's Nov 24 saves the top finding was *the Command Base that no road joins to it*: parts of that colony's
  roads aren't joined, so Smelters and Chip Fabs on one network wait while Alloy and Crystal sit at the Command Base.
  Make more Haulers is shown only where Haulers are too few or all busy, never for a split road network.
- **Prioritise this** makes the ladder Manual (that's how wfOrder works); its toast says Workforce changes it back.

Open questions:
- ~~Should a split road network get its own quick action?~~ Done (owner approved): **Join the roads** finds the
  shortest buildable road between the two networks (`roadJoinRoute`, Route to's search), outlines it in red and plans it
  in Paths for Build or Clear; a join already planned (a Ramp site included) is shown, not planned twice. On the owner's
  Nov 24 10:24 save the join was already half planned (a Ramp being cut at 29,43): it says so. With that plan taken out
  it plans 4 tiles and a Ramp (3.8 Cement, 1 Fiber); the networks join 2.5 minutes after Build and the Crystal and
  Cement at the captured Command Base reach the Chip Fab and Armory. Open: should it also look past the first split
  (a chain of three networks), or offer a Port and Ferry where only water lies between?
- Per-building throughput (goods a minute each) would make the link widths exact; it needs a counter in the sim and
  the save. Worth it?
- The History tab's buildings list scrolls in its own box on a short screen; fine, or page it?

## The Workforce panel and priority ladder (built Nov 25 2026: calls made, open questions for the owner)

Built from the owner's late-game complaint (can't tell what Workers are doing; they're not in the factories wanted).
Calls made:
- **Shift+K** opens it (first Shift+W; moved Dec 2026 so Shift+W/A/S/D always pan fast), and so does a tap on the top bar's **Workers**
  count (the Haulers and Warbots counts still open Your robots, as does U). Your robots has a Workforce button too.
- **On a desktop it sits to the right** (three columns, about 1100 px wide) so the map's lines to each Worker's job
  show on the left. It fits without scrolling at 1280x720, 1440x900 and 1920x1080 with 14 rows; the Workers list
  pages seven at a time and Problems shows its first six. A phone scrolls it as one column like other panels.
- **The rows** (`WF_ROWS`): Oil Pumps and Refineries share Oil and Fuel; Ammo Plants, Missile Factories and Nuclear
  Reactors share Ammo and Missiles; each gatherer has its own row. Rows with nothing built are hidden (keep their
  places). Specialists' buildings (Agribots' farms, Pavers' Roadworks) aren't on it: they never take a Worker.
- **Builders kept free on Manual** (decided by the owner, Nov 25 2026): with Building sites below the top of a Manual
  ladder, 1 Worker is kept free for building (not 2), so construction never stalls but the order is honoured;
  Building sites' At most 0 keeps none (on Auto too). Auto unchanged.
- **Minimums fill faster** (decided): free Workers fill a shortfall at once, and with none free up to 2 a pass are moved
  off donors (stalled, plenty, lower rows; one walking there counts), never from a pinned row, a row at its minimum or
  Keep staffed. (It used to wait for somebody to be idle before even looking.)
- **Pins vs. full storage** (decided): a pinned row's or Keep staffed building at its stock limit lets its Worker go
  after the usual 10 s (it can't work), and gets one back first, ahead of its row and everything else, once it has room.
- **Presets** (decided): the fixed Economy, War and Build-up, plus three of the player's own (Save as preset 1/2/3,
  renamable, Custom 1/2/3 to start), kept per device in localStorage; loading one sends the usual wfOrder/wfRow orders.
  Open: share a preset with a friend (a code), or keep them in the cloud save with the rest.
- Open: a ladder per Outpost area (far-off bases), and showing the ladder's effect over time (Workers per row graph in
  Statistics).

## The cinematic main menu and the coral game (built Nov 24 2026: calls made, open questions for the owner)

The owner picked M2, the cinematic Command Deck main menu, in the icon's coral, and then coral for the whole game
(Contingency stays blue). Calls made:
- **Planet is now the default Menu background** (it was Classic): the design is built round the big planet. Classic
  still works (the planet's marks hide, the panels stay solid). Keep Planet as the default?
- **Alarm red is a magenta-red** (`#ff4d8a`) in the coral game, and the Missions' light is cyan, so neither is
  mistaken for the coral accent. The map's player colours are untouched, so VERMILION's red still sits close to coral
  in the callsign block: worth a look in play.
- **The planet's face** is sharpened from the Contingency globe's 2048 picture on the web build; the one-file build
  keeps the small atlas (drawn up smoothly) rather than carry 1 MB more. Its light is fixed (no orbit on Home now).
- **Custom Game on a short screen** (a phone on its side) scrolls as one column under a slim header: a two-column
  version could fit more at once.

## Aiming defences (built Nov 23 2026: calls made, open questions for the owner)

A defence's panel has **Aim** (`T`, then tap an enemy) and **Clear aim** (`X`); with a mouse, a right-click on an enemy
while the panel is open aims it, Shift+right-click every defence that reaches it. Calls made: the lock survives the
enemy slipping out of reach for 4 seconds (`FOCUS_GRACE`), so a robot dodging round the edge of the ring is picked
up again; a Mortar Pit can shell a chosen enemy building at 3 a shell (half a shell's 6 on a robot, so Mortars don't
out-shell Howitzers on plain buildings); a Disruptor Tower has no aim. Open:
- **Selecting several buildings.** There's no box- or Shift-select for buildings, so Shift+right-click stands in
  (every defence of yours in reach). A real multi-select (a box round defences, Shift+tap on a phone) would also help
  turning a row of guns off or on together. On a phone, aiming is one defence at a time for now.
- **Armored trains** keep picking their own targets: worth an Aim on the train's panel?
- **The rivals** don't aim (their defences pick as before). A Warden that focuses its guns on a Bulwark would be a
  sharper opponent.
- Should an aimed defence also hold fire at everything else while its target is out of reach (a "hold for it" mode)?

## Safe routes for goods carriers (fixed Nov 23 2026: calls made, open questions for the owner)

The owner's Volcano report: the rival joined its road to the far end of his, the short way to his far sites ran
through its base, and his Haulers and trucks drove in and were blown up. Routes already paid for every tile an enemy
gun reaches, but with no way round they drove through anyway, and a route planned before a gun went up (or was
loaded) was never looked at again. Fixed: a carrier's route that still runs into a gun is searched again with that
ground closed; one already on its way plans again within a second of a gun going up ahead (`routeCheck`).
- **Call made: with no safe way, they wait.** The job isn't handed out again for 10 s, the building's panel says
  *No safe route: enemy defences in the way*, and a message says so (every 45 s at most). Workers and Pavers, who can
  walk off the road, go round on foot when the roads all run through the guns. Haulers don't: they crawl off-road at a
  quarter speed and could be shot on the way. Open: should a Hauler crawl round a short gap after all?
- **Enemy warbots stay a cost, not a wall:** routes pay to go round them and a carrier turns back when they're ahead
  (`foeSweep`), but a road with warbots on it isn't refused outright (they move about; the carriers would stand idle
  every time a patrol crossed). Open: a short memory of where enemy warbots stood (a decaying sightings map, saved for
  multiplayer), so a road a rival keeps guarded is avoided between sightings too.
- **Rival roads** cost no more than any road on open ground; on the rival's land they already cost more. Open: an
  extra cost on a rival-owned road anywhere.
- AI-vs-AI games don't stall (two players, ten seeds on Volcano, Standard and Long haul: every one finished, most
  within a few minutes of before; one Long haul game ran 10 minutes longer, one Volcano game changed winner, chaos
  from small changes); almost all their carrier losses are raids, not routes.

## Built in November: city layout and a siege gun

Feed links (a factory beside its supplier is fed straight across), the Keep (a fortified base whose aura
toughens Walls and defences), the Rocket Truck (a mobile siege launcher between the Mortar and the Silo) and bulk
trade (the Trade Terminal: full lots by Road Train or Freight Train at below-cost rates) are in the game; see the
README. The Terminal ended up a building each colony puts up itself, 16+ tiles out, rather than a neutral one on
the map edge: roads and track can't run outside your border, and this way it's fair on every map shape.
Still open: a neutral, shared exchange the rivals compete over; contracts for Chips or Ammo.

## Redraw the code-drawn art through Claude Design (the owner, Nov 23 2026: the plan)

Everything the game draws live in code, with no images, looks plainer than the rendered 3D art. The owner's call: redo
it all, one piece at a time. Each piece starts as concepts on a Claude Design canvas (the Terrafall Art design system),
the owner picks or marks them up there, and the chosen look is then built into the game (rendered with `renderer/`
where it can be an image; where it has to move or follow the map, such as roads or rain, the code keeps drawing it but
to the approved design, with new textures and sprites). In order:
1. **The Contingency globe** (built Nov 23 2026: concept A, "Satellite"; ART_GUIDE.md, The Contingency globe): a
   realistic planet, natural coastlines, relief, smooth borders, drawn in WebGL. The menu planet shares its colours
   (its face is recoloured from the same picture). Canvas: https://claude.ai/artifact/Erzr8o7X7ZxnmTbbeNZ9Wb
   Loose end done (Nov 23 2026): the clouds drift slowly east over the ground as a layer of their own (WebGL and
   per pixel; still with reduce motion on).
2. **Passenger Town's buildings** (BUILT Nov 23 2026; ART_GUIDE Batch 33): rendered 3D buildings in place of the
   code-drawn boxes. The owner's decisions on the concepts ("looks great"): day and night renders shipped (morning and
   evening made in code from them), in a bundle of their own loaded only for the map; the town's night lifted a little
   over the shared night (more roof lights, some of the day render in the night one); a building in front of your
   robots fades; the arcade's ribs thinner and the zebra crossings lighter; heights in `TOWN_KINDS` matched to the art
   (they only draw: where a sentry's shots come from); stripping in two art steps (scaffold, frame), faltering lights
   small code overlays. Loose ends done (Nov 23 2026): the fade is judged by each building's picture (its solid pixels
   over the robot), so a robot behind one building no longer fades its neighbour; a tap picks a building by its
   picture, upper floors and roof included, the one in front where they overlap (robots in front still first). Other
   tall sprites the same way: Mooring Masts, Keeps, turrets' heads and the like (`buildingUpperAt`), and the Walking
   Factory's whole sprite.
3. **Weapon effects:** laser beams, muzzle flashes, the white blast flash, tracers, missile trails, impacts.
4. **Sunsets, sunrises and the sky light** of each biome.
5. **Weather:** rain, snow, sandstorms, fog, storms and lightning (the Atmosphere Engine's too).
6. **War scars:** craters, scorch, burnt ground, wreck debris.
7. **Roads, Express lanes and their sign gantries,** rails and pipes where code-drawn.
8. **The Murmur's tunnel ridges, oil puddles, night light pools.**
9. **The robots' work animations** (welding, paving, drilling, scything): small tool sprites.
10. **The menu planet** (shares the globe's new look: its face already has the globe's colours; its shading, lights and clouds still to do), **the minimap** and **the interface** (panels, buttons, icons).

Also done this way: **the Grader and the Earthworks** (BUILT Nov 26 2026: concept A, "Dozer"; ART_GUIDE Batch 35),
rendered with `renderer/`, their ground and the plans' overlays drawn in code to the canvas. Canvas:
https://claude.ai/artifact/HDT4AcWrYxcKd7Wvn1NTjU

**The Ring's space backdrop** (BUILT Nov 27 2026 while the owner slept, Claude's pick of three: "Shadow pass"; ART_GUIDE
Batch 40). Canvas: https://claude.ai/artifact/TtNr58yaFT34Bdfby21YnX. The concepts were A Shadow pass (the backdrop follows
the day: the rocks pass through Ithaca I's shadow, so night is an eclipse with the planet a black disc ringed with light
and its colonies' lights), B Crescent (one still view: a big crescent low in the corner, the Ring thrown wide) and C
Ringplane (the Ring edge-on as a bright blade across the sky, more drifting rocks). Open questions for the owner:
- Is A right, or B or C (each is a `look` in `tools/ringsky/ringsky.py`: run it with `crescent` or `ringplane` and the
  game takes the new pictures with no code change)? Or A's day picture with B's size and corner?
- The planet no longer turns (the old one did, once in nine minutes, too slowly to see): a turn would mean a strip of
  pictures or per-pixel shading again. Worth it?
- The night side shows the colonies' lights but not the war on them (the menu planet's flashes and fires): add a few,
  as a small overlay on the night picture?
- On the phone the planet sits low on the right, behind the bottom dock at times: higher, or smaller?
- Ringfall streaks still cross the sky in code; at night, should they show as bright sparks against the dark planet?

## The Walking Factory (built Nov 23 2026: open questions for the owner)

The owner's pitch (approved): "a huge old Accord mobile factory, a dormant machine, crawling slowly around a loop through
the middle of the map. Park robots aboard to claim it. While you hold it, it builds for you as it walks, so your front
line moves with it and both sides fight to board it." Built as `SHAPE_PRESETS` `walker` (README, The Walking Factory;
the help's section; js/walker.js for the look); the mission *The Walking Factory* (First Contact) teaches it. The design
calls made in building it, each a default for the owner to keep or change:

- **Size and speed:** its deck (where robots count as aboard) reaches 2.8 tiles from its middle (a hull about 5.4 × 3.4
  tiles on six legs); it walks 0.32 tiles a second, so a loop takes about three minutes on a Medium map (`WALKER`).
- **Its path:** dormant in a cradle at the very middle (as far from every colony), it wakes when first claimed and
  walks out a spur toward the claimer's base to a circular loop round the middle (radius 0.45 of the way to a base,
  kept 9 tiles short of a landing zone), then round it for good, turning round toward each new holder. A loop round the
  middle is fair for two, three and four (the map's symmetry carries it); the spur toward the claimer rewards the
  first claim. Open: a loop that pauses at each colony's side, or a figure-eight through the middle for two players.
- **Its yard:** the loop and everything inside it (3 tiles out past it) is bare, flat ground where nothing can be built
  (no turrets parked on its track, no Trade Post, Uplink or nest on it), and a lane is opened from each base to it.
  The map is flat (one level). Open: let colonies build inside the loop, or allow roads only.
- **Warm-up:** it can't be claimed for the first 4 minutes (`WALKER.wake`; at once in the mission). Without it the
  first band of starting warbots to arrive (20 s in) took it, and in AI games the first holder won every game (12 to
  14 minutes) without it ever changing hands.
- **Boarding and capture (king of the hill):** armed robots on its deck are aboard. One side alone aboard claims it in
  15 s for one robot, each more 25% faster (at most twice as fast); two sides aboard (allies are one side) is contested,
  frozen; an enemy alone aboard first takes the holder's hold down to nothing, then claims it. Its holder keeps it with
  no one aboard. An unfinished claim fades.
- **Riding:** a rally flag planted on its deck (a move order, the Send warbots aboard button, or its own Warbots') rides
  with it, so the robots holding it walk along and keep pace; they stay aboard until given another order. Robots aboard
  that belong to its holder recharge (4 a second) and get a round of Ammo every 3 s.
- **What it builds:** a Warbot every 50 s while held and not contested, onto the holder's flag on its deck (at most 5 of
  its Warbots alive per holder, never past the robot limit). Open: other robots by stage of the game, goods (crates
  dropped as it walks), or production that speeds up the longer it's held.
- **It can't be damaged** or destroyed: only boarded. Open: armour that guns can knock down to stall it for a while.
- **The rivals:** keep 2 to 4 guards aboard while they hold it (two more per enemy aboard), and send a band of at least
  4 (or what they have, at least 3) to claim or retake it, every 25 s at most (8 s with enemies aboard).
- **Lore:** named an "Accord Mobile Works", walking its circuit for the crew aboard ("Circuit held for the Accord. Output
  allocated to the crew aboard."). Where it stands on Ithaca I (a region, a name on the atlas) is the owner's to place;
  nothing in LORE.md was changed.
- **Balance watch:** holding it early snowballs (free Warbots plus a recharging, reloading crew); the cap of 5 and the
  50 s line are the knobs.
- **Art: done** (Nov 23 2026). The owner picked look A, the "Foundry Crawler", of three concepts (B the Accord Strider,
  C the Factory Block), and it's installed: rendered with `renderer/b/walker.js` (ART_GUIDE, The Walking Factory), six
  walk frames and a rest frame at every time of day, its holder's parts a tinted light layer, loaded only on its map.
  The deck (about 2.7 × 3.2 tiles) sits inside the 2.8-tile ring that counts as aboard; the ring was kept (a rule), so
  robots among its legs still count. Open: B's lit deck ring and knee lights carried over for more of a "still running"
  feel at night; a Warbot seen rolling down the chute as one is built.

## Army Groups (brainstormed with the owner Nov 23 2026; stages 1 and 2 built Nov 23 2026)

The army ends up as one blob that splits itself between Outposts; on big maps the owner wants several armies, each
with its own job. Control groups (Ctrl/Cmd + 1-9) exist but are only saved selections.

- **Army Groups** (up to **6**, the owner's pick): a name and a colour badge, a home (Outpost, Keep or a spot), a target
  size and mix (e.g. 12 warbots, 2 Bulwarks) and a standing order: **Hold**, **Defend area** (engage what enters a
  circle, then return), **Patrol** (loop 2-3 points), **Attack** (attack-move along waypoints), **Follow** (shadow
  another group). Suggested extras for the owner: **Escort** (stay with a convoy, train or Road Train) and **Raid** (hit
  the nearest enemy economy in a region, then come home).
- **Reinforcements:** the Bot Foundry sends each new warbot to the group most under strength, by a priority you set;
  overflow to a Reserve. They travel in batches. Outpost garrisons stay separate ("keep N warbots").
- **The rally point sits alongside** groups (the owner's pick): it is the Reserve's home.
- **Group cards** on screen: badge, count, health, Ammo, order. Tap selects, twice jumps; drag onto the map or
  minimap to send it.
- **Later (stage 2, built below):** per-group behaviours (retreat below a health level, reload a few at a time, aggressive/defensive/hold
  fire); a zoomed-out command view of group icons and order arrows; group banners and minimap marks; rivals using
  groups (defence, raid, main army).
- **Order of work:** groups, reinforcement routing and group cards first; a Claude Design canvas for the group cards
  and panel before building (the owner: later on).
- **Stage 1 BUILT (Nov 23 2026):** groups, reinforcement routing and group cards (README, Army Groups; How to play,
  Army Groups; the mission *Standing Orders* in War). Escort and Raid left out (unconfirmed); the order list
  (`AG_ORDERS`) takes new ones. Calls made, for the owner to confirm or change:
  - **Priority is strict:** a new unit goes to the highest group in the list that's under its target size (not
    spread by shortfall), so moving a group up means "fill this first".
  - **Garrisons first:** while an Outpost or Keep is short of its "keep N" and the Command Base hasn't the free warbots
    to send it, new units stay in the Reserve (which refills garrisons). With a rally point set, new warbots stationed
    there refill no garrison anyway, so groups come first then.
  - **Batches:** a recruit waits at the Command Base until 3 are ready (or what the group still lacks), or 30 s, then
    they march out together (the existing squad pacing). Numbers in `AGROUP` (defs.js).
  - **Direct orders pause the whole group** (its card says Paused); the rest of its units stay on its flag. **Back to
    order** puts every unit back. **Recall all** brings groups home and pauses them too (their flags stay).
  - **Keys:** Alt/⌥ + 1-6 selects a group (twice: goes to it), Alt + Shift + 1-6 opens its panel. Control groups keep
    1-9; saving them with Alt is now only 7-9 (Ctrl/⌘/Shift still save 1-9).
  - **Home:** a new group's home is the Outpost, Keep or Command Base its units stand by (within 6 tiles), else their
    spot; an empty one starts at the Command Base with target 6. A group from a selection takes its size as target;
    adding units raises the target to fit. A lost home becomes the spot where it stood.
  - **Dragging a card** onto the map or minimap gives an Attack order to that tile (it holds there after).
  - **The Reserve card** sits at the end of the strip: army units in no group (posted garrisons not counted).
  - **Defend area** sizes: 4, 6, 8 or 10 tiles, picked in the panel before tapping the middle (or Around home).
- **Stage 2 BUILT (Nov 23 2026): Raid, behaviours, the command view, rivals' groups** (README, Army Groups stage 2;
  How to play, Army Groups; *Standing Orders* has Raid and behaviour goals). Escort left out (not approved). Calls:
  - **Raid targets** score by value (factories 7, Depots 6, mines 5, Haulers and trucks 5, Workers 3, roads 2,
    junctions 3), less for armor, distance and armed foes near; never defences or anything a gun covers, nor where
    armed foes outnumber the group. Its area is a circle (4-10 tiles, 8 to start), like Defend area's.
  - **Pull-out:** 40% lost, armed foes near the target outnumbering it, health under 35% on average, half out of
    Ammo, 2 minutes at the targets, or nothing safe left. It marches home without stopping to fight.
  - **Then:** Repeat (to start; out again once at 70% health, 10-60 s) or Once, then hold: the player picks.
  - **Retreat when weak is per unit**, not the whole group: a unit below the level goes to a Repair Station (even
    mid-fight: you chose it) and rejoins mended; the group fights on. With no Repair Station they fight on. Off:
    nobody pulls out. 25% to start (groups no longer use the general 35% rule).
  - **Reload rotation** on to start; a third (at least one) away at most; each fills up while there.
  - **Hold fire = shoot back once shot at:** when any unit of the group is hit, the whole group may fire for 5 s.
    A Raid ignores Hold fire at its targets. Aggressive adds 7 tiles of chase.
  - **Command view:** Tab (free on the map; the build menu keeps it for its tabs) or the minimap's Command button,
    and on its own at zoom 13 px a tile or less. Dragging a banner gives Attack, as dragging a card does.
  - **Rivals:** raids as a Raiders group (Once), and a Home Guard group under siege (not the Salvager). The main army
    stays on the march logic. AI-vs-AI (10 games, 3 maps, all five doctrines): every game still ends, mean length
    18.4 → 18.3 min, wins Herald 4, Salvager 5 → 4, Steward 1, Warden 0 → 1.
- **Open after stage 2:** Escort; a target mix; should the main army march as a group; Retreat for the whole group as
  an option; a waypoint route for Raid's way in.
- **Open after stage 1:** should a group's units garrison inside an Outpost home on Hold (they stand beside it now)?
  Should the Army panel's Attack/Hold be able to draw on groups? A target *mix* (12 warbots, 2 Bulwarks) isn't built:
  groups take any army unit.

## Three new maps (the owner's ideas, Nov 23 2026; to build later)

- **Orbital platforms** (high atmosphere): **built** (Nov 2026; `SHAPE_PRESETS` `orbital`, `orbitalMap` in js/world.js, `ORBITAL` in js/defs.js,
  the rules `orbSet`/`orbTick`/`orbBoxes` in js/sim.js, the order `bridgeSet`, `aiBridges` in js/ai.js, the look in js/orbital.js; README, Orbital
  platforms). The owner's decisions: the platforms are Accord station decks with an ordinary economy (the Ring's: Stalk, soil, Ore, Crystal, Stone, oil);
  a bridge can't be raised with a robot on it; aircraft, Airships and Missiles work as on The Ring; two players, five decks (Small, Medium) or seven
  (Large and up). Bridges start down; two control boxes per bridge, held by armed robots near or the land round; Raise warns 4 s, Lower and Raise take 3 s,
  20 s rest. Argos's rules (no Murmur, no weather, no dust storm). Open: **four players** (a deck each round a middle deck); **more layouts** (a ring of
  decks, a long chain); **bridges that can be destroyed** (or a bridge that jams) and a Warbot or Missile attack on a control box; **raising with a Worker on it called off sooner** (a stuck-unit rule); whether boxes need a
  cost or a cooldown per colony; a **mission** teaching the bridges (none yet); a rival that **sends a squad to hold** a contested box.
  **Backdrop** (Nov 27 2026; ART_GUIDE Batch 39, canvas https://claude.ai/artifact/TtwzU6nmnCU3uTq9GH32ZQ): installed concept A, the Limb
  (Ithaca I's Rust coast far below, the limb and the Ring; day, dusk, night pictures). Open: whether the owner prefers B (Nadir, the Ring's shadow
  bands) or C (Terminator); a **view that differs per planet seed** (another stretch of coast each game, from the same painter); the decks' **own
  lights at night** spilling onto the near cloud; a **ringfall streak** now and then (as The Ring map has); the Wren or a Carrier passing over.
- **The Ring** (in space, among the Ring's big asteroids): **built** (Nov 26 2026; `SHAPE_PRESETS` `asteroids`, `ringMap` in
  js/world.js, the space in js/ring.js; README, The Ring). Two players: a home asteroid each, a rich rock in the middle with a
  side rock to each side of it (the Trade Posts), a chain of stepping stones and resource rocks between, empty space
  everywhere else (`T_CHASM` that no road, bridge or Sky bridge crosses): armies cross by Viaduct or Ropeway where the gaps
  are short (3½ to 6 tiles), and otherwise fly (Cargo Plane drops, Airships between Mooring Masts, Vulcan Bombers, Missiles).
  Argos's ground and rules (the biome is forced to Lunar: no Murmur, no weather), no dust storm, more oil than any other map.
  Rival-vs-rival (Normal, Balanced both, Medium and Large, 4 seeds each, 45-minute cap): 5 of 8 games undecided on the Ring
  before the rival flew (the rest won at 20, 35 and 45 minutes), 8 of 8 on Sky islands. The Viaduct chain was measured to join the two home
  asteroids by minute 10, so the games stalled at the Viaduct (both armies meet there; the spans get shot down), not for want of a crossing.
  The rival now also flies bands of warbots over in Cargo Planes (README, the AI: *The rival's aircraft*): 2 of 8 undecided.
  Open: **drifting rocks** (the owner likes the idea as a later one: the asteroids stay put today, only the backdrop moves;
  a rock that drifts would change the Viaduct spans, so spans would need to hold or fail); **three and four players** (a
  home asteroid each round a rich middle one: only two now); the rival flies Cargo Planes but builds **no Airships or Mooring Masts**
  and drops **no Outposts or supplies** (an Architect's Airship line to a foothold on the rival's asteroid is the natural next step:
  a Drop Outpost and two Workers to build the far Mast, then the line feeds a band six at a time); whether the Ring needs a **mission** (none yet).
- **Hollowgate** (caves and surface; called Half underground until the owner renamed it, Nov 28 2026): **built** (Nov 26 2026; `SHAPE_PRESETS` `caves`, `cavesMap` in js/world.js, `CAVES` in
  js/defs.js; README, Hollowgate). Two or four players (not three: the owner's call), half the colonies starting inside the caves and half out on the surface:
  inside, the Hollow's dark look, plenty of Ore and Crystal, nothing grows, and no Missile, bomb, aircraft or Mass Driver canister reaches
  in; outside, the Biome's surface with the stalk groves and crop soil and **no Ore or Crystal at all** (nor from Ringfall: tuned Nov 27 for forced mutual encroachment with the Murmur off). A solid wall (no road tunnels through it) runs between
  them with two or three mouths, narrow gates or wide mouths by seed; each side starts with an extra stock of what it lacks
  (Fiber and Fuel inside; 130 Ore, 60 Crystal and 30 Alloy outside, about the first eight minutes) and has to branch out through the mouths; the Murmur, if on, live in the caves and on the surface (mirrored twin nests); the rival plays either start
  (`aiNoCrops`, `aiBan`, the mouth pull in `aiSearchSpot`). Rival vs rival, Murmur off (Normal, 2 players, Medium seeds 11 to 18 and Large 21 to 24; and 41 to 45): before the tuning 6 wins for the start inside and 6 outside (6 to 23 minutes); now 7 and 10 of 17, all decided, 7 to 28 minutes. The outside rival's Outposts and Mines are in the caves by minute 4 to 10 and the inside rival's Outposts reach the surface by 6 to 14. Open: the Ore and Crystal a colony outside holds are all from the caves, so a long game is decided at the mouths; a mission that teaches it.
  Open: **three players** (parked: `cavesMap` still lays out three colonies, an outside pair and one inside on the line, but the map takes two or four for now, `evenOnly`: the owner will decide whether and how the split of three comes back); **more entrance layouts** (a mouth that opens or collapses, a drop shaft, a natural bridge over the wall, side by side
  gates in a long wall, more than three); **caves with more to them** (underground lakes, floating Crystal masses and ceiling tremors as
  in the Hollow, a Murmur mound under the middle, the Bloom's veins as an optional Fiber source); **entities in the caves' own
  light** (units and buildings are drawn in the surface's light at day: only the ground is graded dim); **the caves for the Ring** (an
  asteroid with a cave); more than two starting kinds (a colony on the wall's top); whether an inside colony should get a Ropeway kit; the
  rival's early mouth rush on a long game (it expands through the mouths when it runs short, a few minutes after the opening stock is
  spent: it could go sooner); a mission that teaches the caves (none yet).
  **The cave mouths' look** (Nov 27 2026; ART_GUIDE Batch 41, canvas https://claude.ai/artifact/2xisTdvTUURmUHkeXE1jWs): the Rock Arch is installed, my pick as the owner asked. Open: whether you prefer B (an Accord adit, which would add
  history LORE.md doesn't have: vanguards surveying under the roof) or C; a different look per mouth size (an arch for narrow gates, a broken roof for wide mouths); the wall's own long faces are still
  flat rock tiles away from the mouths (the cheeks fade into them over six tiles: a ridge along the whole wall would be the next step); and units are drawn in the surface's light inside the throat.

## Passenger Town, the city map (built Nov 22 2026; the owner's decisions Nov 23 2026)

The owner's design (approved): the empty Accord town between the bases, its streets a maze, its buildings stripped
for salvage to open new ways through, cover beside them, caches, old sentries, rivals that strip near their routes.
Built as `SHAPE_PRESETS` `city` (README, Passenger Town); the mission *Passenger Town* (First Contact) teaches it.
The open questions, decided by the owner ("do your recs", Nov 23 2026):

- **Strip order on the building's panel (S): kept.** Workers in Terrafall are never selected, so the colony's free
  Workers go, up to 3 a building, like Call a worker.
- **Sentries stay part of their building**, not robots, **but now guard their post against anything:** they shoot the
  Murmur that come near as well as any colony's robots, and a Murmur creature right beside the building claws at the
  sentry (`TOWN.murmur`, half its bite a second: modest, so a pack passing through wears one down, it doesn't strip
  the town of them). Warbots are still sent by selecting them and tapping the building.
- **Salvage numbers: kept** (a unit every 4 s a Worker; `TOWN.perTile`; caches; sentry armour 40, 2.5 damage a second).
- **The avenues are real roads (BUILT):** worn old Accord roads (`TOWN.avenue`: plain road surface, road speed), owned by
  no one till a colony's land takes them (`S.wown` -1: `wayOwner` falls back to the land's owner), so Haulers and trucks
  use them once a colony's roads join them, and they wear, are torn up and can be removed like any road. Nothing stands
  on them and no arcade closes them, so the town has a backbone; the side streets stay old paving. Two colonies: the
  middle street from base side to base side. They end at the town's edge (the few tiles to the base are the colony's to
  lay). Recommended, not asked: a mission goal (*Join a road to the town's old avenue*).
- **Three and four players (BUILT):** four on a square map, a colony on each edge a little left of its middle, a square
  town with the town square and its one civic tower in the middle and an avenue in front of each colony right across the
  town (a #), turned 90° tile for tile; 2 vs 2 pairs neighbours (bottom and left against top and right). Three on the
  round planet, a round town (reaching further out between the colonies than in front of them), an avenue from each
  colony's side to the middle; a grid can't turn 120° tile for tile, so the thirds are matched as near as it allows
  (the same sentries, caches and arcades; salvage scaled even), like the rest of the three-player maps. The map card says
  3–4 players. Open: the three-player town's diagonal avenues are staircases on the grid, so a Hauler's trip along one
  to the middle is longer than straight down the first colony's (the trip on foot is about the same).
- **Trade Posts in the town: kept, as the town market:** only on a square or a parking lot, never in a street or by a
  welcome sign (`townPostOk`).
- **The look:** the buildings are rendered sprites (ART_GUIDE.md, Batch 33); the ground is drawn in code. Roads on the
  town's ground (the avenues, and any a colony lays) show through its paving.

## Contingency: deeper factions with sealed orders (proposal, shelved Nov 23 2026; maybe an overnight job)

The owner wants the four callsigns to play very differently, with strengths that unlock over a campaign. The owner chose
**pick 1 of 2 at each order** for variety and will review the upgrade list below before it is built. Plan: show the
Sealed orders panel and the callsign screen as a Claude Design canvas first, then build.

- **Structure.** Each faction has: a founding strength (today's perk, made bigger, plus a globe ability); three sealed
  orders that open at T+6, T+14 and T+22, or sooner on the faction's own milestone, each a choice of 2 upgrades kept
  for the campaign; and one weakness. Rivals open orders too, and the yearly Report names them.
- **COBALT** (roads, movement and supply). Founding: road perk; Command Groups move 2 borders through a chain of held
  territories. Milestone: 6 connected territories. I: Seawall Standard (cheaper Ports/ships, a Port at the start on
  naval maps) or Interstate (Express lanes and Maglev from the start, faster trucks). II: Supply Lines (+1 Reserve per
  territory linked to home) or Relay Convoys (reinforcements drive into battles next to your land). III: The Grand Trunk
  (once a turn, move a Command Group to any held territory) or Accord Engineers (half-cost bridges, tunnels and
  viaducts; enemy roads in your land become yours). Weakness: walls and fortifications cost more.
- **VERMILION** (industry, heavy armies). Founding: mines perk; Command Groups recover stars faster. Milestone: win 4
  battles. I: War Foundries (cheaper, faster warbots) or Deep Shafts (mines last twice as long, faster Quarries).
  II: Heavy Patterns (Bulwarks and Howitzers from the first minute, extra armour) or Salvage Rights (wrecks drop Alloy;
  destroyed enemy buildings pay Reserve). III: Mountain Works (every battle starts with a Keep; new Command Groups half
  cost) or Siege Doctrine (attacks cut 1 more fortification). Weakness: slower farms and Fuel; digging draws the Murmur.
- **VIRIDIAN** (growth, holding land, against the Murmur). Founding: farm perk and Reseed; held territories slowly grow
  +1 income. Milestone: clear the Murmur from 3 territories. I: Firebreak (stronger Torches; the Murmur can't spread
  into your land) or Green Belt (+1 Reserve per territory held 5 years). II: Living Hedges (regrowing hedgerow walls
  that slow enemies) or Biofuel (half-cost farm Fuel; Generators run on it). III: The Garden Holds (half-cost
  Atmosphere Engine; your land heals the Murmur meter) or Last Harvest (once a campaign, every territory pays double for
  a year). Weakness: warbots cost more early on.
- **TYRIAN** (money, orbit, deals). Founding: trade perk and Ledger Credit; one card cheaper each turn. Milestone:
  2 Trade Posts held or 40 Reserve banked. I: Station Keepers (half-price Orbital Drops; Argos without the Lift) or
  Ledger Keepers (Trade Posts pay double on the globe). II: Pathfinder Codes (Uplinks count faster; neutral Pathfinder
  sites help you) or Contract Crews (spend Reserve to hire warbots mid-battle). III: Truce Broker (a 4-year
  non-aggression pact with one rival) or Orbital Strike (a ringfall strike on any territory every 3 turns).
  Weakness: smaller starting army.
- **Also needed:** rival AI that picks and uses its upgrades; a Sealed orders panel on the globe (opened, next,
  milestone progress, a pick when one opens, an icon per upgrade); the callsign screen showing style, weakness and
  locks; How to play and guide text; AI-vs-AI campaign runs so no faction runs away with it.
- **Open:** the owner may swap upgrades, or ask for a signature unit only one faction can build.

## Contingency campaigns (built Nov 23 2026: the owner was locked into one run)

Contingency now keeps up to 5 campaigns on the device and opens on a Campaigns screen (Continue, Delete, New campaign,
Save to file, Load from file); the globe's top bar has Campaigns to switch, and a battle always reports back to its own
campaign. The old single save became campaign 1. Open for the owner:
- Is 5 the right number of slots? (Each run is small, about 20 KB.)
- Should a finished run stay in the list (as a record, with its ending to reread) instead of leaving it?
- Should campaigns sync through the cloud codes as games do? Today a file is the way to move one; Ironman campaigns
  can't be moved at all.
- Only one battle can be under way in the normal game save; another campaign's is kept aside, but the main menu's
  Continue only ever shows the latest battle.

## A Murmur nest fights back (built Nov 23 2026; design calls for the owner)

The owner asked for nests to answer ranged attackers instead of sitting there being shelled (README, The Murmur; How
to play, The Murmur, "A nest fights back"; `lh/nest-retaliate-test.js`). The calls made, open for the owner:

- **What stirs them:** anything that hits the nest or its guards from out of the guards' own reach (7 tiles in Colony,
  3 in Versus), and any colony building at any distance (the guards never go for buildings by themselves): a Mortar
  Pit or turret shelling the guards, a warbot or Railgunner firing from further off, a Bunker, a Missile from a Silo
  close by. **Howitzers and bombers can't hurt the Murmur at all** (their shells and bombs skip them, and a Mortar Pit
  "can't reach down" to a nest), so they never stir a nest. **Decided (owner, Nov 23 2026): Mortar Pits and Howitzers must not destroy nests themselves;** they stay as they are (a Mortar can still shell the guards, which raises the alarm).
- **Who comes:** its guards by day or night; at night also the plain packs up within 10 tiles of it (never a strike's,
  hunt's or form's, which keep to their part). By day there are no packs up, so only the guards (night-only packs kept).
- **The shooter itself**, building or robot (a robot in a building: the building); Scuttlers batter a building to 1
  armor at most, as on any raid; walled off, they go for the Wall in the way. Never aircraft (out of reach) or ships.
- **The leash:** 16 tiles from the nest; past it they let it be (a Silo across the map raises nothing). The alarm lasts
  20 s from the latest hit; the shooter gone, out of the leash or quiet, the guards go back on guard, the packs back to
  their raid. Its colony is told when one stirs a nest.
- **Measured** (`lh/nest-alarm-batch.sh`, 12 Versus AI-vs-AI games on Active, 60-minute cap, mostly Warden/turtle
  pairings; before → after): mean length 28.0 → 28.7 min; same winner at the same time in 9 of 12; nests cleared 7 →
  10; robots lost to the Murmur 101 → 83; alarms 0 to 5 a game, avenging Murmur biting 0 to 13 robots and 0 to 5
  buildings a game. One Warden-vs-Warden game (Chokepoint seed 31) that ran to the cap now ends at 35.5 min, another
  (seed 32) that ended at 24.7 now runs to the cap. No turtle base was overrun: the guards that come out mostly die to
  its guns.

## The Dam (built Nov 23 2026; design calls for the owner)

The owner's idea (approved): a high lake behind a dam over a colony's valley; wreck the dam and the lake floods the
valley. Built as `SHAPE_PRESETS` `dam` (README, The Dam; How to play, The Dam); the mission *The Dam* (First Contact)
teaches it. The calls made in building it, open for the owner:

- **Symmetric, not upper and lower colonies.** Every colony has its own valley under its own reservoir and dam, on a
  shared high shelf in the middle; so it works for two (turned half round), three and four (a star, turned a quarter
  at a time), every side the same. The "upper colony with a threat to wield" is whoever holds the high ground: your
  rival's dam stands across the shelf from you, its face over their valley, and both of you have the same reason to
  strike early and the same thing to guard. An asymmetric two-player version (one colony up, one down) would need a
  different plan for each side; not built.
- **How it's wrecked:** a strength of 400. The colony orders it wrecked from its panel (W), then its armed army robots
  within 3 tiles of the face take 1 a second off it (ten warbots: 40 seconds), a Howitzer within 6 tiles 3. Anyone
  can wreck any dam, their own included. **Blasts (the owner's call, Nov 23 2026: Missiles damage dams):** a Missile on
  a foe's dam (or within a tile of its face) takes 160, two fifths (three burst a full one: one alone never does, so a
  Silo softens it and warbots or more Missiles finish it); within the Missile's 2.2-tile splash, half that; a nuclear
  blast within its 6 tiles bursts it outright; a bomb by it chips 12 (modest: bombers can't be aimed at a dam, so
  only a bomb dropped on something beside it). Mortar and Howitzer shells don't (a Mortar Pit defending its own dam
  would wear it down; a Howitzer already wrecks one when ordered). A colony's own blasts and its allies' never hurt
  the dam over its valley. The rival fires a Missile at a foe's dam it means to burst when it has a ready Silo in range
  (one every 90 s at most). Open: whether shells should chip it too, and whether a burst should need warbots at the
  end (a Missile floor, like a Command Base's).
- **Defending and repairing:** warbots guard it; Reinforce the dam (U) sends up to 3 free Workers, 2.5 a second each, only
  once nothing has hit it for 6 seconds and no enemy is about, and it costs nothing. A Cement cost per point mended
  is the obvious lever if it proves too cheap.
- **The flood:** 3.5 tiles a second down a fan from the dam's foot, stopping about 4 tiles short of the Command Base.
  Robots it reaches take 4 (in the river's path they're carried to the bank); buildings lose half their full armour,
  those in the river's path are wrecked (the Command Base never: it keeps 1); crops and Stalks wash away; roads, track
  and pipes on the river wash out; open ground is shallows for a minute (robots wade), then goes down leaving fertile
  silt on about half. A shallow river and its pool stay for good (Haulers and trucks need a bridge). The lake drains
  to a muddy bed with rich Ore and Crystal in the mud, and the breach becomes a ramp up from the gorge: a burst dam
  costs its valley and opens the high ground to it. Open: whether roads off the river's path should wash out too.
- **The rival computer:** guards its dam when your army comes near or hits it, shores it up after, and from 7 minutes
  in (14 on Easy) wrecks a foe's dam when it has 8 armed robots to spare and at least 3 foe buildings stand in the
  flood's way (never with its own there). It doesn't yet avoid building in its own flood's path.
- **Lore:** the panel calls the dams the Pathfinder's reservoirs for the first colony ("Reservoir 4. Capacity for the
  first colony: 200 years. Gauge read daily. Reading: full."). LORE.md isn't changed: whether the Pathfinder built
  dams is the owner's to say.
- **Not built:** Flood season (the planetary event) and a dam that can be opened on purpose (a spillway gate to drain
  it safely, or to flood a valley on cue); the ART_GUIDE look is drawn in code, no rendered sprite yet.

## The owner's notes, Nov 21 2026 (for later)

- **Lance of Corvane cooling down (BUILT, Nov 21 2026):** while it reloads, the barrel glows red-hot and smokes, fading slowly back to its
  normal look as the reload runs out (drawn from its reload clock; red at its hottest just after the shot).
- **Hollow seed 12 stalls again** (75 min, AI vs AI): the rule that fixed it (a rival's own dismantled crates not hauled
  first, `collectCrates` in js/sim.js) made a reloaded save play differently (murmur-forms-sim-test), so it was undone.
  The likely cause is cached road-network state the crate path reads; find it, then bring the rule back.
- **Next after the current batch (the owner, Nov 21 2026):**
  1. Design the new top-tier Murmur unit (the behemoth in the Murmur rework notes): a design sheet first.
     **The owner chose the Harrow (Nov 21)**, the walking siege mound, with Scuttlers in its spine and a cave-in
     crater when it comes up (design/behemoth on the behemoth-design branch). Being built into the game.
     The owner (Nov 21): the biggest and scariest-looking Murmur form, and the most powerful thing on the map:
     almost an endgame unit, which only a real army can bring down. **On the Hollow (the owner, Nov 21):** when the
     Deep's mound is almost destroyed, two burst out of it: one heads north and one south, one for each colony (one per
     colony with three or four). **And late in both campaigns** (the owner, Nov 21): the Main Campaign's Act III, and Contingency late in a
     run or with the Murmur meter high. **And in long ordinary games on Active** (the owner, Nov 21): past a set
     point, a 50% chance it comes, rolled from the game's seed so it stays rare. Which point: **night 6, confirmed by the owner (Nov 21 2026)** (one seeded roll at its dusk warning; on a hit it comes on a seeded night from 6 to 8).
     **BUILT (Nov 21 2026): the Harrow** (README, "The Harrow"; How to play, The Harrow; ART_GUIDE Batch 31; the
     mission *The Harrow* in First Contact; `lh/harrow-test.js`). Numbers measured, not the sheet's guess: **240 health**
     with small arms at a quarter (960 points of small-arms fire; the sheet's ~1,400 came before robots' ammo was
     counted: a 20-robot army fires about 250 points, heavy and quarter-strength, before it must reload). The owner
     (Nov 21): night 6 **confirmed**; **keep the slam and its strength as they are** (the owner will test it and wants it
     tough); **its crater stays open as a tunnel exit** of its nest (BUILT). Open: whether a second roll comes much later;
     whether Arc Casters should heal it (the sheet's Bearer idea, not used).
     **Refined (the owner, Nov 22 2026; BUILT):** a fifth smaller (drawn 4.8 tiles, its body `r` 1.2 and bite `reach` 2.1, so it still bites 0.9 tiles past its body as before;
     health, damage and the slam's 3 tiles unchanged), eight walking frames with its weight in them, breathing as it
     stands, a bite, swinging round slowly, the slam's crouch and impact (the screen shakes), and a death of its own
     (staggering, spires shattering, a thud, the core bursting: ART_GUIDE Batch 31, README). Open: whether its death
     should do something (stun robots round it as the core bursts?): for now it's looks only.
     **BUILT (Nov 21 2026): the Harrow** (README, "The Harrow"; How to play, The Harrow; ART_GUIDE Batch 31; the
     mission *The Harrow* in First Contact; `lh/harrow-test.js`). Numbers measured, not the sheet's guess: **240 health**
     with small arms at a quarter (960 points of small-arms fire; the sheet said ~1,400 health before robots' ammo was
     counted: a 20-robot army fires about 250 heavy and quarter-strength points before it must reload). Open: the roll's
     night (6: **proposed, awaiting the owner's confirmation**); whether a second roll comes much later; whether its
     crater should stay a tunnel exit; whether Arc Casters should heal it (the sheet's Bearer idea, not used).
  2. A smarter Murmur AI, and the Murmur about twice as hard overall: on **Quiet** a nuisance; on **Active** a real
     third opponent, slow at the start and growing powerful by the late game (more and bigger raids, planning, the new
     unit late on).
     **BUILT (Nov 22 2026): the Murmur grow bolder on Active** (README, "Bolder as the game goes on"; How to play, The
     Murmur, "Armed robots" and "As the game goes on"; the guide; *What Comes Up* teaches the hunt with a goal to
     collapse an exit near the colony; `lh/murmur-smart-test.js`; measuring: `lh/murmur-smart-measure.js`,
     `murmur-smart-batch.sh`, `murmur-smart-sum.js`). `MURMUR.bold`: (1) **threats**: an armed robot within 5 tiles (or
     whatever just hit one) is never walked past: a pack half again as strong turns on it, a weaker one falls back and
     comes on again (twice, then carries on), and shot at after that it fights; the Leech, Spitter and Sapper turn only
     on what shoots them. (2) **Pressure** from the 3rd night: 1.25, 1.5 ... at most 2.2 by the 7th, times the colony's
     power (buildings and twice its armed robots over 40, 0.6 to 1.6), never under 1: bigger packs, more up at once, an
     extra exit a nest from the 4th night (two from the 6th), a third wave from the 4th; a strike done with its target
     goes on through the colony. (3) **The hunt** from the 4th night: every 40 s teams come up at the colony's unguarded
     weak points (power cut first, sites, lone buildings, the robots there), only through exits within 40 tiles of it.
     (4) **The horde** from the 5th night: a strike under way is fed fresh packs every 35 s up the exit nearest it.
     Quiet is untouched (the same game, hash for hash); missions only where one asks (`bold`). The rival also turns a
     squad out at a Murmur exit into its Harrow flag. Fixed on the way: a game loaded part way through the danger maps'
     15 ticks rebuilt them from where things stood after loading, so a save could play on differently (`S.dng`,
     `S.mgn`). Measured (60-minute computer-run Colony games, seeds 7 and 8, Standard Small and Huge, the Hollow Small
     and Huge, before → after): **Active**, robots lost to the Murmur in all eight **22 → 77**, by night 1-2 15 → 15,
     3rd 3 → 14, 4th 2 → 23, 5th 2 → 25; the most up at once on the 5th night 15 to 18 → 23 to 45 (the first two nights
     the same); buildings at 15 minutes 218 → 218, at 30 291 → 291, at 45 341 → 334, at 60 360 → 349; blows on buildings
     in all eight 2,309 → 8,716, roads torn up 119 → 215, sites wrecked 12 → 11, the power cut 13 to 17 times a game →
     11 to 18. **Quiet**: unchanged (150 robots lost, 237, 308, 365, 395 buildings, before and after). Versus (Medium,
     shapes 0, 2 and 4, seeds 21 to 23, and the Hollow Small 21 and Medium 11, 75 minutes at most): Active, 11 of 11
     decided before and after (none undecided), a win in 27.6 → 21.4 minutes on average, 5.4 → 2.3 robots a colony lost
     to the Murmur (most games end by the 2nd or 3rd night, before the pressure starts, and packs now fall back from
     squads they can't beat; three winners changed); the Hollow won both times (Small 21 at 18.3 → 11.7, Medium 11 at
     28.0 → 20.7); Quiet, four games, unchanged. An earlier cut without the power floor and with packs turning on
     anything they merely outweighed ran one Versus game to the cap (both armies bled out at the exits), hence those two
     rules. Missions: *What Comes Up* won at all five levels (now 13 to 20 minutes of its 25 with the new goal; was 9 to
     11), *Something Keeps Time* and *The Harrow* played through and won; *Under the Bloom* has no play-through in the
     kit (the computer player never builds its Engine), and on it only the threat rule applies.
     Decided here, for the owner to check: the first two nights stay as they were (the pressure starts on the 3rd); a
     beaten or small colony draws them less (so a computer rival with no army isn't hunted into a stalemate: one Versus
     game ran to the cap with no such floor); finished buildings still can't be wrecked (but a Wall or Gate); the hunt
     and the horde come only through exits near the colony, so collapsing them is the answer.
     Open: whether the late horde should grow past the 7th night; whether the Harrow should lead a horde; the hunt in
     missions other than *What Comes Up*.
- **Global leaderboards (the owner, Nov 21 2026: for later, for when the game goes public).** Built on the relay's
  Cloudflare Worker (a small table of scores + a page to read them). Scores are proved, not trusted: the game is
  deterministic, so a submission carries the day's setup and the player's orders, and the server (or a nightly job)
  replays it and only then accepts the time. Steps: (1) the Daily Planet board, no accounts: a hidden player ID made on
  the device and a chosen display name (lost if the browser is cleared); (2) all-time boards (Daily Planets won, longest
  daily streak) and per-Mission fastest clears, later a Versus ranking; (3) optional accounts (passkey or an email link,
  no passwords) that also carry cloud saves between devices. Plan for a name filter and a way to hide names, a short
  privacy note (only ID, name and scores until accounts), and Cloudflare's free tier covering it.
- **Seizing megastructures: BUILT (Nov 24 2026)** (the owner's call; README, "Seizing megastructures"; How to play,
  Megastructures; the Overcast mission's new goal). Robots that beat one to 0 knock it out; held 40 s it's seized; seized,
  a quarter of its cost and a Worker bring it online; Demolish it destroys it instead. Open questions:
  - **Contingency (done, owner Nov 24: "carry over to you maybe"):** a territory's megastructure the winner seized in a
    battle played carries over to it on the globe; otherwise (knocked out only, or an auto-resolved battle) taking the
    territory wrecks it as before. Revisit if it makes megastructure territories too easy a prize.
  - **Numbers to watch:** 40 s to seize, 3 tiles, a quarter of the cost, back online at half armor. Arrival City's clock
    went from 20 s to 40 s with it, and its owner can no longer just repair it back up: is the City now too easy to hold?
  - **Art:** a knocked-out look for the seven that have none (only Arrival City and the Lift have damaged art): the dark
    veil and the amber offline lamp are drawn in code for now.
  - **The rivals** seize what they knock out, take their own back and wreck only a Lift they march on for its fall.
    Should a Raider (Salvager) wreck rather than seize, for the crates?
  - **Re-checked Nov 26 2026** (after a39b0b5 joined them by road and gave their fee priority): in seeded AI games (Medium
    map, a Lance or Deep Core knocked out a third of the way from the rival at 10 to 12 minutes) the rival seized it in
    under a minute but never brought it online: 10 minutes on it still owed a few Alloy or Chips, because a Smelter's
    Alloy went straight into the Foundry beside it by conveyor and never reached storage for the Haulers. Now, while a
    rival owes its fee, its conveyors don't hand on what it owes, its Ammo Plant rests and, after 45 s, its Foundry:
    online 289 s (Lance, seed 8) and 430 s (Deep Core, seed 12) after it was seized. Watch: a long fee on a war footing
    rests the rival's Foundry for minutes; worth it for a Lance, maybe not for a Shield Dome.
    **Decided (Nov 26 2026, economy audit; the owner gave the go-ahead to settle it):** the Foundry's rest scales with
    the fee's Alloy and Chips: 45 s for 18 or more (a Lift's, an Uplink's), 45 × 18 ÷ the fee for less (a Dome's 9: 90 s;
    a Lance's 12: 68 s), and no rest under 6 (`AI_SEIZE.restFee`, `restMin`); the Ammo Plant still rests at once.
    Measured with `tools/mega-fee-audit.js` (a rival handed a seized megastructure at 16 minutes; scaled, a fixed 45 s,
    never): a Dome came online in 111, 111, 111 s on Standard 25 and 118, 123, 331 s on Long haul 21, the Foundry
    resting 6 and 18 s scaled against 52 and 66 fixed; a Lance in 135, 129, 150 s (Standard 25) and 143, 138, 270 s (Long
    haul 21), resting 58 and 72 s against 78 and 88. So a small fee still comes in as fast with the Foundry mostly
    running, and a big one keeps the full rest, which roughly halves the wait on Long haul.
- **Megastructure design sheet: Seismic Lance, Deep Core, Atmosphere Engine, and Arrival City's new Soviet-bloc look
  (Nov 21 2026): APPROVED, the recommendations for all 31 questions except the Seismic Lance's look, which is
  **B Piston Battery**. Renamed (the owner, Nov 21 2026): the **Sundering Ray** (first Groundbreaker; not "Seismic Lance": the Lance of Corvane already has the name); short name and key to choose so they don't clash. Was recommended: Seismic A Hammer Pit, Deep Core A Headframe, City A Four Blocks round a Square (C Twin Towers runner-up),
  **The Sundering Ray's look and effect, the plan (the owner, Nov 21 2026), real seismic methods:** a phased array.
  A ring or line of heavy hydraulic ram plates set in the ground (vibroseis-style) round a central bore tower over a
  deep shot hole. Charging: the rams pump one after another in a rolling, visible drumroll, dust lifting off the plates,
  the hum climbing. Firing: the bore charge goes off and every plate slams in a timed ripple; the tiny delays steer the
  energy one way (how real seismic arrays and radar aim without moving), so it really is a ray through the earth. The
  ray: a bulge running through the ground to the target, dust kicked up along it, a line of small cracks, trees shaking,
  robots staggering as it passes; it arrives a moment later (sound through rock), which gives the target its warning
  naturally. On arrival the ground heaves and cracks spread in a circle; Murmur tunnels cave in along the path and at
  the target. Keeps the approved Piston Battery look.
  - **The Sundering Ray: BUILT (Nov 21 2026)** (README, "Megastructures"; How to play, Megastructures and The Murmur; the
    First Contact mission *Something Keeps Time*). Short name **Ray**, key **Y** on the Mega tab (L is the Lance's; D pans
    the map, S too; the Deep Core is free to take any of E, K or P). The Piston Battery as the plan above has it: three
    hydraulic rams in a block round the bore tower over a shot hole, two stacks, six ram plates in a row before it
    (`renderer/b/sunder.js`); the rams pump in turn and the plates drum, faster to the blow; at the blow the plates slam
    in a timed ripple, the far side from the aim first; a bulge runs through the ground with dust and cracks behind it,
    caving in tunnels a tile either side of its path; on landing the ground heaves in rings and cracks spread (fading
    over 5 minutes). Every other answer the sheet's recommendation and its numbers. Decided here, for the owner to check:
    the ripple runs 10 tiles a second (1.5 to 6 s on the way, so a Quake's target has the ring's 20 s and a moment more);
    a Quake's aim is fixed once its ring shows (else the warning means nothing); a Quake cracks the colony's own
    buildings too (as the Lance's line burns its own), but nothing on a Trade Post's ground; a Strike the Deep's seal
    runs through the second night after the blow; cracked roads are mended by idle Workers by themselves, a 3 × 3 patch
    in 4 s (no Cement), cracked foundations by the ordinary paid Repair; stunned robots neither move nor fire for 4 s;
    the AI Warden picks it from 15 minutes in (when its pick is still open), as its one weapon, no Nuclear Silo then, and besides striking after a raid strikes the nest nearest home every other day while it is within 40 tiles (with no raid it would never fire: Wardens seldom march into Quake range).
    Open: whether the Murmur should also go for it on the night of a blow struck after dark (now: only the next night),
    and the balance audit's look at its numbers.
  Atmosphere Engine A Rain Tower with the missions Rain, Seed Vault, Under the Bloom and Landing Zone; build order City
  look, Deep Core, Seismic Lance, Atmosphere Engine. Ask the owner before starting each.
  - **Arrival City's new look: DONE (Nov 21 2026).** Four Blocks round a Square replaced the Terraced Arcology outright
    (art: `renderer/b/city.js`), the LED strips lit in the owner colony's colour (`city-led`, tinted in code), WELCOME
    HOME on the roof, WEL OME HOME flickering on the wreck (`city-lit-down`). No rules changed. Open: whether the side
    blocks should show their courtyard faces (the camera sees only their roofs and south gables), and a lit mosaic.
  - **The Deep Core: BUILT (Nov 21 2026)** (README, "Megastructures"; How to play, Megastructures; the new Industry and
    Trade mission *Dry Ground*, after Trade Winds). Look A, the Headframe (`renderer/b/deepcore.js`: the wheels turn while
    it works; the violet glow out of the shaft from stage 2, brighter at stage 3; the gauge's lamps), the name kept, and
    the sheet's numbers (60 Cement, 40 Alloy, 20 Chips, 10 Crystal, 300 s, armor 100, from 20 minutes, one per colony;
    6 Ore; 8 Ore and 3 Crystal after 6 minutes of power; 10 Ore, 4 Crystal and a Uranium every 4 minutes 10 minutes
    later; 30 of each in its hoppers; a Generator within 4 tiles burning a Fuel a minute, or a Reactor, no Uranium). The
    Murmur: a raid half again a night's pack the night after stage 2; the night after stage 3 two more Brutes and a new
    exit within 8 tiles; twice as big in the Hollow; nothing with them off. Destroyed: depth and stock lost, the shaft
    their exit until a Worker caps it (20 s, 4 Cement). Rivals: never under the cap; any rival from 30 minutes once its
    last Ore Mine is dry, guarding it on a call night; the Salvager marches on stage-3 Cores. Read into the sheet, for
    the owner to confirm:
    - "Breakers" in the sheet are the Brutes (LORE.md: the art brief's Breakers describe the Brute's size).
    - A Worker caps the shaft by itself (no button), paying the 4 Cement from storage as it sets out; warbots can also
      cave it in like any exit. Dismantled (not destroyed), a Core leaves no shaft.
    - "A crater for 5 minutes" is not a separate rule: the shaft (with the Murmur on) is the lasting mark; with them off
      the ground is free at once.
    - The Core's output is multiplied by the colony's difficulty `mult`, like every producer; Arrival City's boost
      doesn't reach it. It can be turned off on its panel like the Shield Dome (owner, Nov 21): no Fuel burned, depth kept.
    - The Hollow's "each stage counts double" is read as every call twice as big (Brutes too).
    - The mission *Dry Ground* teaches the Murmur briefly before First Contact (Quiet, four warbots), as the sheet put it
      in Industry and Trade; its Crystal goal counts what the Core brings up (12, 20 or 30 by level).
  - **The Atmosphere Engine: BUILT (Nov 21 2026)** (README, "Megastructures"; How to play, its own section "The
    Atmosphere Engine: terraforming"; the missions *Rain* (end of Growing the Colony), *Seed Vault* and *Under the Bloom*
    (First Contact, after What Comes Up) and *Landing Zone* (War, after Aimed the Other Way)). Look A, the Rain Tower
    (`renderer/b/atmos.js`; the plume, its night light and the rain in code), the sheet's numbers (50 Cement, 40 Alloy,
    24 Chips, 30 Crystal, 20 Fiber, 360 s, armor 100, 4 × 4, from 20 minutes, one per colony; 2 Generators, a Fuel a
    minute each, or a Reactor, a Uranium every 6 minutes; Calm 8, Rain 12, Green 16, Garden 20 tiles at 0, 6, 16 and 28
    minutes of power) and the (R) answers: everyone's circle (since made its owner's: below), green stays green when it falls, the Murmur first every
    night and Sappers at each new stage, no exits in the Garden, the Steward's project and the Herald's burning, no
    terraforming win yet. Read into the sheet, for the owner to confirm:
    - Key **N** on the Mega tab (A pans). Its own How to play section, with a pointer from Megastructures.
    - Its hold (Calm, the Bloom kept out, no exits) lasts while it stands, powered or not; only the growing needs power.
      Each stage's change spreads out from its foot at a quarter tile a second; the ground already changed moves up a
      stage at once.
    - Calm lifts the dust storm's slow-down for robots inside its circle; Missiles stay grounded (the storm is still in
      the sky), and the storm's haze on screen is unchanged.
    - Rain makes the ground fertile (`S.fert`) except under deposits, Ramps and burned soil; it is drawn as damp dark
      earth with sprouts, not farm furrows. Puddles are not drawn; a drizzle falls round the tower at night.
    - "The Bloom stops spreading" is read as no Murmur tunnel dug into its Rain; "withers back a tile a minute" as one
      tile of the Bloom (tunnel or Bloom vein) a minute, the nearest the Engine first; the Garden clears all of it at
      once and caves in any exit there.
    - "Trees and groves seed themselves" is a stalk grove (Fiber) every 20 seconds on open Garden ground, 24 in its circle
      at most (the map's own count), and young trees drawn on Garden ground; deer and songbirds come to any patch of
      Garden (looks only).
    - Burned soil stays burned, even in a Garden; burning greened ground removes its green.
    - "They go for it first" is a standing Engine drawing every pack from 20 tiles further than anything else, and an
      Active strike's first target; Sappers: one after Rain, two after Green and Garden, on Quiet too, none with the
      Murmur off. No other raid size is added.
    - Dismantled, it fades like a destroyed one. Damage doesn't slow it (no half-armor rule as on the Deep Core).
    - Rivals: "barren" is The Rust and Cinderlands (the sheet's "ash" read as Cinderlands), from about 21 minutes; the
      Herald sends up to 2 Torches every 2 minutes to fertile ground of a foe's Engine where no gun covers it (no Napalm).
    - The missions follow the sketches with these changes: *Under the Bloom* has the usual nights (not longer) and its
      "survey road" goal is "push the Bloom back" by tiles; *Landing Zone* is on a Small map with the share to green by
      level (25, 32, 40%: the sheet's 40 at Commander; stage 3 or more counts, burned ground doesn't) and its deer herd
      is the Garden's wildlife; *Seed Vault* draws the Pathfinder's hull in code as a mission landmark (LORE.md's open
      question about the wreck is otherwise untouched), its seed stock four crates of Fiber, and its storm is the Endless
      dust storm modifier.
  - **The Engine's new powers: BUILT (Nov 21 2026), the owner's five approved** (the circle is yours, Storm Front,
    Drought, Lightning, rain puts out fire; README, How to play "The Atmosphere Engine", the guide; the new War mission
    *Overcast*, after Landing Zone). Numbers: mud 50% speed; the storm 5 tiles round, robots 60% speed, sites 60%,
    guns 75% reach, a minute before it moves again; crops wither after 3 minutes; lightning once a minute of power,
    15% of the building's armor, never below 30%. **Decisions made for the owner to approve:**
    - "The circle is yours" replaces "everyone's circle": the calm and the faster crops are the owner's and allies'
      (a crop's owner: the Bio Farm it belongs to, else whose land it is); the land itself (fertile soil, the Bloom held
      back, no exits) still changes for everyone in it. The mud starts at Rain (Calm is only calm), holds while the
      Engine stands, powered or not, and slows robots and vehicles, not the Murmur, aircraft or ships. A fallen Engine's
      fading hold keeps its calm for its owner, but no mud.
    - The rain puts out fire only while the Engine has power: cut its power and Torches can burn the green again. So the
      Herald's Torches, rained out, now go for a Generator feeding it (or its Reactor). Rained out means no scorching
      the earth and no flame burns (War scars) in its circle; their flame still hurts buildings and robots there.
      Napalm is unchanged (the brief named Torches).
    - The Storm Front has no range limit (anywhere on the map, like Strike the Deep); its centre must be its stage's
      radius plus 5 from the Engine's middle (17, 21, 25 tiles), and not inside another standing Engine's circle.
      Nothing of any storm reaches inside any Engine's circle, its owner's included (a fallen one's fading hold too),
      so a circle that grows into a storm set earlier is calm.
    - Unpowered (or the Murmur's cut at night), the storm is gone at once and comes back where it was with power; it
      rolls in and breaks up over a few seconds on screen. It can be called off on the panel; a new one waits out the
      minute. No power, no new storm. Rivals' sites under it go up at 60% (a site's middle under the storm).
    - The drought is crops only (Bio Farm crops, not Grove Planter stalks), counted while the crop sits continuously
      under the storm; out from under it the count starts again. The soil stays fertile: the farm can replant.
    - Lightning needs a foe's finished building under the storm; none there, the bolt is lost. It is picked from the
      seed (no new random state). It never takes a building below 30%, so it never captures or wrecks anything.
    - The rivals: "Warlord-type" is read as the warlike doctrines (Herald, Salvager, Warden) or any rival on the Warlord
      level: over the foe's guns when its next attack is 75 seconds off or less. The Steward and the Architect go for
      fields (farms and crops), anyone with nothing better for the base. It looks every 20 seconds and moves the storm
      only to a clearly better spot. (Only the Steward builds the Engine on its own today.)
    - *Overcast* (War, after Landing Zone): a Steward on The Rust with its Engine already at Rain (Green from Colonist),
      its storm on your Command Base at the start (the Steward may move it to your fields). Goals: break it (their Engine
      gone, or your own Engine's circle over your Command Base), hold the sky 3/4/5 minutes, and send a Storm Front of
      your own, which is where the button is taught: Landing Zone has its four goals, and the other Engine missions are
      Colony games with no foe to storm.
    Open: balance (the 60/60/75 numbers and the minute's wait), whether the mud should also catch the Murmur, and
    whether napalm should be rained out too.
- **Polish round 2:** skip the What's new popup and the credits for now.
- **Tip jar (for when the game goes public):** it's free, so a small, optional way to donate (a link on the main menu
  or in the pause menu; nothing pushy, nothing in a game).
- **Mass Driver sound (BUILT, Nov 21 2026: a deep charging hum, a crack and thump, a falling rush of air):** the launch sounds like a funny whistle. Give it something cooler: a deep capacitor whine
  building up, a hard electromagnetic crack or thump as it fires, and a fading rush as the canister leaves.

## The main menu with room for campaigns (built Nov 22 2026; for the owner's approval)

The owner (Nov 22): "We will need a good way to organize the main menu without being too cluttered once we add these
extra campaigns." Built while the owner slept, so every call below waits for a yes or a change.

**Structure.** Home has a few big choices and a quiet row; everything else is one tap further, never more than two.
- **Home:** the title, **Continue** (when there's a save; Saved games and Rejoin as before), **Play** (the last settings,
  at once), then four tiles two by two: **Campaigns**, **Custom Game**, **Multiplayer**, **Daily Planet**. Along the
  foot, five small icon buttons: **How to play**, **Lore**, **Settings**, **Feedback**, **More**.
- **Campaigns** (a view in the same card, like Custom Game): a card each, picture, a line in the setting's voice and
  progress: **Missions** ("Command, newly woken. Learn the planet one order at a time.", finished / total, Next up, a
  bar), **Main Campaign** ("The last reserve Command Base. Fifteen missions, three acts.", *In preparation*, its acts
  as a teaser), **Contingency** ("The sealed orders, opened. Secure Ithaca I.": calls `openContingency()` once that
  exists, *Coming soon* until then), and a dashed **Co-op scenarios** card ("Two Commands, one landing.", *Later*).
- **More:** Observer, Records, Load a save file, Load from a code (and a leaderboard later, if one comes).

**Why.** The old Home had thirteen things of about equal weight (Daily card, Play, two big buttons, four text links,
five pills); three more campaigns would have made it a list. Grouping by what a player came to do (play now, play a
campaign, set one up, play with friends, today's planet) keeps Home to five big targets however many campaigns come:
new ones become cards in the hub, not buttons on Home. The hub is a view inside the menu card, not a full screen, so
the card stays the same width (the menu planet sits beside it) and Back / Esc behave as Custom Game's always did.
Observer, Records and the two loaders are used rarely and only by people who know they want them, so they went to
More; the help, story and settings stay on Home because a new player looks for them.

**Calls made (please approve or change):**
- Missions left Home for Campaigns (one tap more for the tutorial). The Campaigns tile reads "Start with the Missions"
  until one is finished, then "Missions: n of N done", so a new player is still pointed at them.
- The Daily Planet became a tile (gold, short date, the planet in a line, the best time once there is one); its
  "The same planet for everyone today" line moved to the tooltip and How to play.
- Observer, Records, Load a save file and Load from a code moved to **More**. Records could come back to Home (a
  sixth small button) or go into Campaigns if it grows into per-campaign records or leaderboards.
- The card pictures are 160 px crops of the Lore guide's art (`art/menu/`): the Rust's ground for the Missions,
  Ithaca I from orbit for the Main Campaign, the atlas globe for Contingency. Real art (a mission briefing frame, a
  sealed-orders envelope) would be better later.
- On an upright phone with the Planet background, the card now starts below the planet's orbit and the app icon is
  left out (the planet stands in for it), so the planet is never covered; on Classic nothing changed there.
- The Main Campaign card names the acts, including Act III's "The Silence" (a word from the lore's core vocabulary,
  not a statement of Earth's fate). Say if the act names should stay hidden until the campaign ships.
- Contingency's card can show a status line from the Contingency code (`contingencyMenuLine()`, e.g. "Year T+7 ·
  11 of 28 territories") once that worktree adds it.
- Arrow keys move the focus between the menu's buttons by where they sit, for keyboards and controllers that send
  arrows; there's no Gamepad API support anywhere in the game yet (a separate idea).

## Five rival levels (built Nov 21 2026; open questions)

The rival levels are now Settler, Pioneer, Colonist, Commander and Warlord (the owner's set C, "Frontier"; keys
easy/medium/normal/hard plus `warlord`). Warlord: mult 1.6, grace 100 s, threshold 3, four sites, thinks every second,
12 more of every good, raids every 90 s. In AI against AI (Standard, Steward against Steward, both seats, seeds 1 to 8)
a Warlord beat a Commander in 12 of 16, every game decided (8 to 20 minutes; one Warlord took a base at 3½ minutes).
- Is Warlord winnable by a strong human? Nobody has played it yet; if its first attack (from about 1½ minutes) is too
  much, raise grace before the economy numbers.
- Missions now use the same five levels (the owner's call, Nov 21 2026): old Easy, Normal and Hard are Settler,
  Colonist and Commander, and their ticks moved there. Pioneer and Warlord values are worked out from the old three
  (`mPick` in `js/missions.js`) and only Touchdown has been played through at Warlord: the tight clocks (Convoy's 13
  minutes, with Warlord's bigger goals and a Normal rival) may need their own five-long values once played. (Convoy has
  them since Nov 22 2026: a Medium rival and 16 minutes on Warlord. Border Dispute on Warlord is lost by the script too: see
  the balance audit of Nov 22 2026.) The
  future Main Campaign (CAMPAIGN.md) uses the same five.
- Observer mode gives every colony one level; a level per colony (as diff5-aivai.js does) would make Warlord against
  Commander a thing to watch.

## Contingency: a repeatable planet-conquest campaign (the owner's idea, Nov 21 2026)

A second campaign, apart from the Main Campaign and replayable: conquer Ithaca I region by region, as in Galactic
Conquest from Star Wars Battlefront II (the inspiration only; the name and look are ours). In the lore, the vanguards'
sealed contingency orders said "secure Ithaca I for us"; each run plays those orders out as a fresh what-if.
**Order (the owner, Nov 21):** Deep Core, Sundering Ray, Atmosphere Engine, the top-tier Murmur unit and the smarter
Murmur first; then **Contingency, before the Main Campaign** and other items.

**The full plan is in CONTINGENCY.md** (Nov 21): the globe, turns, battles, Reserve, the Murmur, megastructures
on the globe, winning, rival AI, screens, the build order and the questions still open.
**Decided (the owner, Nov 21):** the name is **Contingency**; the planet map is **turn-based**; battles are
**shorter** than a free game (about 15 to 25 minutes); **auto-resolve** is allowed for any battle.
**Open:** factions. Either the four vanguard callsigns, each with a small perk from its Sponsor (COBALT cheaper and
faster roads; VERMILION more Ore and Alloy; VIRIDIAN better Bio Farms and Agribots; TYRIAN better Trade Post rates),
or those callsigns plus a choice among the rival doctrines. Also open: whether fleets on the map can be intercepted
before they land, and whether a run ends on a fixed turn count.

The design so far:
- **The planet map:** the turning Ithaca I from the menu (js/menuplanet.js), reused as a globe you spin. It is cut
  into about 20 to 30 territories grouped by the LORE.md regions: the Rust, Greenreach, Emberwood, the Long Grass,
  Blackwater, the Polar Caps, Cinderlands, Steamwells, the Bloom and the Shoals. **Argos** is a front of its own,
  reached from orbit, and the only ground with no Murmur. **The Shoals** are reached only by sea or air, so a coastal
  Port territory is needed first. Each vanguard starts with a home territory.
- **Turns:** every side moves its landing forces (Command Groups dropped from its Carrier) one territory at a time.
  Moving into an enemy's territory starts a battle: a normal Terrafall match whose biome, map shape and size come from
  that territory. Rivals attack you too, and you defend in a real match. Any battle can be auto-resolved.
- **Territories pay:** each one adds supply to your Carrier between battles (the Rust Ore, Greenreach Fiber,
  Steamwells Fuel, strike sites Crystal). Special places: the **Uplinks** (hold most of them to win), **Arrival City**,
  **the Pathfinder's landing site** (a unique bonus), and the **Trade Posts** (neutral; nobody can take them). Fortified
  territories keep some walls and turrets: the next battle there starts with them built.
- **Between battles:** the Carrier's reserve stock buys upgrades (extra starting units, a second Command Base,
  research done ahead) and one-use cards: an **orbital drop** (reinforcements mid-battle), a **called ringfall**
  (a strike from the Ring), an **Accord ledger deal** (a cheap trade at a Trade Post), and a **Corvane flare** (enemy
  batteries drain).
- **The Murmur:** spread out from the Bloom and the Hollow between turns into territories nobody guards. Any vanguard
  can push them back. Late in a run, an assault on the Hollow can be an optional major battle that pushes the Murmur
  back for good.
- **Winning:** hold most of the Uplinks for a set number of turns, or take every rival's home territory.
- **Every run differs:** territory layout and resources are shuffled, rival doctrines are random, planet events come
  (a ringfall season, a flare year), and difficulty runs from Settler to Warlord. A run is about 3 to 6 hours, saved
  between battles. Later: 2 to 4 players on the same planet map, as allies or against each other.

### Contingency: built so far, and calls made for the owner's approval (Nov 22 2026)

Built: the engine (`js/contingency.js`, stage 1, tested headless over 50 to 200 whole runs) and the globe screens
(`js/contingency-ui.js`, stage 2), reached from the main menu's **Contingency** button. The plan was silent on these;
each is a call waiting for the owner's yes or no:

1. **Fixed places stay fixed.** The atlas's named places don't move: the Pathfinder's site at Pathfinder's Landing,
   Passenger Town, the Trade Posts at Ledger Post and Geyser Field (Spring Market), and four Uplinks at Northcap,
   Stillwater, Lantern Reef and the Lunar Relay. Each run deals the resources within each region, the fifth Uplink
   (in Emberwood, the Long Grass, Blackwater, Cinderlands, Steamwells or Southcap, never on a home) and the homes.
2. **Trade Post territories can be held.** The Post itself stays neutral (in a battle it's a neutral Trade Post on the
   map). Holding one pays 3 Reserve (4 for TYRIAN) and is what the Accord Ledger Deal card needs (+10 Reserve on the
   globe; half price in a Wren year).
3. **Palm Keys and Lantern Reef** are joined by a sea crossing of their own ("the Shoals' channel"); the atlas gave
   them no border.
4. **The Murmur start under every surface Uplink (level 1), and a side transmitting on 3 Uplinks draws surges at them**
   (20% an Uplink a year): "the ground answers the signal" (LORE.md: they repeat the Uplink's rhythm back). Without it a
   quarter of the computer-only runs were won on the Uplinks by T+9, before anyone could answer.
5. **A 1-star Command Group that loses a battle is lost** (it has no rank left to give up), as is one with nowhere to
   retreat. Without it groups almost never died and Reserve piled up.
6. **Several Command Groups may share a territory** and fight together in its battle.
7. **Taking a territory wrecks its megastructure** ("as long as you hold it"). An auto-resolved win has a small chance
   (6%; the Architect's 22%) of finishing one, so the globe's megastructures show up in auto-resolved runs too.
8. **Unguarded ground:** an enemy territory with no Command Group and no fortification is taken by walking in; one
   fortified but empty is a battle against its garrison.
9. **Orbit costs Reserve:** 3 a move to or from Argos, 1 with the Orbital Lift Charter (the refit's "cheaper moves").
10. **The Murmur meter:** +2 for every battle between vanguards, +1 for one against the Murmur, −1 a year, at most 100.
    Spread chance a year: (10% + 0.5% a point of meter) × the infested territory's level ÷ 2 (×1.7 Rampant, ×0.5 after
    the Hollow falls). After the Deep's mound falls the Hollow fills again slowly (they never go away for good); the
    assault can be made once a run.
11. **Truces are only ever with you** (rivals don't make them with each other yet). The Steward offers one when you're
    1.4× its strength or the meter is 60+; the computer answers in its doctrine's voice. An alliance offer comes when a
    truce has been kept 5 years (never from the Salvager).
12. **Rivals without their home can't buy Command Groups; you can** (the plan says so of rivals only). You lose when you
    have no group and under 14 Reserve, or no territory at all.
13. **Events:** each of the four comes 10% of years (60% none), announced in the report the year before.
14. **Probability of contact:** 0.2% × 2^((31 − T) / 6): 6.4% at T+1, never shown as zero, 0.2% at T+31.
15. **The window (T+31):** the rivals double the value of Uplinks that year; the most Uplinks wins, then the most
    territory, then the most stars.
16. **Auto-resolve numbers:** a group's kit is 4 warbots at 1 star to 14 at 5 (+2 Heavier Kit); defenders ×(1 + 0.15 a
    fortification level), ×1.1 at home, ×1.08 on the Polar Caps, the Shoals and Argos; an empty fortified territory
    fights with 1.5 + 2.5 a level; refits ×1.04 to ×1.07, Torch Doctrine ×1.25 against the Murmur, +2% a supply line,
    battle cards ×1.06 to ×1.15; rivals by difficulty ×0.9 to ×1.12; yours ×0.92 (a little below playing it); odds by
    strength to the power 2.2. A star a played win, half a star an auto-resolved one; a winner at under 45% may lose
    a star.
17. **Played battles (the bridge):** a battle against the Murmur alone is a Colony-mode match held for 12 minutes, or
    won by clearing every nest on the map; a surge, "until dawn", the same with the Murmur at least Active; when the
    Deep's mound sends out its Harrow (one per colony), Contingency sends a second the other way, so two come; the Hollow assault is won by destroying the Deep's mound; at the cap the land held
    decides, and the defender wins within 10% of the leader. The kit: +2.5× the starting stock × (stars − 1) / 4 and
    +30 Ore at 5 stars; +15 of each resource type held. Level 2's walls are a line of 7 Wall pieces 7 tiles out toward
    the nearest foe (as Siege Breakers' outer works), with a gap where a road goes through; level 3's Shield Dome is a
    site, joined by road, that the defender still has to supply. The Harrow comes six minutes in. Played wins give a star;
    survivors are recorded but don't add rank beyond it.
18. **Refits in battle:** Sealed Research seals one Research Lab upgrade, chosen when it's fitted (Power Tools by
    default, and the computer's pick); Torch Doctrine is ×1.5 to the Murmur from that side's Torches.
    **Cards in battle (stage 4):** Orbital Drop lands 6 warbots; Called Ringfall is five strikes round the spot (they
    dent, as Ringfall does, and crater roads); Corvane Flare drains every rival robot to 20% battery. They aim at the
    tapped tile (or the crosshair's middle of the view). The computer plays its cards at set times (the Flare at 4 minutes, the
    Drop at 5, the Ringfall on your base at 7). Road Standard and Foundry Surge are played on the battle card, as they act
    at the start; a flare year starts every battery at 40%.
19. **Ironman:** a battle keeps one save, for Continue and its battle card; restore points, slots, files and codes are
    refused, with a line saying so, and once a battle has begun it can't be auto-resolved instead. Withdraw still
    works. (Closing the tab loses at most the last in-game minute, as for any autosave.)
20. **Battle length (play-tested, computer on every side, 12 battles through the bridge):** home assaults on Large ran
    19 to 35 minutes (two to the 35-minute cap); assaults on other ground 7 to 19; Uplink battles 8 and 23; contested
    landings 9 and 11; three-sided battles 6 and 7. Median about 13 minutes, below the plan's 15 to 25. What ends them
    early is a capture by a side with a much higher rank (1 star against 3 or 4) or a Herald's rush; between equal
    ranks they mostly run 15 to 25. Tuned: the kit's warbots now come in waves (4 with the base, 6 for a defender, the
    rest at 3 and 6 minutes), which took a 1-star-against-3 home assault from 6 minutes to the cap; the others moved by a
    few minutes either way. Still open for the
    owner: a grace before a Command Base can be captured, or Medium-only maps for three sides; a person defends
    better than the computer, so played battles likely run longer than these.
21. **Megastructure targets (the owner approved picking them, Nov 22):** your Lance and Ray are aimed in the Spend phase
    when they're charged (a tap on a lit territory; the Ray asks Murmur or walls where it could do either), or Skip.
    Rivals' weapons, Skip and a target no longer in range use the automatic choice: the Lance the most fortified enemy
    territory two borders away, the Ray the first infested neighbour, else an enemy's fortification. The Lance's star
    loss spares a friend's groups.
22. **The win screen's year:** it reads the year the run was won and that year's odds of contact ("Arrival clock:
    T+19. Probability of contact: 0.9%"); at T+31 it is the plan's line exactly (0.2%). A rival's win reads "...
    speaks for Ithaca I ... Command authority transferred. Hold position."; the Steward's and others' on-defeat lines
    are their doctrine's surrender lines.
23. **Home territories pay 2** like plain ground (the plan gives them no income of their own).
24. **Balance (200 computer-only runs):** about 44% won on the Uplinks, 38% in the window, 18% by conquest; median run
    T+27; every callsign and doctrine wins (the Salvager least, about 19% of its runs against 25 to 32% for the rest).

### Contingency's landmarks (Nov 22 2026; approved by the owner as shipped)

The atlas's named places (LORE.md, The atlas) are now set pieces in a Contingency battle fought in their territory
(`js/landmarks.js`; README, Contingency). Each is scenery with its name (hovered or tapped; in faded atlas lettering
zoomed out) and, where it fit, a light touch. The owner approved all of it as built (placement, wreck territories,
the numbers, the three logs, the flavour lines); the "Open" notes and item 7 stay open for later:

1. **Where they go.** Near the middle of the line between the sides, outward from it to the first spot where it fits:
   open ground, nothing already there, at least 7 tiles from a base (5 if there's no room), and every tile either base
   could reach before still reachable (so never the only pass). On a cramped map Passenger Town drops to one street of
   4 houses, the Stone Forest to a small stand and the Long Falls to a shorter cliff, or none for its stream. Headless:
   all 14 placed on every seed tried.
2. **Which territory has which wreck** (the atlas names only the region): the *Kestrel* at Heron Reach (Blackwater), the
   *Ninth Survey* at Ashfield (Cinderlands), the *Halvard* at Foxford (Emberwood).
3. **The gameplay touches** (modest; every number is open):
   - the Pathfinder's hull (5 × 2), the Ring Shard Spire (3 × 3), Passenger Town's houses, the Stone Forest's pillars,
     the Breach Fields' shafts and Silent Crater's central peak block the way; nothing is built on any landmark's
     ground (and no road tunnels through one);
   - the Spire stands among Crystal clusters half as rich again as the map's own;
   - the Stone Forest: robots standing among its pillars take a quarter less damage (cover);
   - the Long Falls: a cliff (the map's own rock), its plunge pool and a short stream, which can be bridged;
   - Glass Lake: ice robots cross, never built on;
   - the Clock Geyser: from 45 seconds in, every 90 seconds for 8, its vent becomes impassable and robots within a tile
     and a half are scalded (4 damage a second) and pushed off the vent; its panel shows the time to the next;
   - Passenger Town: its lawns count as the Pathfinder's garden, so its deer and songbirds come to graze, and its welcome
     sign ("WELCOME TO ITHACA") lights up at dusk and flickers now and then;
   - Ledger Post and Spring Market: the battle's Trade Post nearest the middle carries the name; no rule changes;
   - the Breach Fields and Silent Crater: scenery only (the shafts breathe violet at night).
4. **The wrecks' logs.** Hold any robot of yours within a tile of a wreck's hatch for 20 seconds (Army, Hold ground)
   and its log is recovered: a line in the battle's messages, the wreck's panel opens on it, it is kept in the run
   (`run.logs`, won or lost, even on Withdraw) and in that year's report, and a later battle there has nothing more to
   give. Rivals' robots recover nothing. The three logs, in the colony's voice (Earth's fate never stated):
   - *Kestrel:* "Log recovered: the Kestrel, cargo lander, down in Blackwater at T−19. Final entries: "Ark construction
     update received: hull sections 112 to 118 complete." "Ark construction update received: no change." "Awaiting ark
     construction update." The last line repeats once a day for 1,106 days, then the batteries."
   - *Ninth Survey:* "Log recovered: the Ninth Survey, Accord survey craft, down in the Cinderlands at T−8. It went on
     listening after the crash. Its last 4,000 entries are the same: "Home channel open. Carrier steady. No content."
     The carrier is still logged steady on the final entry."
   - *Halvard:* "Log recovered: the Halvard, relay tender, down in Emberwood at T+3. Its receiver kept the deep-space
     bands until its power failed: "Machine handshakes, Catalog worlds 2, 5 and 7. Accord protocols. Routine." Every
     period closes with the same note: "No voice traffic this period.""
   Open: whether these dates and craft fit the canon (LORE.md has no wreck histories yet), and who sent each.
5. **The Lore guide.** Its atlas page lists the wrecks "each with a log to recover", so the logs found on this device
   show there under it ("Recovered logs", from `terrafall.logs` in the device's storage). Open: whether the Archive
   pages planned above should take them over, and whether a log should also count across devices (cloud saves).
6. **Flavour lines** for each landmark (its panel) are new text in LORE's tone: the owner may want to rewrite them.
7. **Not done:** no landmark marks on the minimap; Missions are untouched (Contingency isn't taught there); LORE.md's
   open question on the Pathfinder wreck as a landmark is left to the owner (Contingency now shows it at Pathfinder's
   Landing; Seed Vault keeps its own hull, drawn in code). The art (ART_GUIDE Batch 32) is new renders, not the Seed
   Vault drawing.

## Polish round 1 (built Nov 21 2026; open questions)

Camera spots (Shift+F1–F4 / F1–F4, minimap pips), J stepping back through recent alerts, each good's net change a
minute with the full-output and robot-limit warnings, and five named save slots with a Continue card are in the game
(`js/qol.js`; see the README). Still open:
- Ctrl+F1–F4 was the first thought for keeping a spot, but Ctrl+F4 closes the tab on Windows, so it's Shift. A key on
  a Mac laptop needs fn too: is a different pair (say Shift+Z..V) worth it?
- "Storage nearly full": warehouses hold without limit, so the warning reads the makers' output stores (haulers falling
  behind). Should a Fuel Tank (it has a cap) warn too, or a Depot's supply orders?
- Save slots live in localStorage beside the autosave and the restore points; a long game's save is ~300 KB, so a full
  set can reach a few MB. If browsers start refusing, the slots could move to IndexedDB.
- Tapping a whole message (not just its Go chip) to go there would stop taps reaching the map beneath it; kept to Go.

## Polish round 3 (built Nov 21 2026; open questions)

The Daily Planet, multiplayer chat, team pings (Alt+click, a long press on the minimap), Ready and colour picks in the
lobby, and "X reconnecting" are in the game (`js/polish3.js`; see the README). The relay needs a redeploy for Ready,
colours and lobby chat (the old one still plays, without them). Still open:
- **Daily Planet leaderboard**: the best time is only kept on the device. A shared board would need the relay to keep
  scores (and some check against made-up times); worth it?
- **Pings in a free-for-all** go nowhere (team-only, by choice). Should a 1 vs 1 or FFA allow pinging for yourself, as
  a marker?
- **Colours beyond the four teams**: the art is recoloured only to cyan, red, green and purple, so the lobby offers
  those four. More would need more recolours (`recolorArt`).
- **Chat filter**: there is none beyond plain text and a rate limit (6 lines in 5 s). Mute is all-or-nothing; muting
  one player could come later.
- The Daily Planet is always Normal and Versus. A weekly harder one (Hard, a challenge modifier) could sit beside it.

## Polish round 2 (built Nov 21 2026; open questions)

Reach rings, health bars (with a Settings switch), +N goods popups, a ? on panels, the Idle button (,), Surrender and
Rematch are in the game (`js/polish.js`; see the README). Still open:
- **Rematch in multiplayer.** The lobby has no way back from a finished game (each device leaves to the menu), so
  Rematch is single-player only. A host-side "Rematch" that reopens the lobby with the same settings and seed, waiting
  for everyone to tap ready, would fit; worth it?
- **Surrender with teams:** it gives up only your colony, so your ally fights on (and you watch). Should it ask the
  team, or offer the ally your colony instead of the rival?
- **−N popups** where construction spends goods were left out to keep the map quiet. Worth a try, or the +N ones off
  by a switch of their own?
- Rings for a big picked army are skipped above 12 robots (dozens of rings were noise). A single outline round their
  combined reach could replace them.

## Sunsets per biome (built Nov 20 2026; open questions)

Each biome now has its own sunset and sunrise (`js/sunset.js`; see the README's Day and night and ART_GUIDE's
Sunsets and sunrises). Open:
- A Sunsets switch of its own in Settings? For now it follows Time of day (none in Always day or Always night) and
  Graphics (Saver keeps just the colour grade).
- Real cast shadows: buildings' shadows are baked into their art (upper-left light), so only the robots' drop shadows
  stretch at dusk. Re-lit "golden hour" sprite sets from the renderer would let buildings throw long shadows too.
- The Ring as more than a faint arc: its shadow banding across the land, or ringshine lighting the night side.
- A second map biome mixes palettes by the biome under the middle of the view; a smooth per-tile blend would be nicer.
- On a device drawing the canvas without its graphics chip the sunset's full-screen blends cost about as much as the
  rest of the frame (measured in a software-rendered browser); if that shows up on real phones, Saver's colour grade alone
  could become Auto's too while frames are slow.

## Radiation: open questions (built Nov 21 2026)

Nuclear fallout and breached Reactors leave shrinking radiation zones that hurt robots, halve work and keep building out
(`RAD`, `js/radfx.js`; see README, Nuclear race). Open:
- A Shield Dome stops the nuke it catches, and with it the fallout, but it doesn't keep out a zone already on the ground
  (fallout drifting in under it). Should a raised Dome shelter what's under it from a zone too, at a Crystal cost?
- Fallout drifting with the wind (the clouds' wind, `ambWind`) rather than a still circle: it would need the wind as game
  state.
- Ways to clean it up faster: a decontamination crew or building, or rain washing it out sooner.
- The rival weighs its own buildings in the fallout when it aims a nuke, but not the fallout itself in the Lance-or-nukes
  choice (it slows the enemy's rebuilding and its own march in alike). Worth a point either way after more games?
- A cold ruin is only looks: should Haulers salvage it for Alloy like other scrap, or should it stay as a monument?

## The war on the land: open questions (built Nov 20 2026)

Smoke columns, creeping fires, ash and embers, shockwaves and the scars healing are in (`js/warfx.js`, looks only; see
README, War scars). Open:
- The healing is display-only, so it isn't shared: a loaded game starts healing afresh, and two devices in a multiplayer
  game can show different stages. Making it game state (a per-tile healed-at time in `S`, saved and hashed) would fix
  both, and would let the herds come back to healed ground. Worth it?
- Ash for good and nuclear glass heal like the rest (glass less); should glass never green?
- Fires only creep over ground the war has already scorched (so none with War scars Off). A real grass-fire mechanic
  (spreading by wind, burning crops and groves) would be game state and a balance question.
- Burning oil wells (built Nov 2026) are looks only. A gameplay version (a burning well can't be rebuilt until it's put
  out, a Worker or a new firefighting unit capping it; the smoke blinding turrets) was not asked for; the owner's call.
- Sound: crackling for the ground fires, a low boom for the shockwave's ring reaching the camera.

## The owner's ideas, filed Nov 19 2026

Roadmap order the owner set: finish the new transit items, **add all the new megastructures and other units, then a
complete game-balance audit** (every unit and building has a defined, useful purpose, nothing over- or underpowered),
and only **then revamp the Missions** (to use the new units) and **then the Main Campaign**. Quick fixes can go any time.
  In the Missions revamp, also bring the long mission texts within the static test's limits (goals of 40 characters, intros of 5 lines): Arterial's goals, Maglev's hub goal and intro, and the older Blacktop and Lance ones (the owner, Nov 20).

- **Owner, Nov 20: circle back to a Research Lab for Versus mode (Colony only today).** (Open.)
- **Road crews (built Nov 20; open questions).** At most 3 Workers lay planned road at once (Road crew 2, 3, 5 or No
  limit on the Roads tool), a Roadworks takes two Pavers that lay new road at twice a Worker's rate before any asphalt,
  long roads grow from both ends where the far end touches road or a finished building, and a Worker on the road leaves
  it for a site nearby. Still open: should the limit count per foothold (a Drop Outpost's island has its own Workers,
  and today shares the colony's crew of 3)? Should the Roadworks build its own Pavers rather than the Foundry? Should
  Pavers walk out to a far stretch on their own, or keep to the nearest work (today: nearest, by the paving order)?
  Should rivals build a Roadworks for its Pavers (today they build none, and choose No limit: held to 3 or 5 their
  roads fell behind and Hollow games stalled; see README)?

**Quick fixes (small, cheap; do these first when usage is short)**
- **Maglev pods are made only at a Maglev Terminal** (BUILT Nov 18 2026, checked Nov 22): the Foundry's list is
  `FOUNDRY_ORDER` (no `magpod`), its `foundryOrder` order refuses one, and only the Terminal's `yard` lists them.
- **No pipe button on an Oil Pump with a Refinery right beside it** (BUILT Nov 20 2026, checked Nov 22):
  `pumpFeedsNextDoor` in `pipeToRefinery` hides "Pipe it in" (and Paths → Pipe all pumps skips it) when a Refinery or
  Fuel Tank touches the pump.
- **Night sounds in the wilds (built Nov 20; open questions).** A cricket chorus that rises at dusk, a tree cricket's
  trill, katydids and the savanna's cicada, owls, night birds and leaves in the forests, peepers, frogs and splashes in
  Blackwater, insects and a dry wind on the Long Grass and in the Rust (`nightSounds` in `js/audio.js`; README, Sound).
  Open: the owner to listen and set the level (the crickets' peak is `0.016` in `nightSchedule`, the calls' rates in
  `NIGHT_SET`); whether the Shoals and Steamwells want more than their few crickets; whether the Bloom gets a night
  chorus of its own (stranger, not insects); whether a Murmur night should thin the insects out near their tunnels.
- **Tone down the road trucks' smoke and brake noise** (BUILT Nov 20 2026: softer, capped exhaust puffs and air brakes).
- **Dropped goods from a dismantled building go first to Haulers** (BUILT Nov 20 2026: `collectCrates(true)` in
  `dispatch`; Workers help with the rest after their own work). The rivals' exception is open: see Hollow seed 12 above.
- **The main base beacon doesn't go so far up the screen at night** (BUILT Nov 20 2026: shorter, dimmer beams).
- **Night lights: fewer bugs and less clutter** (BUILT Nov 18 2026: under half the moths round each light, smaller,
  none on a phone or on Saver; Nov 20, the lamps themselves fitted to their buildings and none on dead or dark ones).
- **Change the AI's difficulty mid-game** (BUILT Nov 23 2026): the pause menu's **Rival difficulty** (one setting for
  every computer colony, the order `rivalDifficulty`, in lockstep; host only in multiplayer, every player told who
  changed it), hidden and refused in Missions, Contingency battles (Ironman or not) and Observer mode. `S.diffLow` keeps
  the easiest level played, which records and achievements go by. *Open:* a level for each rival apart.
- **The Deep spouts more Murmur the nearer it is to death** (BUILT Nov 23 2026): steps at 75%, 50% and 25% of its armor
  (its own bursts, more exits opened faster, packs 1.25/1.5/1.75 times as big; `DEEP_SURGES`), and a last stand under
  12% (`DEEP_LAST`: one big wave out of the mound and its exits, everyone warned). The alarm's avengers count toward the
  bursts' cap; all packs stay within `murmurRoom`. See README (the Hollow). *Open:* the owner to play it and tune.
- **Reloads fill to full** (BUILT Nov 23 2026): a warbot used to take an Ammo only when all 5 shots fitted, so it sat at
  about 6 of 10 after restocking. Now the shots that don't fit ride along as spare (`u.ammoCr`) for its next reload; no
  Ammo made or lost. In every garrison, Bunkers and Keeps too (`reloadAmmo`; README, Ammo).
- **A rolling autosave to go back to** (BUILT Nov 18–22 2026): the last 5 restore points, a game minute apart, kept in
  localStorage (the oldest dropped when storage is full); the pause menu's **Restore points** item lists each by game
  time and how long ago ("14:00 in game · 3 min ago") and loads one after a confirm; also on the game-over screen and
  the main menu after a reload. Hidden in multiplayer and Ironman. *Open:* let a multiplayer host offer them (a reload
  every player would have to take: today none).

**Maglev follow-ups (medium)** (BUILT, Nov 20 2026, in two rounds; README "Maglev lines" has the detail)
- **Losing a Terminal doesn't lose the whole line** (built): its lines stand broken (guideway and pylons kept, drawn
  with an amber stripe and the lost Terminal's outline), pods heading for it turn back with their loads, pods docked in
  it go to a Terminal it was joined to; **Rebuild the missing Terminal** joins every line that ended there again. The
  owner's call: a rebuild on the old foundation costs **half** a Terminal (rounded up: 4 Cement, 3 Alloy, 2 Chips); one
  built there by hand costs the whole price.
- **Maglev lines strung together** (built as hubs, up to three lines a Terminal, the owner's call to keep three): pods
  serve the whole network (four a line) and **carry on through a hub without stopping**: what the Terminals beyond it
  want stays aboard, the rest is unloaded there, and they top up as they pass (decided 4 tiles out, so a pod never waits
  at a hub for a line). *Open:* more than one hub in a single pass is fine (each is decided as it comes); a route planner
  for goods across networks that touch only by conveyor is parked (the owner's call, Nov 24 2026).
- **Bends** (built): a line bends at up to 4 pylons (Bend here while placing; each stretch 3 to 40 tiles, 60 in all,
  120° at most a bend), Route with a bend (or a jog of two) round a blocked stretch or past 40 tiles, before Route via a
  hub; pods follow the bends at 0.6 of top speed round 30° and 0.35 round 75° or more. **Edit bends** on a built line
  (built Nov 20 2026, the owner's yes): tap-to-pick-and-place on the line's Terminal panel rather than dragging (it
  works the same on a phone and with a mouse, and each tap is checked as placing is); a construction job paid only for
  length and pylons added, the old line running until the switch-over, pods held at the Terminals for the last 10%,
  what's taken down back as crates. **Dragging a bend's diamond with the mouse** (built Nov 24 2026, the owner's yes): press, drag, let go;
  checked live as a tap is, back where it was on a bad tile or Esc, a short drag a tap, fingers unchanged (they pan).
  *Parked (the owner's call, Nov 24 2026):* an edit that moves a line's end Terminal (today: a new line), and a route
  planner for goods across networks joined only by conveyor. A rival cutting a line on purpose is set for the next
  rival-AI/balance pass.
- **Easier line placement, and pylons over roads** (built): pylons over roads and track as a portal frame with the way
  open, the preview's colours and reasons, a far end snapping a tile over.
- **The rival and the Maglev** (built, Nov 20 2026, the owner's call: the Architect first, others only if it pays).
  The Architect builds one line, from its twelfth minute on Normal and up, to a far working cluster of its own (24+
  tiles out, three working buildings round it, no Rail Station there) once it holds the line's goods and 30 Alloy and
  15 Chips besides. Measured: eight 40-minute Architect-vs-Balanced games (2 players, size 2, seeds 3 7 11 17 23 29
  31 41), before and after, came out identical (Balanced won six, two undecided both times): the Architect never held
  the goods to spare with a busy cluster 24+ tiles out, so it built no line. It does build and run one when it has them
  (a scripted test: lh/maglev-ai-test.js). So it doesn't pay in today's games and stays rare on purpose; undecided games
  did not go up. The other doctrines build none. The owner (Nov 20 2026): keep the rule as it is, a late-game
  flourish.

**Murmur: a bigger rework (after the megastructures and the audit, before the campaign)**
- **Smarter Murmur:** they sometimes walk straight past robots that then shoot them; fix their threat and target choice
  (avoid or engage, don't ignore armed robots in reach). **BUILT (Nov 22 2026)**, with the next two: see the owner's notes, Nov 21, item 2.
- **Late game: an almost unending horde,** growing with the colonies' power (the theme below). **BUILT (Nov 22 2026)** (the pressure, the horde).
- **A massive endgame unit, a behemoth,** the biggest Murmur form (its own art and abilities).
- **Much smarter, more aggressive planning:** by late game, if you haven't knocked out their tunnels they hunt you and
  sabotage every weak point in your base (the Phase 1+2 "crafty" Murmur is the base to build on). **BUILT (Nov 22 2026)** (the hunt).

**Game setup and structure**
- **Megastructures are an enable-able checkbox on game setup,** like Nuclear race (BUILT, Nov 20 2026, with the Lance of
  Corvane and the Shield Dome, and Arrival City since: the owner chose **on by default**; Custom Game, Observer mode and the multiplayer host's
  settings; missions keep their own; a save from before it loads with them off), so games without them stay as
  now. (Applies to the whole megastructure list; the Maglev and Express highway are ordinary buildings, not gated.)
- **Immense map size** (built): 84×118 on Standard and about 40% longer in each direction than Huge on every shape.
  Immense surface maps now offer an optional second biome, with a seeded transition between their scenery. The first
  biome covers about 65% of the land and supplies the planet-wide weather and rules.
- **Planetary map size** (built): up to two colonies, 120×168 on Standard, and the same 65/35 second-biome option as Immense.

**New content**
- **Biome: Boiling Springs.** A geothermal basin: vibrant, mineral-hued hot springs and steaming geysers among
  sulfur-stained limestone terraces (colours: turquoise, ochre, rust-orange, white sinter; steam; its own plants,
  animals, ambience, music-less night glow). A standard biome entry (`BIOMES`, ART_GUIDE, a lazy `biome-*` bundle).
- **Biome: Tropical, selectable on naval maps,** with **sea life on all naval maps:** dolphins, fish that jump, the
  occasional whale spout (render-only scenery like the fauna; never blocks ships).
- **Built (Nov 28 2026): lava maps, steam vents and livelier lava** (js/fx.js; README "Living lava", ART_GUIDE Batch 46):
  the lava art itself moves, each body its own way (the Volcano's crater turns, its rivers run down the flanks, long
  lakes drift along their length, other lakes churn), its molten channels glow and pulse, cracks in the crust open and
  close, zoomed in bubbles pop with a spark; fumaroles with steam plumes on the banks, wisps off the edges, a bank of
  steam where lava meets water. Render-only; Saver (and reduce motion) keeps the old still lava, now with no steam either
  (the old highlights and edge steam used to run on Saver too). Left out: Fault Line has no lava (its fault opens into a
  dry chasm), so it gets nothing unless played on the Cinderlands; a molten glow in the fault's chasm would be a new look
  (the owner's call). No new sound: the ambience already bubbles over lava on screen and the volcano rumbles. Frame
  times in the commit message.
- **Built (Nov 28 2026): rounded lava shores** (the owner's ask; js/render.js `lavaRounds`, js/fx.js; README "Living
  lava", ART_GUIDE Batch 46): lava meets its banks in the same rounded quarter circles as water, on the Volcano, every
  Cinderlands lake and the Cinderlands half of a two-biome map, where it meets water too; the crust, the moving lava, its
  glow and halo, the steam and the night glow map all follow the curve, and Saver shows it still. Open: lava against
  rock (the Volcano's dark crags beside its rivers) and corners where ground and water meet the lava together stay
  square, as water's do against rock; rounding those would be a change for water and lava alike (the owner's call).
- **Built (Nov 26 2026): the start and the end** (js/voice.js; README's machine voice entry): a formant synthesizer
  speaking the invented Accord machine tongue with subtitles, the Carrier as a game starts and the Command core as it
  ends, Settings → Voice lines; a 'droid' radio preset is ready for the "now and then" callouts, still open (which
  moments, how often). **Robotic dialogue, spoken at the start of each game and now and then** (generated audio): a robotic language we can't
  understand with subtitles ("Execute directives", "Directive acknowledged", etc.), in the voice of the colony's machines;
  a subtitle line on screen; an Ambience/Voice volume setting and an off switch. Tone per LORE.md (the Accord's orders, the
  contingency orders, COBALT); never states Earth's fate.

**Fauna and the living world** (the owner; pairs with "Fauna: better looks and movement" and "Total war scars the land")
- **Every biome gets at least two land animals and one bird** that move about (check each in `js/wildlife.js`: some have
  only one kind; the Rust has lizards and a hawk).
- **The Bloom: new, stranger creatures** in place of the floating jellyfish-like floaters (the owner doesn't care for
  them): think of weirder native life (design sheet first).
- **The swamp (Blackwater): alligators or turtles.**
- **Rework the deer and the wildebeest/herds** to look more realistic (models and motion).
- **Development pushes animals out:** roads and buildings displace the animals: they leave the land a colony builds on and
  its edges, so habitat shrinks as the colonies grow (and war damage, the war-scars idea). Render-only scenery (animals
  are not in `S`), but the move-away must be steady and cheap.
- **The somber theme** (the owner's direction; for LORE.md when they confirm the wording, since LORE.md is the canon):
  the war is also the suffering of the planet and its animals, a meaningless robot-versus-robot war on behalf of humans
  who will never arrive; and the Murmur were mostly held in homeostasis until the robots came and brought tremendous
  energy to the planet, which feeds the Murmur and makes them ever more dominant. This fits the lore's "the war feeds
  them" and the Leech's power-draining; check wording so it never states Earth's fate outright ("humans who will never
  arrive" hints at it: ask the owner before it goes into LORE.md or the game's text).

## Held for later

- **Upgrades review, then the full upgrade system in Custom games** (the owner, Dec 5 2026; to do). Today upgrades are
  scattered: the Research Lab's colony-wide upgrades (`TECHS`: Cargo Racks, Long-life Cells, Rapid Paving, Sentry Optics,
  Turbo Motors, Power Tools, Nanite Repair) exist only in Colony mode and the Sandbox; train upgrades (armor, Streamliner,
  Troop Car, Tank Car), container yards, asphalt roads and gate upgrades sit on their own buildings. The plan:
  - *Review every upgrade:* what each does, what it costs, whether it pays, whether the rival uses it, and what's missing.
  - *Build out the upgrade building and a full unit upgrade system* (warbots, vehicles, aircraft, ships, defences as
    well as the economy), designed with the owner and in the game's style.
  - *Roll it out to Custom games* (and Versus) once all of it has been gone through, with the rival researching
    sensibly, measured on the usual test sets.
- **Terrain routes view: what next** (v1 built Nov 27 2026: `js/routes.js`, Shift+R or ROUTES on the minimap; see
  README "Terrain routes"). **Owner's decision, Dec 12 2026:** the Ground mode is a plain check for the owner's own use,
  "can enemy bots walk from my base through this terrain": it shows the walkable ground and cliffs, and a click draws a
  way on foot from your Command Base to the tile pointed at, over the terrain as it stands (breadth-first over
  `rtStep`, existing Ramps only, buildings ignored, any way, not the shortest), or says there is none. No ramps added,
  no `findPath` or army options, and the automatic approach routes, gates and back doors on Ground are gone. Aircraft
  and Ships stay as they were. Open questions and the next steps:
  - ~~What-if preview: while placing a Wall line, Ramp or turret, show how the approach routes and back doors would
    change.~~ No longer applies (no approach routes or back doors on Ground). A smaller cousin could still fit: while
    placing a Ramp or Break Ramp with the view open, redraw the way on foot as if the Ramp were there (ask the owner).
  - Ships carry no army yet: the sea routes show where a landing could come once they do (and the AI's beach landings
    by ferry, `AI_BEACH`, are not drawn as routes). Airships and aircraft drops (Drop Outposts) as air origins.
  - ~~Should a gate's warning be its own as well as the entry's?~~ No longer applies (gates removed, Dec 12 2026).
  - ~~The minimap could show the routes and back doors too, and a message when a new back door opens.~~ No longer
    applies to Ground; for Aircraft and Ships still open.
  - ~~Diagonal gaps are not found as gates yet.~~ No longer applies (gates removed).
  - Open: Viaducts and Ropeways carry robots but the way on foot doesn't use them (only `walkable` and `canStep`), and
    the old dashed links for them are gone from Ground. Should the walk cross them too, or mark them again?
- **Terrain detail view: see the routes through the terrain** (the owner, Nov 2026; v1 built, see above; its Ground
  approach routes, gates and back doors replaced by a point-and-walk check, Dec 12 2026). So a player can tell at a
  glance which cliffs, ramps and gaps let an enemy walk round to the base, and so that no enemy robots can sneak round a
  cliff into it unseen. An overlay, like the traffic map and the goods-flow overlay (a toggle, `Shift+T` style, and a
  button on the phone), over the terrain:
  - **Walkable routes:** shade the ground a ground robot can walk (the game already works out walkable areas, the
    zones, and where ramps join levels), draw cliff edges and drops clearly, and mark **ramps, passes and chokepoints**
    (a narrow gap shown as a bright gate).
  - **Approach routes to your base:** from each rival's base (or the nearest enemy robot), the shortest walkable
    routes to your Command Base and key buildings, drawn as lines, so the unguarded back door shows up; a warning where
    a route reaches your land with no turret, wall or garrison covering it.
  - **Other kinds of mover:** a switch between ground robots, aircraft (everything open) and ships (water only), since
    Viaducts, Ropeways, bridges and Airships open routes the ground view does not show; show the routes a Viaduct or a
    Ramp you could build would add or close (a "what if I wall this gap" preview).
  - **Reuses:** the zone and walkability maps, the rival's route search (`findPath`), the Bottleneck finder's style of
    highlighting, the traffic overlay's drawing. A cheap first version: just the walkable shading with cliffs and ramps
    marked; then the approach lines. Pairs with the military roster work (Mine Layer and Skirmisher make
    chokepoints matter) and the Grand Canyon and Spine maps.
- **Polish and quality of life, to feel like a studio game** (the owner, Nov 2026: saved for later). The game already has
  photo mode, cloud saves with a QR code, goals, records and achievements, undo, control groups, idle-robot explanations,
  the traffic and goods-flow overlays, graphics presets, an installable app, reduced-motion and text-size options. A
  code search found these gaps (no key rebinding, no chat in multiplayer, one save only, no credits screen, no gamepad,
  no replays):
  - **Controls and navigation:** shortcut cheat sheet shipped on `/` and Pause → Keys; key rebinding; camera bookmarks
    and a "jump to the last alert" key; an idle-army button beside the idle-Worker one; attack-move and shift-queued
    orders if not complete.
  - **Feedback and clarity:** income per minute beside each resource in the top bar; warnings for "storage nearly full"
    and "robot cap reached"; range circles when hovering a defence; optional health bars; small "+N" popups for goods
    delivered; a "?" on any panel that opens the matching page of the guide.
  - **Audio:** short machine bleeps as unit acknowledgements on selecting and ordering, which give a game its character.
  - **Menus and saves:** several save slots; a Continue card showing the map, the time and a small picture; a "What's
    new" popup after an update; a credits screen; Surrender and Rematch buttons at the end of a game.
  - **Multiplayer:** chat, ready-up, map pings for allies, reconnect, a team colour picker.
  - **Accessibility:** subtitles for audio cues (alarms, the dusk warning); a high-contrast mode; colourblind-safe team
    patterns (partly there); fuller screen-reader labels.
  - **Meta:** a "Daily Planet", a shared seed of the day with your own best result, easy to run on the relay.
  - **Bigger and optional:** gamepad support, translations, replays (already on the hold list).
  - **Where to start (most polish for the effort):** camera bookmarks and last-alert jump,
    unit acknowledgement sounds, income rates and warnings, multiple save slots.
  - **A UX audit by Gemini:** the owner sends it screenshots of the main screens, and it lists confusing or unpolished
    spots against studio standards: a cheap, prioritised list (see handoff/ for how the export and import work).
- **Round out the military: counters to the Bulwark blob, and more combat units** (the owner, Nov 2026; the Skirmisher, Arc Caster and Railgunner built Nov 20 2026, see below).
  The owner's observation: many games are won by huge bundles of warbots behind Bulwarks that are hard to stop; the game
  has grown lots of supply-chain buildings and vehicles but a thin military side. Do this before the megastructure
  weapons, which would add power to a thin roster. First step: a measured arena test, not guesses (30 warbots and 6
  Bulwarks marching at Mortar Pits, Torches, Missiles and bombers in the headless harness, to see what beats them today).
  - **Why a blob wins (from the rules, not yet measured):** a warbot has 12 HP, a Bulwark 30 HP plus a 50-point shield
    that regenerates 4 a second after 2.5 s without a hit (`BULWARK`); the cap is 90 robots a player in Versus
    (`MAX_BOTS`). The counters are each weak: a Missile does 24 (9 against robots, splash 2.2) but a Silo holds 2 and now
    reloads in 60 s (raised from 25: it made blobs a little stronger); the Mortar Pit (range 10), Disruptor Tower (4.5)
    and Pulse Turret are stationary or single-target and the shield blocks them; the Torch (flame cone) has 18 HP and
    needs Fuel; bombers need an Airfield (two a field, none in the Hollow); the Howitzer, the mobile area-damage unit, is
    switched off (`BOTS_OFF`); only the Flak Gun shoots aircraft; there are no warships (ships only carry cargo).
    Open questions: do the blobs the owner met belong to the player, the computer, or both? Why was the Howitzer switched
    off?
  - **Missing:** a mobile unit that hurts groups from range, a shield-breaker, fast flankers, mines and area denial,
    mobile anti-air, naval combat, and any real cost for keeping a huge army supplied.
  - **A formula that works:** every unit gets a role, a counter and a weakness; soft counters (about 1.5 to 2 times
    damage, not 5); about three damage types against three armour types (for example bullets, blast, energy against
    light, shielded, structure); equal cost means about equal power, a specialist trading generality for its niche; keep
    the roster to about 8 combat robots (each needs art, rival AI, UI, tests). Loops: Bulwark beats Warbot, Skirmisher
    beats Bulwark (round its shield arc), Warbot beats Skirmisher (mass fire); artillery beats clumps and static defences,
    Skirmishers dive artillery, blobs beat Skirmishers; bombers beat ground clumps, Flak beats bombers, ground rushes
    beat Flak.
  - **Units to add:** *Skirmisher* (fast cheap flanker; beats Bulwarks, artillery, Workers; weak to mass fire and Minigun
    Nests); *Rail Lancer* (long range, slow, heavy shot; beats Bulwarks and armour; weak to flankers); *Arc Caster*
    (chain lightning that breaks shields; beats clumps; weak to anything that dives it); *Howitzer* back, rebalanced
    (minimum range, slow, fragile, needs Ammo); *Mine Layer* (area denial on roads and chokepoints; not "Sapper": that
    is a Murmur form); *Interceptor* (mobile anti-air, once there are more aircraft: bombers, Airships, the Orbital
    Lift); *Gunboat* (water combat, since Islands and Four Isles have none); *Repair Drone* (heals robots; careful, it
    strengthens blobs, and gives flankers a target).
  - **Other levers:** supply pressure (armies far from an Outpost or garrison lose Ammo and charge faster); Bulwark limits
    (dearer, a tighter shield arc, a longer break-down time, a smaller shield); a lower warbot cap such as 60 as a last
    resort; the rival AI must learn to answer blobs (Mortar Pits, Torches) or it loses to them whatever is added. Fits
    the doctrines: Salvager with Skirmishers, Warden with Mortars and Lancers, Herald with Warbot masses, Architect with
    Howitzers and megastructures, Steward a mix.
  - **The owner's plan (Nov 19 2026; order swapped the same day):** after war scars and shared co-op come the
    **Lance of Corvane and the Shield Dome** first, then the **Skirmisher, Arc Caster and Rail Lancer** (the Rail Lancer may need another name: the warbot art is already "Lancer"),
    balanced in with the three ground units there now (Warbot, Bulwark, Torch). The owner's view: the Bulwark is too
    strong; two Bulwarks and a big blob of warbots win almost any game, which is too easy. So the pass includes
    toning the Bulwark down and a measured blob arena test before and after (with the Lance and the Dome in the game).
  - **Built (Nov 20 2026): the Skirmisher, the Arc Caster and the Railgunner, and a Bulwark nerf.** (The Rail Lancer is
    the *Railgunner*: the Warbot's art set is already the "Lancer".) Numbers in README (Skirmisher, Arc Caster, Railgunner
    rows; `SKIRM`, `ARC`, `RAIL`). The Bulwark: shield 50 → 40, down 6 → 8 s, turning 2.6 → 1.8 rad/s (two attackers
    from different sides get round it); cost unchanged (3 rounds). Rivals build the three by doctrine (`AI_ANSWERS`) and
    answer what they face (`aiAnswers`). Measured in the headless arena (`lh/arena.js`; cost in Foundry rounds):
    - *A blob marching on a fort* (two Pulse Turrets and a Minigun Nest; the answer is P1's, at a third of the blob's
      cost): blob losses before → after. 30 warbots + 2 Bulwarks (36 rounds): nothing more 0 → 3; +16 warbots 8 → 14;
      +8 Torches 16 → 18; +16 Skirmishers 17; +8 Arc Casters 17; +5 Railgunners 15. 30 + 6 Bulwarks (48): nothing more
      0 → 0; +16 warbots 0 → 0 (the six shields still stop a defence a third its size); +8 Torches 6 → 9; +16
      Skirmishers 16 (5 of the 6 Bulwarks killed); +8 Arc Casters 8; +5 Railgunners 22 (all 6 Bulwarks). Mortar Pits (4:
      21 and 14) and Missiles (17 and 18) bleed a blob much as before; bombers barely touch it.
    - *Equal cost in the open* (score: share of the enemy's cost destroyed less your own, averaged over 3 planets and
      both sides; vs the blob at its cost): 30w+2B: warbots ±0, Torches +0.42, Skirmishers +0.15, Arc Casters +0.36,
      Railgunners −0.07; 30w+6B: warbots −0.01, Torches +0.22, Skirmishers +0.37, Arc Casters +0.41, Railgunners +0.74
      (before the pass: warbots −0.09, Torches +0.14, nothing else).
    - *Who beats whom* (24 rounds a side): Skirmishers beat Arc Casters +0.46 and Railgunners +0.47, are even with
      warbots and the blob, lose to Torches −0.42; Arc Casters beat Torches +0.78 and big blobs (above), lose to
      Skirmishers and Railgunners; Railgunners beat Torches and Arc Casters, lose to warbots −0.32 and Skirmishers −0.47.
      Averages: Railgunners +0.32 (the strongest pure army), the blob +0.13, warbots +0.05, Skirmishers +0.04, Arc Casters
      0.00, Torches −0.20, a mix of all −0.23. (The Railgunner was then the strongest pure army; see the
      tuning below.)
    - *Railgunner toned down* (the owner, Nov 2026; branch rail-tune): slugs lose 40% each robot they pass (was 30%),
      reload 5 s (was 4), a Bulwark's shield lets 80% through (was 60%) and the Bulwark takes ×1.7 (was ×1.3): four
      numbers; cost, health, reach and pierce count unchanged. Arena, before → after: a pure Railgunner army's average
      +0.32 → +0.01 (no longer the strongest pure army: the blob +0.21, warbots +0.11, Skirmishers +0.08 lead now); a mix
      of all six kinds (8 warbots, a Bulwark, a Torch, 4 Skirmishers, 2 Arc Casters, a Railgunner) against Railgunners
      −0.64 → −0.01 (a match); Railgunners still beat Arc Casters (+0.97 → +0.89) and Torches (+0.95); against a blob
      of 30 warbots and 6 Bulwarks at its cost +0.74 → +0.25 (still a win), 30 and 2 −0.07 → −0.35; holding a fort
      against 30 + 6 they still kill all six Bulwarks (blob losses 22 → 23 of 48). The mix of all six against the
      pure armies: Arc Casters +0.35, Torches +0.38, Railgunners −0.01, warbots and Torches +0.05, Skirmishers −0.14,
      warbots −0.26, the blob −0.47: it matches or beats the specialists but not massed warbots (fewer bodies for the
      price) or the blob. AI against AI (20 games, the same doctrine pairs, before → after): undecided 0 → 0, wins by
      doctrine unchanged (Steward 5, Warden 1, Salvager 6, Herald 5, Architect 3 of 8).
    - *Blob counters* (the owner, Nov 2026; branch blob-counter): a Torch's flame half wraps round a Bulwark's shield
      (`TORCH.shieldPass` 0.5) and what the shield takes burns it twice as fast (`shieldMul` 2); one Bulwark shelters
      at most 6 robots behind it, the nearest, ties by id (`BULWARK.coverMax`, `shieldCovers`; selected, it rings them);
      a rival facing a blob (2 Bulwarks, 12 in the army: `aiBlob`) puts Mortar Pits toward it (up to 2) and wants a
      Howitzer more (they're switched off). Mortar and Howitzer shells and napalm already came down over shields.
      Arena, before → after: blob of 30 + 6 at a fort with 8 Torches defending: blob losses 9 → 22 of 48 (Bulwarks left
      4 → 2); 30 + 2: Torches 18 → 24 of 36, 4 Mortar Pits 19 → 22; Torches against a Bulwark squad at its cost: 6w+2B
      −0.37 → +0.42, 18w+2B +0.21 → +0.48, 30w+6B +0.22 → +0.30; Torches vs the blob in the brawl table +0.21 → +0.48;
      the blob's average +0.21 → +0.18 (in open fights a Bulwark's lee seldom holds more than six anyway, so the cap
      bites mostly at forts and on the march); small escorts unchanged (6w+1B against warbots of its cost +0.54 → +0.54,
      6w+2B +0.35 → +0.38, 4w+2B +0.48 → +0.48). AI against AI (20 games): undecided 0 → 0, a win in 19.5 → 22.4 min,
      Salvager 6 → 5 and Herald 5 → 6 wins of 8, the rest unchanged.
    - *AI against AI* (40 two-player games, every pair of doctrines, Normal, Nuclear race on, 60 min at most; before →
      after): undecided 0 → 0, a win in 20.0 → 20.0 min on average; wins by doctrine Steward 9 → 9, Warden 2 → 2,
      Salvager 12 → 12, Herald 12 → 11, Architect 5 → 6 (of 16 each): none became dominant (the Salvager and Herald led
      before, as now). The rivals' armies: 917 warbots, 125 Bulwarks, 139 Torches → 789, 125, 109 and 80 Skirmishers,
      44 Arc Casters, 25 Railgunners. Reactors built 5 → 14, the Lance-or-nukes choice made 2 → 10 times (the Reactor
      now goes first in a Nuclear race's late game, the choice from 18 minutes). Open: in these games the choice comes
      but neither a Lance nor a nuke was finished before the game ended; on the Hollow (Small, 8 seeds) games stall
      undecided when both colonies' ore runs out: 3 in 8 before, 4 in 8 after (different ones; seed 21, the old
      "game that never ended" test, is among the new ones; without the Bulwark nerf, or without the rivals' answers, it
      ends again). Worth a look at the Hollow's late economy.
    - *Mission:* Siege Breakers has a Bulwark picket and a goal to break its shields (Arc Casters, Skirmishers).
  - **Suggested order:** first wave Skirmisher, Howitzer (rebalanced), Arc Caster (they close the main loops); then Rail
    Lancer and Mine Layer; later Interceptor and Gunboat. Design sheets for the new units could go through Gemini, as the
    megastructures did (handoff/ in the repo).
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
- **Total war scars the land: BUILT, Nov 19 2026, as War scars** (README, "War scars"; How to play, War scars). The
  owner's decisions: lasting craters from every real explosion sized by weapon (a nuke a glassed crater field), looks
  only; scorch that grows back in ten minutes, ash and charred stumps for good, a Grove Planter greens a patch; scrap
  from every destroyed robot and rubble from every building wrecked by force, for good, into graveyards; Haulers salvage
  it near roads for a little Alloy (the rivals too); the Murmur's tunnels lean toward big heaps of it; blasts kill
  animals, their bones stay, wildlife and birdsong leave the battlefields; a setting Off / Light / Full (Full by
  default) in Settings only, fixed into each game as it starts. (An end-of-game tally was dropped by the owner.) Still
  open: the Lance of Corvane's trench (built with it, Nov 20 2026: `S.cuts`, `scarTrench`); a renderer sprite set for scrap and bones; carrion
  birds over the old graveyards, not only fresh wrecks; whether ash should also stop Bio Farms and Harvesters (today
  only napalm and Torches burn farmland, as before). The notes as filed:
  **Total war scars the land** (the owner, Nov 18 2026: for later; "I really like the concepts of these battles
  affecting the environment"). The picture: a long war slowly turns a green, forested map into a World War 1
  battlefield. Animals in a blast's radius die (the fauna is scenery today, js/wildlife.js: they scatter from
  fighting but nothing kills them); trees and living plants burn and stay burnt (a charred trunk, a blackened stump,
  never growing back, as Napalm already scorches fertile soil for good: `scorch`, "Napalm and scorched earth" below);
  grass and living ground burn to bare earth and ash the same way; bomb, shell, Missile and nuclear craters remain
  (today's craters are decals that fade: `addDecal('scorch')`, DECAL_MAX, `S.decals` filtered by life; they would
  become lasting ground marks like the aircraft wrecks, `S.wrecks`, with a cap and dropped oldest first, in `S` so saves
  and every lockstep client agree). Over a protracted war the no-man's-land between two colonies accumulates: craters
  overlapping, burnt groves, dead ground, the remains and wrecks already there, carrion birds; the green regions
  (Greenreach, the Polar Caps' firs, the Autumn woods, the Bloom) show it most, the Rust and Argos least. Design points to
  settle with the owner: what heals (nothing? grass in a long time? Bio Farms and the Grove Planter can re-green a
  patch?), whether burnt ground hurts play (no Bio Farms on it, Harvesters find nothing: yes, that is the point) or is
  only a look, how craters affect movement (slow? none, like wrecks?), what the biggest weapons do (a nuke leaves a
  glassed crater field; the Lance of Corvane a trench), and the cost cap so a 60-minute war stays fast. LORE.md's
  tone fits (the garden the Pathfinder planted, harmed by the war; "the war feeds them": the Murmur get stronger).
  The owner again, Nov 19 2026: wants to work on this; animals scared off and killed on the map during war, the map
  slowly turning from green nature into a WW1 battlefield of craters and destruction, and **robot scrap that stays on
  the ground** wherever robots are destroyed, so the old battlefields read as robot graveyards (today a destroyed bot
  leaves only a fading decal; aircraft already leave lasting wrecks, `S.wrecks`). "Anything to help in this theme":
  the somber side plot of the planet and its animals suffering for a meaningless war on behalf of humans who never
  arrive, and the Murmur, held in balance until the robots brought them so much energy, growing ever more dominant.
- **Fauna: better looks and movement** (the owner, Nov 18 2026: for later; the fauna models were added by the other chat
  with basic tools). Review every animal in js/wildlife.js (deer, songbirds, geese, foxes, herds, herons, hares, owls,
  lizards, hawks, vultures, beetles, ember moths, floaters, blind crawlers, glow-worms, the carrion birds) and rework
  them with the renderer (Claude Design): more detailed models at the game's sizes, day and night, and better motion
  (walk and run cycles, wing beats, grazing and startle poses, flocks that turn together, herds that bunch when they
  run). Keep them scenery (LORE.md: nobody's side, no victory count); pair with "Total war scars the land" above so
  the dead are drawn too.
- **Redesign the Fiber stalks (Reedcane)** (the owner's to-do, Nov 18). DONE, Nov 26 2026: from six directions drawn in
  the running game the owner picked **A, Lantern Cane** (tall jointed mint-teal canes whose rings light up mint when
  ripe, pale stumps where cut, the joints growing back one by one; 1.5 tiles tall, three clumps by position, lit at
  night dimmer while growing), now drawn in code (`js/reedcane.js`, ART_GUIDE Batch 34). The original note: the Fiber
  plant on the map was the Reedcane the owner picked from a sheet in Nov 2026 (jointed canes; `art/resources`,
  ART_GUIDE; the Bloom and the Hollow use veins instead). The owner wants a new look. When picked up: ask what they dislike and what they want (taller?
  denser groves? a grass or crop look? motion in the wind?), then a sheet of three directions as for the oil seeps,
  on the Rust and the green biomes, by day and at night, at 96/48/28 px, with the Harvester cutting it and a cut grove
  regrowing (the Grove Planter).
- **Nicer one-way road arrows** (the owner's to-do, Nov 18: for later). Today a one-way road shows a plain painted arrow
  on each tile (`drawRoadArrow` in js/render.js, the Arrows tool in Paths). The owner wants them to look better than an
  arrow on a road: candidates are painted lane markings in the road's style (a dashed centre line with chevrons, an edge
  line, a "no entry" bar at the wrong-way end), small roadside signs or bollards at the entry, a lit cat's-eye string
  at night as the Expressway has, or an arrow that fades out along the lane. Pair with the Express highway's art so the
  two share a marking language. A small sheet of three looks first.
- **Redesign the nuclear missile** (the owner's to-do, Nov 17). DONE, Nov 26 2026 (the owner's spec): a long, rounded
  three-stage ICBM drawn in code (first off-white with red warning marks, now olive drab: stage bands, small fins: ART_GUIDE,
  The nuclear missile), and a launch sequence in the look only: the missile waits in its Silo with the warning lights
  flashing and steam venting, lifts off 10 s before impact, climbs off the screen and falls onto the target (README,
  Nuclear race). Open: the blast itself (`nuke-blast-sheet`) is unchanged; a rival's launch seen off screen shows only on
  the minimap and in the messages (an edge marker pointing to it?); the Silo's art still has no closed hatch to open.
  Its look: the owner chose **Garrison** (matte olive drab, a black nose, a yellow live-warhead band, white stencils)
  from a design sheet of six (Lancet, Leviathan, Garrison, Nightshade, Redline, Hydra), Nov 26 2026; installed with a
  lighter rim and a soft dark halo so it reads on rust ground. The first off-white look is gone.
- **Upgrades for long games** (the owner, Nov 17 2026: saved for later; the aim is economies that keep growing on large
  maps, enough to feed the megastructures). Today the only upgrades are the Research Lab's (`TECHS`: Cargo Racks,
  Long-life Cells, Rapid Paving, Sentry Optics, Turbo Motors, Power Tools, Nanite Repair), colony-wide and Colony only.
  The picks, if built: building tiers and deep extraction.
  - **Building tiers (Mk II, Mk III).** An Upgrade button on a gatherer's panel, paid in Alloy and Chips (Crystal too
    for Mk III), with a short refit while it pauses. Harvester Mk II: 50% faster and its reach 5 tiles to 7; Mk III:
    twice as fast and a second Worker. The same for the Quarry, Mine, Crystal Tap and Oil Pump, and the factories could
    follow (Smelter, Chip Fab, Cement Works: Mk II makes 2 a batch). Upgraded buildings look it (a bigger rig, a second
    arm, brighter lights). The rival upgrades its own once it's established, so long games scale for everyone.
  - **Deep extraction.** On big maps the fields of Ore, Stone and Crystal run dry and late games starve. A Deep Bore
    upgrade lets a Mine, Quarry or Crystal Tap keep drawing a trickle from a spent field for good. (Harvesters already
    have the Grove Planter to regrow their groves.) Partly answered (Nov 20 2026): the Ring drizzle drops a small Ore or
    Crystal deposit on every colony's share every three to four minutes from minute 12 in every game, and the *Wren* brings a raw good
    the land is running out of on about one visit in four. Rivals now favor usable drizzle deposits during shortages.
    In 12 matched Normal games, drizzle Ore mined rose from 38 to 158 and Crystal from 46 to 108. One game reached the
    60-minute cap on each build and the mean time moved from 22:36 to 22:56. Still open: whether long games on Huge maps
    need more.
  - **The Research Lab in Versus too,** with economy research beside today's: Diamond Blades (every gatherer 25%
    faster), Seam Survey (fields hold 30% more), Automation (factories need no Worker inside, freeing Workers to build).
    The owner, Nov 20 2026: circle back to this later (a Research Lab for Versus; today it is Colony only). It came up
    as one of the Orbital Lift's possible rewards for sending goods up (Research in Colony mode), not the one chosen.
  - **Automated Harvesters.** A Mk III (or a research) where a Harvester runs on its own, a small drone cutting in place
    of a Worker: Workers saved in a big late colony.
- **Approved for later (the owner, Nov 20 2026).** On record, none started:
  - **Commands for an AI teammate** (done, Nov 21 2026: the Ally panel, `js/ally.js`, order `allyCmd`): attack here,
    defend this area, help me, hold back, ask for goods, back to its own plan. Still open for the owner: whether goods
    should travel by real trucks on the roads (today a supply run crosses the map on a timer), a Missions goal for it
    once there is a team mission, and whether an ally should ever ask you for help or goods in return.
  - **A Research Lab for Versus** (Colony only today).
  - **Balance audit.** The open-field Bulwark blob is still strong (+0.18). Levers to try: a slower Bulwark, the shield
    dropping while it moves, a shock when a shield breaks. Mixed-army cohesion too: a mix loses to massed warbots and to
    the blob.
    **Done, Nov 21 2026** (the audit of November 2026, every change the owner approved; the Bulwark left alone: at equal
    cost the blob only draws with warbots, and four units beat it):
    - *Warden* (AI only): claims 3 Outposts before it walls in, walls the side facing its rival first and stops at 16
      pieces (it had 26 to 39), each turret that falls due goes first (up to six), its first Keep waits for 3 turrets
      and 3 Outposts, army growth 0.9 → 1.0. In a trace on Standard 11 it held 13 robots and 124 Alloy made at 18
      minutes (6 and 90 before). Won **3 of 16** in the 40-game batch (1.5 before): up, but short of the hoped 30–40%.
      Army 1.1 and an earlier missile start were tried on top and did worse (2.5 of 16, 3 games undecided), so not kept.
    - *Skirmisher* health 10 → 9: average at 24 parts +.15 → +.02, against warbots +.19 → +.04 (even); still beats
      Railgunners (+.51) and Arc Casters (+.45). Salvager 11 of 16 (12).
    - *Pulse Turret* armor 12 → 20 and 5 a shot (was 4); *Bunker* armor 32 → 40. Two Turrets (stocked once) now kill
      18.6 of 6 warbots (12.4), 18.6 of 6 Skirmishers (0) and hold against 3 Torches (fell). A Bunker with 2 warbots
      holds against 3 Torches (1 of 3) and kills 18.6 of 6 Skirmishers (8.3), but still only 8.3 of 6 warbots.
    - *Minigun Nest* 2 Cement 2 Alloy (was 1 Alloy): six now cost 32 value against the 37 they stop (19 before).
    - *Disruptor Tower* without its 3 Crystal. *Railgunner* reach on buildings 4.5 → 5.5, past a Pulse Turret's 5: two
      Railgunners now take 2 Turrets without a loss (they held before), which is the siege role it was meant to get.
    - *Rivals against a blob*: up to 4 Mortar Pits (was 2).
    - *Architect* (AI only): its missile programme starts with its army up to 4 behind its rival's (it waited for 2
      ahead). Won 6 of 16 (4.5), but its Silos still came at 22.6 minutes on average (5 built in 40 games, 5 Missiles
      fired): the factory's site waits for Alloy its Bot Foundry and Ammo Plant take. Letting the Foundry rest for it
      put Silos at 18.5 minutes but cost it its army (3.5 of 16), so not kept. Still open.
    - *Marching together* (a rule): robots sent together move at the slowest one's pace until they meet the enemy
      (enemy land, 6 tiles from the target or flag, an armed foe that close, or a hit). Measured from 18 tiles apart, the
      W+S+A+R mix went −.51 → −.42 and all six −.24 → −.28: about no change. The audit's same-speed lever (−.27 → −.02)
      worked by changing speeds in the fight itself, not on the way, so this rule doesn't make mixed armies even. Open
      for the owner: keep it (columns arrive as one), or try pacing through the fight too.
    - *Megastructures*: build times to about two-thirds, Arrival City at 12 minutes (was 15), the rivals' Lance and
      Lift from 15 (18; a Herald's Lift from 19, was 22) and Dome from 17 (20). In 40 games 17 Cities and 14 Lifts were
      placed (7 and 3) and one City finished (none before); games ran a little longer (24.0 minutes to a win, was 20.4).
    - 40-game batch: no game undecided (1 before). Wins of 16: Salvager 11, Herald 11, Steward 9, Architect 6, Warden 3.
    - **Doctrine retune (Nov 21 2026, the owner: the Warden and the Architect in line with the others; Salvager,
      Steward and Herald left as they are).** 40-game batch, wins of 16 before → after: Salvager 11 → 10, Herald 11 → 8,
      Steward 9 → 7, Architect 6 → 8, Warden 3 → 7; none undecided; 24.0 → 19.4 minutes to a win.
      **The owner (Nov 21): the Warden is fine at 7; revisit it later.** The rivals' Deep Core test now plays its war
      on a Large map at Easy: with the retuned Warden one side won before the Core stood.
      - *Warden*: what held it back was keeping a third of its army at home until its push (about four wins on its
        own, measured on its 16 games: walls and Keeps alone, 5; without the home third, 9), marching only on a push, and
        six turrets each put ahead of its economy. Now it marches as the plain rule says and still makes its all-in push
        (from 16 minutes with two more than its rival, before that twice its threshold and a fifth more than its rival);
        grace and threshold a Steward's, four turrets one every six minutes, 12 Wall pieces, up to three Keeps,
        Railgunners per 6 (up to 2). Tried and dropped: a bigger or earlier army (army 1.2–1.35, `armyFrom` 0.7: 1 to
        3.5 wins), fewer walls or turrets with push-only marching (5), the push without normal marches (5).
      - *Architect*: army 0.9 → 1.3 from early on (`armyFrom` 0.7, grace 1.15 → 1.0); its Foundry no longer rests for
        missiles whenever it is three warbots up (it never pulled ahead: 5 wins), only for a missile site short of
        Alloy or Chips, 45 s at most a site; its Ammo Plant rests for such a site and its Arrival City waits for its first
        Silo (or 18 minutes); the programme starts from 8 minutes (was 10), its Silos without spare workers once the
        factory stands. Missile Factory up at 10–13 minutes in most games, but Silos still often come late or not at
        all (3 built in 16 games: 14, 17 and 29 minutes; 6 Missiles fired): a 90 s rest put them at 12–17 but cost
        three wins (5 of 16), a rest for as long as a site waits four. **Still open:** Silos at 10–12 minutes without
        thinning its army (an Alloy reserve that doesn't stop the Foundry?).
      - *Hollow stalls* (r2 batch: Hollow 11 27 → 71.5, Hollow 25 33 → 74.5 minutes after the balance pass): in an even
        war a Steward massing for a march had 11 of its 26 warbots shuttling crates from the nests' hoards, so it never
        had the 15 it massed for at home and never marched. While it masses for a march with the warbots it needs, at
        most a quarter of its armed army now goes on carrying (`LOOT_MASS_SHARE`): Hollow 11 28, Hollow 25 17.1. The
        r2 batch: 1 undecided (Hollow 12, the known stall), 22.6 minutes on average (31.1). Hollow Large (seeds 11 and
        21) ran out the 90-minute clock in a check with this rule; seed 21 did before it too, seed 11 ended at 37.6:
        worth a closer look.
      - Siege Breakers: on Normal and Hard its Warden makes no march or push of its own for 15 minutes (its push at
        10 minutes broke the stand-in player's siege before a shield went down; won again at 24:53 and 26:04).
  - **The main menu as Corvane's system** (done, Nov 21 2026: `js/menuplanet.js`): Ithaca I on a slow orbit round
    Corvane with the Ring, Argos and its shadow, the Carriers, ringfall and the Wren; the war flickering on the night side
    and, rarely, a nuclear blast. Since Nov 21 2026 it's a choice, **Menu background** in Settings (now also on the
    main menu), and **Classic** (the demo game) is the default for now, the owner's call. Still open: whether Planet
    becomes the default later; the other planets of the system (Ithaca I is the fourth; LORE.md names
    none), and whether the Wren's waystation could show at the system's edge.
  - **Map edges, looks only** (done, Nov 20 2026: `natureOffMap` in `js/nature.js`): faded, unplayable terrain carries
    on past the map's edge (the map's own ground mirrored there) into a haze of the biome's colour that thickens outward,
    and zoomed far out the camera tilts a little under a depth haze (the planet view). Still open: a true curve of the
    horizon at the very furthest zoom.
  - **Road crews:** the rivals and the Roadworks; a shorter phone label ("All" instead of "No limit").
  - **Orbital Lift:** an 18-minute opening time; rivals rarely reach it; the Warden in the Hollow gets no main project.
- **Megastructures** (the owner, Nov 17 2026: saved for later). Late-game, one per colony, slow to build and seen by
  everyone, so rivals can race or raid them. The owner's order (Nov 18), after the high-speed transit items: the Ring
  Breaker, the Sunlance, the Great Uplink, Arrival City, the Lance of Corvane and the Shield Dome; the Seismic Lance,
  the Orbital Lift (built, in the Ring Breaker's place), the Atmosphere Engine and the power plant perhaps later.
  - **Ring Breaker** (weapon; dropped from the line-up on the Orbital Lift's sheet, Nov 20 2026: the Lift took its
    place, and the rivals' weapon pick stays the Lance or the nukes). A tether-and-thruster station that pulls fragments out of the Ring and drops them where
    you choose: Ringfall on demand. Every few minutes a strike craters the area and leaves rich Ore or Crystal behind,
    so it is a weapon and a mine at once; slow to aim, so the target gets warning. Lore: the colony doing to Ithaca what
    the Sponsors did to Earth.
  - **Sunlance** (weapon; saved for later, the owner, Nov 21 2026: not in this round of megastructures, as the Lance of
    Corvane already fills the beam-weapon role). A field of mirrors focuses Corvane's light into a beam that sweeps a target, burning
    buildings in a line. By day only; useless in a dust storm, and a solar flare overloads and damages it. Night leaves
    you open, in step with the Murmur.
  - **Seismic Lance** (weapon). A deep drill hammering shockwaves into the ground: aimed at the Murmur it collapses
    tunnel networks map-wide and shakes nests; aimed at a rival it cracks roads and foundations in a radius. The Murmur
    hear it, and come for it.
  - **Great Uplink: BUILT, Nov 20 2026** (README, "Megastructures"; How to play, Megastructures and Rivals, teams and
    victory; the War mission *Aimed the Other Way*). The owner's look A (the Dish Array: one huge white dish, ribbed and
    tilted to the sky on a turning mount, a feed tripod, three small dishes at the corners, a control hut, floodlights
    from below and red rim lights at night) and the sheet's numbers: 50 Cement, 40 Alloy, 30 Chips, 24 Crystal, 300 s,
    armor 120; Begin transmission from 25 minutes in, on 3 Generators with Fuel within 4 tiles (a Fuel every 30 s each);
    8 minutes make contact; an enemy warbot within 3 tiles jams it, and jammed or unpowered the clock runs back at half
    speed; destroyed, the transmission is lost. The owner's answers: an on/off **Great Uplink win** beside Victory (off by
    default) that works alongside any Victory; buildable only with it on and Megastructures on; not in the Hollow (nor
    Colony, as the sheet has it); a banner in the sender's colour and a ping for everyone; contact wins for that colony
    and its team; the end screen shows answer (c), "Signal acknowledged. Source unidentified. Further instructions to
    follow."; the sound: a slow pulse, the Murmur repeating it back in the last seconds (with the Murmur on), then
    silence and one answering tone. Rivals: the Steward builds it as its main project when the win is on (else Arrival
    City); every rival makes a foe's transmission its first target (warbots to jam it, Missiles, bombers and the Lance).
    Still open, for the owner:
    - Power, answered: a Nuclear Reactor and 1 Generator also power it, the Reactor burning a Uranium every 4 minutes of
      transmission (2 a whole one: a Uranium-rich map holds about 24, a nuke takes 12, a Lance shot 2); with both in
      reach, the Generators. Built Nov 20 2026.
    - Stand down, answered: built. Its progress is lost (decaying would let a colony pause through a raid or a Fuel
      shortage and pick up where it left off); everyone is told. A rival never stands down: losing the Uplink costs it
      no more than standing down would.
    - Stewards building it at home and winning 2 of 6 late games: the owner's answer, fine, leave it.
    - The dish doesn't turn to follow the sky (the sprite is one still frame); the sheet's "the colony's street lights
      flicker in time" isn't in. Both are looks only.
    - "Alerts at half, 2 minutes and 30 s" come once each: a clock pushed back past them doesn't repeat them.
    - The Steward builds no Arrival City in a game with the win on, Domination included (the Uplink is its main project).
    - Measured (Nov 20 2026): 16 AI-vs-AI games with Megastructures on (Normal, 60 minutes; Steward against each doctrine
      on 12 maps, two 2 vs 2), the win on against off: on, all 16 decided by Capture, none by contact (most end before
      minute 25; four Stewards had a site up); off, 15 decided and 1 undecided. In six late-start games (both colonies
      stocked, 20 minutes of peace) a Steward made contact in 2 (against the Architect and the Salvager, its Uplink behind
      its base: their bands were cut down on the way), was jammed and lost in 1, lost power at 6:18 of 8:00 in 1. Too
      strong for a Steward building it at home, or the counterplay working as the sheet meant?
    - The campaign's last mission ("No further instructions") and whether its ending should answer differently from free
      play: not done; the mission that teaches it only asks to begin a transmission.
    The notes as filed: A giant dish array to talk to home, and a new way to win: power it and hold it through a long
    transmission window to "make contact", while rivals try to wreck or jam it.
  - **Arrival City: BUILT, Nov 20 2026** (README, "Megastructures"; How to play, Megastructures; the War mission
    *Aimed the Other Way*). The owner's look A from the design sheet (the Terraced Arcology, 4 × 4: three terraces of
    homes stepping back to the north, a school and running track, a park and pond, allotments and two grazing deer, a
    glass atrium with the Arrival clock at T+31, a ring road, a station with an empty tram, bus shelters, a welcome
    sign; its windows lit on a timer at dusk, tier by tier, nobody home), the sheet's numbers (60 Cement, 30 Alloy, 15
    Chips, 24 Fiber, 5 min; +20% work within 8 tiles for factories, gatherers and builders; 6 tiles of land counting
    twice in Domination; a Fuel a minute at night or dark at half bonus; opens 15 minutes in). The owner's answers: it
    can never be destroyed, only captured (knocked to 0 it's down: no bonus, battle damage, dark windows, capturable;
    repairs bring it back; warbots at its walls 20 s take it); it stores nothing; not on Argos; a new Mega tab (key 6,
    with the Lance and the Dome moved there). Rivals: one weapon and two megastructures at most (a Dome in answer to a
    threat doesn't count); the Architect, Warden and Steward build it as their main project, the Salvager and Herald
    don't (in Domination, all do); they march on a foe's City to take it. (Since the Orbital Lift, the Warden builds the
    Lift instead.) Still open, for the owner:
    - Fuel for its lights was the sheet's recommendation and is in; the owner's answers didn't mention it. Keep it?
    - "Repaired to a quarter of its armor, it's up again" and "taken from within 2.5 tiles of its walls" (its square is
      solid, so warbots can't stand on it) are this build's readings of the answers.
    - The sheet's "deer graze its terraces" is in the art only; real wildlife on its terraces would be a wildlife.js job.
    - The sheet's school bell at dawn and the lights' click at dusk aren't in; its hum, the clock's chime and the station
      chime (taken, or lit again) are.
    The notes as filed: An arcology built for the colonists: homes, parks, a school, all lit and empty. Production round
    it goes up (the robots work harder for Arrival), and its land counts double for Domination. At night, a whole lit
    city for no one.
  - **Orbital Lift: BUILT, Nov 20 2026** (README, "Megastructures"; How to play, Megastructures; the War mission
    *Aimed the Other Way*). It takes the Ring Breaker's place as the third non-weapon megastructure. The owner's look A
    (the Beacon Cable: a 3 × 3 anchor pad and collar, the cable a bright beam rising up the screen with climber pods
    riding it, the higher the smaller, red warning lights, floodlights; its shadow along the fall line), and the sheet's
    recommendations for the rest: 60 Cement, 44 Alloy, 26 Chips, 20 Crystal, 330 s, armor 90; the fall line turned with
    R as it is placed (8 ways, half the map's width, on the map, over no other colony's land, Trade Post or Uplink); four
    loads (a Security detail, a Work crew, 30 Alloy, 18 Chips), 45 s down, everyone told, 6 minutes from a landing to the
    next call; the Carrier holds 6 drops, refilled by sending 30 goods up, each load a drop back and the next drop half
    again bigger, up to double; 2 Fuel a climb from a Generator within 4 tiles, a solar flare holds it; below 30% its line
    flashes red ("Lift cable unstable"); destroyed by an enemy, 5 s of creaking, then the cable falls along its line at 4
    tiles a second (2 on Argos), 30 damage to each building (a Keep at half, a Command Base at its floor, another
    megastructure badly hurt), robots on it destroyed and beside it hurt, Walls, roads and track broken, aircraft not hit,
    and its wreckage stays (War scars' scrap: half speed, nothing built on it until Haulers cut it up, an Alloy a tile);
    not in the Hollow. Rivals: the Warden builds it as its main project (no longer Arrival City), the Herald past 22
    minutes, both calling Security when attacked or before a push; the Salvager waits at a foe's anchor when a climber
    comes down; marches go for a Lift whose fall would crush enough. Still open, for the owner:
    - The reserve Command Base through the Lift (restock the Carrier fully, say three times, for a second Command Base if
      the first falls): not approved yet; ask again later.
    - The player can build it from the start (Arrival City opens at 15 minutes; the Lift has no hour of its own, only its
      price). Should it open at 18 minutes, as the rivals build it?
    - "Only a Lift destroyed by an enemy falls" reads here as: a foe hit its colony in the last 2 seconds (`liftKiller`).
      Its own side's Lance, or the ground, reels it in. The Murmur count as an enemy.
    - The sheet's "the Murmur drain the charge left in the wreckage at night" is in the art only (a violet glimmer); their
      tunnels lean toward it as toward any scrap heap.
    - The Warden builds no Arrival City now, even where the Lift is banned (the Hollow): it builds no main project there.
    - The robots a drop brings come whatever the bot limit (they are the Carrier's, not the Foundry's).
    The notes as filed: A space elevator to the colony's Carrier: bring down its last reserves on demand (robots, Alloy,
    Chips) and send goods up. Vastly dear; if it falls, the cable comes down across the map in a long line of wreckage.
  - **Atmosphere Engine: BUILT (Nov 21 2026; see the design sheet's entry above).** A terraforming tower that slowly changes the land round it: no more dust storms in its
    region, barren ground turned fertile (Bio Farms anywhere near), the Bloom pushed back. Finishing the Pathfinder's
    work; the Murmur hate it and go for it.
  - **The Lance of Corvane: BUILT, Nov 20 2026** (README, "Megastructures"; How to play, Megastructures; the War mission
    *Aimed the Other Way*). The owner's look A (a 3 × 3 gun pit, a long barrel on a turntable), the beam across the whole
    map, killing robots of every side too, 2 Generators or a Reactor, 90 s charge, 4 min reload, allowed on Argos; the
    rival AI builds it late in a Nuclear race and chooses between it and the nukes (`aiMegaPick`). On Reactor power
    (the owner, Nov 20): a 45 s charge and a 3 min reload (Generators 90 s and 4 min), 2 Uranium or an Enriched Uranium a
    shot; with both in reach, the Generators unless Use Reactor is switched on in its panel (the rival switches it on
    once it has chosen the Lance). Widened (the owner, Nov 20: a full-map shot often took only 2 buildings, no more
    than a Missile): a 2-tile core that destroys every building it touches and a 1-tile scorched edge either side that
    takes half the armor of buildings and half the health of robots without destroying anything; the trench, its War
    scars and the aim line widened to match, and the rival's aim scores the wider line. Open: whether the core should
    grow to 3, or the edge burn crops and groves too. Still open: power lines
    to carry its power from further off (below). The notes as filed: (the owner: "a giant laser gun"; weapon). A planet-scale laser cannon on the colony's own
    power, by day or night (unlike the Sunlance): it needs Generators or a Nuclear Reactor beside it, and much Alloy,
    Chips and Crystal (a Ring Crystal lens). It charges for a minute or two before each shot: the colony's lights dim
    and its factories slow while it does, and a glow climbs the barrel for everyone to see. The beam crosses the whole
    map in a straight line, cutting through every building in its path, carving a scorched trench, boiling water to
    steam and breaching Walls; a Command Base holds at a floor, as with Missiles. Counterplay: a Shield Dome takes a
    shot, buildings spread off the line, wrecking the Generators that feed it stops the charge, and a dust storm
    scatters the beam. The charging draws the Murmur within reach, so firing by night is a gamble. Lore: an orbital
    defence design from Earth's last years, found in the archives and built again here, aimed at each other. At night
    the beam lights the map for a moment and the cut glows red, then cools. (The game has no power lines: Generators
    power what's within 4 tiles of them. Power lines that carry a Generator's power further, and that the Murmur's
    Leeches drain, would be an idea of their own; the lore already speaks of them.)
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
  - **Shield Dome: BUILT, Nov 20 2026** (README, "Megastructures"; How to play, Megastructures). The owner's look A (a
    faint blue hex-panel dome from a 2 × 2 emitter), radius 9, 100 strength, a Crystal every 20 s and a Generator; the
    rivals put one up late when threatened from afar. The notes as filed: A great energy dome over the base, stopping Missiles, bombs, Ringfall and Howitzer shells while
    powered; it drains Crystal all the time, and warbots can still walk in, so a war on it turns from bombardment to
    ground assault.
- **High-speed transit** (the owner, Nov 17 2026: saved for later; Nov 18: next after the oil seeps, in this order: Maglev,
  Express highways, Mass driver, each from a design sheet). Late-game, high-capacity links for a big colony,
  beyond roads, Freight Trains, Ropeways and Cargo Planes.
  - **Maglev line** (built, Nov 18 2026: direction A, "Accord Phase 2", from the design sheet, every recommendation on
    it accepted). Maglev Terminals (Build → Move; 8 Cement, 6 Alloy, 3 Chips; storage with conveyor joins like a Rail
    Station's), a Paths tool (Maglev, Shift+M, two taps) for a straight line 6–40 tiles long in any direction over
    anything, a pylon every 3 tiles (open ground, cliff tops or water; a chasm of up to two spans crossed), 1 Alloy, ½
    Chip and 1 Cement a tile prepaid from storage, built out from the near Terminal by a Worker, the far Terminal
    last; pods (4 Alloy, 2 Chips at a Terminal's pod bay, four to a line) carry 16 goods both ways at 3× a Freight
    Train's speed with 4× its acceleration on the rail plan's loads; a Generator within 4 tiles of each Terminal or a
    solar flare slows them to a Worker's pace; pylons have a Wall's toughness and cut the line when shot down (a pod on
    the span is lost, the rest turn back), a Worker rides out and rebuilds one in 20 s; allowed in the Hollow, where a
    running line draws the Murmur as a Generator does. Decided on the build: pylons clear a boulder or grove under
    their foot (the sheet's "open ground" would have blocked most lines on a rich map); the far end may also be a
    Terminal site or a finished Terminal (then the line's site is its first pylon); all water counts as shallow (a
    pier), only chasms and rock are spanned. Open: the rival (below), riders (a Worker crew only, if ever), Flak at pods (they are not aircraft: nothing shoots a pod but the pylon under it), and
    whether 4× a train's acceleration is brisk enough on a short line (a 20-tile line takes about 5 s, not the sheet's 3).
    Lit up at night, it looks the part.
  - **Express highways** (built, Nov 19 2026: direction A, the Expressway, on B's mechanics, from the design sheet,
    every recommendation on it accepted). A road tier above Asphalt (`S.pave` 3): a one-way lane a tile wide, laid in
    pairs (or singly with Shift) by the Paths tool Express (Shift+E), the base a road laid by Workers, the surface by
    the Roadworks' Paver for 1 Asphalt and a quarter Alloy a tile; Road Trains 2× Asphalt (5.5), Freight Trucks and
    Tankers 1.64× (4.5), warbots at Asphalt speed, Haulers and the light bots never along it (only across, at an
    overpass); wear as Asphalt, worn through it drops to Asphalt; ramps and ends autotiled; roads cross a lane only on
    an overpass, planned for you; lanes never cross; 90° bends; allowed in the Hollow. Decided on the build: the Paver
    may drive a lane (it has to lay and resurface it); the Alloy is paid only when a lane first goes up, resurfacing
    costs the Asphalt alone; the overpass is planned the moment the crossing exists (the sketches count and price it);
    the cat's-eyes are drawn live rather than baked, so the Murmur's dark puts them out tile by tile. Open: the rival
    (the Architect lays a pair base to Depot cluster once its late game has a Roadworks; raiders already tear lanes up
    like roads); C's flyover as a later piece over a second lane; the sign gantries (built Nov 19 2026, drawn in code, blank boards); nicer one-way
    arrows (below) so a lane's arrow fits its markings. **Tutorial done:** Arterial follows Blacktop in Roads and Traffic. It has a stocked
    Roadworks, a 16-tile Express pair, two side ramps, and Freight Truck deliveries to a survey Depot.
    **Reviewed Nov 22 2026** (determinism, pathing, saves, art, docs: sound). Fixed: a lane dragged across a lane still
    only planned took the crossing tile over (the lanes would have crossed once built); now refused there, as across a
    built one. A lane can now be dragged under a Maglev pylon, as a road can (`tools/transit-test.js`). *Open:* a Hauler
    or light bot off the road may step across a lane at any tile, not only at an overpass (pathing allows any crossing
    step across the lane's way); should open ground beside a lane be fenced, as the barrier art suggests?
  - **Mass driver** (built, Nov 19 2026: look A, "Coil Ramp", from the design sheet, with the owner's changes: no Fuel a
    shot, only a Generator within 4 tiles; reach 12–30, now 12–50). A Mass Driver (Build → Move, V; 10 Cement, 8 Alloy, 4 Chips)
    aimed on its panel at a Catcher (C; 6 Cement, 4 Alloy, 2 Chips) throws a canister of 12 goods every 10 s, 2–3 s in
    the air, from a goods list of up to 3 goods (each with a reserve the colony keeps at home); enemy Flak bursts
    canisters (crates where they fall), a canister with no Catcher lands as crates; none in the Hollow; the mission The
    Schedule teaches it. Decided after (the owner, Nov 19 2026): Flak as a hard counter is fine (a Flak Gun right under
    the arc bursts every canister that crosses its reach, so a line has to go round rival Flak); two tiles ("a 2x1
    footprint would be cooler"), laid east-west or north-south as it's placed, firing off the end facing its Catcher.
    Reworked (the owner, Nov 26 2026: "not useful"; four changes approved, the "network power" idea skipped, the
    Generator rule kept): **two-way** (the Catcher fires back: a Driver and its Catcher are one line, each end with its
    own reload; old saves' pairs load as two-way, a Driver's goods list kept as its override), **automatic supply** like
    a Maglev line (the far end stocks what the buildings round it need, the near end ships it beyond a reserve of 20, the
    far end's spare goes home; a goods list on either end overrides; Fuel flies in drums so a far end can run its own
    Generator), **over anything, longer** (12–50 tiles: the island and Sky islands tool; a Driver can be aimed at an
    Outpost or Keep, one way, to keep its Ammo up), **more throughput** (16 goods a canister, a shot every 6 s each
    way: 160 goods a minute each way over 30 tiles, measured, against 72 one way before and about 120 for a 4-pod
    Maglev line). Open: the rival still builds none (an Architect pair to an island it holds on Islands or Sky islands
    would be the natural first use: aiMaglev's far-cluster test with a Catcher instead); a Catcher still can't be put
    on an island nobody of yours can reach yet (a foothold first: a Ferry, a Drop Outpost); a Catcher full of goods
    nobody fetches (no cap today). **Tuned (Nov 26 2026 balance pass):** at 160 a minute each way for 16 Cement, 12
    Alloy, 6 Chips a line it out-carried a 30-tile 4-pod Maglev line (about 120 a minute for some 46 Cement, 58 Alloy,
    29 Chips with its pods) at a quarter of the cost, longer reach and nothing on the ground to defend: a shot every
    **8 s** now (about 120 a minute each way, measured 118 over 30 tiles), and the Driver costs 12 Cement, 10 Alloy, 5
    Chips, the Catcher 8, 5, 3. Still the only way over a gap a Maglev line can't span (over 6 tiles of chasm or deep
    water) and still far cheaper on a long hop. *Open for the owner:* a further step would be a slower rate when both
    ends stand on ground a robot can walk between (overland) than across water or a chasm; several Drivers aimed at one
    Catcher still add up (each its own 120 a minute out), unlike a Maglev line's four pods.
    **Follow-ups built (Nov 26 2026, owner-approved):** (1) **Catcher kit**: a Driver's panel *Throw a Catcher kit*, then
    open ground 12–50 tiles off that no one else holds (not a Trade Post's ground, its ring cutting no rival off); Haulers
    load the Catcher's cost (8 Cement, 5 Alloy, 3 Chips) into it at the Driver, it flies like a canister (Flak can burst
    it: crates), lands as a Catcher that assembles itself in 20 s with no Worker, claims 3 tiles of land (as a Port
    founded by sea) and the Driver aims at it. Calls made: loaded at the Driver rather than paid from storage at once
    (a rival's Alloy and Chips never sit in storage, so a storage price was one it could never pay); a spot taken while
    it flies moves it to the nearest open tile within 2, else its goods fall as crates. (2) **Rivals build pairs**
    (`aiMassDriver`): Medium and up, one pair, the Architect from 10 minutes and the others from 15, on Islands, Sky
    islands, Four Isles and the canyon maps, to the nearest fort or store of its own 16–52 tiles out on ground its robots
    can't walk to (elsewhere only ground no road, Viaduct or ferry reaches); a Catcher site where its Haulers get (a
    Viaduct), a kit where nothing of its can. Not done: a kit to a rich deposit nobody holds (no Worker can follow it
    there, so nothing could be built round it: a Ferry or a Drop Outpost first). (3) **Far end full**: a far end stops
    taking a good at 64 (or what it keeps, if more), the near end's status and panel say so, and it sends again once some
    is used. ~~Open: 64 a good, or a cap on the whole stock?~~
    **Decided (Nov 26 2026, economy audit; the owner: "do whatever you recommend to make the Mass Driver a competitive
    option but also balanced so it isn't too good"; see [the audit](docs/economy-audit-nov26.md#the-mass-driver)):**
    (a) **The cap stays 64 a good, each good counted on its own.** A cap on the whole stock would let a pile of one good
    nothing collects (64 Cement on an island with no site left) stop the goods the far end does use, the Fuel its own
    Generator burns first, and the line would go dark from the far end (`tools/massdriver-test.js` checks a far end full
    of Cement still takes its Fuel). A far end holds 192 at most on a goods list of three. (b) **A shot costs Fuel:**
    half a Fuel from the Generator in reach (`MASSDRIVER.shot`, 20 s of its work). Measured over 37 tiles of land
    (`tools/freight-compare.js`), a line's Generators burned 0.2 Fuel a minute, next to nothing, against 2.2 for a 4-pod
    Maglev line's and 1 to 1.2 for four Freight Trucks or Road Trains: now 3.2 a minute at an end firing flat out over
    land, 4.1 across the sea. Its other numbers stay: it is still by far the cheapest long link to build (43 goods for the
    pair against 133 to 135 for rail or a 4-pod Maglev line), up in 30 s of building against 169 s for a 37-tile Maglev
    line, 88 goods a minute one way over land (112 across the sea) against 117 to 118 for rail and Maglev, nothing on the
    ground between to defend, and the one way over a gap no line spans. What it gives up is running cost and a cap of
    two Drivers a Catcher. (c) **Its Fuel is shipped beyond a reserve of 6, not 20** (`fuelReserve`), so the far end's
    Generator keeps the line firing home; and **a rival's automatic shipments keep 6 of a good, not 20** (`aiReserve`):
    a rival's Alloy and Chips never sit in storage, so its pairs had little to fire (the Architect's held Fuel past 20
    only now and then).
    **Decided (the owner, Nov 28 2026): new Mass Driver rules, built.** (1) A Driver aims at another of your Mass
    Drivers or at one of your Catchers, nothing else: the Outpost/Keep resupply is gone (`MASSDRIVER.forts`,
    `mdFortType`, its texts); a save with a Driver aimed at a fort loads with it stood down. (2) **Driver to Driver is a
    two-way line**: aiming A at B (12–50 tiles, B yours and built) pairs them (B is aimed back), with the old line's
    pace, power, Auto and goods-list rules; a Driver is in one line at most (a Driver already in a line is refused,
    "already in a line"), and Stand down on either end or re-aiming one breaks the pair for both. (3) **A Catcher only
    catches**: it never fires or needs power, its shot-back art (`drawCatcherLamps`) is gone (its arms still swing in),
    a Driver to it is one way, its spare goods no longer come home by canister (Haulers or other transport only), and it
    still takes two Drivers, both delivering to it. (4) The Catcher kit stays. Calls made: the Catcher's cost stays 8
    Cement, 5 Alloy, 3 Chips against the Driver's 12, 10, 5: already about half, and the kit costs the Catcher's cost,
    so a cheaper Catcher would make kit footholds near free; a kit no longer re-aims a Driver already in a line (it
    would have broken a pair); a far Driver whose line is one way (its Catcher at home) ships its spare home but
    stocks nothing. **Rivals** (`aiMassDriver`): where their Workers reach the foothold and a mine, quarry or the like
    stands round it (`aiMdTwoWay`), a second Driver there and a pair; else a Catcher (or a kit where they can't reach);
    a reachable Catcher line is upgraded to a pair once mines stand round it. Measured, 15 AI-vs-AI games (Islands, Sky
    islands, Four Isles, Canyon maze, Grand Canyon; seeds 11, 22, 33; 40 min) before and after: 14 identical (no rival
    built a line before 900 s mattered: most end by conquest at 12–28 minutes), and Sky islands seed 11, the one with
    a line, chose a pair at its mesa (a quarry there) where it had built a Catcher: same winner, 17.9 min against
    18.2, the far Driver still going up at the end (it had never fired before either). 10 colony games (45 min) on the
    same maps: identical, no rival line either way. *Open:* rivals rarely reach a line before a versus game is
    decided; whether a rival should open lines earlier is a separate question.
    **Decided (the owner, Nov 28 2026): the calls above stand as they are.** The Catcher's price stays 8 Cement, 5 Alloy,
    3 Chips; a Catcher takes no factory feed; a Driver doesn't pull goods from a Catcher it touches; a kit doesn't re-aim a
    Driver already in a pair.
- **Sounds for the Hollow, and for the Murmur up close** (the owner, Nov 17 2026: for later). Today the Hollow has a
  faint draught (its wind in `updateBeds`) and the low sound in the ground near nests, exits and the Deep's mound
  (`groundMurmur`: louder toward the mound, dead silent in the lull before a surge); the creatures themselves make no
  sound of their own. Ideas:
  - **The Hollow's own ambience:** water dripping and echoing off the cavern walls (a long reverb), stone settling far
    off and pebbles skittering down a chasm, the black lakes lapping, wind moaning down the breaches where daylight
    falls in, the Bloom veins crackling faintly with drained charge, and a deep cave hum that swells toward the Deep's
    mound. The tremors: a deep rumble and rock falling.
  - **The Murmur up close** (zoomed in, near the middle of the view; louder at night), a voice for each form:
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
  - **Ring eclipse.** The Ring's shadow sweeps across the land and for about a minute it's night at midday: the
    streetlights come on and the birds fall silent. With the Murmur on they stir in the false dark and a few packs come
    up early (a small raid out of hours); without them it's mostly mood, and Bio Farms pause their growth. Brings the
    fear of the night into the day.
  - **Carrier drop.** A reserve supply pod from one of the Carriers in orbit falls off course into no-one's land, at a
    spot fair to every colony, and the first colony whose robots reach it takes its load (Alloy, Chips, Ammo). A race
    and a skirmish over neutral ground; in the lore, the Carriers' last reserves running out.
  - **Flood season** (only on maps with rivers or lakes). The water rises for about 90 seconds: low ground beside it
    floods, robots wade slowly, and roads at the water's edge can't be used until it goes down; afterwards Bio Farms by
    the water grow faster for a while. (See Twin rivers below: its fords "a Planet event can flood".)
  - **Bloom tide** (only in the Bloom). Violet growth creeps over a few patches of each colony's land, blocking building
    there until a Torch burns it back or a Harvester cuts it for Fiber.
- **Airships and the rival** (Nov 17). The Airship and its Mooring Masts are player-only for now: no rival builds Masts
  or Airships, though its Flak Guns (and armoured trains' flak) shoot yours down, and it builds Flak once you have any
  aircraft. Open: should a rival (an Architect, say) link a far foothold home by Airship line, and should rivals then
  learn to cut a line (Flak under its path, a raid on a Mast)? Also open from the build: lines of more than two Masts
  (a route of stops), an Airship you can fly by hand (a one-off drop of riders, like a Ferry's beach landing), vehicles
  aboard (a truck in the pod?). (Fuel and Crude both fly: the owner's call, Nov 17.)
- **Maglev lines and the rival** (Nov 18). The Maglev is player-only too: no rival builds Terminals or lines, though its
  warbots, Howitzers and bombers hit pylons and Terminals like any building. The sheet's answer stands: a Maglev joins
  the rival's list when its late game gets a transit tier, and then only the Architect and the Steward, with a line from
  their base to a far Depot cluster, once they have Chips to spare; and a rival should then learn to cut a line (guns
  under a pylon). Also open from the build: riders (a Worker crew at most, never warbots) and a hand-driven pod
  (lines of more than two Terminals: built as hubs, Nov 20 2026). The Architect builds a line since Nov 20 2026 (see
  the Maglev follow-ups above); a rival cutting a line on purpose (guns under a pylon) is set for the next rival-AI/balance pass (the owner's call, Nov 24 2026).

- **Room to grow in the single-file game** (owner's to-do, Nov 17; done Nov 18: every picture now lives in a bundle beside the page,
  `dist/art-{buildings,bots,effects,other}.js`, loaded as the page starts (`loadArt`), and the page is about 3.9 MB of code,
  so art can be added freely; kept for the record). `dist/terrafall.html` must stay under 16 MB (its
  host's limit for a page; each file beside it has its own 16 MB). It reached 16,346 KB with the Hollow's and the new
  Fiber and Oil art, so the Forest's and the Polar Caps' biome art moved into bundles beside the page like the newer biomes'
  (`LAZY_BIOMES`), freeing about 1 MB (15,409 KB). That buys a few batches of art and code, not the long run. The page
  still carries every other image as text (about 9.7 MB of WebP, a third more once inlined): buildings 5 MB (each in two
  team colours), bots 2 MB, effects 1.2 MB. The lasting fix is to move the rest of the art beside the page too, in a
  few bundles (buildings, bots, effects and the Desert) that load before the game starts (or as the Lore and night
  sets do), so the page holds code alone and can't fill up again. Then check that the single file still opens straight
  from a folder and still plays offline. Meanwhile, the biggest single images are `effects/nuke-blast-sheet.webp`
  (377 KB) and `effects/fx-fuel-blast.webp` (125 KB), if a quick re-encode is ever wanted.
- **A new look for the oil seeps (done Nov 18 2026).** The owner's reference pictures showed a puddle of crude: glossy,
  jet black, a soft wavy outline of lobes and pinched waists, a few droplets beside it, pale sheen patches, a thin white
  light along the lower rim. From a design sheet of three directions (A fresh spill, B spattered seep, C still pool;
  `renderer/preview/oil_seep_sheet.py`) the owner chose **B, the Spattered seep**, and decided: a slow shimmer in the
  sheen for motion (render-only, nothing on Saver); **no survey stakes at all** (the puddle alone marks the oil; the
  stake art is gone); the Hollow's seeps a touch stronger in rim and sheen with a violet gleam; droplets may lie on the
  open ground beside the seep; pumping dry recedes from the pump outward (a pump's own tile first); under a road the
  puddle stops at the kerb and the road keeps its stain; one look on every biome, tuned where black on dark ground needs
  it. Built in code, not art: `js/seep.js` (ART_GUIDE Batch 20). Open: a bubble that swells and pops now and then was
  the other motion idea; it can be added later if the shimmer is too quiet.
- **The rival doctrines' texts** (owner: on hold until the owner has finished fine-tuning the rivals). Then play each
  doctrine again, measure what it really does, and rewrite its text to match. Known gaps are under "Doctrine balance
  and text" in the November review below.
- **Bigger graphics upgrades** (owner: on hold). More detailed close-zoom art and a WebGL renderer: see the entry of
  that name below.
- **A hauler turned back by raiders can still pass close to them** (a known edge case): a hauler with a load turns
  back before rival warbots on the road ahead, but on some maps the only other way to storage runs back past them
  (within about 2 tiles), and a worker caught at a site can fail to find cover. Seen with the foe-shy test's scenario
  on seeds 4242 (after the Fuel batch changed how the rival builds) and 4243 (before it); the test now plays seed 4244.
  A fix would have the hauler hold position or wait for the road to clear when every way home passes the threat.

- **A passive rival never trades, builds a Port or a Howitzer, or raids** (to decide): `P.passive` (an early
  mission's rival, on Easy) returns from `aiThink` before the missiles, and everything after them is skipped too:
  the Port, Ferry and landings (`aiNaval`), Howitzers, the Trade Terminal's contracts (`aiTrade`), the Vulcan Bomber
  and supply raids. "It builds, grows and defends, but never strikes first" reads as if only the strikes should go;
  moving the Port and the trade above that line would let a passive rival on an island map, or short of Crystal, still
  grow. It changes the early missions' rivals, so their mission runs would want checking.

- **2 vs 2 seat order and ally support.** In the earlier computer-only sample, players 0 and 1 won 10 of 12
  games. Since Nov 19 (fixed) tied AI turns rotate across the teams and the unit and building update order alternates
  in team games. Also fixed computer orders aimed at allied buildings, adds help against raiders on an ally's land, and pairs
  neutral Trade Posts where the terrain allows. See [the replay and map checks](docs/ai-stalemate-fixes.md#4-2v2-fairness).

- **Co-op scenarios** (the owner's idea, Nov 17; decided: the single-player campaign is built first, then these; to
  brainstorm then). Two players together against the computer, as
  a multiplayer mode of its own, not the main campaign played by two: a set of 2-player scenarios on the campaign's
  maps and rivals, with goals made for two. One builds while the other fights; two fronts at once; one runs the home
  economy while the other pushes Depots to the front; escorting each other's trade convoys; a Holdout held together.
  Kept apart from the solo campaign because its story is one Command Base's (the last reserve on COBALT's Carrier) and
  every mission would need balancing twice; a finished solo mission could unlock its co-op version. It builds on Teams
  (any mix of people and computers), lockstep multiplayer and the mission system; new are missions that run in
  multiplayer (goals shared or each player's own) and a scenario picker in the lobby. Comes after the campaign. Related:
  Shared colony co-op (two players, one colony) in the November review list.
  **Next up (owner, Dec 11 2026: start these after the rival fight work and its queue).** The scenario list brainstormed
  that day; give each player a different job so neither is a spare pair of hands:
  1. **Supply line.** One holds a far front with no mines; the other runs home and keeps it stocked by rail, trucks or
     Airships. The rival raids the line on purpose; the front falls if it starves. *(Built Dec 11 2026: see README,
     Co-op scenarios. Open: real two-player tuning; the front's ration (1 Ammo, 1 Fuel every 20 s) and the starve
     limit were set from headless runs only. The rival was too tame (seed 4417 starved it of Fiber); since Dec 11 night it's seed 11 and it
     sends bands at the line and the front (`scenProbe`): headless, the idle pair lost the forward Depot at minute 7 and
     starved at 19. Still untested by two people.)*
  2. **Two fronts.** Two rivals attack from opposite sides on a timer; each player holds a side; one shared reserve.
     *(Built Dec 12 2026, Long Haul 2v2 with a rival at each end and a shared reserve of warbots called from the Goal card.
     Headless, both seats idle but each calling 2 from the reserve: the South Front fell at minute 12. Untested by two
     people; "on a timer" is only the rivals' own pace, no scripted attack clock.)*
  3. **Builder and guard.** One raises a megastructure (an Uplink relay, an Atmosphere Engine) over about 20 minutes, the
     other keeps it alive; maybe a forced move of it late on. *(Built Dec 12 2026 with the Great Uplink: raised, powered,
     8 minutes of transmission from minute 25, so a game of 35 minutes or more. Headless, both seats idle, a Steward took
     the Builder's base at minute 12 (a Vanguard at minute 8: hence the Steward). Untested by two people; no forced move.)*
  4. **The Uplink race.** Whoever holds the Uplinks speaks for Ithaca I: hold three at once for a set time against a rival
     that wants them too. *(Built Dec 11 2026 night, Standard for three: the Uplinks victory with its three Uplinks,
     the pair's clock running while they hold all three unjammed; the rival wins holding two for 5 minutes. Headless only:
     with both seats idle the rival took the Shield's base at minute 14. Untested by two people.)*
  5. **Pathfinder salvage.** Dig out the Pathfinder's hull in mid-map neutral ground (one escorts Graders, one screens)
     for something neither colony can build alone. *(Built Dec 11 2026 night, with a minimal dig of its own, this scenario
     only (`def.dig`, `SCEN_DIG`): Standard, Large, the Rust, against a Salvager. Four sections round the hull and its vault
     (open once the four are out); Graders parked beside a site dig it (**Send Graders** on the Goal card, `scenDig`, or a
     right-click), nothing digs with a rival robot within 5 tiles, each section leaves crates of Alloy and Chips for
     warbots to carry home. The vault open is the shared goal; not open by minute 34 (Colonist) the dunes bury it.
     Headless, both seats idle: the Salvager took the Digger's base at minute 7½ (Colonist; 4½ to 18 by level). Both
     seats run by the computer, a script sending the Graders: every goal met at minute 24½ on Settler, the Salvager's base
     taken at 12 on Colonist; the Digger by the computer and the Screen scripted to hold the hull: every goal met at
     minute 11 on Colonist, but on Commander the Digger's base fell at 12 with the Screen away. Untested by two people. The hull is drawn as a scenario landmark as in Seed Vault (LORE.md's
     open question about the wreck untouched); the vault's reward is the win and its crates, no new building or unit:
     "something neither can build alone" is read as the dig needing both. Open: whether the vault should give something
     lasting (a Pathfinder relay, a unit); whether digging should drain Graders' charge; the dig on other maps or in
     plain games; whether the Salvager should dig for itself.)*
  6. **Argos landing.** Opposite ends of the silent moon, little Ore, each with what the other lacks: trade to survive.
     *(Built Dec 11 2026 night, with the first way for allies to exchange goods: **Send to** on the Goal card loads 10 of a
     good from your Command Base onto a cargo hop that lands in your partner's 40 s later (`scenSend`, lockstep; one lot
     every 15 s each; this scenario only, `def.send`). Long haul, Large, on Argos: the Rim (south) has Ore and oil and no
     Crystal, the Mare (north) Crystal and no Ore or oil, half the Ore everywhere, a Warden in the middle; each Command
     Base burns 1 Fuel and 1 Crystal every 30 s and shuts down after 3 minutes hungry (Colonist). Headless, both seats
     idle: both bases ran dry at minute 8 (on Warlord the Warden took the Mare at minute 3½); both seats run by the
     computer's economy and sending each other their surplus took the Warden's base at minute 12½. Untested by two
     people. Open: whether the hop should cost Fuel or be a building (a Mass Driver to an ally, a Cargo Plane, a Freight
     Train over the craters) rather than a Goal card button; whether other scenarios (or plain team games) should have
     sending; the rival never goes after the hops.)*
  7. **Trade Post convoys.** Escort each other's convoys to the neutral Trade Posts through rival ambushes; scored on
     cargo delivered, not land. *(Built Dec 11 2026 night: scored in trade runs (`P.trade.sold`), a Terminal docked for
     each and Road Trains, against a Salvager who already ambushes convoy lanes. Headless, both routes started and
     nothing else: 4 runs by minute 6, then the cement ran out, and the rival took the Escort's base at minute 16.
     Untested by two people; cargo by the amount rather than runs would need a ledger of its own.)*
  8. **Breaking the fortress.** A sealed Warlord fortress of Mortar Pits and Flak: one saps under the Walls with Sap
     Heads, the other draws fire or brings Missile Silos up on the mortars. *(Built Dec 11 2026 night: a Warden behind a
     ring of Walls 7 tiles out (a Gate toward each of you), 4 Mortar Pits, 2 Flak, 2 Pulse Turrets, put down by the
     scenario before play as missions' siege works are (the premise, not a running bonus); the level is the one picked,
     not always Warlord. Headless, both seats idle, the Warden took the Battery's base at minute 20; whether a sap and
     Missiles crack it in time is untested by two people.)*
  9. **Holdout together.** One shared base against rising waves, each player with a different build menu so they cover
     each other's gaps. *(Built Dec 12 2026: one colony run by both (shared colony co-op), the Engineer's menu everything but
     `war` and `mil` buildings, the Warden's only those; Horde's waves at 1.3. Headless, both seats idle, it fell at wave 5
     (16 minutes); the shared goal is wave 10. Walls (Paths) and the Foundry's orders aren't split. Untested by two people.)*
  10. **Relief column.** One starts besieged with a fixed army and no factory; the other far off with an economy and no
      army, and must build and arrive in time. *(Built Dec 11 2026, with Horde's waves. Waves 0.7 times Horde's, Harrows 0.4
      as tough. Headless, Colonist: untended, the Holdfast falls at wave 5 or 6 (about 17 minutes); with eight relief
      warbots there by minute 6 it holds through wave 8, the shared goal. Open: two-player tuning; relief warbots walk
      sixty tiles home for Ammo (they charge at the Holdfast's Fuel Station now, co-op scenarios only: should an
      ally's garrison reload them too?); whether the Relief
      should get the Troop Carrier or a rail line north as its head start.)*
  The framework (Dec 11 2026, `js/scenarios.js`): a scenario picker in the lobby, the scenario's own map, seats and head
  starts, two goals each and one shared, win and loss for both. Still open: a won solo mission
  unlocking its co-op version; scenarios on other maps (each needs its own `layout`); more than one rival (Two fronts);
  a shared reserve (Two fronts) and different build menus per seat beyond `ban` (Holdout together).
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
  - **Grand Canyon** (the owner's idea, Nov 2026). Two high rims, a colony on each, with a deep gorge between them and a
    river along its floor, the walls cut into layered terraces and crossed by side canyons. Built with rocky shelves,
    fertile bends of varying width, and a river that splits around a mirrored pair of islands. Unlike Rift or Canyon maze,
    the middle is the richest ground (Crystal and Ore exposed in the rock layers, water, easy road building) but it is
    overlooked from both rims: guns and Howitzers on the edge rule the floor, so whoever holds the rim holds the
    canyon. A few switchback trails (Ramps) down each wall, narrow points for Viaducts, Ropeways, and Ports on the river
    for ships. Side canyons from the edges to the floor let a rival flank round a blocked trail. The question it asks:
    hold the rim and snipe, or take the floor and gamble? Lore: the Ring's biggest strikes cracked the crust.
  - **The Spine:** a mountain range down the middle with three crossings of different character: a wide, easy pass, a
    narrow high pass that can be walled off, and a tunnel through the rock (the game's tunnels). The far side is
    richer. Clean chokepoint warfare, each crossing suiting a different plan; the easiest of these to build.
  - **The Dam (BUILT Nov 23 2026: see The Dam above):** a high valley lake held back by a dam above a low valley with a colony in it. Wreck the dam and the lake
    floods the lower valley. The upper colony has a threat to wield, the lower one a reason to strike early. Pairs
    with Flood season (see the planetary events idea).
  - **Isthmus:** two landmasses joined by a narrow neck, sea on both sides. Land armies fight over a tiny bridge while
    ships, Ferries and Airships go round it, so every kind of unit has a job.
  - **The Thaw** (polar; the most ambitious): a frozen sea that melts as the game goes on, so crossing routes open and
    close over time: walk to the enemy early, not late, unless you build a Port. Needs terrain that changes during
    play (a new piece of simulation).
- **Interchanges.** An overpass is a grade-separated crossing: both roads run straight through it and nobody turns
  there (turning traffic goes round by another junction). Still open: an interchange, an overpass with slip roads (a
  bigger footprint, dearer) that lets traffic turn without stopping; and whether the rival should put overpasses on its
  busiest crossings (it builds neither lights nor overpasses today).
- **Recycling.** (Settled: a robot is taken apart standing at the Foundry, 2 s a round of parts, while the Foundry
  carries on; a damaged one gives back as much as a sound one, since most give back a single Alloy.) The owner's
  answers to the open questions: planes, ships and trains are not recycled at their own yards (Airfield, Port, Rail
  Station), not for now; no Recycle spare Haulers button for players; the rival scraps its other spares too (Freight
  Trucks, Tankers, Road Trains, Agribots) when it has too many, is starved of Alloy or Chips, or they stand idle while
  its Foundry waits for parts (done: `AI_SCRAP` in the README).
- **Fuel.** Built: Tankers, explosions with chain reactions, Crude and Fuel pipelines, the Generator and trucks burning
  Fuel, and the rival keeping its Fuel up (Bio Farms first when it runs low, an Oil Pump and Refinery once its Foundry
  is up). Still open: a Generator that explodes too.
- **Ships.** Ports, Container Ships, Tanker Ships, Ferries and beach landings are in the game, and the rival keeps a
  forward Port stocked by Container Ship. Still open: the rival running ferry lines, and **the naval war** (owner,
  Nov 21: add a **Warboat**, and expand fighting at sea). Proposed roster, in build order:
  - **Warboat** (built at a Port): a fast armed patrol craft with a pulse cannon. It escorts convoys, hunts enemy
    ships and Ferries, and lightly shells the shore. The core naval unit.
  - **Coastal Battery** (a shore building): a heavy gun that outranges the Warboat, so a held coast is a real defence.
  - **Diver**: a submersible drone, unseen until it surfaces to fire torpedoes at ships. It is spotted by Warboats
    close by, or by a **Sonar Buoy** (a cheap placeable picket on the water).
  - **Flak Corvette**: an anti-air escort that sails with convoys and Ferries against bombers and Airships.
  - **Monitor**: a slow, heavily armoured shore-bombardment ship, like a Howitzer at sea, for breaking coastal forts.
    Weak against Divers.
  - **Sea mines** (dropped by a Warboat upgrade or a Mine Layer boat): close a channel or a Port mouth.
  Rock-paper-scissors: Warboat beats Diver once found; Diver beats Monitor and cargo; Coastal Battery beats Warboat;
  Monitor beats Coastal Battery; Flak Corvette guards the lot from the air. Needs: ship-vs-ship combat, the rival using
  it (`aiNaval`), art sheets for the owner to pick from, Missions goals, and How to play.
- **Air (after ships).** An **Airfield** (done, with the Cargo Plane and air drops), a **Vulcan Bomber** (its look follows
  a Foxbat three-view, mocked up in renderer/b/bomber.js: a long black radome, big box intakes, a broad flat body, a
  43-degree wing with tip pods, swept stabilators, twin canted fins, two big nozzles, bombs under the wings; up to
  two per Airfield beside its one Cargo Plane; the AI never uses the Cargo Plane and should fly bombers only seldom; each hits one target a sortie, then needs a while on the ground to rearm
  and refuel; its bomb is loaded from Ammo at the Airfield, several Ammo a sortie (about 6) for the bigger hit; Flak Guns,
  which shoot regular Ammo, are the counter) for precision strikes (a smaller, faster, cheaper hit
  than a Missile, on a building you pick, or on a moving target such as a Tanker on the road, which then explodes),
  and an **anti-aircraft gun** to shoot it down. Aircraft burn Fuel like ships and trucks (refuelling at the Airfield). To think through: what
  the bomber costs and carries, how far it flies and how long it takes to rearm, how the AA gun trades with turrets
  and walls, and how the AI uses both.
  More aircraft worth weighing once the first three work: a **fighter** (shoots down bombers and escorts its own,
  so the air war isn't only AA guns), a **transport helicopter** (drops a few warbots anywhere, like a beach landing
  but over walls and cliffs, slower and fragile), a **cargo plane** (fast, small loads between Airfields, dear in
  Fuel, for a cut-off island or an Outpost under siege), a **gunship / attack drone** (circles a spot and
  shoots warbots there for a while; close support rather than one strike), and a **radar station** (warns of
  incoming aircraft and lets AA guns fire further). A recon plane only matters if the map ever gets fog of war.
  **The air war (owner, Nov 21: save for later).** Proposed roster, in build order:
  - **Interceptor** (a fighter from the Airfield): shoots down bombers and Airships and escorts your own bombers, so
    bombers meet a counter in the air and not only guns on the ground. The core air-combat unit.
  - **Radar Station** (a building): sees aircraft coming early (an alert), and Flak Guns near it fire further.
  - **Gunship / Attack Drone**: circles a spot for a while strafing warbots; close support, not a one-off strike.
  - **Transport Helicopter**: drops a small band of warbots anywhere, over walls and cliffs; slow and fragile, a raid tool
    beside the Ferry's beach landings.
  - **SAM Launcher** (a building, or mobile): long-range missiles, a hard hit and a slow reload; beats Gunships and
    Airships, while fast Interceptors can slip it.
  - **Repair Drone**: hovers over damaged robots and mends them in the field.
  - **Carrier** (late, joins the naval war): a ship that launches and refuels aircraft.
  Counters: Interceptor beats bombers and Gunships; Flak and SAM beat low Interceptors; Gunship beats warbots; Radar
  makes every air defence better. First pair to build: Interceptor + Radar Station.
- **Graphics.** A first pass is done (rounded shorelines on ponds, lakes and seas, by day and in the night glow). Rock
  outcrops (crags) stay square: rounded crags were tried in November and the owner preferred the square look. Worth
  another look when new art comes in.
- **Redesign the Fiber and Oil resources on the map (the owner, Nov 17; installed Nov 2026).** The owner didn't love
  either look: Fiber's Stalks (teal fungal stalks with glowing mint caps) and the oil seep (a dark glossy pool with a
  rainbow sheen). From a design sheet of three directions each, the owner picked **Reedcane** for Fiber (jointed
  sage-teal canes with mint plumes, an image for each growth stage, the plumes glowing at night) and the **Pathfinder
  survey stake** for Oil (the seep drawn as soaked dark ground across all its tiles, an old survey stake on each pump
  spot, its lamp lit at night). ART_GUIDE Batch 16. (Nov 18: the oil look was redone again as a puddle of crude and the
  survey stakes retired: see "A new look for the oil seeps" above and ART_GUIDE Batch 20.)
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

- **Built: the Fuel Tank and oil blocs (the owner's idea; first called the Tank Farm).** Gather tab (T), 5 Cement and
  2 Alloy: storage for Crude and Fuel only, up to 120 together. An Oil Pump's **Pipe it in** (renamed from Pipe it to
  the Refinery) and **Pipe every Oil Pump** run to the nearest Refinery or Fuel Tank; a pipeline with a Fuel Tank on it
  moves 8 a second instead of 4, filling the Fuel Tank before other storage. By feed link it gives Crude (and Fuel) to
  up to 4 neighbours and takes in the Crude a pump beside it pumps and the Fuel a Refinery beside it makes, so pumps,
  a Fuel Tank, Refineries and an Asphalt Plant make one oil bloc. Tankers and trucks fill up there like
  at any storage (ships and planes still fill up at their Port and Airfield). Destroyed full, it goes up in the biggest fuel blast in the game (1 tile empty, up to 3.8 full; 8
  damage to robots, 7 to buildings; a Refinery's is 2.4, 6 and 5), setting off Refineries, Fuel Tanks and loaded
  Tankers in it; its panel shows how full it is and how big the blast would be now. The rival builds one by its pumps
  once it has a working Oil Pump, a Refinery and a Foundry, touching the Refinery where it can, and its bombers rate one highly. Taught in Pipe Dreams (its last goal:
  store Fuel in a Fuel Tank touching the Refinery). **For the owner to check:** the cap (120), the cost, the blast
  size, the 4 feed links and the doubled pipeline rate are first guesses.

## Suggestions from the November review (not decided)

From a full review of the game after the audit work was merged. None is planned yet; each is for the owner to pick
or drop.

### Rough edges in what's there
- **Island maps still stall now and then.** With a decisive lead (or a landing held back by guns) the rival now gathers
  a band on a beach out of the guns, with a second Ferry, and goes in when it's strong enough (`aiBeach`); in 12
  Islands test games 4 still ran to 50 minutes (6 before). Left: a rival dug in behind several Mortar Pits, turrets and
  a Keep, where the leader's bands keep taking Outposts that are lost again (historical seeds 2, 5, 17); and a staging
  island it takes first, which isn't tried. Fixed Nov 19: the Ore trap in Medium seed 21 (a rival now works a lone
  deposit when that is all it can reach, and gives its first crossing priority on Ore-poor islands); seed 21 ends at
  20:53 after four landing runs. See [the seeded replay notes](docs/ai-stalemate-fixes.md#3-islands-crossings).
- **Free-for-alls run to the cap.** In 3- and 4-player games the rivals don't gang up on the leader or finish off a
  weakened third; most test games on The Wheel, Three Mesas, Pinwheel, Four Isles and Twin Valleys end undecided.
  (One cause fixed, Nov 17: in the last fight the winner of the earlier ones couldn't gather a storm, every fort,
  Keep and Command Base it held keeping warbots back; that storm now draws on them all. Small Crossroads games that
  sat out the clock with two colonies left now finish, in about an hour.)
- **Doctrine balance and text.** The Herald wins 10 of 12 against the Steward. The Architect's text promises a nuke it
  never builds (no Reactor in 10 Nuclear-race games); the Warden's says it "covers its land with turrets" but it
  builds about 2, all within 5 tiles of its base.

### Helping players see what's going on
- **Replays:** lockstep already makes a game its seed plus its orders. Keep the order list, replay at up to 4x with a
  scrubber: "watch how I lost", sharing, and bug reports that can be played back exactly.

### Reasons to come back
- **Daily planet:** the same seed, map shape and rival doctrine for everyone each day, with a score (time to win,
  robots made) and a local best; the relay could keep a shared board later.
- **More challenge modifiers** (Half Fuel, Endless dust storm, Rival head start, Scarce Crystal, Fragile robots and No
  turrets are built, with badges): still open are no roads over water (no bridges: route planning, the Paths tool and
  the rival's bridging all need to know) and no defences for every colony (the rival's defence planning would have to
  skip them, not only the player's Build menu).

### Deeper play without new systems
- **Truce and tribute in free-for-all:** pay a rival (say 20 Alloy) to leave you alone, or to hit the leader, for
  five minutes. It also gives stalled three- and four-player games a way to end.
- **Veteran warbots:** a warbot that survives fights earns a pip (a little more armor or accuracy), so pulling a hurt
  one back for repairs matters.

### Ten more
- **Holdout:** a survival mode where rival drop pods land every few minutes in growing waves; score is minutes held.
  Reuses drops, Outposts and the siege rules.
- **Map editor:** paint terrain and cliffs, place deposits and starts, and share the planet as a short code (maps
  already come from a seed plus settings; a saved edit layer on top).
- **Accessibility:** a colour-blind palette for player colours, territory and goods; a larger-text setting (the open
  "text size" question); captions for alert sounds.
- **Shared colony co-op** (decided by the owner, Nov 19 2026: shared control, no fixed roles). Two players run one
  colony against the computer, both with full control of everything: one economy, one set of buildings and robots, one
  win or loss. Each keeps their own camera, selection and menus. The partner's cursor shows as a coloured dot with
  their name; a ping key marks a spot for both (with a sound); build sites, plans and army orders carry a small badge
  of who placed them, and the log names who did what. An optional role preference in the lobby (Economy, Military,
  Both) only filters which alerts and quick menus pop up, never what a player may do. Dismantling something the
  partner placed under a minute ago asks to confirm. Technically: two humans share one player seat on the lockstep
  (orders carry the issuer), plus the cursor, pings and badges. It can ship as a Custom Game option before the co-op
  scenarios, which build on it.
  **Built** (Nov 2026, as decided; see the README's Co-op paragraph and How to play, Multiplayer): Custom Game's
  **Host a co-op game** in Versus or Colony, the lobby's co-op seat, cursors, the `.` ping (and Ping on the bar for a
  touch screen: the middle of the view), site badges, order badges and log lines, roles, the Dismantle check. Still
  open: the co-op scenarios; whether roles should also hide whole quick menus (today they filter pop-up alerts only,
  as no menu opens by itself); co-op with Teams (two people on one side of a 2 vs 2) is not offered yet; and whether
  pings deserve a touch gesture of their own (a long press is taken by the map).

## Trade routes and the finished-goods market (built Nov 2026)

Built as decided (see the README's Trade Terminal row and How to play, Trade routes): one standing route per
Terminal, a run every 2 minutes per Terminal (15 goods out by Road Train or Freight Train, the same convoy back), the
market board (raw goods sell at 35% of their worth and cost 75%, made goods sell at 57.5% and cost their worth, Fuel
half as much again; no raw-for-raw), prices easing a tenth a run and coming back about halfway in four minutes, a
cheaper Terminal (8 Cement, 3 Alloy), the Trade Post's no-fire zone (3 tiles round the pad), convoys with a pennant,
lanes on the minimap, alerts and crates when one is lost, the Escort switch (two warbots), and the rivals docking
from about 8 minutes with Escort on and the Salvager raiding convoy lanes. The *Wren* is unchanged. A new War mission,
*Convoy* (against a Salvager), teaches the route, Escort, wrecking a rival convoy and carrying its crates home.

Kept as built (the owner, Nov 17):

- **Prices.** Raw goods cost 75% of their worth, so a raw-for-made route is a trickle (15 Stone brings back 2.4
  Alloy every 2 minutes; three Terminals selling Stone for 40 minutes earned about a sixth of one busy Smelter) and a
  made good buying a raw one is generous (15 Alloy brings back about 17 Crystal).
- **Docked Terminals can't be attacked at all** (they stand on the no-fire ground); they change hands only with the
  colony.
- **Raiders leave a convoy lane's road be** and lie in wait for the convoys instead of tearing it up (a cut road meant
  no convoy ever came to fight over); raiders on a flag go after an enemy convoy within 6 tiles of it.
- **An escorted convoy holds** while its escort fights instead of turning back; an unescorted one still turns back,
  like any hauler. In nine computer-only games (Nov 17) convoys were hit in five and one or two lost in four; the games
  ran about two minutes longer on average and all ended.
- **No deposits on a post's ground** (the owner, Nov 2026): only a Terminal or a Ramp can be built there, so a deposit
  there could never be mined. The map's are moved just off the ground (the same kind and amount, each with its twins on the other colonies' sides, so a symmetric map stays symmetric tile for tile),
  as are an older save's as it loads; Ringfall's pieces land just off it, and Grove Planters and Bio Farms plant nothing
  there.

Still open:

- **Fertile soil on a post's ground** stays (it isn't a deposit, and no Bio Farm plants there now): should it be moved
  off too, or is it fine as it is?

- **One market or one each?** Each colony's prices ease only with what it sells; the Post's ledger could keep one
  board for everyone, so rivals selling the same good push its price down for each other. Buying never raises a price.
- **The rivals' escort:** two warbots, as for a person; the plan's "an Outpost on the way" isn't built. Rivals mostly
  run Cement for Chips (one Chip a run), and a Crystal-short one Alloy for Crystal.
- **Ports and ships:** a Terminal is served by road and rail only; a Port-side Terminal (Container Ship convoys) would
  suit the island maps.

## Missions: follow-ups from the tutorial campaign

The campaign is now the tutorial, in seven chapters (see the README). Held back, or noticed while each mission was
built and played through headless:

- **A rail-only line.** A far Rail Station needs a road to be built at all (its builders and materials come by road),
  so Iron Road asks for one. Trains bringing a station site its materials would make a track-only line possible.
- **Bombs on a Command Base** didn't visibly dent it in the Final Descent solver runs (armor 30/30 at each minute
  mark). Not needed for the goal, but worth a look with the bombers.
- **Kits and Fiber, Trade Winds** (done). From Pipe Dreams on the kits bring a Grove Planter (`KIT8`): without one the
  Harvester's 30-45 Fiber were gone into the Smelter in 5-8 minutes and an idle player lived on salvage. Trade Winds
  was still on `KIT7` (it was left alone while the trade missions were reworked) and now has `KIT8` too: left idle on
  Normal, its colony had made 30 Fiber and no more by 6 minutes, with none in store from 8; with the Grove Planter it
  makes about 7 a minute (110 by 16 minutes) and keeps 9-12 in store. Its comment on seed 1445's events now says what
  they are since the shorter gap between events in missions (`MISSION_EVENT_GAP`): Ringfall 2:30-3:21 and a solar flare
  5:22-6:33 (not over by 9:36). Played with its hints' steps (Road Trains +1, dock at the nearer post and Lay road, then
  Send Stone and Bring back Alloy), it is won at 6:33 on Easy and Normal (the second event is the last goal met) and at
  8:06 on Hard (the third run), as with `KIT7`: no hint or line of the briefing needed changing. Long Haul (`KIT8`
  without the Mine now: its Ore is far up the valley) and Convoy have it too. Long Haul played at a newcomer's pace
  (its hints' steps, the AI off) is won at 6:41, 7:18 and 8:05 on Easy, Normal and Hard (7:05, 7:20 and 7:53 before).
- **Mostly waiting.** Breakthrough is mostly research timers, and Assembly Line and Pipe Dreams take a scripted player
  4-7 minutes; their Hard clocks are generous on purpose.
- **Convoy: Hard with the Grove Planter** (retuned Nov 17: a Medium rival on Hard). Mission rivals have the
  rival's opening, so Convoy's Salvager (Medium on Normal, Normal on Hard until this retune) keeps an army; the note that Hard was lost at
  21 minutes (the AI alone) didn't hold on later code, where it was won at 9 to 12 minutes. As the owner then decided:
  Hard's clock is 13 minutes (40 before); the raid goal comes first, so its hint shows from the start (it says to start
  the route first); the Salvager's convoys press on (`pressOn`, `convoysPress`: out of a besieged Command Base, and
  past warbots in their way even unescorted), which ends the soft lock where besieging the rival before wrecking one
  of its convoys left nothing to wreck, and the Easy trap of unescorted convoys turning back from every band; and the
  kit has the Grove Planter (`KIT8`). Played with the hints' steps and the AI on your side (work speeds 1 to 1.3), and
  by the AI alone, before (`KIT7`, 13 minutes, the old order, no pressing on) and after:
  - Easy: before 8:46, 21:59 and still open at 40 minutes with the steps, 10:04 and twice open at 40 alone; now
    9:04 to 10:39 with the steps and 8:25 to 10:22 alone.
  - Normal: before 6:47 to 12:53 with the steps and 10:22 to 22:36 alone; now 6:47 to 13:00 and 6:43 to 10:04.
  - Hard: before 6 of 7 with the steps (9:21 to 12:24) and 3 of 3 alone (8:53 to 9:13); now 2 of 7 (10:12, 10:23)
    and 2 of 3 (8:43, 10:28), the rest lost on the clock, mostly with no convoy wrecked yet.
  - It's the Grove Planter, not the pressing on: with `KIT7` and the convoys pressing on Hard was won 4 of 4 (8:57 to
    10:17), with `KIT8` and no pressing on 1 of 4. The layouts differ only by the Grove Planter and its Agribot, so it's
    most likely the war tipping the other way. With no clock, `KIT8` and pressing on, Hard went 10:12 to 24:42 and the
    Command Base was captured at 15:02 and 17:38 in 2 of 7: a longer clock alone doesn't fix it.
  - Retunes measured: a Medium rival on Hard (as on Normal) with the 13-minute clock won 4 of 4 with the steps (9:09
    to 11:14) and 1 of 2 alone (9:12; the other lost on the clock); or Convoy's kit back to `KIT7`. **Made: the Medium
    rival on Hard** (the kit the owner chose stays), tight against 13 minutes, close to the 6 of 7 before the kit change.
- **Final Descent is a real war now.** With the opening its rival keeps an army (the old one's was gone by minute 10).
  A scripted player (the AI on your side plus the hints' steps) won six of seven runs on Normal and on Hard; one lost
  its Command Base at 22 minutes on Hard, and one on Normal was still open at 41 minutes, its army shrinking. If
  players find the last mission too hard on Normal, its rival could go to Medium there.

## AI stalemates

The old stall (Smelters "Waiting for Ore" while Ore lay in storage) no longer shows: measured second by second, a
Smelter now waits with Ore stored only while that Ore is already on its way. What did starve the rival was Fuel: its
Fuel Stations went dry around minute 10 and its robots crawled, which starved Fiber, Ore and Alloy in turn. It now puts
Fuel first when it runs low. AI-vs-AI wars on Islands can still run past 40 minutes now and then.

On the maps for three or four (The Wheel, Three Mesas, Pinwheel, Four Isles, Twin Valleys), every colony grows, gets
off its home ground and fights in AI-vs-AI games, and colonies are captured on every one. Fixed after the first runs: the
rival's first Fuel Station went out by an unroaded Outpost site (its robots ran flat; now it goes by the Command Base); the
road planner counted a way through a rival's Outpost, so a site behind one waited for good (and a site the planner and
the Haulers disagree about is given up after four minutes); two Ore Mines went side by side on one small patch (a
gatherer now counts only the deposits none of its kind already works); and the rival spans canyons onto a rival's mesa
or plateau with a Viaduct (see Fortresses in the README). Still worth a look: Ore near home is sparse at the Normal
level (about a tile and a half inside the starting border, sometimes none), so the first minutes hang on how well the
rival picks its first Ore Mine. (Fixed: the gunshy-test's rival stuck at four warbots wasn't short of Ore after all: the
test's turret covered its Chip Fab, Fuel Station, Quarries and Harvesters, so no Chips reached the Foundry and it could
never make the one more warbot it needed to clear the gun. A factory, gatherer or Fuel Station a gun has covered for a
minute no longer counts in its build plan (`aiShut`: another goes up out of reach), and when the gun has stood for two
and a half minutes with no new warbot for two, every warbot goes, the Command Base's last one too.) (Fixed: in a 2 v 2 a rival
that captured a Command Base had two road networks, each counting as home, so Crystal piled on one side while the Chip
Fabs on the other went without, and its army stopped growing; `aiJoinBases` now joins a captured base by road.)
(Fixed: in long 2 v 2 games on Crossroads the colony left on the losing side ran out of Crystal, so of Chips, and made
no more warbots while Alloy piled up; seed 3 ran to 59 minutes and seed 8 past an hour. Nearly all its Crystal went
into Chips (turret shots were a few in a hundred), but only one or two Taps were at work while it burned it twice as fast,
it counted Crystal short by tiles only once three clusters were left, and its Trade Terminal took Alloy for Stone and
never got a lot: the lot was fetched from the nearest building holding any of the good, a Harvester's four Fiber or a
Depot's last Stone, under a Road Train's load, so no train went. Now Crystal is judged by how long it lasts, Taps come
first, the Terminal and its Road Train come early and buy Crystal or Chips, its Smelters rest on piled-up Alloy so their
Ore and Fiber can pay for it, and the lot comes from storage with a train load; those two games end at 28 and 34
minutes.) (Fixed: the colony left winning a 2 v 2 could sit at the bot limit with 40 to 47 Workers, a dozen more than
its buildings called for, and some 25 warbots, Alloy piling up for want of room, and never finish the other:
`AI_ARMY_ROOM` kept room only from new Workers, it never thinned the ones it had. Crossroads seeds 1 and 14 ran past
90 minutes that way. Now it recycles its spare Workers and Haulers at its Foundry (`AI_SCRAP`) and fills the room with
warbots: those games end at 44 and 37 minutes, won by the same side. The other long ones, seeds 8, 11 and 13 at an hour or more, are close wars, not full
colonies.) Still open: a colony left with no Chips and no Road Train can't trade at all; and on Islands a well dug-in rival can
still hold out to the clock against a leader landing band after band (see Island maps, above).

### Late-game Ore, Maglev raids and the Salvager (Nov 24 2026)

Measured headless, Normal, the seats' doctrines as named (P0 a Steward unless said).
- **Ore starvation, fixed.** Standard Large for four, Flat and Scarce (seed 2): the last two colonies sat at 0 Ore
  from 40 minutes on and P0 won at 63. Not an empty map: both had untouched Ore in their own land (P0 35 to 37,32,
  P3 46 to 47,36), and 15 to 20 deposits lay out on open ground. Arrival City and the Deep Core, saved up for as long
  as they take, held both of a rival's usual two sites from 20 minutes on, so no Mine (nor anything else) was built
  again. Now a megastructure's site doesn't count against the usual limit (`megaSites`, `aiSiteCount`), and from 15
  minutes Ore running dry (`P.oreLow`: under 4 in stock, no Mine working 3 deposits) starves for a Mine (first, past the
  limit, no spare worker needed, a lone deposit too), sends Outposts toward free Ore when its land has none
  (`AI_ORE_REACH`) and has its Terminal buy Ore or Alloy. A lost Smelter, Chip Fab or Bot Foundry is put back the same
  way. The repro ends at 24.3 (P3); from the 28-minute save, at 51.7 instead of 63. Two- and three-player Scarce
  games (Standard Medium 3, Large 2; three on Large 2 and 5) and four on Large 7 never stalled (11 to 19 minutes, the
  same after). Spread (Standard 2p seeds 1 to 3, 3p 1 and 2, 4p 1 and 3, Crossroads 4p 1 and 2, Long haul 1 and 2, the
  Hollow 25): 20.3 → 21.6 minutes on average, none undecided; the Hollow 25 (default ground) went 17 → 34.9 (both
  colonies were down to one or two warbots at 16 minutes and the game turned on the first rebuild), the rest within
  four minutes either way.
- **Starving from the start was tried:** the same rule with no 15-minute gate made every game longer (doctrine pairs
  without the Salvager 18.5 → 22.5 minutes, two past 40) and turned the Salvager from 14 to 7 of 16 (its raids live off
  rivals that don't put their Mines back). Not shipped: the owner's doctrine balance stands; worth a look as a way to
  the parity goal.
- **The Hollow, Small, seed 25 at 75+ minutes** happens on Flat and Scarce ground (the default ground ends at 17 to
  35): both colonies work out their Ore and oil by 30 to 45 minutes, the Active Murmur wreck their Smelters, Chip Fabs
  and Foundries, and with no army left their Workers and Haulers stay in cover, so sites never fill. With the rules
  above it ends at 56.8 (it ran past 90). Still open there: a Deep Core finished with no Fuel left in the Hollow (oil
  is its only Fuel) gives nothing; a rival might keep one oil seep for its Generator.
- **Maglev raids** (`aiMagCut`): every other raid at most once in five minutes, Medium and up, a band goes for a running
  line's Terminal or pylon out of guns' reach and clear of manned forts. Rivals rarely build a line (only the Architect,
  and in 50 minutes on Standard Large seed 5 it built none), so it was checked with a line handed to the rival (Standard
  Large 11 and 23, Medium rivals): the band goes for the far Terminal once or twice a game, and so far is met there by
  the defender's answer to a raid on its land and called home (it outnumbers the band). Room to tune: a pylon in the
  middle of a long line, not the Terminal by an Outpost.
- **The Salvager is clearly strong:** Standard Medium 11 and 23, seats swapped, against each of the four others (16
  games): 14 wins (only the Herald beat it, twice), 16.8 minutes on average. No single knob moves it into 6 to 10:
  raids 2 a gap (12), one warbot kept home (13), both (12), army 1.0 (13), Skirmishers per 4 up to 3 (14), no bonus for
  attacking working buildings (14). Left as it is (the owner's call of Nov 21); what does move it is its rivals putting
  their Mines back early (above).

## Balance audit, Nov 22 2026 (after the megastructures, the Harrow and the bolder Murmur)

Measured headless (the full report: the audit folder's REPORT.md): 40-game doctrine batches (all 10 pairs × Standard
11 and 23 with seats swapped, Chokepoint 5, Standard Large 31) with the Murmur Off, Quiet and Active, megastructures
on and off, plus 40 games over 12 map types, sizes and biomes, 16 Colony games, 12 two-hour Colony games for the
Harrow, the arena and defence trials, and every mission at all five levels.

**Fixed:**
- *Active games that never ended* (8 of 40, 6 on Standard Large 31): both rivals' only roads to their Crystal ran
  past a nest, and their Haulers turned back there for good. The ground kept clear of a nest's guards in Versus was a
  circle round each guard (5 to 6 tiles from the nest), where they never bite. Now it's the circle they bite in
  (`GUARD_VERSUS` + 1 round the nest), and a rival's roads go round it where they can (`roadNestAvoid`). Active:
  undecided 8 → 3 of 40 (two of those end at 49 and 56 minutes, one is a long war); Quiet 0 → 0; Off unchanged.
- *Convoy on Warlord* (none of 3 scripted runs won): a Medium rival and 16 minutes (five-long values); 4 of 5 won.

**Wins of 16** (Salvager, Herald, Steward, Architect, Warden):
- Off: 10, 8, **11**, 6, **5**.
- Off without megastructures: 11, 9, 11, 3, 6.
- Quiet: 12, 11, 9, 3, 5 (after the fix 13, 10, 7, 3, 7).
- Active: 11.5, 7, 8, 8, 5.5 (after the fix 15, 8, 8, 6, 3).
- Minutes to a win: 19.6 Off, 22.1 Quiet, 25.3 Active.

**For the owner (not changed):**
- **The Steward on The Rust (the default biome) and Cinderlands is 11 of 16, and the Warden 5.** The Nov 21 retune's
  7 and 7 were measured before the Atmosphere Engine merged. On a barren home the Engine (from 21 minutes) replaces
  Arrival City (from 12) as the Steward's main project, and a City it rarely finishes was costing it games. With the
  Engine off for rivals the batch gives back the approved numbers exactly (10, 8, 7, 8, 7). Choose: the Engine only
  with Planetary events (back to the approved balance), or keep it.
- **Megastructures never decide a game between rivals.** In 160 games, 49% are over by 20 minutes and 82% by 30.
  - Arrival City: placed 25 times, finished 2.
  - Orbital Lift: placed 41, finished 0.
  - Lance: chosen 28 times, never built.
  - Sundering Ray: chosen 19 times, never placed, not even in peace.
  - Deep Core: placed 13 at about 36 minutes, never finished.
  - Atmosphere Engine: placed 11, finished 0.

  A weapon pick that never gets built also costs the rival its Nuclear Silo. Proposed: choose the Lance or Ray only
  with half its cost in hand; the Deep Core for rivals from 20 minutes (30 now, and only once its last Ore Mine is
  dry). Pacing (build times or costs to two thirds) is the owner's call.
- **The Harrow and a colony with no army:** it came in 5 of 12 two-hour Colony games on Active (night 6 or 7). The
  computer-run colony had no armed robot each time; the Harrow was barely scratched (235 of 240), left after 15
  minutes, and 13 to 55 buildings went; colonies ended with 1 to 16 buildings (33 to 77 without it). Proposed: the
  Observer/autoplay colony raises 12 armed robots once the roll hits, and the dusk warning names it; strength as set.
- **The Salvager leads with the Murmur on** (12 to 15 of 16).
- **The Architect is weakest** on Quiet and without megastructures (3 of 16); its Silos are still late (3 in 16
  games, at 14, 17 and 29 minutes).
- **The rivals built 2 bombers in 160 games:** the Flak Gun has nothing to shoot in a game against them.
- **Missions on Warlord:** Border Dispute is lost at all three scripted work speeds (the Command Base falls at 3½ to
  13 minutes) with mPick's rival a level up; with Commander's rival on Warlord all three win (7 to 13 minutes). Hold
  the Line's script plans its Walls on a Trade Post's ground now (the post has moved), so it can't be judged. Live
  Fire on Warlord: the script's army runs out of Ammo by the rival base at 1 armor. Harbour: the script ships nothing
  (on Nov 21 code too).

**Unchanged and fine:**
- Combat and defences: no number changed. Every robot and defence has its job (the brawl tables match Nov 21).
- Colony on Active and Quiet: the same as when the bolder Murmur were built.
- The known Hollow stalls end (Hollow 12 at 42.6, Hollow Large 11 at 28.1 and 21 at 33.3).
- Sky islands and Islands still have their known long wars (4 of 40 in the map batch).

### The parity pass, Nov 22 to 23 2026 (the owner approved the proposals above)

The owner's goal: every rival doctrine wins 6 to 10 of 16 in the core batch (10 doctrine pairs x 4 games: Standard 11
and 23 seats swapped, Chokepoint 5, Standard Large 31; Colonist, Nuclear race on, The Rust), for Murmur Off, Quiet and
Active, megastructures on.

**Shipped:** the Atmosphere Engine is the Steward's main project only with Planetary events on (the player's Engine
unchanged); the Lance and the Sundering Ray are chosen only with half their cost in hand (short of it the Nuclear Silo
plan goes on); rivals start the Deep Core from 20 minutes without waiting for their last Ore Mine to run dry; Border
Dispute on Warlord keeps Commander's Normal rival (won at all three scripted work speeds: 13:11, 7:09, 7:29).

**Wins of 16** (Salvager, Herald, Steward, Architect, Warden; undecided count half), before, with what shipped, and
with everything tried:
- Off: 10, 8, 11, 6, 5; shipped 10, 8, 7, 8, 7; all 9, 8, 9, 5, 9.
- Quiet: 13, 10, 7, 3, 7; shipped 14, 11, 5, 3, 7; all 15.5, 9.5, 5, 5, 5 (1 undecided).
- Active: 15, 8, 8, 6, 3 (3 undecided); shipped 15, 9, 7, 6, 3 (2); all 15, 9, 4.5, 4, 7.5 (4).
- The 12 map types, with all: 9, 8.5, 8.5, 7.5, 6.5 (8 undecided, 6 before).

**Tried and held back** (not clearly better; kept on branch parity-nov22 for later):
- The Architect's Alloy reserve (its Foundry takes no parts for up to 90 s while a missile site waits): Silos finished
  13 to 21 in 120 games, but its wins summed over the three batches went 17 to 14.
- The Warden on Active (army 1.15, its ring of Walls from 20 minutes): 3 to 7.5 there, at the Steward's and the
  Architect's cost (8 to 4.5, 6 to 4).
- Bombers against a dug-in enemy (an Airfield from 14 minutes, two bombers): 40 Airfields placed, 3 bombers built.
- A computer-run colony arming 12 robots for the Harrow, and the dusk warning naming it: on the 5 two-hour games the
  roll hits, the colony ended with 1 to 6 buildings (1 to 16 unarmed); on night 6 the warning leaves a minute, and on
  night 7 the twelve took the Harrow to 176 and 196 of its 240.
- Trims of the Salvager with the Murmur on (on its 16 Quiet games it won 14): no raids at or near night 15, army 1.0
  15, raids half as often 15, all three 13 of 13, rivals keeping their home guard against it 14, no rival nest strikes
  before 20 minutes 12 of 13, and the AI's Murmur handling off for both sides 12.

**The owner's answers, Nov 23 2026, built:** (1) the Murmur spread their attacks more evenly: what a pack goes for
(`murmurPrey`) weighs a building's charge by `murmurFair`, the colonies' mean charge over its own colony's, clamped to 0.5
to 1 (the richest draws them less). Also tried and dropped, each running 3 Standard Large games on Active past 90
minutes (both sides worn down): the same factor on where tunnels head, up to 2 for a lean colony, and Active's pressure
by the colonies' mean power. (2) The hangar fix, for every colony: a yard's parts are asked for like a factory's inputs,
as urgently as a Bot Foundry's, and held there (`yardHeld`): a rival's one bomber now gets built (0 or 1 a batch to 1
to 3; the rivals' earlier, two-bomber Airfield on top of it built 16 a batch but added a stall in Quiet, so it stays out).
(3) The Warden tweak on Active (army 1.15, its ring from 20 minutes) is in.

Core batch, wins of 16 (Salvager, Herald, Steward, Architect, Warden):
- Off: 10, 8, 7, 8, 7 (unchanged: the Murmur and Warden changes don't apply, the hangar fix changed no game).
- Quiet: 14, 11, 5, 3, 7 (every game the same as before).
- Active: 15, 9, 7, 6, 3 (2 undecided) to 14.5, 8.5, 6, 4, 7 (3; the third, Standard Large Herald against Salvager,
  ends at 77 minutes; it was won at 45.7, the cap is 50). Without the Warden tweak: 14.5, 9.5, 7, 6, 3 (3).

**Owner, Nov 24: leave the Salvager as a tough opponent for now** (14 of 16 against the other doctrines in the latest
batch; the trims tried are listed with the rival AI pass). **Was open:** the Salvager with the Murmur on (14 to 15 of 16). The Murmur aren't why: in the Quiet games measured
(to 22 minutes) they destroyed no building of either side and one robot or none, and evening out their targets
changed no Quiet game. What differs is the map: nests hold ground (no rival builds within 6 tiles of one, roads and
Haulers keep off their guards), and the lean, raiding Salvager loses least by it. Next, if wanted: measure how much
Ore and land each doctrine gives up to the nests, or a Salvager rule for Murmur maps.

**For the owner (asked Nov 22, answered above):**
- **Murmur targeting and the Salvager.** The Murmur go for what holds the most charge, so they hit the bigger
  economies and leave the lean Salvager alone (its Alloy at 10 minutes is 64 on Quiet, 55 Off; its rivals' the same):
  it wins 14 to 15 of 16 with them on, and no AI lever moved it. The answer looks like a Murmur rule, not a doctrine
  number.
- **The hangar supply fix for bombers.** A hangar's parts are a standing order drawn only from storage beyond every
  other need, and an AI colony's Alloy and Chips never sit in storage (the Foundry's conveyors take them as made), so a
  rival's bomber is almost never finished. Fix: let a hangar's round come first (or from the Foundry's own parts).

## Balance decisions

Decided: Fuel a bit scarcer (one Fuel recharges 2 batteries); Viaducts stay open to both sides; a nuclear missile that
lands on a Command Base destroys it; Brutes break through Walls slowly; Road Train wear stays as it is. Still noted:

- **Smelter recipe.** Tried 2 Ore + 1 Fiber → 2 Alloy to ease Fiber; on Standard maps Ore then ran short
  (Smelters waited for Ore 56–88% of the time) and games stalled, so the 1 + 1 recipe stays.
- **Sky islands AI-vs-AI can stall.** With forts harder to crack (missile floor, sorties, captured garrisons that
  survive), wars between two AIs last longer. On Sky islands, about 3 seeds in 8 then ran past 50 minutes: the
  Viaducts joining the two sides get shot down, both sides run short of Cement (Stone runs out on the mesas),
  and every new crossing is destroyed as soon as it's up. (The old rules ended those wars first, at 23–49 min.)
  It doesn't affect a game against you, but the AI could be smarter about guarding or replacing its crossings.
  Closed Outposts (enemies must break in) make long AI wars a little more likely: in a 13-game batch, 3 ran to the
  time cap. In each, both AIs keep one warbot in every one of their 15–20 forts and never have enough spare to march;
  the AI could pull more from forts far from the front.
  Since then: its Viaducts keep out of enemy guns and away from where one was lost, and a fort with another fort
  between it and the enemy can send its last warbot.
  Nov 26 2026: the rival now flies bands over in Cargo Planes (`aiAir`; README, the AI), and it did not help here: 8 of 8
  still undecided at 45 minutes (Normal, Balanced both, 4 seeds each of Medium and Large; a Herald or a Salvager against a Steward
  too, 4 games). Every tile of an enemy mesa is within reach of a gun or a Mortar Pit from about minute 20 (checked: 308 tiles,
  none free even with no margin; Mortar Pits reach 11 to 12), so a band has nowhere to land out of fire, and what the
  armies build there (36 and 30 warbots by 30 minutes on seed 12) cannot take a mesa behind that many guns. On seed 11
  both armies sat at 6 warbots for half an hour: Ore runs out on the home mesa (one Mine) and Alloy and Chips with it.
  Open: the AI bombing the Mortar Pits and guns first (aiBomber does, one bomber, one bomb a minute), Howitzers (aiSiege) from the
  mesa it holds, Drop Outposts and Workers on the ore mesas (an economy by air). (A Herald flew in one and three bands in two games
  and decided neither.)
- **Bombing a Viaduct's deck** (Nov 2026). A bomb on the deck counts against the span: 14 off the end nearer it, or
  off the other end if that one's weaker, so two bombs anywhere on a deck bring it down (bombs on each end tower still
  leave both at 10). Open: should a deck be a target for warbots' Attack and the Army panel too (today they go for an
  end tower)? And the rival never bombs a Viaduct (`AI_BOMB_VALUE` has none): on Sky islands that could break a stall.

- **Napalm and scorched earth** (Nov 2026). A Vulcan Bomber can carry Napalm instead of its bomb (3 more Fuel, no
  Ammo, any ground in reach): the tile and the eight round it burn for 6 s, and fertile soil there is scorched for good.
  A Torch's Scorch the earth burns one patch with its whole tank (it needs 90% of a tank, then refills). The rival
  napalms a colony living on Bio Farm Fuel (two farms or more, no Oil Pump) every eight minutes at most, and every other
  raid takes a Torch to the farmland. Open: should burned soil ever recover (it doesn't: the owner asked for permanent),
  or a Grove Planter's stalk groves be scorchable too (napalm burns the groves but the ground still grows them)? Should
  the rival notice its own farms burning and turn to oil, or put Flak over its fields? Napalm on a Murmur nest or the
  Bloom (the Torches' first job in the lore) could be a later use.

## Lore expansions (held for later)

From the lore bible (LORE.md). The owner's decisions (Nov 2026): the Silence stays 31 years, the Sponsors stay faceless,
and it stays ambiguous whether the Murmur are only animals.

**Done (the quick wins, Nov 2026):** narrator lines (the landing line with its region on the briefing card, the first
road, the first nightfall, the first Uplink, a rival Command Base taken, the end screen); doctrine names and voices
(each rival speaks when it attacks you, fires a Missile at you and surrenders); callsigns (COBALT, VERMILION, VIRIDIAN,
TYRIAN) in messages, panels, statistics, the end screen, the setup and the lobby; region names as flavour (the setup
keeps the biome names); Ringfall; the *Wren* with its out-of-date cargo lists; a line of flavour on every building and
robot panel; a line on the loading screen; the Arrival clock on the Command Base; the Murmur as the name of the Colony
creatures (Scuttlers, Brutes, Murmur nests); and no Murmur on Lunar (a real rule: no nests and no raids on the moon).

Open questions from the quick wins, for the owner (LORE.md is left as the owner wrote it):

- **"Burrow" or "Murmur nest"?** Decided by the bible: they are Murmur nests on screen (Nov 2026).
- **The doctrines' timings.** The in-depth descriptions now give what games show rather than what the code allows
  (a rival only attacks what it outnumbers): headless games on Normal, against a computer-run colony, saw the first
  attack anywhere from about 6 to 16 minutes in whatever the doctrine (the Herald, on one planet, none in 16 minutes),
  and the Architect's Missile Factory at 8 to 16 minutes. Should the Herald really rush (take on a garrisoned Command
  Base sooner), or is the gentler Herald right?
- Should the narrator also speak in missions once the mission story pass is done? Should a rival's voice answer its
  own events (its nests cleared, a Ringfall on its land)? A Lore Guide page could collect the panel lines and loading
  lines a player has seen.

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
  frozen lake), labelled in faded atlas lettering when zoomed out, each with a line of flavour on tap. Also: the
  Pathfinder's arrival camps (empty shelters, a lit "Welcome to Ithaca" sign, a landing field whose lights still blink
  at night) and the half-buried wrecks of earlier landings that failed, each with a log for the Archives. A
  once-a-game moment for each biome: a herd crossing the Long Grass, geese over Emberwood, a lava flow in the
  Cinderlands. Needs new art. The campaign's set pieces are listed in CAMPAIGN.md. (Contingency's battles have the
  atlas's own landmarks and wrecks now: see Contingency's landmarks above.)
- **The Hollow (decided by the owner, Nov 17; built Nov 2026).** The Murmur's cavern lair under the Bloom (LORE.md, The
  Hollow), as **its own map type with its own underground look** (not a biome for other maps). Always night; chasms,
  black lakes and the most nests of any map, with the Deep's mound at the centre. All four lore features in the first
  version: **breach shafts** (bases land under shafts of daylight; Ringfall falls only through them, in concentrated
  drops; Uplinks stand under them), **Bloom veins for Fiber** (no light for Stalks or crops; harvesting veins draws
  the Murmur), **floating Crystal** (the richest Crystal on masses hanging over the chasms, reached by Ropeway or
  bridge) and **ceiling tremors** (the Hollow's weather: dust and falling rock). **No aircraft underground** (no
  Airfields). No solar flares. It's always night there, so the Murmur's night rhythm (below) becomes surges on the
  same 12-minute clock, and the hum goes silent just before each one.
  **Built:** the map (two players, Versus and Colony; README, The Hollow; no Trade Posts or Uplinks, keeping to the
  lore), breaches, Bloom veins (they grow back), floating
  Crystal (the rival AI ropeways out to it), side chambers of robot parts (crates of Alloy and Chips), stone pillars,
  tremors with falling rock, the Deep's mound (wrecking it spills its hoard and knocks every nest back to level 1), no
  Airfields, Grove Planters, Bio Farms or Ports, no dust storms or solar flares, the mission *Into the Hollow*.
  **Joined with the Murmur's night system (Nov 17):** the Murmur setting decides here as anywhere (the Hollow's
  default is Active; the `TEMP(hollow)` line is gone); nests in Versus as in Colony on the sites laid out with the map
  (`S.hollow.nests`, twin pairs, and the Deep's mound, `S.hollow.deep`; Quiet keeps half the pairs), owned by the
  Murmur's slot; tunnels and exits as everywhere; always night with the nights as surges on the 12-minute clock, the
  hum going dead silent for a minute first; cutting veins draws the packs (`veinLure`, in `wildTarget` and the night
  packs' `murmurPrey`). The mission *Into the Hollow* still has no Murmur. Computer-only Versus games here with the
  Murmur Active at first never ended (three Medium games still going at 75 minutes): the rival built no nearer a nest
  than 8 tiles, and every Ore deposit off its home ground lay 3 to 7 tiles from one, so it ran out of Ore 13 minutes
  in. Now it keeps 6 off in Versus (`AI_NEST_CLEAR_VS`; the guards reach 3), and six games (Medium and Small) ended
  at 19, 24, 24, 26 and 28 minutes and one Small at 66, won 4 to 2 by the first seat (the Murmur cost each colony
  about 18 robots; on Standard, about 3). With them Off the same seeds end at 20 to 34 minutes.
  **Its art is installed** (Nov 2026, from the design sheet the owner approved: ART_GUIDE Batch 16): terrain, chasm,
  plants, Bloom veins, floating Crystal, pillars, side chambers, the Deep's mound, the breach shafts' light, and the
  Murmur's tunnels as curved ridges with art for their exits on every map. It loads only when the Hollow is played.
  **For the owner:**
  - **Decided (owner, Nov 17; the owner left these to us):** no Trade Posts or Uplinks (the Pathfinder never mapped
    it); the Deep's mound stays as it is (every nest back to level 1, a hoard of 30 Crystal, 20 Alloy and 10 Chips);
    four contested breaches in the flank caverns; roof rock every other tremor (about every four to five minutes) after
    an 8-second trickle.
  - Decided (owner, Nov 17): Colony's daytime raids are gone; with the Murmur on, packs come only at night (in the
    Hollow, in the surges), as in Versus. Computer-run colonies, first 35 minutes, before → after: the Hollow, Small:
    23 robots lost → 5, 30 buildings by 15 minutes → 34; Huge: 32 → 15 (with the exit cap), 25 → 27; Standard, Small:
    33 → 30, 21 → 27; Huge: 20 → 10, 21 → 27. (The day packs had been 80 to 260 creatures a game.) The mission The
    Murmur (`bughunt`), whose packs came by day at 4 minutes, now meets them at its first night: a turret and warbots
    by nightfall, two exits to collapse (the one dug the night before, then one that opens at nightfall), then nests.
  - Computer-only games end in 15 to 40 minutes, neither seat favoured (11 wins to 14 over 26 games, one still going
    at 45). **Small maps get a second oil seep by home (decided Nov 17):** with one 3-tile seep each (39 Crude
    within 12 tiles of home; Medium has 4 to 6 tiles) both computer colonies were slow to get Fuel. The second, also
    three tiles, lies on the other side of home (`hollowMap`, last of the resources so nothing else on the map moves):
    now 6 tiles, 78 Crude, the same as a Medium home at its richest.
    Six computer-only Small games each way (seeds 21-26, the Murmur Active): all six ended with it (11.7 to 36 minutes
    before, one still going at 45; 14.5 to 36 after), but the computer's Fuel came no sooner, because what holds it
    up is its Refinery, not the oil: it builds one only after a Foundry (oil costs Alloy), at 3 to 42 minutes or
    never, while its first Oil Pump goes up at about 3 minutes either way. If the rival's Fuel on the Hollow is to come
    sooner, that's the place (`aiThink`'s Fuel-low plan). Winners by seat: 2 to 3 before, 5 to 1 after.
  - **The rival's Refinery in the Hollow (fixed Nov 17, the owner's go-ahead).** Traced: its Bot Foundry turned every
    bit of Alloy into robots, so a Refinery (4 Cement, 3 Alloy) waited for its whole price in storage that never came,
    and a colony ran on no Fuel from minute 4 to minute 19; and once the home seep ran dry its next Oil Pump went out
    to a richer seep 18 tiles off among the nests (unstaffed, dry for minutes) while the new seep 6 tiles from home
    went unused. Now oil comes first there (`oilFirst`: the Refinery first after the opening, started on its Cement,
    its Alloy delivered first) and pumps go near home (`AI_HOLLOW_PUMP_FAR`). The same six Small games: every colony
    had its Refinery by 3 to 9 minutes (before, 5 of 12 waited 14 to 17 minutes or never got one) and Fuel in stock at
    10 minutes (before, 6 of 12 had none); all six ended, in 14 to 35 minutes; winners by seat 2 to 4, so the lean
    above was most likely one colony starved of Fuel. Still open: with Fuel low later on, a pump can wait behind other
    sites (a Missile Silo, say) for a slot.
  - **The rival clears the nests on the Ore and oil it needs (fixed Nov 17).** Medium seed 11 (computer only, the
    Murmur Active) ended at 27.5 minutes, ran to 75 with no winner from the rival's oil first (f3405c7) on, ended at
    34.8 after the Murmur's craft and at 32.5 on today's main. Traced on 5b04c5e: by about half an hour each colony has
    worked out the Ore and seeps it can get at, and all that's left lies 2 to 5 tiles from four nests in the flank
    caverns (336 Ore, and 222 of the 229 Crude). The rival builds nothing within 6 tiles of a nest (`aiNestClear`), and
    its day strikes went for the nests nearest its buildings, which guarded nothing, mostly without the warbots to
    spare (every garrison keeps one). So both colonies ran dry of Alloy (no warbots, Ammo or Chips) and Fuel at about
    35 minutes with ten warbots each, Crystal piling up past 300, and nothing happened for the last 40 minutes. Oil
    first didn't cause it: before it one colony ran on no Fuel all game and lost at 27.5; evenly matched, both ran dry
    together. Still there on today's main: seed 11 got to the same place by 25 minutes (one colony dry of Ore, Alloy
    and Fuel), and ended only because the other happened to wreck the Deep's mound and then an Ore nest; Medium seed 12
    ran to 75 with no winner. It isn't one map: a fifth to four fifths of a Hollow map's Ore, and up to half its oil,
    lies within 6 tiles of a nest (most on Small maps).
    Now a nest on what the colony is running out of comes first (`aiNestRiches`): Ore once the Ore it can get at away
    from every nest is under 150, oil (where oil is its Fuel) under 60; the one holding most, within 34 tiles; its rear
    garrisons send every warbot they hold to the flag, and it masses for it while it's short. Measured, today's main →
    with it (75 minutes at most): the Hollow, Medium seeds 11 to 16, 32.5, none, 20.8, 15.9, 17.1, 21.3 → 28.2, 48.6,
    20.8, 17.4, 17.1, 21.5; Small 21 to 23, none, 20.1, 18.2 → the same; Large 31 and 32, 46.3, 51.8 → the same; the
    same winners wherever there was one. On 5b04c5e with it, seed 11 ends at 39.5. Standard (map types 0, 2 and 4,
    seeds 21 to 23, seven games): the same, 14.8 to 45.4 minutes, the same winners (one game lost one robot fewer).
    Still open: seed 12 showed a colony with no Oil
    Pump for ten minutes while 111 Crude lay on its own land (its pumps out in the middle wrecked, its sites full: the
    open item above).
  - **The rival gathers its whole army for a storm (fixed Nov 18).** Small seed 21 (computer only, Normal, the Murmur
    Active) ran to 75 minutes with no winner before and after the nests fix: from 19 minutes the second seat had two to
    three times the first's army (35 against 13) but stormed its base with 12 to 14 and marched on its Outposts with
    18 to 21, beaten every time. It wasn't the forts' home guards (its Outposts kept none, its Keep two, its Bunkers two
    each): traced, at 19 minutes 8 of its 35 warbots were in a garrison and 26 out, 9 hauling crates; at 25 to 31
    minutes 13 to 18 of 27 to 29 were hauling, and it could gather 1 or 2 for a base that took 24 to 28. An idle
    warbot picks up crates within 6 tiles and, once it has carried one home, goes back for more within 50 (`doLoot`);
    the cleared nests' hoards never rot (`LOOT_KEEP`), and a march counts only garrisoned warbots (`aiSpare`), so the
    rival "massed" (`P.massFor`) while half its army shuttled crates, and went with what was left. Later (46 minutes)
    the base took 34 behind turrets and mortar pits, and the storm stopped at 30 whatever the base took (`aiMarch`):
    it massed for four minutes, gave up, marched on the cheapest Outpost with 18 to 21, lost them, and again. Now a
    rival with a decisive lead (the storm's: half as many warbots again as the enemy and four more) massing for a march
    or a storm it has the armed warbots for (`P.massFor` with `lead`), or with a storm under way, has a warbot that
    brought a crate home stay there instead of going back for more (`lootHeld`), so the march can draw on it; and the
    storm is as big as the base takes and two more when that is over 30 and it can gather them. Two wider cuts were
    measured and dropped: holding every crate run of any massing colony (nest strikes too) starved two colonies out of
    a Standard game, and holding a massing colony with the army but no lead ran three of four Hollow Large games to
    the cap that had ended (a rival in an even war masses for some Outpost from 11 minutes on, so that hold never
    lifted, and on the Hollow the nests' hoards are the Alloy it lives on; the cap change alone replayed those games
    unchanged). Measured (75 minutes at most, the same winner unless said), before → after: the Hollow, Small seeds
    21 to 25, none, 20.1, 18.2, 55.7, 31.2 → 22.7 (the second seat wins), 17.1, 18.2, 57.6, none; Medium 11 to 16,
    28.2, 48.6, 20.8, 17.4, 17.1, 21.5 → 27.6, 40.9, 23.5, 18.3, 17.6, 21.5; Large 31 to 34, 46.3, 51.8, 30.5, 26.0
    → 44.9, 49.9, 33.2, 25.8. Standard (map types 0, 2 and 4, seeds 21 to 25, 13 games): 14.7 to 37 minutes, within
    a few minutes of before, one winner changed (type 0 seed 21: 45.4, first seat → 37.0, second). Still open: Small
    seed 25 ran to the cap after (the second seat won at 31.2 before). The games are the same to 20 minutes and part
    there by chance; then the second seat, with 38 against 8 to 11, storms the base four times under the crushed-rival
    rule (twice the enemy's army and two more, however the guns count: 24, 20, 17 and 21 warbots) against a base that
    takes 34, 37 and 41 (two or three turrets, a Keep, a Bunker, three Outposts and seven warbots within 9 tiles),
    loses all 82, and has no Fuel or Chips left to make more. That rule throws a crushing army at guns that beat it
    whenever the enemy's army is small and its guns many; a storm beaten there once could wait for what the base takes.
    Test: `lh/hollow-storm-test.js`.
  - Three or four players: not built (the layout is made for two, turned half round).
  - Decided (owner, Nov 17): Off stays allowed on the Hollow, with the menu's warning.
  - Decided (Nov 17): Colony on the Hollow caps the exits open at once (`murmurExitCap`) at what a Standard Colony map
    of the same Size could have by that night (its nests, 3 to 8, times the exits a nest has opened by then: Huge,
    Active, 12 after the first surge and 18 later). Its 14 nests and the mound had opened 18 to 19 by the first dawn
    and 25 to 30 by the second; now 12 and 18 (Standard Huge: 8 to 10, then 11 to 15). Nests and mound unchanged, Versus
    uncapped.
- **The Murmur in regular games (decided by the owner, Nov 17; built Nov 17: see README, The Murmur).** A Custom Game setting for every map,
  **Off / Quiet / Active, Active by default** (never on Argos, the moon). It **forces the day/night cycle on**: the
  Murmur live by it. **By night they tunnel**: every night each nest's tunnel network spreads further (toward power),
  new exits open along it, and more of them **pop out of the exits** to harass the colonies as they fight each other,
  so the longer a game goes the bigger the networks and the raids. **At dawn the ones that came up go back down**; the
  nests stay on the map and can be attacked by day (days to strike the nests, nights to hold the line). **Counterplay:**
  warbots collapse a tunnel exit (it stays shut a while), and wrecking a nest makes its whole network die back.
  Tunnels pass under roads, buildings and Walls. Quiet: fewer, slower tunnels and smaller packs. The rival AI learns to
  live with them.
  As built: nests send nothing by day, in Colony as in Versus (the owner's call, Nov 17: Colony's daytime raids are
  gone), and Versus guards only go for what comes right up to the nest (a nest by a colony's road to its fields
  stopped a rival's economy dead; the rival keeps 6 tiles off: owner OK, Nov 17); Quiet stays light (owner OK);
  Always night stays a choice with them on, for its looks only (they still come out at the game clock's nightfall); nests are placed by the map's
  symmetry, one a colony in each set (Active two sets on a Medium map for two, Quiet one), off the ways between the
  colonies; exits open no nearer than 12 tiles to a Command Base or 4 to a building; a collapsed exit stays shut 15
  minutes; the Hollow's `alwaysNight` turns the nights into surges with a silent lull.
  **Their craft (the owner's decision, Nov 17; built, Active only, Quiet keeps the plain packs):** at dusk a watcher
  stands at the edge of each colony's land facing it (the strike falls there); the packs gather out of the guns' reach
  and off the colony's land, out of sight of its roads, and come in together; a few go first for the Fuel Stations,
  Generators or streetlamps near the target (dark and dead till dawn: the lights go out one by one); targets and routes
  keep out of gun cover; Brutes lead, Scuttlers spread round the target and scatter from warbots; half lost, the rest
  go back down and come again; their dead are dragged off (no blast or fire, nothing left by morning); they remember
  where they were killed (exits and strikes keep away) and where they fed (strikes come back), fading each night; from
  night 3, with warbots about, a feint on the far side first. The rival builds a Pulse Turret where its power was cut.
  To keep it fair the packs are smaller (Active [2, 0.34, 4], was [2, 0.5, 5]), only the exits with something near
  them send a pack (as before), and a plan draws the packs of its three exits nearest the rally point.
  Measured (35-minute computer-run Colony games, Active, seeds 7 and 8, before → after): robots lost to the Murmur,
  Standard Small 28, 32 → 5, 15; Standard Huge 11, 9 → 10, 8; the Hollow Small 1, 5 → 15, 13; the Hollow Huge 8, 8 →
  8, 10; buildings at 15 minutes, all eight, 221 → 231, at 30 minutes 260 → 287 (construction sites wrecked 3 → 10).
  Versus, nine computer-only games: seven on Standard, shape 2 and shape 4 end in 13.9 to 40.5 minutes (mean 23.9, was
  22.1), the first seat winning 5 to 2 (was 3 to 4), about 3 robots a colony lost to the Murmur (was 3.5); on the
  Hollow, Medium seed 11 ends at 34.8 (before: still going at 75) and Small seed 21 at 17.7 (was 29.4).
  **Their other forms (the owner's decision, Nov 17; built, Active only):** the Leech, the Spitter and the Sapper (BOTS
  `leech`, `spitter`, `sapper`), at most one of each with a strike from their nights (2, 2, 3), each with its part:
  the Leech takes the power cut (it feeds, dark and draining, and takes the charge home: its nest grows sooner), the
  Spitter shorts out the guns and eats at Walls from a few tiles off, the Sapper goes under the Walls and guns (out
  of reach; its route stays a tunnel) and comes up by the target. Repair brings a cut building's power back. Under
  ground a Sapper can't be hit at all: the chosen answer is to meet it where it comes up (warbots there; the rival
  does it too), with a moment as it heaves up when it can't fight back. Their art reads u.pose, u.poseT, u.charge,
  u.fx/u.fy, b.shortT and the fx 'spit' and 'spitHit' (installed Nov 17). Taught in *What Comes
  Up* (First Contact), which also teaches the craft: a Fuel Station a Leech drank dry to repair, a Pulse Turret by a
  Fuel Station, warbots where the watcher stood, and a Leech, a Spitter and a Sapper to kill.
  Measured with the forms (the same games as for the craft, before → after the forms): Colony, robots lost to the
  Murmur in all eight 84 → 70, buildings at 15 minutes 231 → 231, at 30 minutes 287 → 293 (the Leech takes the power
  cut, so the Brutes go in with the rest); Versus, the same nine all end, mean 21.6 minutes (was 23.9, with one still
  going on the Hollow before the craft), the first seat 7 to 2 (was 6 to 3), 2.9 robots a colony lost to the Murmur
  (was 3.1). Most Versus games end by the second or third night, so the forms show up in few of them.
  The Hollow in Colony is now harder for a computer-run colony (its robots lost go from a handful to a dozen or so in
  35 minutes; its size is the same). The owner (Nov 17): keep it hard there, it's their lair.
  Open: art for the tunnels and exits (procedural for now: `paintTunnelTile`, `paintTunnelVeins`, `drawBurrow`,
  `drawExitScar` in js/render.js); whether Torches should burn tunnels out.
- **A campaign mode built around the Murmur** (the owner's long-term wish): the owner's outline is in CAMPAIGN.md, 15
  missions in three acts, from the landing in the Rust to "No further instructions" at the Pathfinder.
  Its music is ready (Nov 17): **The Long Silence**, the campaign theme (`MOODS.campaign` in js/audio.js; see the README's
  Sound), which tells the story's arc from a level the campaign sets with `musicStory(level)`: at `(mission - 1) / 14`
  missions 1 and 2 are Landfall, 3 and 4 the colony at work, 5 and 6 the first murmur, 7 to 10 Contingency, 11 to 14
  the Murmur rising (the climax) and 15 the Silence. Until then the Lore guide plays it. Open: whether a mission should
  play it all through in place of the build themes (as wired now: the war, the Murmur and a nuke still take over), or
  only in its briefing and quiet stretches, taking turns with the build themes; and whether the Now playing card should
  show over the Lore guide, which it doesn't (a full screen covers it).
- **Archives.** The main menu's Lore guide (`#screen-lore`) is the archive as it stands, the same for everyone. Next: pages that fill with logs found across games (ark construction updates that stop, the last
  transmission's background noise, the *Wren*'s silent waystation, machine traffic from other Catalog worlds, one signal
  that matches no robot protocol), so players piece together Earth's fate without ever being told.

### The Murmur as a real enemy (after the models are chosen)

"The Murmur" is the blanket name; each class has its own, and each counters something robotic. Classes so far:
Scuttler (small, fast, packs), Brute (armoured, breaks Walls), and new ones to design in the chosen style: the
Leech (named by the owner; latches onto vehicles, trains and buildings and drains their charge, shutting them down while it feeds),
a Spitter (spits conductive crystal slurry that shorts robots and turrets for a moment: counters defence lines) and a
Sapper (tunnels under Walls and surfaces behind them: counters turtling). Mechanics from the lore:

- A game setting (Off / Quiet / Active, like Planetary events), in Versus as well as Colony; none on the Lunar biome
  (Argos, the moon, is the only silent ground).
- Nests near Crystal seams and strike sites; surges after a Ringfall.
- Drawn to charge: raids go for Fuel Stations, Generators, Crystal stockpiles; bigger colonies draw more.
- They feed on the war: battle wreckage feeds their burrows, so long wars grow a third enemy that hits everyone (the
  computer rivals have to handle them too).
- Glimpsed, not seen: road lights going dark one by one at night as they come; sensor blips before contact.
- Counters: Torches (built to burn back the Bloom) do extra damage to them and clear burrows; the Research Lab studies
  them (earlier warnings, better counters). Regional variants: armoured in the Rust, pale and slow in the Polar Caps,
  violet-glowing in the Bloom.
- **The new forms' art is in** (Nov 2026, ART_GUIDE Batch 17): drawn true size with their action loops, glow and light
  pools; the behaviour is the sim's. Open, for whoever builds it: a Sapper under the ground shows only within
  `SIGHT_R` (6) tiles of the colony on this device (`colonySees` in js/render.js), so the tap and hover there (js/ui.js)
  should skip one the player can't see; the regional variants (`v=rust|white|bloom` in murmur_moles.js) aren't rendered
  for the game yet; and whether the Murmur's light should show on the minimap at night.

- **AI stalemate: the Hollow, Medium, seed 11** (fixed Nov 19): fully planned roads kept disconnected sites from
  expiring, tying up build slots needed to replace depleted pumps. The AI now retires idle sites in that case.
  Seed 11 finished at 35:29 in the [retest](docs/ai-stalemate-fixes.md).
  With the ground army (Skirmishers, Arc Casters, Railgunners) the same rule flips it the other way: Medium seed 11,
  both Balanced, ends at 32.7 without the rule and runs to 75 minutes with it; giving a site waiting on a planned
  road 8 minutes instead of 4 ends it (27.0) but leaves Medium seed 12 open on main. Medium 12 and Small 21 stay open
  on that ground-army revision either way.
  **Working-branch retest (Nov 20):** the four-minute road rule stays. The Hollow AI now works isolated Ore veins
  when starved, keeps essential Workers at their jobs when a charging trip would gain too little, and can storm
  with a smaller armed force if parts have dried up and its opponent is clearly beaten. All six named Hollow and
  Islands matches finished within an hour. See the [ground-army retest](docs/hollow-ground-army-retest.md) for
  the upstream comparison and every Standard doctrine matchup.
- **Oil seep shimmer timing check:** it measures a full redraw when the seep is on screen. Separate that redraw
  from the shimmer timing.

## Built: megastructures lit at night (owner, Nov 25)

**Built** (ART_GUIDE.md, Megastructures at night; `megaNight` in `js/render.js`): a cached light layer (lamps and windows
bloomed, the deck floodlit, an LED strip in the owner's colour round the pad), red warning beacons on the tall parts and
white floods; dark with its amber lamp while knocked out or offline. The original request:


In game the megastructures stay dark at night while every other building is lit (owner's screenshot: the Orbital Lift
by a lit base, its pad and tower unlit). Give all eight night lighting like the rest of the base: lit windows and
decks, beacons and warning lights, a glow in the owner's colour (see how the other buildings' night art and
`daynight.js` do it; ART_GUIDE.md for the look). A knocked-out one stays dark (its offline look), and switches on
again once it's back online.

## Built: a cooler Victory screen (owner, Nov 25)

**Built** (Nov 26 2026: `overFlare` in `js/ui.js`, `#o-flare` in `index.html`, the `.o-flare` rules at the end of
`style.css`; README's end screen entry has the code map). The word flares in over the dimmed map in the TERRAFALL look
(Chakra Petch, the coral gradient, its glow) with a light streak, a shine across the letters and a soft flash, holds
about two seconds, then shrinks into the end screen's heading while the dashboard fades in; under the heading, a short
line says how (Capture, Domination, Uplinks held, Command Base lost...). DEFEAT is cold grey, slower, falls into place
with a dark vignette and the map desaturated. The same word in every end: missions (COMPLETE / FAILED), Horde (HELD,
OVERRUN with the wave, VICTORY for the Maw), Contact, Teams, Observer (GAME OVER, who won under it), and Contingency's
battles in the Command Deck's blue before the globe. A tap or a key skips to the dashboard; reduced motion only fades.
A short sound under it (`sfx('flare')`, a rising rush of air; `flareDown`, a low falling one) beside the old win and
lose notes. The original ask:

When you win, a big **VICTORY** flashes and animates in before the victory dashboard: the same look as the TERRAFALL
title on the main menu (the M2 cinematic menu's font, coral gradient and glow), e.g. sweeping or flaring in over the
map, then settling above the dashboard. Worth a matching **DEFEAT** in the same style (darker), and the Contingency
battle end can reuse it (in its blue Command Deck look).

## Built: victory and defeat music (owner, Nov 26)

**Built** (Nov 26 2026: `musicCue` in js/audio.js, README's end's music entry; How to play, Sound): a scored cue of
about 18 s, Victory (A, the main theme's chords turned major, drums, horns, a bell fanfare) or Defeat (D Phrygian, slow:
drone, choir, a cold lead falling), then a quiet loop; Contingency's in the campaign theme's key and tune. Rescored the
same day after the owner listened ("light and fun" for a victory, "too light hearted" for a defeat): a film-score
victory (A, 76 bpm, i–♭VI–♭VII into A major, low horns, a heroic horn line, timpani, sub booms, a cymbal swell into a
wide final chord) and a crushing defeat (D, 54 bpm, a sub pedal, distorted low brass on clusters and the tritone, the
bass sinking by semitones, collapses far off, a knell, a final blow into a cold drone); see README. Open: a name for
each on the Now playing card? The original ask:

A short music cue, or a track, on the Victory and Defeat screens, generative like the game's other music in
`js/audio.js`: a triumphant swell for Victory, a low, sombre one for Defeat; Horde, Teams, missions and Contingency could
reuse the two. What's there now is only a sting: the old four-note `win` / `lose` arpeggios plus the flare's rush of air
(`sfx('flare')`, `flareDown`) as the word comes in (see a cooler Victory screen, above). The music would follow it and
carry on quietly under the dashboard.

## Built: Fallen allies, down not out (owner, Nov 25 2026)

**Built** (README's Fallen allies entry has the code map; How to play, Fallen allies). The owner's rule for every allied
game: when one partner's Command Base falls while the other stands, the fallen one watches (observer, no orders) instead
of being out (Teams) or both losing (co-op Horde); the team loses only when the last base falls; the survivor retaking the
base brings them back. Choices made: **Teams**, the captor takes everything as ever, but all of it that still stands
comes back on the retake (whoever holds it), the base at 30% armor, and a fresh crew of 6 Workers, 3 Haulers and 2
Warbots (its robots die with the base, as before); roads, pipes and lights stay the fallen colony's meanwhile. The retake
is an ordinary capture of the base by a teammate. **Horde**, the Murmur don't capture: the base lies a ruin at 1 armor,
the colony keeps everything but its robots idle (nobody gives them work; guns and warbots still fight), and a partner's
armed warbots holding it 35 s with no Murmur within 3 tiles (a ring that fills, like a megastructure's seize ring)
retake it. **Help command** (the owner's addition): the survivor can let the fallen player give orders to its colony
until they're back (off by default; the banner's button, or take it back). Computer rivals: an ally goes for its fallen
ally's base first (Horde: holds the ruin); a computer captor keeps 4 warbots in a captured base. Nukes and surrenders
are still out for good.

**Open:** should the retaken Teams colony get back the robots it had (they die with the base now, hence the crew)?
Should a fallen player be able to ping and chat freely (they can, through the usual team ping/chat)? Should a long-down
colony's buildings in Horde decay or be the waves' first target? Is 35 s with no Murmur too hard to manage in a late
wave (the clock holds, it doesn't reset, while Murmur are there)? Three- and four-colony teams (more than one down).

## Built: Horde mode (owner, Nov 25; built Nov 25 2026)

**Built** (Custom Game, Mode: Horde; README's Horde entry has the code map). The owner's answers: (1) both, as a setting
(Goal: **Fixed**, survive 20 waves, or **Endless**, best wave kept per level on the device); (2) **Long Haul only** for
now; (3) **pure survival**, no rival colony; and **big waves** (20+ by mid-game, 100+ later on Colonist; Warlord is
relentless, always Endless, near unsurvivable). Waves are **cumulative** (each keeps every earlier kind, growing, and adds
the new ones; a boss wave is the biggest mix, led by a Harrow). As built: a countdown on the top bar and the Goal card,
the Maw (armor 600, four huge mouths) at the far end, three lanes down the map, side tunnels from wave 8, salvage crates
per wave cleared, at most 110 up at once (the rest staggered out of the Maw), the Command Base dug in (a fifth of the
Murmur's blows). `tools/horde-test.js` plays it headless.

**Left / open:**
- Balance from real play: the gaps, the growth, the Harrow's health in the early boss waves, the salvage, the Command
  Base's toughness, the Maw's 600 armor. The computer colony (autoplay) only half defends (guns and an army at home), so
  the headless numbers say little about a human's game.
- Horde on other maps (the Maw opposite you).
- ~~How big can waves get?~~ **Decided Nov 26 2026** (the owner: the hardest level endless and almost unsurvivable):
  Settler to Commander keep the per-kind caps (a wave tops out at about 250); **Warlord** has none (`uncapped`), so its
  waves keep growing (about 330 by wave 20, 650 by 30, 1,100 by 40, 1,600 by 50). At most 110 are up at once as
  before; the Maw holds 1,500 waiting on Warlord (400 on the others), and any more are held over to join the next wave
  (never dropped). Headless, a test fort on Warlord (`horde-test.js warlord 45 4242 endless --fort`) falls at wave 31
  (32 min) with thousands waiting. Open: whether a held-over backlog should show on the top bar.
- ~~Co-op Horde~~ **built Nov 25 2026** (the owner's pick: **side by side on Long Haul 2v2**): in multiplayer the host and
  the first partner each run a colony, allies at the south end, the Maw midway across the north end; waves **×1.8**
  (split over both colonies' lanes, so each meets ~0.9 of a lone colony's wave), a Harrow at each colony in a boss wave,
  160 up at once, the Maw's guards doubled; ~~either Command Base falling loses the game for both~~ (see Fallen allies
  below: one down, the other fights on and can retake the ruin; both down loses). The host can tap
  the partner across to share one colony instead (shared colony co-op on Long haul, waves ×1.3 for two, +0.3 per extra
  person); more people share the host's colony. `tools/horde-lockstep-test.js` checks two devices stay in step, with a
  mid-wave reload. Open: is ×1.8 right from real play (the headless computer colonies lasted about as long side by side
  as alone, to wave 5 on Colonist); ~~should a fallen colony be overrun but not lost~~ (built: Fallen allies); side by side for three or four (Long Haul 2v2 has four places: two colonies at
  each end against a Maw in the middle?); a "Rematch" for co-op Horde from the end screen.
- ~~Its own Records and achievements~~ **built Nov 25 2026**: nine Horde achievements (32 in all) and a Horde table on the
  Records screen (Endless best and fastest Fixed win per level, co-op apart).
- Art: the Maw is drawn from the nest art (bigger, ringed with spires); its own mound and mouths would look better.
- A mission that teaches it? It's a mode rather than a mechanic of the main game, so no mission goal was added.

### The draft (for reference)


Survive ever bigger Murmur waves sent down a long map at you (it pairs with the "endless late-game horde" idea in the
Murmur AI rework).

- **Setup:** Long Haul. You land at one end; at the far end, **the Maw**: a ring of 3 to 4 huge Murmur tunnel mouths round
  a mound (like the Deep in the Hollow). No rival colony: you, the planet and the Murmur. Rich fields and chokepoints in
  the middle: hold a short line close to home, or push out for the riches.
- **Waves:** a countdown between them (about 3 minutes, slowly shrinking) on the top bar: "Wave 7 in 1:40", with what's
  coming ("Spitters, Sappers"). Each wave bigger and with new kinds: 1 to 3 small Murmur, 4 to 6 Brutes, 7 to 9 Leeches
  and Spitters, 10+ Sappers tunnelling under Walls, every 5th a boss wave led by a Harrow. They march down the map along a
  few lanes; later, side tunnels open partway down so one wall won't hold forever. Between waves the tunnels go quiet:
  rebuild and expand.
- **Win:** survive N waves (say 20), or destroy the Maw (hard: late, with an army or a megastructure). Optional
  **Endless** (best wave kept as a high score). **Lose:** your Command Base falls.
- **Play:** each wave cleared drops salvage crates near your lines; every defence counts (Mortar Pits, Minigun Nests,
  Walls, Keeps, Bulwarks, Torches; the Sundering Ray as a wave-clearer). Settler to Warlord sets how fast the waves grow.
  Later a great 2-player co-op: two colonies side by side at one end (the Long Haul 2v2 layout).
- **Open questions for the owner:** (1) a fixed number of waves, Endless, or both as a setting? (2) Long Haul only, or a
  Horde option on any map with the Maw opposite you? (3) pure survival, or sometimes a rival colony defending too?

## Idea: Terraforming expansion (owner, Nov 26; brainstorm, to plan later)

Shaping the world for economic and other benefits. Builds on what's there: the Atmosphere Engine's greening, the
Torch's scorched earth, Ramps, Quarries cutting rock faces, fertile soil, the Deep Core. A **Terraforming tab** in
Build, a few new robots (a **Grader**, a **Planter**, a **Drill rig**); every change takes time and goods and is
permanent on the map (and could show on the Contingency globe). Suggested stages: 1 land height and water, 2 soil /
plants / irrigation, 3 resources from the ground, 4 military earthworks, 5 big projects.

1. **Land and height** (stage 1 BUILT Nov 26 2026 without the blasting: Build → Terraform, the Grader, README "Terraforming, stage 1"; `tools/terraform-test.js`): raise or lower a tile a level (Grader / Earthworks), cost by earth moved, dug earth comes out as
   Stone (quarry a mountain down); flatten a plateau for a big base, cut a pass, raise a defensive bank. Fill shallows
   into land (land bridges to islands, more ground on water maps) or drain marsh. Moats (flood a trench before your
   walls) and canals (join lakes so ships sail inland). Blast cliffs into slopes with charges (new attack routes; a
   landslide onto an enemy road below).
2. **Soil, plants and climate** (stage 2 BUILT Nov 27 2026: soil, groves, irrigation and the biome shift; see below): compost / fertiliser plants turn barren ground fertile over time (bigger farms, new
   crops on rich soil). Tree nurseries spread groves (slow Fiber/wood; cover that slows enemy robots). Irrigation:
   pump water by pipe or canal to dry land so farms grow there (big lever on desert biomes). Local climate (the
   Atmosphere Engine taken further): weather stations calming sandstorms or bringing rain; cooling lava ground into rich
   volcanic soil; greening pushing back the Murmur's blight. Biome shift: enough terraforming turns a region desert →
   savanna → forest, with its look, animals and resource bonuses.
3. **Resources from the ground** (stage 3 BUILT Nov 27 2026: the Seam Drill, Seed Mast and Thermal Plant; see below; reclaiming was built with stage 2):
   deep drilling for Ore/Crystal veins below the surface (beyond the Deep Core); crystal
   "seed" fields that slowly grow new Crystal on prepared ground (renewable, with upkeep); geothermal power from lava or
   hot springs (a Fuel-free Generator on volcanic maps); reclaiming wasteland (craters, scorched ground, fallen Lift
   cable) back into usable land (pairs with "total war scars the land").
4. **Military uses** (stage 4 BUILT Nov 27 2026: the Earth Bank, Fire Trench, Dragon's Teeth, Cave in, the Sluice and the Sap Head; see below): earthworks (berms, trenches, tank traps) that block or slow warbots, cheaper than Walls; flooding
   enemy lowland by releasing dammed water anywhere (like the Dam map, buildable); collapsing Murmur tunnels, or digging
   your own under a wall for a surprise attack (mirrors the Sapper); rival terraformers whose equipment you can raid.
5. **Big projects (megastructure-sized) — the owner's favourite** (stage 5 BUILT Nov 27 2026: the Reservoir, the Leveller, the greening meter and Colony's Made ready goal; see "Terraforming stage 5" above): a Lake Maker (turn a basin into a lake: ports,
   fishing, fertile shores), a Mountain Mover (level a whole hill over minutes), and **planetary greening** — green a
   share of the planet as a goal (preparing Ithaca for Arrival, in LORE's terms).
   **Owner's direction:** use this to expand **Colony mode** with greening / terraforming goals, and as part of the
   **main campaign** and other campaigns (e.g. Contingency territories greened, campaign chapters with terraforming
   objectives). Check LORE.md before writing the setting's side of it (never state Earth's fate).

**Stage 1, the owner's decisions (Nov 26 2026; done):**
- **Stone supply: keep the split.** Raising's Stone comes by Hauler where a road reaches the work, otherwise from
  storage as it comes in (a Wall's way); filling's always comes from storage (no Hauler drives onto water).
- **Fill shallows reaches 6 tiles from the original shore** (`TERRA.reach`): a water tile can be filled only if an
  originally dry tile (land as the map was made) lies within 6 tiles (8-way steps; `tfInReach`). `S.tfTiles` records
  what each changed tile was before the Graders first changed it (1 dry, 2 water), so new land never moves the shore and
  a save keeps it; nothing new is hashed. Land bridges to near islands still work; the preview crosses out tiles beyond
  ("Too far out to sea"). (The Dam's drained lake bed counts as shore once drained: the one place the coast moves
  without a Grader.)
- **Graders run on batteries like Workers.** Kept; How to play tells players to build a Fuel Station near a long job.
- **Lowering yields less than raising costs**, so terraforming is no better a Quarry: Lower yields 2 Stone a level
  (`TERRA.dug`; raising still costs 4), Dig channel 3 (was 6); the times stay, about 5 Stone a minute a Grader.

**Stage 1, still open:**
- Rivals don't terraform yet (the owner's call). They cope with what a player does (their routes, sites and Ports follow
  the new ground), but they don't answer a moat or a land bridge on purpose. Teaching them is the next step once the
  numbers settle.
  **The rule for when they do (the owner, Nov 26 2026; not built yet):** a rival terraforms only a little, and only
  where stage 1 clearly pays in a long game, never as a habit or for show. The cases: *flattening* a little ground for
  room when its land has no spot left for a building it wants (a Mine or Smelter on a field ringed by rises, a
  megastructure's footprint); a *land bridge* of filled shallows to a near island it means to hold, when the fill is
  cheaper than a Port and Ferry or a Viaduct; *filling a channel* that blocks its expansion toward Ore or Crystal it is
  short of (P.short). Each is a one-off job with a clear payback, a Grader or two at most, from the middle game (not in
  the opening, when Stone builds its colony), and never moats, raised banks or anything aimed at a rival's ground. The
  economy audit of Nov 26 2026 found nothing that needed it yet: rivals ran short for want of Mines kept at work on the
  Ore they already held, not for want of room.
- Dug ground is plain water (robots can't wade it), so a moat stops walkers; a ford-like "wadeable" dig could be a
  later option.
- Later stages stay as listed: blasting cliffs, landslides, flooding; then soil, resources, earthworks, big projects.
- DONE (Nov 26 2026): the Grader's look and its animations, and the earthworks' ground art, went through Claude
  Design; the owner picked concept A, "Dozer", now rendered and installed with the ground effects and the plans'
  overlays (ART_GUIDE Batch 35). Open: should a raised tile show its new cliff face while it is being raised (the
  bake only repaints it when the job is done)?

**Stage 2, soil, plants and water: BUILT (Nov 27 2026; README "Terraforming, stage 2", ART_GUIDE Batch 36,
`tools/terraform2-test.js`, the mission Topsoil).** The Composter (Fiber + Stone into soil in a ring: barren, improving,
rich; rich soil is farmland, richer soil faster crops and more Fuel), the Tree Nursery (groves with lanes, saplings to
young to mature, a slow Fiber trickle its Agribot gathers, foes slowed in them; they burn and can be cleared), the Water
Pump (water along pipes and dug canals, wet ground green and farmable even in desert, sprinklers at pipe ends), the
biome shift (soil, water and grove cover over time: the Rust to the Long Grass to Greenreach, drawn with the two-biome
blend), and the Grader's Spread soil and Reclaim (craters, scorch, groves) on the Terraform tab. Calls made, for the
owner:
- **The fiber trickle goes to the Nursery's own Agribot**, not a Harvester: the Agribot already plants for the
  Nursery, and a Harvester's job is stalk groves (a different plant, cut down for good).
- **Water uses the existing pipe**, not a water-pipe variant: a pump joined to an oil line irrigates along it too. A
  separate water pipe would be clearer if that confuses players.
- **Rich soil becomes farmland (S.fert)** rather than a separate "plantable" flag, so everything that already reads
  fertile soil (Bio Farm placement, napalm, a Torch's Scorch the earth) works on it; scorched ground needs Reclaim first.
- **Groves keep lanes** by leaving every third row and column from the Nursery unplanted, and never block building
  (placing over one clears it).
- **The biome shift moves tiles one at a time** (each by its own soil, water and grove cover), so a region shifts as its
  tiles do; a step takes 10 minutes with everything, 20 with two of the four. Long Grass ground counts as improving
  soil; Greenreach grows groves half as fast again. Forests, swamps and the Shoals don't shift.
- **Ditches are Dig channel**: a canal dug from the pump's water carries it. No separate ditch tool.
- **Stage 2 is banned on Argos, in the Hollow and under the caves' roof**, and the Water Pump in the Cinderlands (lava).

**Stage 2, the owner's decisions on the open questions (Nov 27 2026, "go with your recs for all"):**
- **Grove Fiber stays with the Nursery's own Agribot** (no Harvester).
- **Water keeps the shared pipe** (the oil network); no separate water pipe.
- **Napalm and a Torch's Scorch the earth still ruin rich soil**, and **Reclaim brings it back**: the scorch cleared, the
  rich soil under it is farmland again (How to play says so plainly, under soil and under Fuel's farmland burning).
  Farmland that was never composted comes back as plain ground (a Composter or Spread soil makes it farmland again).
- **The Polar Caps thaw to the Long Grass first, then Greenreach** (`SHIFT.chain.polar`), not straight to Greenreach.
  Forests, swamps and the Shoals stay non-shifting. (With it, the groves' Greenreach speed-up now reads the tile's
  biome, `t2TileBiome`, rather than "the second step", so ground that was the Long Grass to start gets it too.)
- **Rivals route round a foe's groves, a light nudge**: a rival's robots (`P.ai`) pay `GROVE.path` [0, 1, 2] more a step
  into a foe's young or mature grove (`groveCost`, `opts.grove` from `routeOpts`), so they go round where the way round
  is short and through where there is none. The player's own robots and allies are unaffected. Nothing changes with no
  groves on the map (seeded AI-vs-AI games hash as before). Rivals still don't build stage 2.
- **The Atmosphere Engine's rain counts as wet ground**: from Rain, while it has power, its circle is wet for crops
  (`IRR.crop`) and the biome shift (`rainWetAt`, worked out from the Engines; nothing new stored or hashed). Not drawn
  as irrigated ground (the Engine's own greening shows there).
- **A Composter keeps Fiber + Stone**, no scrap.

**Stage 2, later:**
- **Wildlife on shifted land** (the shift bringing the new biome's animals; `wildlife.js` reads the map's biome, not
  the tile's): with the living-world rework.
- A Composter's inputs could be other wastes (Crude sludge, scrap) once the economy has them; the owner's call for now
  is Fiber + Stone only.
- Rain wetness is the whole circle day and night (the rain falls at night; the ground stays damp). Only if it reads
  oddly: wet only at night, or a drying lag.

**Stage 3, resources from the ground: BUILT (Nov 27 2026; README "Terraforming, stage 3", ART_GUIDE Batch 37,
`tools/terraform3-test.js`, the mission Deep Ground).** The owner said "your picks for all" on the canvas
(https://claude.ai/artifact/Hcjo7wWok4Xri35aFSt5kJ): the Seam Drill (concept A "Derrick"), the Seed Mast (concept B
"Charge Mast") growing a Crystal Seedbed, the Thermal Plant (concept A "Cooling Tower"). Reclaim was already built. Calls
made, for the owner:
- **Seams are made lazily from the map's seed** the first time any Seam Drill surveys (`t3SeamsMake`), so map
  generation, saves and hashes are untouched in every game without a drill (seeded AI-vs-AI games hash as before). They
  are drawn only for the colony that found them; a rival's drill finds its own.
- **A drill surveys when it is finished**, not when its site is placed (placing and cancelling would be a free survey).
  Its survey then grows a tile every 30 s it has power, 4 to 8 tiles: the "periodic" survey has something to find.
- **Power is the Generator's boost role**: a drill or Mast asks for power and a Generator in reach burns its Fuel for it
  as for a factory (1.5 Fuel a minute if it powers nothing else), or a Thermal Plant does it free. No separate fuel
  hopper on the drill. The Thermal Plant powers factories, drills and Masts, and (the owner's decision below) the Maglev
  and the Mass Driver, never the megastructures.
- **Rates, against the economy audit's measures** (an Ore Mine 3.7 Ore a minute, a Crystal Tap 2.2 Crystal): a drill 2
  Ore or 1 Crystal a minute, a seam 60 Ore or 30 Crystal; six beds net about 1.6 Crystal a minute after their seed
  Crystal. Neither beats a deposit, so the late Chip and Crystal balance stays the deposits'
  (IDEAS "Economy balance audit to-do" 6). Rivals never build them, so the audit's AI numbers are unchanged.
- **Grown Crystal is gathered by a Crystal Tap**, not Workers or a crew of the Mast's own: a ripe bed holds 3 Crystal as
  an ordinary Crystal cluster, so a Tap beside the Mast gathers it like any Crystal (and a rival's Tap could take it on
  no-one's land, as any deposit). The bed is drawn in place of the cluster's sprite. After a harvest the bed is seeded
  again with a new Crystal (the "small input" of upkeep); power is the upkeep whose lapse starves it.
- **Seed Masts keep 5 tiles apart**, so every bed has one Mast. None on Argos (the Seam Drill works there, Ore only).
- **The Murmur**: a growing field counts as a Refinery's charge in `murmurPower` and a power plant's in `chargeWorth`;
  the Thermal Plant as a Generator (and they can cut it, as a Generator).
- **Accents**: the canvas's indigo (Seed Mast) and sulfur (Thermal Plant) were too near the Refinery, the Generator and
  the Chip Fab; now rose `#f78fc0` and pale sulfur `#c9ef8f` (ART_GUIDE Batch 37 has the check).

**Stage 3, the owner's decisions (Nov 27 2026):**
- **Spent seams don't refill.** A worked-out seam is spent for good (as built); no ringfall refill.
- **The Thermal Plant powers the Maglev and the Mass Driver, not the megastructures.** A Maglev Terminal or a Mass
  Driver end within its reach (3) has power as with a Generator (`thermalNear` in `magPowered`), and a Driver's shot on
  it costs no Fuel (`mdShotPower` skips the half Fuel; the Thermal Plant comes first when a Generator is in reach too).
  The megastructures ignore it: they read only a Generator's Fuel (`megaGens`, `atmosGens`, `deepPower`), and
  `updateGenerator` leaves them out of a Thermal Plant's reach, since a Fuel-free Deep Core on volcanic maps would be too
  strong. Checked in `tools/terraform3-test.js`.
- **Rivals don't build Thermal Plants** (as built; nor Seam Drills or Seed Masts).
- **Anyone nearby can gather ripe grown Crystal**, like any other Crystal, a rival's Tap included: players must defend
  their seedbeds (as built; How to play says "defend your beds").
- **The Thermal Plant's reach (3) and cost** (6 Cement, 3 Alloy, 1 Chip) stay as they are until play-testing.

**Stage 3 and the economy audit (Nov 27 2026).** The audit's Long haul and Long Haul 2v2 fields hold half as much again
(`haulRich`) and rivals keep their extraction chain going (`AI_THIN`); neither touches stage 3, which rivals never build,
and a Seam Drill (2 Ore or 1 Crystal a minute) and six Seed Mast beds (about 1.6 Crystal a minute) still sit below a
Mine or a Tap on a deposit, so the audit's Chip and Crystal conclusions hold (docs/economy-audit-nov26.md).

**Stage 4, military earthworks: BUILT (Nov 27 2026; README "Terraforming, stage 4", ART_GUIDE Batch 38,
`tools/terraform4-test.js`, the mission Ground War).** The owner's picks from the stage 4 canvas ("your picks for all"):
the Grader's **Earth Bank**, **Fire Trench** and **Dragon's Teeth** (dragged like Walls, rendered as per-tile pieces
that join), its **Cave in** of Murmur tunnels, the **Sluice** (Radial Gates) and the **Sap Head** (Tunnel Bore A).
Calls made, for the owner to confirm or change:
- **Earthworks are terrain, for everyone.** DECIDED by the owner (Nov 27 2026): blocking stays as it is. Your own
  trucks and Bulwarks can't cross your bank or teeth either (a Gate-like "your side passes" would make a bank a free
  Wall): leave a gap, or build that stretch as a Wall and Gate. How to play says so. The heavy set (`EW.heavy`): trucks, Tankers, Road Trains,
  Crawlers, the Howitzer, Bulwarks, Graders and Brutes. Trucks and Tankers rarely meet one (earthworks never go on
  roads). The Murmur climb over everything but are slowed; their Brutes are heavy for routes the colony plans, not for
  the Murmur's own night routes (unchanged).
- **Cover:** a bank covers your robots within 1.6 tiles behind it (60% of the damage) from fire from beyond a tile and
  a half; a trench halves any fire on your robots in it, shells and bombs too. A foe's earthworks give you nothing.
- **Damage:** blasts (anything that leaves a crater: shells, bombs, missiles) and a foe's heavy army robots in the way
  (2 a shot). **Attack order on an earthwork: BUILT (owner's decision, Nov 27 2026).** With warbots selected, a
  right-click or tap on a foe's Earth Bank, Fire Trench or Dragon's Teeth (Ctrl, Alt or Cmd + right-click for your own
  or an ally's) sends them to shoot that tile till it breaches (`orderEwShoot`, task `ewshoot`): a heavy robot at the
  full 2 a shot, a light warbot at `EW.light` (25%) of it, so heavy robots and blasts stay the real way to breach. A
  coral reticle marks the tile; breached, the order ends and a group's units go back to their flag. Rivals don't use it.
  **Touch: DONE (Nov 27 2026)**: under a finger the selection bar has **Breach** while you or an ally have an earthwork
  standing; it arms the next tap as the order on an earthwork, your own or an ally's too (your and your allies' in view
  outlined in coral), then it's off. `tools/breach-touch-test.js`. `EW.light` to tune in play-testing.
- **The Sluice floods by its own rules, not the Dam map's:** the Dam turns the flood plain into fords and back
  (`terrainChanged` each time, about 15 ms a tile batch), which costs too much for a building a player can open again
  and again. The Sluice's flood is a layer (`S.fld`) drawn over the ground, closing routes while under water and
  slowing in mud; the ground underneath never changes, so nothing is re-baked or re-zoned. The Dam's numbers were the
  model (its 35% of armour for buildings off the river's path, robots knocked about), but nothing is shared in code.
- **Breach Bank** (the canvas's concept C: blow your own Earth Bank across a stream to let the water out) is **not
  built**: a Bank across water isn't possible (earthworks go on open ground), so it needs a "bank across a stream" job
  first. Follow-up: a Grader job that dams a stream tile with earth, and a one-shot Breach order (Ammo charges, a Worker)
  that releases it as a Sluice does once.
- **The Sap Head digs on its own** (no Worker, no goods a tile): 8 s a tile, 30 tiles at most. The tremor tells a rival
  roughly where (2 tiles off), every 20 s a rival at most, when the head passes under or beside one of its buildings or
  Walls; a computer rival's forts answer it as a raid (`P.raided`). The exit has 20 strength. Robots go through as if
  the sap were a road 0.6 times its length, out of reach meanwhile.
- **Rivals don't build any of it** (stage 4 is the player's, like 2 and 3). DECIDED by the owner (Nov 27 2026): no
  change for now; revisit after play-testing. They route round earthworks and floods, their heavy army robots shoot
  through, their forts answer a tremor. Teaching a Warden to bank its front is the next step if play shows they need it.
- **Not built (follow-ups):** the canvas's runner-ups as upgrade tiers (Gabion Berm, Slit Trench), the caved-in exit's
  rendered look (`tunnel.js c=collapsed`: today the exit just goes, its groove drawn in code), the Mole (a robot bore),
  the Sluice's opening as an 8-frame loop (it switches between shut and open, the spill animated in code), and the flood
  on the Contingency globe.
- **Numbers** (all in `EW`, `SLUICE`, `CAVE`, `SAP`): to tune in play-testing.

## Done: Argos on the main menu (owner, Nov 26)

The moon Argos in the main menu's background (js/menuplanet.js) reads as an out-of-focus orb. Render it crisply at menu
scale: a real surface (craters and maria, the grey lunar look of its biome), a sharp terminator and rim light matching
the planet's sun, and it shouldn't be blurred by the depth-of-field/glow pass meant for the planet.

Done (Nov 26 2026): Argos now has a face of its own, made once (`mplMoonMap`, a few rows a frame, then it fades in):
grey regolith, darker maria mostly on the side toward Ithaca I, a few hundred craters with bowls and rims, a few young
ones with rays. It is shaded per pixel at the size it shows, at the canvas's own resolution (`mplMoonShade`: a hard
terminator, crater walls catching the light, a thin rim on the limb toward Corvane, faint planetshine on the night side),
cached and shaded again only when it has turned a step (tidally locked, it turns once an orbit). Same place and size.

## Map audit follow-ups (Nov 27 2026)

Left open: the starter Crystal under the Dam's ramp feet on Small (a layout choice; not changed). Everything else below is done.

From `docs/map-audit-nov27.md` (owner's call on each): a Fuel source in walking reach on Small maps (most map types have
no oil seep either colony can walk to on Small); a floor on the starter Ore and Crystal fields (a seed can leave one
tile of each, or none); Trade Posts and Uplinks on walkable ground on maps meant to be walked; the Small-map Trade Post
gap; the starter Crystal under the Dam's ramp feet on Small; a start tip for Standard and Long haul.

Partly done (Nov 27 2026): the floor on the starter fields is in for **Orbital platforms** (the owner found no Ore at
the start: its home deck is short and the bridge heads, rim and crags wiped the stamps, down to one Ore tile or none on
Small; now each home Ore and Crystal field holds at least 5 tiles, the soil 8, and every other deck has an Ore and a
Crystal field of 4) and **The Ring** (the asteroid's edge could leave one Crystal tile; now 4 a field). `tools/map-audit.js`
now fails a home with fewer than 3 Ore or 2 Crystal tiles within 16 tiles (more on those two maps).

Done (Nov 27 2026, the owner: "yeah do that new check for other maps"): **Starter fields: give the starter Ore and
Crystal fields a minimum size.** On every map each colony's starter Ore field and starter Crystal field hold at least
`HOME_FIELD` (4) tiles (`floorField` in `generateMap`, where the starter fields are stamped, before the map is mirrored or
turned; `homeFieldFloor` in `newGame` again for what a later layer cut: Canyon maze's walls, the Walking Factory's yard,
Passenger Town's streets).
Fields that already hold 4 are left as they are, and the fields beyond are untouched. The THIN list (Ring valley, Oases,
Crossroads, Lakes, Four Isles, Long Haul 2v2, Passenger Town, Fault line, Canyon maze, River delta, The Dam and The
Walking Factory: 71 thin homes over seeds 1 to 8, 11, 21, 37, 99, 123 on Small to Immense) is empty, and
`tools/map-audit.js` now fails any home with fewer than 4 Ore or 4 Crystal tiles in walking reach (what `--strict` did; the
flag is accepted and changes nothing). Passenger Town's town did cut a colony's second fields (the Ore and Crystal beyond
the border lie out in front of the base, under the streets: on Small for two, seed 7, the Ore within 16 tiles went from 10 to 2);
what the town or the Walking Factory's yard cuts within 16 tiles of a base is now laid again just outside it, as many tiles
and as rich (`homeFieldFloor`). **Decided (the owner, Nov 27 2026): `HOME_FIELD` stays at 4** (the question was 4 or
Standard's full stamp, 5). The Hollow keeps its own 3 a field. Also seen: on Orbital
platforms a Trade Post off a deck's middle moves the fields on its ground (`clearCalmGround`) into a straight line of
tiles, out to the deck's rim (done, below).

Done (Nov 27 2026), the rest of the list. Measured with `tools/map-audit.js` on every map type, player count and size
(Small to Planetary), seeds 1 to 8, 11, 21, 37, 99, 123 (4,095 maps), before and after:
- **Fuel at home** (`HOME_OIL`, `homeFieldFloor`): every colony has an oil seep it walks to within 14 tiles of its Command
  Base; short of one, a 3-tile seep is laid 6 to 11.5 tiles out on ground it walks to, with the map's symmetry. Small
  colonies with one: 1,292 of the 1,924 on map types that lay their home from the generic fields → all 1,924; maps with a
  colony short, all sizes: 829 → 0 (Crossroads 158, Dam 108, Passenger Town 106, Long Haul 2v2 86, the Walking Factory 71,
  Canyon maze 68, Ring valley 56...). Not on the Hollow, Hollowgate, The Ring and Orbital platforms (their own) nor
  Sky islands (it always had one). A Trade Post's ground keeps off each colony's nearest seep. In 15-minute computer games on
  Small (seed 21) the rivals pumped it from minute 3 to 7 on Ring valley, Canyon maze and Passenger Town (none before).
- **Sites on walked ground** (`placePosts`, `placeUplinks`, `walkFrom`): where every colony walks to every other (fords and
  low tide count), Trade Posts and Uplinks stand on that ground; anywhere only if it has no room. Maps with a site only a
  bridge or tunnel reaches: 86 → 0 (River delta 32, Oases 23, Three Mesas 19, Passenger Town Small four-colony corners...).
- **The Small-map Trade Post gap**: `TRADE_POST.relax` (two nearer passes), then a set with the map's symmetry, one a colony
  (`TRADE_POST.near` on small home islands: Four Isles on Small gets one on each island's far shore). Maps with no post:
  323 → 0 (Small: 296 → 0); fewer than one a colony (two in Teams): 505 → 0; short of the full count (one more than
  colonies): 1,229 → 278 (Ring valley, Passenger Town, the Walking Factory, Islands mostly: no room for the last one).
  Trade Posts on the Small maps, all told: 1,100 → 2,523. Uplinks: a second try nearer home (`UPLINK_CLOSE`, 7) when the
  orbits don't fit; maps short of 3 (of as many as colonies): 29 → 0 (Four Isles for three: 1 → 4 or 5).
- **Orbital platforms' moved fields** (`clearCalmGround`, `calmSpill`): the rest of a field moved off a post's ground
  gathers round where its first deposit went, so it lies as a field beside the ground, not a line out to the rim.
- **Start tips for Standard and Long haul** (`tip` in `SHAPE_PRESETS`).
- `tools/map-audit.js` fails each of these now (oil within 14, sites in pockets, too few posts or Uplinks; `--skip` leaves
  them out) and counts the maps short of the full post count.

## Idea: The Arrival (owner, Nov 29 2026; far future, after the main campaign; not canon yet)

The owner's thought: after the main campaign, the player's vanguard has won Ithaca I. Then a stray passenger ship
finally arrives, and Colony mode grows into a city builder as well: colonists' needs met, homes and services built,
and big transport and production networks run to keep cities happy. The aim is to make Terrafall more of a planning,
infrastructure and city-building game alongside the war.

- **Fits the canon's open door.** LORE.md, "The question of Earth": "Not every ark is accounted for. Human survivors
  stay possible for later expansions." One late ark, off course and decades overdue, is that door. It must still never
  say what happened to Earth: the passengers left before the end, or don't know, or won't say. Changing the canon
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

## Rail gun train (later)

- **Rail gun train** (later, the owner's idea, Dec 7 2026): a train-mounted heavy gun, like a howitzer on rails. For later: nothing is designed yet.

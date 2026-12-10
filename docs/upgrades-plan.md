# Terrafall upgrades: review and proposal

Read-only review of the code as of Dec 10. Sections 1–2 are facts from the code; sections 3–4 are **proposals** for you to decide on.

## Status (Dec 10 2026: all five phases built)

Sections 1–4 below are the review and plan as approved, kept as written. What shipped (details in README, Research and
the Refit Works; calls made in IDEAS.md, the Upgrades entries):
- **Phase 1:** the Cargo Racks and Turbo Motors texts fixed; research under way in the sync check; the Upgrades setting
  (Off / Lab only) in Custom Game, Observer and the lobby; the rival researches by doctrine (`AI_LAB`).
- **Phase 2:** the Refit Works (Defend tab, `E`), Mk II/III for the six army kinds (Warbot Mk IV), **Full** on the
  setting, the Upgrades panel on **Shift+I** (U was taken). Refits are orders and are hashed and save-checked; `TECHS`
  and `REFITS` are in `gameVersion`, so builds whose tables differ show as a different version and the lobby won't start.
- **Phase 3:** Workers, Haulers, trucks (Road Trains too), Freight Trains, aircraft, ships and defences; Sentry Optics
  is Defences Mk II on Full; gold chevron marks; the Works hides refits a map can't use.
- **Phase 4:** the rival builds a Works on Full and refits by doctrine and counters (`AI_REFIT`), and takes container
  yards and Long Trains (`AI_LOGI`); its research saving fixed. Benched at Warlord, Off against Full.
- **Phase 5:** **Versus stays on Off by default** (the owner's call: the bench was even, with more draws and longer games
  on Full); Full is a pick in Custom Game, Observer and the lobby. A mission goal: War's *Standing Orders* has the Works
  (its own `refit` flag) and ends with "Build a Refit Works" and "Refit your Warbots to Mk II". How to play, the guide
  and README rewritten for it.

**Resolved (Dec 10 2026, balance pass): section 2's two outliers.**
- **Power Tools** 15% → **10%**, and no longer speeds research or refits (`labPace`); cost and time unchanged (6 Chips,
  10 Crystal, 6 Alloy, 120 s), still the broadest and dearest tech. A save from before has its 1.15 turned into 1.1.
- **Long-life Cells** (cost unchanged): batteries drain 30% slower now **running a building too** (they didn't), and Fuel
  Stations get **50% more charge from each Fuel** on top of charging 50% faster (`CELLS`). Measured in 40-minute Colony
  games (3 seeds, Lab off, the tech given): robots' time on charging trips 3.4% with no Cells, 1.9% with the old Cells,
  1.6% now; Fuel burnt at Fuel Stations 165 / 107 / 75 (the old Cells saved about a third, now over half). Charging is
  only a few percent of robots' time at most, so Cells is now mainly a Fuel tech: about half the Fuel your robots burn
  charging, 30% of every vehicle's, and warbots longer on an attack.
- The rival (Warlord bench, Upgrades Lab only, the Steward, seeds 3, 7 and 11 on Standard and Long haul, the turtler on
  2 sites as it was then): main 4 wins and 2 draws at the 75-minute cap, the change 6 wins and no draws (games 8 minutes shorter on average). Too few games to
  call it better; it is not worse.

Covered as the plan asked: allies don't share upgrades (each colony's own; a shared-colony co-op is one colony); old
saves load with no refits and their old setting (Colony on, Versus off).

**Left open:**
- Versus on Full by default: wants more bench games, and a look at the draws Full adds.
- Balance: the tiers' numbers are as planned, untested for balance (too few refits a game to tell); no economy and
  logistics measurement with the colony's tiers on and off (phase 3's test) beyond the win-rate bench.
- The rival: the Steward lost every doctrine game at Warlord; the Architect seldom researches in a fight.
- Refits taken "the next time units dock" (section 3, optional): not built; a refit holds for every unit at once.
- The Works' art is the Repair Station's bay with a gantry drawn over it; a real render would read better.

## 1. What exists today

### Research Lab (Colony mode only)
The Lab (Make tab: 6 Cement, 4 Alloy, 2 Chips) needs a Worker inside. It researches one tech at a time for the whole colony; the cost is paid at the start and refunded on Cancel. A second Lab doubles the speed. It only exists in **Colony mode** (and missions that turn it on), so it never appears in Versus or Custom Versus.

| Tech | Cost | Time | What it does |
|---|---|---|---|
| Cargo Racks | 4 Chips, 6 Crystal, 6 Alloy | 90 s | Haulers +1, trucks +2, Road Trains +6, Freight Trains +8 goods |
| Long-life Cells | 4 Chips, 8 Crystal | 90 s | batteries drain 30% slower; Fuel Stations charge 1.5× faster |
| Rapid Paving | 3 Chips, 4 Crystal, 4 Alloy | 60 s | roads, bridges and tunnels laid faster (÷0.6) |
| Sentry Optics | 4 Chips, 10 Crystal | 75 s | Pulse Turret only: +1.5 range, 6 shots per Crystal (was 4) |
| Turbo Motors | 6 Chips, 8 Crystal, 8 Alloy | 120 s | robots 15% faster |
| Power Tools | 6 Chips, 10 Crystal, 6 Alloy | 120 s | everything 15% faster: building, gathering, factories, paving, research |
| Nanite Repair | 4 Chips, 8 Crystal, 4 Alloy | 100 s | robots and buildings slowly mend themselves when not under fire |

All seven together: 31 Chips, 54 Crystal, 28 Alloy, about 11 minutes with one Lab.

### Building upgrades (each on its own panel)
- **Wall → Gate:** pays the difference (1 Cement, 2 Alloy) at once.
- **Container yard:** on a Depot, Rail Station or Command Base: 4 Cement, 3 Alloy, a crane that loads boxes of 8 much faster.
- **Roads:** a Roadworks paves Road to Asphalt (37% faster); Express lanes for trucks and Road Trains.
- **Keep:** a separate building that boosts the defences and walls round it (+1 tile range, fire a fifth faster, walls take ⅓ less damage).
- **Seized megastructures:** brought back online by paying a quarter of their cost.
- A Fuel Tank on a pipeline doubles its flow.

### Train upgrades (Freight Trains only; train panel or Trains panel)
| Upgrade | Cost | Effect |
|---|---|---|
| Armor | 6 Alloy, 3 Chips, 3 Crystal | +40 health, takes 60% damage, pulse cannon and flak gun |
| Streamliner | 6 Alloy, 6 Chips | about 2× speed, half the goods, no armor, one car at most |
| Long Train | 12 Alloy, 6 Chips, 6 Crystal, 10 Cement | doubles everything carried; a little slower to start and stop |
| Troop Car | 6 Alloy, 4 Chips | 24 seats; enables assault runs |
| Tank Car | 5 Alloy, 4 Cement | 24 Crude or Fuel |
| Track Layer | 6 Alloy, 6 Cement | lays planned track, Ramps and stations on its own |

Each can be ordered short of goods and removed for half back.

### Robots
**No robot upgrades at all.** (The Armory building is actually the Ammo Plant.) Warbots, Bulwarks, Torches, Skirmishers, Arc Casters, Railgunners, aircraft and ships all have fixed stats. Their only boosts are the Lab's colony-wide techs, which only exist in Colony mode.

### Does the rival use them?
| Upgrade | Rival uses it? |
|---|---|
| Research Lab | No (no Lab in Versus) |
| Train armor, Streamliner, Troop Car, Tank Car | Yes |
| Long Train, Track Layer | No |
| Container yards | No |
| Roadworks, asphalt, Express lanes | No |
| Keep, seizing megastructures | Yes |

## 2. Gaps and problems
1. **Most units can't be upgraded.** Freight Trains are the only unit with a real upgrade tree.
2. **The Lab is Colony-only,** where there's no rival, so its upgrades never decide a fight.
3. **Two descriptions don't match the code:**
   - Cargo Racks also gives Tankers +2 and ships, Maglev Pods and Airships +1.
   - Turbo Motors says "every robot", but ships and aircraft don't get it.
4. **Balance outliers:**
   - **Power Tools** is by far the strongest: it speeds up everything, including research itself.
   - **Long-life Cells** is weak: robots spend under 1% of their time charging.
   - **Sentry Optics** is narrow but very strong for its one gun.
5. **Upgrades are scattered:** the Lab panel, train panels, store panels, the Wall panel, Paths. There's no single "what have I upgraded" view.
6. **A multiplayer gap:** research in progress isn't part of the game's sync check, so a mismatch only shows up when the research finishes.
7. **The rival skips half the logistics upgrades,** so an upgrade system would widen the gap between you and it unless it learns them too.
8. **Upgrades don't show on units** (except train armor), so an upgraded army looks the same as a stock one.

## 3. Proposal: the Refit Works and unit upgrades

### The building
- **Name: Refit Works.** In the setting's terms, Accord settler-pattern machines given contingency patterns. Panel line: *"Contingency patterns on file. Refit authorized under Accord field rules."*
- **Cost and placement:** 8 Cement, 6 Alloy, 3 Chips; one Worker inside; Defend tab, after the Repair Station.
- **How it runs:** one refit at a time per colony, with its own queue separate from the Lab's, so economy and army upgrades don't compete. Paid at the start, refunded on Cancel. A second Works speeds it up.
- **When it applies:** to all your units at once when it finishes, like the Lab today. Later, optionally, units could take it the next time they dock.
- **Keep both buildings, split their jobs:**
  - The **Research Lab** keeps the economy techs and becomes available outside Colony when the setting is on.
  - The **Refit Works** holds all unit and defence tiers. Sentry Optics moves here as "Pulse Turret Mk II".
  - Train upgrades stay on the train panel.
  - One shared **Upgrades panel (U)** shows everything in one place.

### Tiers (starting numbers, to be tested)
**Mk II** costs about 4 Chips, 6 Alloy and 4 Crystal (75 s). **Mk III** costs about 8 Chips, 10 Alloy and 8 Crystal (120 s), after Mk II. Warbots also get a **Mk IV**.

| Unit | Mk II | Mk III |
|---|---|---|
| Warbot | health 12→15 | 15% faster fire, magazine 10→15 (Mk IV: hits buildings 25% harder) |
| Bulwark | shield 40→55, recharges faster | shield back sooner after it drops |
| Torch | 16 s of fire instead of 12 | wider flame, 20% more against forts, smaller blast when destroyed |
| Skirmisher | health 9→11 | dash every 4.5 s instead of 6 |
| Arc Caster | more charge, 7 bolts per Crystal instead of 5 | arcs jump to 4 targets instead of 3 |
| Railgunner | charges in 0.6 s instead of 0.8 | reloads in 4 s instead of 5, range 5.5 |
| Workers | health 5→8 | faster off road |
| Haulers | health 5→8 | 10% faster on roads |
| Trucks | wear roads less | armored cabs (+50% health), smaller Tanker blast |
| Trains | refits fitted twice as fast and 25% cheaper | start and stop 20% quicker |
| Aircraft | burn 20% less Fuel | +25% health; bombers hit buildings harder |
| Ships | burn 25% less Fuel | +30% health; Ferries seat 8 |
| Defences | Minigun, Mortar and Flak +0.5 range (Pulse Turret: today's Sentry Optics) | +25% armor for all defences; Walls 40→50, Gates 32→40 |

### The rival
- **Same rules as you:** same costs, times and one-at-a-time queue.
- **When:** only with goods to spare and an army in the field; never while it's losing ground.
- **What first, by doctrine:** the rusher upgrades Warbots, the raider Skirmishers, the turtle defences, the economic one the Lab techs; the balanced one alternates.
- **Counters:** against Bulwark clumps, Arc Casters and Railgunners; against aircraft, defences. It only upgrades units it actually fields.
- **Tested** so no doctrine becomes much stronger or weaker than the others.

### Multiplayer
- Every upgrade is a game order.
- What's researched and what's in progress both go into the sync check, fixing today's gap too.
- Builds with different upgrade tables refuse to pair.
- Allies don't share upgrades.

### Setting for Custom games
- **Upgrades: Off / Lab only / Full**, in Custom Game, Observer and the multiplayer lobby.
- **Colony** stays "Lab only", as today.
- **Versus** starts "Off" for the first release, then moves to "Full" once testing shows it's balanced.
- Old saves play as before.

## 4. Proposed build plan
1. **Fixes, and the Lab outside Colony (small).** Correct the two descriptions, fix the sync gap, add the setting (Off / Lab only), let the rival research by doctrine. Test saves, multiplayer sync, and rival balance.
2. **Refit Works and army tiers (medium).** The building, the Upgrades panel (U), the six army units' tiers. Test each stat change and multiplayer sync.
3. **Workers, Haulers, trucks, trains, aircraft, ships, defences (medium).** Plus visible markings on upgraded units. Test the economy and logistics with upgrades on and off.
4. **Rival upgrade choices and balance (medium).** The rival also picks up the logistics upgrades it skips today, like Long Trains and container yards. Test win rates and game lengths.
5. **Rollout (small).** Versus defaults to Full if testing is clean; a mission goal; How to play, guide and README.

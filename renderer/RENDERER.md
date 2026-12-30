# Terrafall renderer

This folder is the complete setup behind the Terrafall art. It covers every 3D sprite: buildings, the Command Base, defences, the Pulse Turret, walls and gates, streetlamps, robots and vehicles, bridges, track, the Ropeway and the Generator. It also has the Python that finishes the sprites, the 2D effect sheets, and the terrain renderer. Run it from this folder as it is.

**Checked:** I re-rendered a sample of 161 files from this folder, covering every scene, part, compose setting and finishing step. 159 came out pixel for pixel identical to the files I shipped. The other 2 differ only by the known random grime texture in two scenes. Details are in [What was checked](#what-was-checked) at the end.

## What's here

| Path | What it is |
|---|---|
| `run.js`, `index.html`, `chrome.js` | The runner. It serves this folder, opens `index.html?b=<scene>&…` in headless Chrome, and saves the passes. |
| `lib.js` | The shared scene kit: camera, sun, sky light, materials, modelling helpers, time of day, the glow pass and marks. |
| `b/*.js` | One scene per sprite (list below). `worklib.js`, `milkit.js`, `robkit.js`, `missile.js` and `nuke.js` are shared helpers the scenes import. |
| `compose.py`, `compose_any.py`, `compose2.py` | Add bloom from the glow pass and downsample 2×. |
| `walls/` | The wall and gate renderer: `run.js`, `index.html`, `wlib.js`, `b/wall.js`, `b/gate.js`, `compose_walls.py`, and `layout.py` (test layouts). |
| `post/` | Python that finishes renders: light overlays, the Pulse Cannon effects, working-loop embers, lamp heads, time-of-day extras, headlights, emitter points, and the Lore guide's pictures (`murmur_lore.py`). |
| `fx/` | The 2D effect library (`fxlib.py`) and the sheets made with it: explosion, fuel blast, smoke, steam, flare and exhaust. |
| `terrain/` | The pure-Python terrain renderer: ground, water, rock, cliffs, plants and canyon tiles. `tex.py` is also used by `fx/fxlib.py`. |
| `preview/` | The review videos and mock-ups. These don't ship. |
| `tools/` | `catalogue.py` writes `jobs.txt`; `rerender.py` rebuilds and checks files; `points.py` writes the point files; `check-webgl.js` reports your Chrome and WebGL. |
| `jobs.txt` | The exact job and finishing steps for every delivered file: 1,567 lines. |
| `example/smelter.png` | The shipped day Smelter. The walkthrough below renders it again. |

### Scenes in `b/`

| Group | Scenes |
|---|---|
| Production buildings | smelter, harvester, quarry, mine, tap, fab, foundry, depot, grower, site, charger, biofarm, oilpump, refinery, cement, asphalt, roadworks, ramp, repairbay, works (the Refit Works, ART_GUIDE Batch 52), machshop (the Machine Shop, Batch 74), platemill (the Plate Mill, Batch 75), lab, generator |
| Military and nuclear | silo, missilefactory, ammoplant (the shared `missile.js`), nreactor, nsilo (the shared `nuke.js`), nukeblast |
| Command Base and outposts | hq (the Command Base, shipped as `lander@T`), outpost. `commandbase.js` is the older compound version, kept for reference and not shipped. |
| Defences | pulseturret (base, heads, charge mask), bunker, disruptor, mortar (`milkit.js` holds sandbags and frames) |
| The Barracks (installed) | barracks: `v=a` Prefab Hall, `v=b` Hangar, `v=c` Rack Yard (the game's), `hero=1` a 3/4 view at 1600 px (compose with `compose_any.py`). `tools/render_barracks.sh`, then `tools/install_barracks.py` (ART_GUIDE Batch 47). |
| Rail and roads | station, rail (track tiles), bridge (water, sky and rail bridges), streetlamp, pipe (pipeline tiles) |
| Ropeway | ropeway (the station), gondola |
| Vehicles | truck, tanker, roadtrain, freight (loco and wagons; `part=troop\|tank\|troop-lit` the Troop Car and Tank Car; `part=layer\|layer-rails\|layer-arm`, `fill=2\|1\|0` the Track Layer, with its parts from `layerkit.js`), crawler, trader |
| The Track Layer car (installed) | freight and streamliner `part=layer&fill=2\|1\|0` (the car, its sleepers full, half, gone), `part=layer-rails` (its rails alone), `part=layer-arm` (its slewing gantry alone, turned in the game about its turntable: x 2.62 freight, 2.45 streamliner); the sleepers, rails and gantry are `b/layerkit.js`. Composed as the other cars (compose_any.py `--b1 3.5 --b2 10 --glow 1.4`). `tools/render_layer.sh`, then `tools/install_layer.py` (ART_GUIDE Batch 51). |
| The Streamliner (installed) | streamliner: three directions (`v=a` Lancer Dart, `v=b` Phase 2 Express, `v=c` Needle, the owner's pick and the default), `part=loco\|wagon\|goods\|troop\|tank\|troop-lit\|brake\|layer\|layer-rails\|layer-arm`, `view=hero` (a 3/4 shot of a whole train, `consist=`). Top-down in the freight cars' frame (compose_any.py `--b1 3.5 --b2 10 --glow 1.4`). `tools/render_streamliner.sh` (with the freight Troop Car and Tank Car), then `tools/install_streamliner.py` (ART_GUIDE Batches 49 and 50). |
| Troop Carrier (installed) | carrier: the owner's pick B "Drover" (`load=0\|1` cover rolled up / shut, `f=0..3`, `part=brake`, `view=hero`; marks `lamp0`..`lamp7` for the rider lamps the game lights, `nose`, `tail`). Top-down like the robots (10 units across, 256 px; compose_any.py `--b1 3.5 --b2 10 --glow 1.4`). `tools/render_carrier.sh`, then `tools/install_carrier.py` (ART_GUIDE, The Troop Carrier). The three concept directions it came from stay in carrier_concepts (`v=a` Bastion, `v=b` Drover, `v=c` Rhino). |
| The Tunneler (installed, at every time of day) | tunneler (`v=a` "Auger", the owner's pick; `v=b`, `v=c` the other concepts; `f=0..3` the cutter frames; evening and night add a cool rim light, `rim=` scales it), portal (`v=a`, `dir=s\|n\|e\|w` the way the mouth faces, `state=sealed`; its sodium lamps light at evening and night, a sealed one's don't), spoil (`v=a`, `g=1\|2` fresh, grown); all with `tod=`. `tools/render_tunneler.sh`, then `tools/install_tunneler.py` (ART_GUIDE Batch 53). |
| Aircraft wrecks | wreck: the crash site an aircraft shot down leaves (`c=cargoplane\|bomber\|airship`), built from that aircraft's own scene (plane, bomber, and airship `v=c`, which is on branch `airship-art` until it's merged), broken, crushed, charred and laid on the ground |
| Burning oil's ruins (installed) | oilruin: what an Oil Pump, a Refinery or a Fuel Tank destroyed by force leaves while it burns (`c=pump\|refinery\|fueltank`), built from the building's own scene (oilpump, refinery, fueltank) and broken the way `wreck` breaks an aircraft (its helpers are imported from `wreck.js`): pieces burned away, toppled, sagged or crushed, the paint charred, every lamp dead; the buildings' camera and frame, no pad, a shadow catcher fading out past the pad's edge; a `fire` mark where the game's flame rises. `tools/render_oilruin.sh`, then `tools/install_oilruin.py` (ART_GUIDE Batch 54). |
| Building ruins (installed) | ruin: what any building destroyed by force leaves (`s=<the building's scene>`, `seed`, `keep` the share of its height left, `topple` the slabs fallen in; `s=mega` a generic megastructure on a 3 x 3 square), the building's own scene broken by one rule: cut to a ragged line, slabs fallen in, a tower toppled, crumpled and charred, its pad scorched, rubble and twisted girders round it (helpers from `wreck`). Marks `smoke0..` and `heart`. `tools/render_ruins.sh` (the families and the Command Base, Keep and Foundry, every time of day), then `tools/install_ruins.py` (ART_GUIDE Batch 56). |
| Container yards (installed) | yard: the overlays a Depot, Rail Station or Command Base with a container yard draws over itself (ART_GUIDE Batch 48), in the buildings' camera and frame with no pad, the world origin the tile's centre, each part its own render (`part=pad\|crane\|trolley\|spreader\|box\|boxtop`): the slab with the crane's shadow (the crane casts it unseen onto a shadow catcher), the gantry crane, its trolley and spreader (moved in the game), one white box the game colours by its goods and stacks, and the same box from straight above in the robots' 10-unit frame for the vehicles' decks. Team-neutral; after dark the crane's lamps light the slab and the stack. Marks (`trolleyHome`, `trolleyOut`, `cableA`/`cableB`, `spr`/`sprLow`, `lampL`/`lampR`, `work`, `bay00`..`bay11`, `pool`; the box's `foot`, `top`, `sten`) give the game the layout. `tools/render_yard.sh`, then `tools/install_yard.py` (crops each part square round what it shows and prints its manifest scale and anchor and `YARD_ART`). |
| Robots | rob_worker, rob_hauler, rob_agribot, rob_paver, rob_warbot, rob_bulwark, rob_torch, rob_skirmisher, rob_arccaster, rob_railgunner (the shared `robkit.js`; the last three: `tools/render_units.sh`, then `tools/install_units.py`), rob_grader (the Grader, concept A "Dozer": `blade=0\|1`, `load=`, `part=load`; helpers in `gradekit.js`; it loads the game's ground texture, which `run.js` serves at `/art/`; `tools/render_grader.sh`, then `tools/install_grader.py`, with its effect sheets from `fx/terraform.py`), rob_quartermaster, rob_crucible, rob_rainmaker, rob_beacon (the callsigns' special units, three looks each: `v=a\|b\|c`, the owner's picks a, b, a, a; `tools/render_special.sh`, then `tools/install_special.py`; ART_GUIDE, The callsigns' special units) |
| The Murmur | murmur_dark (`v=mask`): every Murmur class as installed, the White Hands (`whitehands/`), and the Deep (`c=deep`, murmur_deep.js: `look=ring&roots=1` installed on the Lore page and, with `game=`, on the three largest nests by `tools/render_deep.sh`; `hand` and `watcher` not used). murmur_moles: the first set of creatures (replaced Dec 30 2026), the Burrow (the nest) at its three levels, and their 3/4 hero shots (the shared `murmur_moleskit.js`). `creature` (the old beetle Scuttler and Brute) and `nest` (the old resin mound) are kept for reference and no longer shipped; `murmur_swarm`, `murmur_burrowers` and `murmur_mycelial` are earlier design directions, not shipped. |
| The Hollow (installed) | hollow: the tunnel exit (`c=exit`, `state=collapsed`), the Bloom-vein node (`c=veins`), the floating Crystal (`c=floater`), the stone pillars (`c=pillar&v=1\|2`) and the side chamber (`c=chamber`); murmur_moles `c=burrow&s=4` is the Deep's mound. See [The Hollow set](#the-hollow-set). |
| Resources (Reedcane and the survey stake installed) | resources: three Fiber directions (`c=fiber&v=1\|2\|3&g=` growth stage) and three Oil pump spots (`c=vent&v=1\|2\|3`). See [Fiber and Oil directions](#fiber-and-oil-directions). |
| Airship and Mooring Mast (`v=c` installed) | airship (`v=a\|b\|c`: three directions, top-down like the Cargo Plane; `c`, the armoured blimp, is the game's), mast (`v=a\|b\|c`; `c`, the armoured pylon, is the game's; `dock=1` the moored presentation view). See [The Airship and the Mooring Mast](#the-airship-and-the-mooring-mast). |
| The atlas's landmarks, their first look (replaced by the two rows below) | landmark: a Contingency battle's set pieces (`c=hull\|spire\|pillar\|falls\|geyser\|house\|sign\|town\|lake\|crater\|shaft\|wreck`, `v=`, `w=kestrel\|survey\|halvard`; the town's ground, Glass Lake and Silent Crater straight down). Kept for reference (ART_GUIDE Batch 32). |
| The atlas's landmarks of nature (installed) | `nature/landmarks.py` (Python with a small path tracer in C, not the browser; `nature/scenes.h` the solid shapes, `nature/flat.py` the lake and the crater): `falls geyser pillar-1 ... pillar-6 spire lake crater`. `python3 nature/landmarks.py <out> [name ...] [spp=64] [size=0.4] [day]` draws them at every time of day (one to eight minutes each; `size=0.4 spp=16 day` for a quick look), `python3 nature/landmarks.py install <out> [name ...]` writes the game's files (and stops at a picture cut off by its canvas). These replaced the same names in `landmark`. See ART_GUIDE.md, Batch 32 |
| The landmarks people made, and The Dam's walls (installed) | The hull, the wrecks, the shafts, the welcome sign, the old houses and their street, and the dam (whole and burst, for each way it faces, and the rim of the basin at its foot): not three.js but Blender's Cycles from Python, in `blend/` (`made.py` the pieces, `kit.py` skins, hulls, earth, stones, reeds, concrete and the light of each hour). `python blend/made.py <out> [names] [hours] [quick]`, then `python blend/install_made.py <out> [names]` (ART_GUIDE Batch 32 and The Dam). They took the place of `landmark.js`'s `hull`, `wreck`, `shaft`, `sign`, `house` and `town`. |
| Passenger Town, the atlas's landmark (installed) | ptown: the district, long empty (`c=welcome\|home\|flats\|school\|stele\|tram`, neutral, `tod=`; `c=ground\|ground-s` its ground and the compact one's, straight down; `c=shade-n\|shade-s` the shadows it throws there, for each `tod=`). `tools/render_ptown.sh`, then `tools/install_ptown.py` (ART_GUIDE Batch 32). |
| Passenger Town (until Dec 27 2026) | town: the city map's buildings in 3D (`k=house\|shop\|flats\|tower\|school\|hall\|spire\|arcade\|car`, `w=`/`h=` the lot in tiles, `v=` the variant, `strip=1\|2` being stripped, `tod=night` lights on automatic). Orthographic 57°, 128 px a tile after compose, no pad; passes beauty, glow and `shadow` (the shadow alone, for the ground layer); marks `lotFL`…`lotBR`. The game's buildings are now `blend/town.py`'s, made and installed by `blend/town_game.py` (ART_GUIDE Batch 33); this one stays for the concept pictures: `post/town_compose.py` finishes single renders; `preview/town_concept.py` and `preview/town_sheet.py` make the concept pictures. |
| The Command Base on the move (installed) | mcb: the Hauler, straight down (`v=a` the owner's pick; `v=b`, `v=c` the other looks; `f=0..3`, `view=hero`); mcbpack: the base packing up onto it (`p=0..1`, `part=pad`); then `python3 tools/install_basetruck.py <folder>` |
| The Walking Factory (installed) | walker: the map's Accord Mobile Works, the owner's look A "Foundry Crawler" (`view=top\|hero`, `f=`/`n=` the gait frame, `rest=1` dormant in its cradle, `dim=1` its lights out, `part=base\|team` the game's layers: the holder's parts dark, or alone in white). Top view: orthographic straight down, facing right, `W=20` units (10 tiles) across, centred on its deck, the sun nearly overhead; marks `deck`, `exit`, `stack0`/`stack1`, `crucible`. `tools/render_walker.sh`, then `tools/install_walker.py` (ART_GUIDE, The Walking Factory). |
| Terraforming stage 2 (installed) | composter (concept A "Drum"), nursery (concept C "Pivot"; `part=base` without its boom), wpump (concept B "Screw Lift"): each `f=0..7` and `part=work` for its 8-frame working loop (only the moving parts, `worklib.js`); grove (a 1-tile grove: `g=1\|2\|3` saplings, young, mature, `v=1..4`), sprinkler. Shared parts in `t2kit.js` (heaps, saplings, water, mist, conveyors, `added()`). `tools/render_t2.sh`, then `tools/install_t2.py` (ART_GUIDE Batch 36). The concept scenes (comp_*, nurs_*, wpump_*) stayed on the design canvas. |
| Terraforming stage 3 (installed) | seamdrill (concept A "Derrick"; `part=base` without its top drive and string), seedmast (concept B "Charge Mast"), thermal (concept A "Cooling Tower"; no plume in the art: the game's steam from its `plume` mark): each `f=0..7` and `part=work` for its 8-frame working loop; seedbed (a Crystal Seedbed tile: `g=0..4` prepared, seeded, sprouting, ripe, starved, `v=1..3`; `tod=night` for its glow pass). Shared parts in `t3kit.js` (the Deep Core's red lattice, labelled hoppers, lava, steam, Ring Crystal and grown Crystal). `tools/render_t3.sh`, then `tools/install_t3.py` (ART_GUIDE Batch 37). The concept scenes stayed on the design canvas. |
| Terraforming stage 5 (installed) | reservoir (concept A "Dew Towers": condensation towers, cistern, spillway; accent basin teal), leveller (concept A "Bucket Wheel": tracked excavator, boom and wheel, STONE hopper; accent cut-stone tan): framed as the Deep Core (`t5kit.js`); plain renders without their moving parts, `part=work&f=0..3` the moving parts alone (`worklib.js`), `site=1|2` the build stages, `face=1` a hero rock face for the Leveller. `tools/render_t5.sh`, then `tools/install_t5.py` (ART_GUIDE Batch 42). The other concepts stayed on the design canvas. |
| Hollowgate's cave mouths (installed) | cavemouth: one wall section in the terrain's projection (straight down, 64 px a tile after compose, heights shifted up the screen by cot 57°), `c=arch\|portal\|breach` (the canvas's three concepts; `arch` is the game's), `face=s\|n` (the surface south or north of the wall), `part=all\|floor\|rock\|lip\|key` (the game's layers), `w=` a gap closed up (the concept heroes), `nokey=1`. `tools/render_mouths.sh <out> arch`, then `tools/install_mouths.py <out> arch ../art` (ART_GUIDE Batch 41). |
| The Mandate Array (installed: the owner's pick, `v=a`) | mandate: `v=a` Crown Dish (the game's), `v=b` Phased Wall, `v=c` Spire, `v=d` Mast Cluster (the other concepts), `site=1\|2` its build stages (t5kit's `site`), on the Great Uplink's 3 × 3 pad and frame (`cy` 0.68 for the taller looks); marks `emit` (where the game's beam leaves it) and `base`. `tools/render_mandate.sh <v>`, then `tools/install_mandate.py` (ART_GUIDE Batch 55). |
| The ocean floor (its concepts; the owner's picks are installed: ART_GUIDE, The Gray Sound) | pdome (the Pressure Dome: `v=a` Geodesic, the owner's pick, `b` Diving Bell, `c` Membrane; `state=whole\|cracked\|flooded`, `view=hero`), airlock (the small building in the middle of a Pressure Dome, installed by `tools/render_airlock.sh ../art/sea`: `state=whole\|crack\|flood`), rob_deep (the waterproofed Warbot and Hauler: `v=a` Hard Suit, `b` Dry Suit, the pick, `c` Float Rig; `r=warbot\|hauler`, `view=hero`), attacksub (`v=a` Manta, `b` Pike, the pick, `c` Hammerhead; `drift=1`, `part=torpedo`, `view=hero`), cargosub (the Cargo Sub; its concept pictures: `tools/render_ocean.sh cargo`: `v=a` Pannier, `b` Barge, the pick, in the game: `tools/render_subs.sh`, `tools/install_subs.py`; `c` Tug; `load=0..3` empty, full, half full, a Drop Outpost (2 and 3: `b` only), `drift=1`, `blades=0`, `spin=`, `view=hero`), troopsub (the Troop Sub; `tools/render_ocean.sh troop`: `v=a` Whaleback, `b` Ribcage, `c` Sledge, the pick, in the game: the same two tools; `ramp=0..1`, `full=1\|0`, `berths=110100`, `bare=1` without ramp and thrusters (`c` only), `drift=1`, `blades=0`, `spin=`, `view=hero`), subpen (the Sub Pen; `tools/render_ocean.sh pen`: `v=a` Slipway, the pick, in the game: `tools/render_pen.sh`, `tools/install_pen.py`; `b` Gantry, `c` Burrow; `part=under\|over\|all`, `build=1` a half-built hull, `lamps=0`, `set=1` the pieces the game draws `a` from, with `part=build` the hull in four steps and the welder's flash, `view=hero`), torpturret (the Torpedo Turret; `tools/render_ocean.sh turret`: `v=a` Twin Tube, the pick, in the game: `tools/render_torpturret.sh`, the same install tool; `b` Rotary, `c` Sentinel; `part=base\|head\|all\|torpedo`, `rot=k&n=16`, `rots=0,1,..` several headings in one run, `fire=1` a tube empty, `set=1` the pieces the game draws `a` from, `view=hero`), kelp (`v=a` Giant Kelp, `b` Ribbon Bed, `c` Lantern Kelp, the pick; `g=0..3` its growth, `f=0..3` its sway, `view=hero\|map\|stages`; installed: `view=game`, one tile's plants from above, with `cut=0..2`, `bd=` how far they bend and `hide=1` the hiding kelp, by `tools/render_kelp.sh ../art/sea`), sea_fish (`v=a` Silver and Blue, the pick for most of them, `b` Lantern Dark, the pick for some, `c` Coral Sails; `who=small\|big`; installed, with the shark, by `tools/render_life.sh ../art/sea`), sea_shark (`v=a` Grey Hunter, `b` Lantern Hunter, the pick, `c` Bone Reaver), sea_squid (`v=a` Red Giant, the pick, `b` Black Lantern, `c` Crowned Terror; `view=map`, `tile=i/n` renders one strip of a large picture); the animals all take `f=0..7`, a swimming cycle, and `view=hero`. `tools/render_ocean.sh dome\|robots\|sub\|cargo\|troop\|pen\|turret\|kelp\|fish\|shark\|squid [a\|b\|c]` renders one and lays the sea over it (`post/ocean/`; `sea.py` there makes the sea bed, the water, lamps and bubbles). |
| The space maps' shared look (installed) | `terrain/space_hf.py` (the library: a height map lit from the upper left, with cast shadows, corners and sheen), `terrain/space_deck.py <out>` (plates and wear, 25 s), `terrain/space_hull.py <out>` (coaming, corner block, hull, hanging boxes and tanks, its lamps), `terrain/space_rock.py <out>` (a drifting rock at 16 turns, the solar array, rubble, 15 s), `post/orbital_sky.py <finer ground> <out> [width] [day dusk night morning]` (the true planet from Orbital platforms, four hours, about 25 minutes), `tools/ringsky/ringsky.py shadow [out] [names]` (the sky, the planet, Argos, Corvane and the far rocks behind the other three maps, one to three minutes a planet; it uses `orbital_sky.py` and `space_rock.py`). ART_GUIDE, "Space: the shared look" |
| What stands on and hangs under the space maps' ground | `terrain/space_wreck.py <out>` (The Graveyard: the dead ships' plates, torn edges, what hangs below them, their flank, heaps of wreckage; name parts after the size to paint only those: `96 plate rim hull`; the Arbiter's plates are `terrain/space_deck.py <out> 96 arb`), `terrain/space_bridge.py <out>` (the drawbridges' deck lit for both ways they lie, hinge and girders), `terrain/space_soil.py <out>` (the soil and its trays), `terrain/space_box.py <out>` (the bridge control boxes, a small ray marcher in the buildings' view, about 12 min for all six on a busy machine). Copy into `art/space/` under the names in `art/art-manifest.js` |
| Space: ships, craft, modules, wreckage, the relay, tow harness, Launch Pad, Point-Defense Turret | 1. `tools/render_space_things.sh <work> [name ...]`: the scenes in `b/` (`capital.js`, `ships.js`, `module.js`, `grave.js`, `drift.js`, `launchpad.js`, `pdturret.js`) as numbers, not pictures (`?gbuf=1`: `gbuf.js`; 10 to 50 s each). 2. `terrain/space_things.py <work> --look [name ...]` for look sheets, without `--look` to write `art/` and the heights in `js/space-lit.js` (10 to 60 s each; `terrain/space_lit.py` is its library: plates, wear, light). About 40 MB of passes in `<work>`: delete them after. ART_GUIDE, "Space: what floats and flies" |
| The Gray Sound's sea bed (installed) | seabed (`c=plant&v=1..6`: tube worms, sponges, sea fans, anemones, sea pens, dead coral; `c=bits`: the 32 stones, shells and small animals scattered on the silt), sea_deposits (`c=boulder\|ore\|crystal&v=1..3`), plants and deposits both with `light=day\|deep` and finished by `post/ocean/sea_deposits.py`, and `terrain/terrain_seafloor.py` (ground, drifts, rock, fertile, cliff). `tools/render_seabed.sh [<out>] [ground\|plants\|deposits\|bits]`, then `tools/install_seabed.py <out>` (ART_GUIDE, The Gray Sound: the sea bed and its light). |
| The Gray Sound's deep places (installed) | seadeep (`c=wall`, `c=face`, `c=top`: the rock of the trenches and sea caves as strips and a sheet that join up with themselves; `c=bridge&w=5\|3`: the natural bridges; `c=smoker`: the hot vent; `c=lamp`, `c=drip&v=1..3`: what stands in a cave) and `terrain/terrain_seadeep.py` (a cave's dry floor), finished by `post/ocean/deep_post.py`. `tools/render_deep.sh` does it all, `tools/install_deep.py` included (ART_GUIDE, The Gray Sound: trenches, sea caves, hot vents). |
| The ocean floor's robots in the Dry Suit (installed: the owner's pick, rob_deep `v=b`) | rob_dry: `r=warbot\|bulwark\|torch\|skirmisher\|arccaster\|railgunner\|worker\|agribot\|paver\|hauler\|truck\|tanker\|roadtrain\|trailer\|carrier\|carrieropen\|crawler\|dish\|loco\|flat\|hopper\|tankcar\|troopcar\|layercar\|sleepers\|rails\|gantry\|bullet\|bulletcar\|tools`, `f=0..3` its driving frames (a crawler: `0..7`, and `d=1..9` as it settles), `wreck=1..3` broken on the sea floor (dry_wreck), `part=brake` its brake lights alone, `at=sea\|dome` the light it stands in; the suits are in dry_army, dry_work, dry_big, dry_crawler and dry_train, made of drykit's parts (skirts, bellows, bands, bottles, lamps); `r=tools` is the working arm and its tools (dry_tools: 4 by 4 cells); marks `lamp…`, `seal…`, `muzzle`, `nozzle`, `core`, `thrusters`, a Tanker's gauge `gauge0`, `gauge1`. `tools/render_drysuit.sh ../art/sea [kinds]` renders and installs them, with the silt and the blast (`post/ocean/suit_silt.py`, `sea_burst.py`); sea_pod: the Carrier's drop pod under water (`v=fall\|down`; marks `foot`, `beacon`). `tools/render_seafloor.sh ../art/sea` renders and installs the wrecks and the pod (ART_GUIDE, The Gray Sound). |
| Other | icon (the app-icon hero render) |
| Walls (in `walls/b/`) | wall, gate |

## Install

1. **Node 18 or newer.** Node 22.23.4 was used. Then run:
   ```
   npm ci
   ```
   This installs exactly what `package-lock.json` pins:
   - `three@0.160.0`;
   - `puppeteer-core@23.11.1`, which brings `@puppeteer/browsers@2.6.1`.
2. **Chrome for Testing 153.0.8010.12.** This is the browser every image was rendered with. Run:
   ```
   npm run install-chrome          # = npx @puppeteer/browsers install chrome@153.0.8010.12 --path ./chrome
   ```
   - The runners look for Chrome in this order:
     1. `$CHROME`;
     2. the copy in `./chrome`;
     3. `/usr/bin/google-chrome`.
   - Run `node tools/check-webgl.js` to confirm. It should report:
     ```
     version  Chrome/153.0.8010.12
     webgl    ... "renderer":"ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)"
     ```
   - WebGL runs in software through SwiftShader. That's what makes the renders repeatable. The flags are `--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`.
   - A different Chrome build can move pixels slightly. A GPU will too.
3. **Python 3.13** (3.13.18 was used). Then run:
   ```
   pip install -r requirements.txt     # numpy 2.5.3, Pillow 12.3.0, scipy 1.18.1
   ```
4. **ffmpeg** (6.1.1 was used). You only need it for the preview videos.

### What gets downloaded, and from where

Nothing is loaded from a CDN when rendering. `index.html` maps `three` to `/node_modules/three/...`, which `run.js` serves locally.

Install fetches only:

| What | From |
|---|---|
| npm packages | the npm registry (`registry.npmjs.org`), at the versions and integrity hashes in `package-lock.json` |
| Chrome | `https://storage.googleapis.com/chrome-for-testing-public/153.0.8010.12/linux64/chrome-linux64.zip` (on a Mac or Windows, `@puppeteer/browsers` picks the matching platform zip) |

## Render one sprite, start to finish

Take the day Smelter as an example.

```
node run.js out/try 'smelter:#ff8a1e::smelter'
python3 compose.py out/try smelter
```

1. `run.js` loads `b/smelter.js` with `?accent=%23ff8a1e`. `lib.js` builds the scene, adds the shared pad and frames the camera. It then renders two passes at 2× size, 1024 × 1024:
   - `out/try/smelter.beauty.png`: the lit render on a transparent background.
   - `out/try/smelter.glow.png`: only the glowing parts, drawn flat in their glow colour, with everything else black.
2. `run.js` also writes `out/try/smelter.geom.json`, which holds:
   - the anchor point;
   - the pad's top corners;
   - how much empty space is left on each side;
   - any named marks the scene placed, in 0–1 image coordinates.
3. `compose.py` blooms the glow pass and adds it to the beauty pass. It then averages 2 × 2 pixels down to the final `out/try/smelter.png` (512 × 512). It also writes a `sheet-smelter.png` contact sheet: the sprite on sand, plus a 50 px phone-size copy.
4. Check the result against the shipped file:
   ```
   python3 tools/rerender.py '^art/buildings/smelter.png$' --shipped example
   ```
   It should print `compared 1: 1 identical`.

## Job syntax

**Main runner:** `node run.js <outDir> '<job>' ['<job>' ...]`. A job has the form `scene:accent:team:outName:extra`.

| Field | Meaning |
|---|---|
| `scene` | The file in `b/`, without `.js`. |
| `accent` | The building's accent colour (`#ff8a1e`). Leave it empty to use the scene's default. |
| `team` | The team colour: `#38d4ff` for the player (`@0`), `#ff5a6e` for the rival (`@1`). Empty means `#38d4ff`. |
| `outName` | The base name of the output files. |
| `extra` | A query string passed to the scene, such as `f=2&tod=night`. |

Quote each job in the shell, because it contains `#` and `&`.

Parameters the scenes read:

| Parameter | Used by | Meaning |
|---|---|---|
| `tod=morning\|evening\|night` | `lib.js` (every scene) | The time of day. Leave it out (or use `day`) for the day art. |
| `f=k` | vehicles, robots, creatures, nukeblast, working loops | The frame number. Drive frames roll the wheels or tracks a quarter pitch each. Working loops have 8 frames, and the blast has 24 (with `n=24`). |
| `part=` | many | Renders one layer:<br>• the turret and mortar: `base`, `head`, `charge`;<br>• the disruptor: `pulse`;<br>• smelter, refinery, oilpump and generator: `work`, plus `base` for the oilpump;<br>• truck and tanker: `brake`, `boost`;<br>• roadtrain: `brake`, `trailer`;<br>• freight: `flat`, `hopper`, `brake`, `heads`;<br>• robots: `brake`;<br>• crawler: `dish`. |
| `rot=k&n=N` | pulseturret, mortar heads | Head direction k of N. 0 is right (east), then clockwise on screen. |
| `empty=1` | silo, nsilo | The silo with its missile gone. |
| `d=k` | crawler | Deploy frame 1–9. Frame 9 is the deployed base. |
| `c=scuttler\|brute` | creature (old, unshipped) | Which creature. |
| `s=1..3` | nest (old, unshipped), murmur_moles (`c=burrow`) | Nest level. |
| `c=` | wreck | Which aircraft's wreck: `cargoplane`, `bomber` or `airship` (the Airship's needs `b/airship.js`). `w=` sets the frame's width in world units (defaults 26, 24 and 34). |
| `c=` | oilruin | Which building's ruin: `pump`, `refinery` or `fueltank`. |
| `s=`, `keep=`, `topple=` | ruin | The scene to break (`mega` for the generic megastructure), how much of its height stands (0..1, default 0.46), how many slabs fall in (default 2). |
| `c=` | murmur_moles | Which Murmur: `swarmer` (the game's Scuttler), `brute`, `drainer` (the Leech), `spitter`, `sapper`, `spit-glob` (the Spitter's clot alone, flying right), `spit-shards` (the Spitter's volley of crystal shards alone, flying right) or `burrow` (the nest, with `s=`). |
| `v=base\|rust\|white\|bloom` | murmur_moles | The regional variant (Scuttler, Spitter, Sapper): Rust armoured in ironstone plates, the Polar Caps pale, shaggy and slow, Bloom with the Bloom's glowing violet veins. |
| `pose=feed\|sense\|spit\|surface\|dig\|heave` | murmur_moles | `feed` the Leech latched on (star flared, pressed to the power, threads of charge; `feed=1` works too; with `charge=` it is that full, hungry 0 to full 1, and brightens as it drinks); `sense` any class standing still with its star flared and lit; `spit` the Spitter spitting (`shot=shards`: a volley of shards in place of the clot); `surface` the Sapper breaking the surface; `dig` the Sapper digging in nose first (an unseen floor hides what is underground); `heave` the Sapper under the ground, only the heaving soil at the head of its ridge showing. |
| `charge=0..1` | murmur_moles | How full of charge (default 0.75, a well-fed raider): the crystal glows with it and goes dull and lightless when hungry. |
| `shot=shards` | murmur_moles | With `c=spitter&pose=spit`: the volley of shards leaving its mouth. The impact is a 2D effect, `fx/spit_impact.py`. |
| `hero=1`, `hi=1\|2`, `ground=0` | murmur_moles | A 3/4 perspective presentation shot on a patch of ground (the Leech feeding gets its power line), rendered 2× or 4× bigger with `hi`; `ground=0` leaves the ground out (to measure where the animal sits). |
| `piece=` | rail, bridge, pipe | The tile piece (pipe: straight, corner, tee, cross, end, raised). Rail also has `lights-on`; bridges also have `lamp`, and `abut-w/e/n/s` (a Viaduct's abutment tile; `abut-e`: its span leaves eastward). |
| `style=water\|sky\|rail` | bridge | The bridge type. |
| `kind=road\|asphalt`, `lit=1` | streetlamp | Which lamp, and whether to render only the lit head. |
| `mk=[[name,x,y,z],…]` | `lib.js` | Extra marks at world points, reported in `geom.json`. `post/emitters.py` uses this. |

**Walls runner:** `node walls/run.js <outDir> 'scene:outName:query'`, for example:
```
node walls/run.js out/w 'wall:wall-post@0:piece=post&team=%2338d4ff&frames=6&tod=day'
```
- `piece` is `post`, `n`, `e`, `s`, `w`, `hub-ew` or `hub-ns` for walls, and `ew-closed`, `ew-open`, `ns-closed` or `ns-open` for gates.
- `team` must be URL-encoded (`%23` for `#`).
- `frames=6` asks for the six spark passes.
- The runner always adds `ortho=1&nopad=1`.

## The output files

| File | What it is |
|---|---|
| `<name>.beauty.png` | The lit render at 2× the final size, on a transparent background. |
| `<name>.glow.png` | The glow pass at the same size. Emissive parts are flat in their glow colour; everything else is black. |
| `<name>.<extra>.png` | Any extra pass a scene snaps with `L.snap()`. |
| `<name>.geom.json` | Where things land in the image (in 0–1 image coordinates):<br>• `anchor`: the pad's top centre;<br>• `padTop`: the pad's four top corners;<br>• `margins`: the empty space on each side;<br>• `marks`: named points the scene placed. |
| `<name>.solid.png`, `<name>.spark-fN.png` | Walls only: the arm-shadow pass and the six spark passes. |
| `<name>.png` | The finished sprite, written by compose. |
| `<name>.spark-N.png` | Walls only: the finished spark frames. They ship as `<name>-spark-fN.png`. |

### Canvases

| Kind | Final size | Camera |
|---|---|---|
| Buildings, defences, heads, overlays, working loops | 512 | Perspective, 20° field of view, looking down at 57°, square-on. Framed so the pad's front edge spans 75 % of the width and sits at 96 % of the height. |
| Walls and gates | 512 | The same 57° view, orthographic, no pad |
| Streetlamps | 256 | Orthographic 57°. The foot is at (128, 234). |
| Freight Truck and Tanker | 384 | Straight down, facing right, 10 world units across |
| Robots, Road Train, train cars, gondola, trader | 256 | Straight down, 10 units across |
| The Murmur (murmur_moles) | 256 (rendered at 512; hero shots 512–2048) | Straight down, facing right, centred on the body, `SPRITE_W` units across: Scuttler 5.8, Spitter 6.8, Leech 7.6, Sapper 8.4, Brute 11.4 (designed for `tile × 0.078 × SPRITE_W`; the game draws the Scuttler frame 0.62 of a tile wide and the Brute 0.82, `drawCritter` in `js/render.js`). The Burrow uses the buildings' 57° view on 512, no pad. |
| Crawler | 512 | Straight down, 20 units across |
| Aircraft wrecks (wreck) | 512 (rendered at 1024) | Straight down, facing right, `w=` units across (Cargo Plane 26, bomber 24, Airship 34: 2.08, 1.38 and 3.4 tiles in the game, the art's `scale`); a shadow catcher keeps the shadows, the sun at least 52° up |
| Rail tiles | 256 | Straight down |
| Pipe tiles | 256 | Straight down |
| Bridges | 512, or 512 × 1024 for piers, towers and the lamp | The 57° view |
| Nuke blast | 512 | The 57° view, no pad |
| App icon | 2048 render | Its own camera, no pad |

## How compose works

Every compose script follows the same steps:

1. Premultiply the beauty pass.
2. Blur the glow pass twice, once tight and once wide.
3. Add the blurs as light.
4. Raise alpha under the glow so the bloom shows on a transparent background.
5. Average down 2×.
6. Un-premultiply.

The scripts differ in their options:

| Script | Use | Options |
|---|---|---|
| `compose.py` | 1024 → 512 buildings | `--glow k` scales the bloom (the Disruptor uses `0.4`, so its coils stay ice blue). The blur radii are fixed at 7 and 22. |
| `compose_any.py` | Any size and aspect | `--b1`, `--b2` set the blur radii, `--glow` the strength. |
| `compose2.py` | Bridges | `--b1`, `--b2`, plus `--haze`, which fades the bottom of sky and rail piers into the chasm. |
| `walls/compose_walls.py` | Walls and gates | It also:<br>• corrects the arm shadows using the post (`--post wall-post@T`);<br>• turns the spark passes into white-hot frames with a team-coloured halo (`--team`, `--frames`). |

The compose options are part of each image's recipe. `jobs.txt` gives them for every file.

## Times of day

`tod=morning|evening|night` keeps the camera, framing, anchor and frames, and changes only the light:

- **Light set-up:** the sun's colour, strength and direction, the sky and ground light, the fill light, the reflection strength and the exposure. The values are in the `TODS` table at the top of `lib.js`.
- **Shadows:** a wider shadow camera, for the long low-sun shadows.
- **Lights on:** in the evening and at night, every glowing part adds a point light, so it lights the pad around it. Window glass glows warm, and tail-light lenses switch on.

With `tod` left out, or set to `day`, `lib.js` takes exactly the old day path, so day renders don't change. This is what "day parity" means.

A few things don't get a time-of-day render:

- **Light overlays** (brake, boost, sparks, lit lamp heads, the charge and laser effects, `rail-lights-on`, `skybridge-tower-lamp`). The day file serves every time of day.
- **Ground, resources and smoke.** The game tints these in code with the `grade_multiply`/`grade_add` values in `art/tod/shared/time-of-day.json`.

`post/tod_post.py <time> <art/tod/<time>>` finishes a time-of-day folder:

- it copies the Crawler's `f0` to deploy frame `d0`, and `d9` to `crawlerbase`;
- it adds the dust puffs to deploy frame `d3`, graded for that time;
- it names the 16-direction turret heads and copies their even frames to the 8-direction set.

## How the effects are made

There are three kinds of effect.

**Overlays registered to a render.** A scene places named marks in 3D (`L.mark`). The runner projects them into `geom.json`, and Python draws on exactly those pixels:

- `post/defence_overlays.py fire`: the Bunker's muzzle flashes, from the `gun0`/`gun1` marks.
- `post/defence_overlays.py mortar`: the Mortar Pit's muzzle flash, one per tube direction (`mortar-flash-0…15`), from the
  16-direction head renders' `muzzle`/`muzzlef` marks (the tube's end and a point one unit further along it).
- `post/defence_overlays.py pulse`: the Disruptor's pulse glow and arcs, from the `part=pulse` render and its coil marks.
- `post/pulsefx.py`: the Pulse Cannon effects, from the 16 `part=charge` renders (a white mask of the coils and tips, with marks):
  - 8 charge frames per direction;
  - the laser and hit sheets;
  - `pulse-muzzles.json`.
- `post/lamps_post.py`: the lit lamp heads (the 3D lens plus glow) and the optional light pools.
- `post/post_loops.py embers`: the embers on `smelter-work-0…7`.
- `post/truck_overlays.py`, `robot_overlays.py`, `roadtrain_overlays.py`, `freight_overlays.py` and `crawler_overlays.py`: brake ground spill, boost dust, headlights, exhaust wisps, and the Crawler's lights and dust.

**2D sheets, drawn in Python.** `fx/fxlib.py` has a small particle painter:

- `Canvas.puff`: soft noise-shaped clouds, lit from the top-left;
- `streak` and `blob`: glowing streaks and spots;
- `finish`: bloom, plus a premultiplied downsample.

Its noise comes from `terrain/tex.py`. The scripts that use it are:

- `fx/explosion.py`;
- `fx/particles.py`: chimney smoke, steam, black smoke and the flare;
- `fx/exhaust.py`: light and heavy truck exhaust.
- `fx/fuelblast.py`: the fuel blast (`fx-fuel-blast`: a Tanker or Refinery going up), 16 frames in a 4 x 4 grid.
- `fx/battle.py`: the battle effects (ART_GUIDE Batch 15): `fx-explosion` (with `explosion.py`), `fx-muzzle`, `fx-impact`, `fx-spark`, `fx-smoke`, `fx-debris`, `fx-dustcloud` and the ground marks `decal-scorch`, `decal-pock`, `decal-burn`, as WebP.
- `fx/scars.py`: the War scars' shell holes and big craters (`scar-hole`, `scar-crater`), lit heightfields.

Each writes into the folder you give it (default `out/fx`). Every sheet has a transparent background, and its grid reads left to right, then top to bottom.

**Point files, read off the renders.** These scripts write the JSON files the game uses to place effects:

- `tools/points.py` writes `exhaust-points.json`, `generator-points.json`, `defences-points.json` and `streetlamps.json` from the renders' marks.
- `post/emitters.py` re-renders the animated buildings with `mk=` points and writes `building-emitters.json`.
- `post/headlights.py` draws the evening and night headlight beams, three times the vehicle's size, from the lamp positions and the day robot sprites. `tanker-headlights.png` is a copy of `truck-headlights.png`.

## jobs.txt, and re-rendering everything

`jobs.txt` has one line per delivered file, tab-separated: `file  renderer  jobs  finish`. `tools/catalogue.py` writes it.

- **`file`**: where the file sits in the game's art folder. Day art is at `art/<group>/<name>`; morning, evening and night are at `art/tod/<time>/<group>/<name>`.
- **`renderer`**: `main` (`run.js`), `walls` (`walls/run.js`), or `-` (Python only).
- **`jobs`**: one or more jobs, space-separated. Some files need several renders, for example the laser needs all 16 charge renders.
- **`finish`**: the steps after rendering, separated by ` | `:
  - a compose command, with the options to use;
  - `none`, meaning the raw pass is used;
  - one or more scripts. In these, `{raw}` is the render folder, `{fin}` the finished-file folder, `{art}` the art folder being rebuilt, and `{tod}` the time of day.

Where one render serves several files, the line names the render's output: for example, `crawler-deploy@T-d0` uses the `crawler@T-f0` job, and the 8-direction night turret heads use the 16-direction jobs.

`tools/rerender.py` does all of this for you:

```
python3 tools/rerender.py '^art/buildings/'                         # rebuild every day building into out/rerender/art/
python3 tools/rerender.py 'tod/night/units/' --shipped ~/game/art   # rebuild and compare with your shipped files
python3 tools/rerender.py --list 'crawler'                           # just show the lines
```

- **Steps:** it renders each time of day into `out/rerender/raw/<time>/`, composes, runs the finishing steps, and copies every file to `out/rerender/<file>`.
- **Missing inputs:** it pulls in what a selection needs, such as the wall post for the arm shadows.
- **Resuming:** it skips renders that already exist, so a stopped run carries on where it left off. `--force` re-renders anyway.
- **Comparing:** with `--shipped DIR`, it finds each shipped file under `DIR` (by its path, then by its name in the right time-of-day folder) and compares it pixel by pixel. It writes `out/rerender/report.tsv` and exits with code 1 if anything differs.

Everything is about 1,290 renders. They take 8–20 s each on a 2-core machine, so a full rebuild takes several hours. Run sections at a time if you prefer.

## Checking day parity

The day art was rendered before time of day existed, so the check is whether today's `lib.js` still renders the shipped day images exactly. Point the checker at your game's art folder:

```
python3 tools/rerender.py '^art/(buildings|units|rail|bridges)/' --shipped <game>/art
```

- **Expected result:** every file prints as `identical` (max difference 0), apart from the three scenes listed under "Not bit-for-bit" below.
- **If everything differs a little:** check `node tools/check-webgl.js` first. A different Chrome, or a GPU, is the usual cause.
- **If only one scene differs:** that scene changed.

## Previews

The scripts in `preview/` build the review videos and mock-ups from a shipped art folder:

- `exhaust_preview.py`;
- `generator_preview.py`;
- `pulse_preview.py`;
- `streetlamps_mock.py`;
- `defences_sheet.py`;
- `post/post_loops.py preview`.

Set `TERRAFALL_ART` to the folder. It's laid out like the game: `art/<group>/`, `art/tod/<time>/<group>/` and `art/tiles/ground.png`, which `terrain/terrain_desert.py` also makes. The scripts write to `out/preview/`. The videos need ffmpeg.

## Terrain

`terrain/` is a separate pure-Python renderer, built on `tex.py` (noise, normals, lighting) and `r3d.py` (a small software ray-marcher for the plants). Run each script from this folder. Each writes into `out/art/…` (the canyon tiles go to `out/canyon/`):

| Script | Makes |
|---|---|
| `terrain_desert.py [ground\|water\|rock]` | the desert tiles |
| `terrain_biomes.py [ground-jungle …]` | jungle and polar ground, water, rock and cliffs |
| `plants_desert.py`, `plants_jungle.py`, `plants_polar.py [1-6]` | the plants |
| `plants_real_earth.py <outDir> [name ...]`, `plants_real_native.py <outDir> [names] spp=324` | the eighteen realistic plants (ART_GUIDE, "The realistic plants"); the native ones need scipy and a C compiler |
| `canyon.py out/canyon` | the canyon tiles |

## Not included, and known gaps

- **Files with no generating script:**
  - `art/tod/shared/light-pool.png` and `art/tod/shared/time-of-day.json` were written by hand during the day/night work, and no script was kept. The shipped files are the source.
  - `art/markers/nuclear-missile.png`, the top-down projectile, was rendered with a scene that wasn't kept.
- **Not bit-for-bit:** `charger.js`, `roadworks.js` and `commandbase.js` use `Math.random()` for one grime texture:
  - the Charging Station's ground stains;
  - the Roadworks' asphalt speckle;
  - the old Command Base's scuffs.

  Re-renders match everywhere except in that grime. Switching to the seeded `L.rnd()` would make them repeatable, but it would also change the shipped look slightly, so I left them alone. `commandbase.js` isn't shipped.
- **App icon:** `icon.js` is here, and `jobs.txt` has its 2048 px render. The store sizes were cut from it by hand.
- **Superseded art:** `jobs.txt` gives the current version of each file. Earlier versions were replaced and aren't listed:
  - the Freight Truck before it got exhaust stacks;
  - the first 8-direction day turret heads;
  - the first set of day walls.

  The spark frames still come from the original walls kit, and they re-render the same.
- **Where the nuke blast and icon files go:** `jobs.txt` names them by the folders the scripts write (`nuke-blast/…`, `icon/…`). Where they sit in your game wasn't recorded here.
- **Not packed:** `node_modules/` and `./chrome` (run `npm ci` and `npm run install-chrome`), and the rendered art itself, apart from `example/smelter.png`.
- **The Chrome download:** I couldn't fetch the Chrome zip from this workspace, because the network is restricted. The browser these renders came from reports itself as Chrome for Testing 153.0.8010.12, which is the build `npm run install-chrome` asks for.

## In a Claude Code cloud session

The game's repository keeps this folder as `renderer/`. A cloud session already has the right Node (22.23.4), Python
(3.13.18), numpy and Pillow, and its pre-installed Playwright browser is Chrome for Testing 153.0.8010.12, which
`chrome.js` finds by itself. To set up:

```
cd renderer
npm ci
pip install scipy==1.18.1
node tools/check-webgl.js        # Chrome/153.0.8010.12, SwiftShader
```

Checked there (November): the walkthrough Smelter, the Generator (day, night and a working-loop frame), the Freight
Truck and the Tanker (day and night) all re-render with the same outline and alpha as the shipped files, and colour
within a level or two (a mean difference under 0.11 of a level, a handful of pixels up to 12): SwiftShader's
floating point varies a little between processors (that machine has AVX-512). Two renders on the same machine are
byte-identical. The 2D effect sheets (`fx-exhaust`, `fx-exhaust-heavy`) are pixel for pixel identical.

## What was checked

I unpacked the zip into an empty folder, ran `npm ci`, and ran the walkthrough above. The Smelter came out identical to `example/smelter.png`.

I then used `tools/rerender.py --shipped` to compare against every shipped file still in this workspace. That's 1,479 of the 1,567 files in `jobs.txt`; the rest were delivered in earlier sessions. I re-rendered a sample of 161, covering every scene, every `part=`, all four times of day, every compose setting and every finishing script:

| | Files compared | Pixel for pixel identical |
|---|---|---|
| Day buildings: the original 12, military, nuclear, lab, station, ropeway, nest, Generator and defences | 25 | 25 |
| Day gun heads: turret 16-direction, mortar 8- and 16-direction | 3 | 3 |
| Working loops, including the Smelter embers, plus the Bunker fire and Disruptor pulse overlays | 15 | 15 |
| Pulse Cannon: 16 charge sheets, laser, hit and muzzle points | 19 | 19 |
| Rail and bridges, including `rail-lights-on`, the tower lamp and hazed piers | 6 | 6 |
| Day vehicles, wildlife and overlays: truck and tanker brake/boost, Road Train, freight lights/brake/exhaust, Crawler frames, dish, lights, dust and deploy d0/d3/base | 25 | 25 |
| Walls and gates, with spark frames | 5 | 5 |
| Streetlamps: unlit, lit heads and pools | 6 | 6 |
| 2D sheets: explosion, smoke, steam, black smoke, flare, exhaust | 7 | 7 |
| Point files: emitters, exhaust, generator, defences, streetlamps | 5 | 5 |
| Headlights (`art/tod/shared`) | 10 | 10 |
| Morning, evening and night: buildings, 16- and 8-direction turret heads, mortar head, vehicles, robots, Crawler d3 dust and base, tiles, walls | 31 | 29 |
| Terrain: desert ground, jungle water, polar plant, canyon lip | 4 | 4 |
| **Total** | **161** | **159** |

- **The two that differ:** the night Charging Station and the night Roadworks. They differ only in the `Math.random()` grime described above: the Roadworks by at most 3 levels, the Charging Station by more, in its ground stains.
- **Previews:** `preview/exhaust_preview.py` and `preview/generator_preview.py` ran against a folder of the shipped art and produced their videos.
- **Not compared here:** I couldn't compare the day robots and their overlays, 11 day buildings, the nuke blast or the icon, because those files were delivered in earlier sessions and aren't in this workspace. Run `tools/rerender.py --shipped <game>/art` on them to check.

## The Hollow set

A proposed art set for the Hollow (LORE.md) and the Murmur's tunnels, made for the owner's approval and not installed. Run from this folder:

```
python3 terrain/terrain_hollow.py          # ground, water, rock, cliff, wall and their glow maps -> out/art/biomes/hollow
python3 terrain/canyon_hollow.py           # the chasm tiles
python3 terrain/plants_hollow.py           # the six plants and their glows
node run.js out/hollow 'hollow:::exit-open:c=exit' 'hollow:::exit-open-night:c=exit&tod=night' \
  'hollow:::exit-collapsed:c=exit&state=collapsed' 'hollow:::exit-collapsed-night:c=exit&state=collapsed&tod=night' \
  'hollow:::veins:c=veins&tod=night' 'hollow:::floater:c=floater&tod=night' 'hollow:::pillar-1:c=pillar&v=1&tod=night' \
  'hollow:::pillar-2:c=pillar&v=2&tod=night' 'hollow:::chamber:c=chamber&tod=night' 'murmur_moles:::deep-mound:c=burrow&s=4&tod=night' \
  'murmur_moles:::scuttler-rust-night:c=swarmer&v=rust&tod=night' 'murmur_moles:::scuttler-white-night:c=swarmer&v=white&tod=night'
python3 compose_any.py out/hollow exit-open exit-open-night exit-collapsed exit-collapsed-night veins scuttler-rust-night scuttler-white-night --b1 3.5 --b2 11
python3 compose_any.py out/hollow pillar-1 pillar-2 chamber
python3 compose_any.py out/hollow floater deep-mound --b1 10.5 --b2 33 --glow 0.7
python3 post/hollow_post.py fade out/hollow pillar-1 0.04 0.42 && python3 post/hollow_post.py fade out/hollow pillar-2 0.04 0.42
python3 post/hollow_post.py breach out/hollow  # the breach shaft's pool of light, its column and motes
python3 preview/hollow_mock.py out/preview/hollow mock mockbig tunnels assets
python3 preview/hollow_sheet.py <sheet folder>   # the design sheet (one HTML page) and the renders beside it
```

- The Hollow is always night, so its set pieces are night renders only. Its tiles are lit like the other biomes', for the
  game's night grade to darken, with glow maps for what gives light.
- `tunnels/ridges.js` draws the tunnel ridges in Canvas 2D, the way the game would (the sheet recommends drawing them in
  code rather than from tiles); `tunnels/run.js` renders it in headless Chrome for the mock-ups.
- `preview/hollow_specs.json` gives the proposed keys, sizes and anchors. Level 4 of the Burrow leaves levels 1-3 exactly as
  they were (checked pixel for pixel).
## Fiber and Oil directions

Proposed new looks for the Stalk grove and the Oil seep (IDEAS.md), for the owner to choose from; not installed. Run
from this folder:

```
for v in 1 2 3; do node run.js out/res "resources:::fiber-$v:c=fiber&v=$v" "resources:::fiber-$v-g0.25:c=fiber&v=$v&g=0.25" \
  "resources:::fiber-$v-g0.5:c=fiber&v=$v&g=0.5" "resources:::fiber-$v-g0.75:c=fiber&v=$v&g=0.75" "resources:::vent-$v:c=vent&v=$v"; done
python3 post/resource_post.py out/res fiber-1 fiber-1-g0.25 ... --day 0.12 --glowk 0.5   # every fiber render
python3 post/resource_post.py out/res vent-1 vent-2 vent-3
python3 terrain/oil_seeps.py                    # the seep textures and their night sheen
python3 preview/resource_mock.py out/preview/res  # patches on five regions, day and night, enlarged, line-ups
python3 preview/resource_sheet.py <sheet folder>  # the design sheet and the renders beside it
```

Resources are graded for the time of day in code, so each is one day render; its glow pass becomes a night glow image.

## Oil seep puddle directions

A design sheet for a new look for the oil seeps (IDEAS.md: "A new look for the oil seeps"), after the owner's reference
picture of a glossy jet-black puddle: three directions, all the same kind of puddle, differing in character (A fresh
spill, B spattered seep, C still pool). The puddle is built from a seep's tiles the way `drawSeep` builds its shape and
shaded from the shape itself (rim light where the edge faces the player, sheen patches, a damp stain); pumping erodes
the wet area inward. Pure Python, no 3D render. The owner chose direction B (Nov 18 2026) and it is installed as code,
not images: `js/seep.js` ports the shape logic to canvas and the game bakes each seep's puddle itself (ART_GUIDE Batch
20); the survey stakes below are no longer drawn. Run from this folder:

```
python3 terrain/oil_puddles.py                        # a quick test: the three puddles at three fills, on plain sand (out/res)
python3 preview/oil_seep_mock.py out/preview/oil      # side by side with today's seep, close-ups, fill levels, a colony, phone size
python3 preview/oil_seep_sheet.py out/preview/oil <sheet folder>   # the design sheet and its pictures
```

## The Leech, the Spitter and the Sapper

A design sheet for the three Murmur forms beside the Scuttler and the Brute, for the owner to approve; not installed.
Run from this folder (one job at a time; each name gets `&tod=night` and a `-n` name for its night render too):

```
node run.js out/forms 'murmur_moles:::leech-walk:c=drainer' 'murmur_moles:::spitter-walk:c=spitter' 'murmur_moles:::sapper-walk:c=sapper' \
  'murmur_moles:::leech-hungry:c=drainer&pose=feed&charge=0.1' 'murmur_moles:::leech-half:c=drainer&pose=feed&charge=0.5' \
  'murmur_moles:::leech-full:c=drainer&pose=feed' 'murmur_moles:::spitter-spit:c=spitter&pose=spit&shot=shards' \
  'murmur_moles:::shards:c=spit-shards' 'murmur_moles:::sapper-dig:c=sapper&pose=dig' \
  'murmur_moles:::sapper-surface:c=sapper&pose=surface' 'murmur_moles:::sapper-heave:c=sapper&pose=heave'
# walk frames (drainer-f1.., spitter-f1.., sapper-f1..: c=<class>&f=1..3) and hero shots (hero-...: &hero=1) as the sheet lists
python3 compose_any.py out/forms <every name> --b1 3.5 --b2 11
python3 fx/spit_impact.py out/fx                                 # the shards striking: eight frames and the stain
python3 preview/forms_mock.py out/forms out/fx out/preview/forms   # line-ups, action panels, the raid, phone size
python3 preview/forms_sheet.py out/forms out/preview/forms out/fx <sheet folder>
```

**In the game** (approved, installed: ART_GUIDE.md, Batch 17). Every Murmur frame the game draws is in jobs.txt
(`art/units/<key>.png` and its morning, evening and night versions: walking `f0..3` for all five, `leech-feed`,
`spitter-spit`, `sapper-dig`, `sapper-under` (the scene's `pose=heave`) and `sapper-up`), all rendered hungry
(`charge=0.3`): the game adds their light with glow images, as bright as each is charged. Name the renders `<key>`,
`<key>--morning`, `<key>--evening` and `<key>--night`, add `fx-spit` (`c=spit-shards`, by day and `--night`), compose
them all with `compose_any.py --b1 3.5 --b2 10 --glow 1.4`, then

```
python3 fx/spit_impact.py out/fx
python3 tools/install_murmur_forms.py out/murmur out/fx <game>/art   # sprites, their glow images, the volley and its hit
```

The Lore guide's Spitter (brighter pouches) is the catalogue's `murmur-spitter-hero` through `post/murmur_lore.py`.

## The behemoth design sheet

Three directions for the biggest Murmur form (the Harrow, the Maw, the Bearer: design/behemoth/BEHEMOTH-SHEET.md), for
the owner to choose; not installed. `b/murmur_behemoth.js` builds them with the Murmur kit (`murmur_moleskit.js`) and
the body plan, palettes, face and Scuttler that `b/murmur_moles.js` now exports (its own renders are unchanged). The
sprite frame is 18 world units, drawn 6 tiles wide. `?c=harrow|maw|bearer`, `?pose=` (harrow: walk, rear, slam, fall,
emerge; maw: up, heave, erupt, sink; bearer: walk, draw, birth, fall, emerge), `?f=` walking frame, `?charge=` (default
0.9), `?hero=1&hi=1`, `?tod=`. Run from this folder:

```
for j in harrow:walk harrow:rear harrow:slam harrow:fall harrow:emerge maw:up maw:heave maw:erupt maw:sink \
         bearer:walk bearer:draw bearer:birth bearer:fall bearer:emerge; do c=${j%%:*}; p=${j#*:}
  ch=; case $p in fall|sink) ch='&charge=0.08';; esac
  node run.js out/beh "murmur_behemoth:::$c-$p:c=$c&pose=$p$ch" "murmur_behemoth:::$c-$p-n:c=$c&pose=$p$ch&tod=night"
done   # and the walking frame 3: <c>-walk-f2 with &f=2 (harrow, bearer)
node run.js out/beh 'murmur_behemoth:::hero-harrow-walk:c=harrow&pose=walk&hero=1&hi=1' ...   # the six hero shots the sheet lists
python3 compose_any.py out/beh <every name> --b1 5 --b2 15 --glow 1.2      # heroes: --b1 7 --b2 22
TERRAFALL_ART=../art python3 preview/behemoth_mock.py out/beh out/preview/beh   # scale line-ups, sieges, the Hollow's mound
python3 preview/behemoth_sheet.py out/beh out/preview/beh out/sheet
node preview/shoot.js out/sheet out/sheet/overview.html out/sheet/harrow.html out/sheet/maw.html out/sheet/bearer.html
```

## The Harrow (installed)

The game's Harrow (ART_GUIDE.md, Batch 31) is the sheet's direction A rendered with `c=harrow&game=1` (every pose
centred on the body like the walk, the slam's broken ground left to its own frame) and `px=1024` (composed to 512: it
is drawn 4.8 tiles across), hungry (`charge=0.3`). New for it: `pose=hurt`, `pose=bite`, `pose=die&f=0|1` (staggering,
toppling), `pose=emerge&f=0..2` (coming up), `pose=crater` (the crater alone) and `pose=cracks` (the slam's broken
ground alone); the walk takes half steps (`f=0, 0.5 … 3.5`: eight frames), its body dipping and rolling with them.
From this folder:

```
tools/render_harrow.sh out/harrow                 # every frame at every time of day, composed (--b1 6.4 --b2 20 --glow 1.4)
python3 tools/install_harrow.py out/harrow ../art # the WebP sprites and their glow images
```

## Installing the Hollow set, the tunnel exits, Reedcane and the survey stake (the stake since retired: Batch 20)

`tools/render_install.sh` renders everything the game uses from the two sets above (one job at a time), and
`tools/install_art.py [<game>/art]` writes it into the game's art folder as WebP (the Hollow's pieces drawn with the
ground get a day render for the sprite and a night render's glow pass for their `-glow` image). ART_GUIDE.md, Batch 16,
says how the game draws each piece.

## The Airship and the Mooring Mast

A design sheet for the Airship (a slow freight airship on a line between two Mooring Masts) and its mast, in three
directions for the owner to choose from; direction C is installed (see "In the game" below). `v=a` is the rigid freighter (a classic hull, containers in
pannier racks on its flanks, engine cars on outriggers) with the lattice mast; `v=b` the twin-hull lifter (eight
containers on a truss deck between two hulls) with the gantry (container crane) mast; `v=c` the armoured blimp (the Cargo
Plane's armour, four ducted lift fans) with the armoured pylon. Run from this folder:

```
for t in 0 1; do T=$([ $t = 0 ] && echo '#38d4ff' || echo '#ff5a6e'); for v in a b c; do
  node run.js out/set "airship::$T:$v$t:v=$v" "airship::$T:$v$t-n:v=$v&tod=night" "mast::$T:m$v$t:v=$v" "mast::$T:m$v$t-n:v=$v&tod=night"
done; done
for v in a b c; do node run.js out/set "mast::#38d4ff:dock-$v:v=$v&dock=1" "mast::#38d4ff:dock-$v-n:v=$v&dock=1&tod=night"; done
python3 compose_any.py out/set a0 a0-n a1 a1-n b0 b0-n b1 b1-n c0 c0-n c1 c1-n --b1 5 --b2 15
python3 compose.py out/set ma0 ma0-n ma1 ma1-n mb0 mb0-n mb1 mb1-n mc0 mc0-n mc1 mc1-n
python3 compose_any.py out/set dock-a dock-a-n dock-b dock-b-n dock-c dock-c-n
python3 preview/airship_mock.py out/set out/airmock            # the game-style pictures: cards, moored, colony, line-ups
python3 preview/airship_sheet.py out/set out/airmock <sheet folder>
```

- The airship is seen straight down, facing east, 30 world units across a 512 frame (building units: the pad's 10 are one
  tile), so the sheet draws it 3 tiles across and its hull runs about 2.5; its `dock` mark is the mooring cone's tip.
  Its shadow is its day render's alpha, softened (`airship_mock.py`), drawn down-sun like a plane's.
- The mast is a one-tile building (`B3D`, scale 1.4); its `head` mark is the mooring cup's rim, solved to 8 % from the
  image's top like the Ropeway's bull wheel. A moored ship is drawn with its `dock` mark on the mast's `head`.
- `dock=1` renders the mast and its airship together on open ground at the buildings' angle (1600 x 1000), to show what
  can't be seen from above; it is not a game sprite.

**In the game** (approved: direction C; ART_GUIDE.md, Batch 18). `tools/render_airship.sh` renders `airship@T` and
`mast@T` (`v=c`) for both teams at every time of day into `out/airship/<time>/` and composes them (the airship with
`compose_any.py --b1 5 --b2 15`, as the Cargo Plane; the mast with `compose.py`); then

```
python3 tools/install_airship.py [<game>/art]   # the sprites, their morning, evening and night sets, and airship-shadow
```

The airship scene also marks its four fans' hubs and rims (`fan0..3`, `fanrim0..3` in its geom.json), which the game's
spinning-blade overlay is drawn on (`AIRSHIP_ART` in `js/render.js`).


## The Maglev line

A design sheet for the Maglev line (IDEAS.md, "High-speed transit": an elevated guideway on pylons between two Maglev
Terminals, pods carrying goods at several times a Freight Train's speed), in three directions for the owner to choose
from. **Direction A is installed** (Nov 2026, with B's hazard chevrons on its pylon caps): `tools/render_maglev_game.sh`
renders its Terminal, pylon, fallen pylon, pods and guideway tile for both teams at every time of day, and
`tools/install_maglev.py` writes them into the game's art (ART_GUIDE.md, Batch 21); the game draws the line as the
mock-up below does (`drawMaglevs` in `js/render.js`). `b/maglev.js` takes `v=a|b|c` (A the Accord Phase 2 civic line in pale concrete, B the robots'
industrial freight line in steel lattice, C a half-height monorail on squat piers) and `c=terminal|pylon|pod|deck|scene`
(the Terminal on its pad, marks `head`/`dock`; a pylon with no pad, marks `head`/`foot`, `state=cut` for one shot down;
a pod straight down in a 10-unit frame, `load=0` empty; one tile of guideway straight down, running east; and a wide
presentation view at the buildings' angle, 1600 x 1000). Run from this folder:

```
sh tools/render_maglev.sh out/maglev                       # every piece, both teams, day and night, composed
TERRAFALL_ART=<game>/art python3 preview/maglev_mock.py out/maglev out/preview/maglev   # the game-style pictures
python3 preview/maglev_sheet.py out/maglev out/preview/maglev <sheet folder>            # the design sheet and its pictures
```

- Terminals, pylons and the cut pylon compose like buildings (`compose.py`); pods and deck tiles like the train cars
  (`compose_any.py --b1 3.5 --b2 11`, 512 to 256); the scenes with `compose_any.py` (to 800 x 500).
- The mock-up draws the guideway the way the sheet proposes the game should: a straight band of the deck tile from one
  Terminal's `head` to the other's, lifted the pylon's height (its `head` over its `anchor`) up the screen, its shadow
  down-sun on the ground, a pylon sprite every three tiles with its head on the band (shorter on high ground, as the
  Viaduct's piers are), and the pods turned to the line; a cut line is two bands with a gap.

## The Mass Driver and Catcher

The owner's look A, "Coil Ramp" (Nov 2026; IDEAS.md, "High-speed transit"), in `b/massdriver.js`. `c=driver` (the
default) is the Mass Driver, two tiles long on a 2 x 1 pad (`longPad` in `lib.js`, framed wide with
`frameCompoundOpts`: the pad's 20 units across 0.85 of the frame): a concrete ramp with buttresses carrying a coil-gun rail of eleven copper coil rings on steel
yokes up to a flared muzzle, a breech house with a hopper at its foot, capacitor banks along its flanks cabled up to the
yokes, a rack of sealed canisters; `dir=e|w|n|s` turns it (e/w lying east-west, n/s north-south; the game shows the end facing its
Catcher). Marks `breech`, `muzzle` and `c0`..`c10` (the coils' centres) let the game light the coils in sequence and send the canister
off the muzzle. `c=catcher` is the Catcher: a wide steel funnel cradle on an octagonal plinth, copper braking rings in
its throat, four magnetic arms on legs, `arms=open` (swung up and out) or `arms=closed` (swung in, the magnet heads
lit); mark `cradle`. The coils' inner bands and the magnet faces glow pale blue-white in the evening and night renders.
Run from this folder:

```
sh tools/render_massdriver.sh [out] [driver]   # 4 ways x 2 teams + the Catcher open and closed, every time of day (~8 min)
python3 tools/install_massdriver.py            # writes the WebP files into ../art, prints MD_FRAME and MD_ART
```

Both compose like buildings (`compose.py`); the game draws the Catcher as a `B3D` building (scale 1.4) and the
Driver by `MD_FRAME` (art-manifest.js: the scale and anchor the install prints). The coil sequence, arcs, guidance beam, canisters and their streaks are drawn in code
(`drawMassDrivers` in `js/render.js`), from the marks.

## The megastructures

The owner's look A for both (Nov 2026; IDEAS.md, "Megastructures"). `b/lance.js` is the Lance of Corvane: a 3 x 3 gun
pit on its own 30 x 30 pad (`longPad`, framed wide with `frameCompoundOpts`: the pad's 30 units across 0.62 of the
frame, so the barrel fits at every turn), in layers like the Flak Gun. `part=base` is the pit (an eight-sided berm with
the team band along its crest, the turntable race and an empty well, capacitor banks in the corners cabled in, a
coolant plant, a fire-control bunker, floodlights and transformers); `part=head&rot=k&n=16` is the gun on its turntable
deck alone, turned way k of 16 (0 east, clockwise), with no team colour, its barrel raised 11° with eight dark ceramic
charge rings and a Ring Crystal lens at the muzzle. Marks `breech`, `r0`..`r7` (the rings) and `muzzle`. `b/dome.js` is
the Shield Dome's 2 x 2 emitter on a 20 x 20 pad (a tower of field coils holding a crystal projector, six pylons round
it); the dome itself is drawn in code. Run from this folder:

```
sh tools/render_lance.sh [out]     # the pit and the emitter for both teams, the 16 heads, every time of day (~30 min)
python3 tools/install_lance.py     # writes the WebP files into ../art, prints LANCE_FRAME, DOME_FRAME and LANCE_ART
```

Both compose like buildings (`compose.py`). The game draws them by `LANCE_FRAME` and `DOME_FRAME` (art-manifest.js) over
the middle of their square, the head by the Lance's aim (`turretHead`); the charge rings, the beam, the trench and the
dome are drawn in code (`js/render.js`, the megastructures) from `LANCE_ART`.

## Arrival City

The owner's look A from the second sheet, Four Blocks round a Square (Nov 21 2026, replacing the Terraced Arcology;
IDEAS.md, "Megastructures"). `b/city.js` is a 4 x 4 building on its own 40 x 40 plaza (framed wide with
`frameCompoundOpts`: the plaza's 40 units across 0.64 of the frame; the sun's shadow camera widened to the whole
square): four panel blocks round a square. Its panel grids are textures on each block's faces (one canvas for the
wall, one for its windows' light). `state=down` is the battle-damaged City. `part=lit&tier=k` renders only tier k's
lights as glowing (in the glow pass): 0 the street and square, 1-3 the windows floor by floor (WELCOME HOME, the clock
and the Ring with the third), 4 the LED strips in white, 5 (with `state=down`) what still burns on the wreck. Every
other render has those lights off but the masts' red lights. Marks `clock`, `sign` and `stop`. Run from this folder:

```
sh tools/render_city.sh [out]     # the City and the damaged City for both teams at every time of day, the 6 light layers (~10 min)
python3 tools/install_city.py     # writes the WebP files into ../art, prints CITY_FRAME
```

The City composes like a building (`compose.py`); `install_city.py` blooms each tier's glow pass itself and writes it as
light to add (colour divided by alpha). The game draws them by `CITY_FRAME` (art-manifest.js) over the middle of the
square, and adds the lights tier by tier at dusk (`cityLights` in `js/render.js`).

## The Orbital Lift

The owner's look A, the Beacon Cable (Nov 2026; IDEAS.md, "Megastructures"). `b/lift.js` is the 3 x 3 anchor pad on its
own 30 x 30 pad, framed like the Lance (`longPad(30, 30)`, `frameCompoundOpts({ half: 15.12, width: 0.62, cy: 0.56 })`).
Only the pad is a sprite: the collar, its clamps, the cable's foot (a braided stub with its guide rails and the climber
dock), the winches, the control house and the floodlight masts. The rest of the cable rising up the screen, its climbers,
warning lights, shadow and fall are drawn in code (`js/render.js`, the Orbital Lift), from the cable's foot. `state=down`
is the Lift below 30% of its armor. Marks `foot` (where the game's beam starts) and `dock`. Run from this folder:

```
bash tools/render_lift.sh [out]   # the pad and the damaged pad for both teams at every time of day (~10 min)
python3 tools/install_lift.py     # writes the WebP files into ../art, prints LIFT_FRAME and LIFT_MARKS
```

The Lift composes like a building (`compose.py`). The game draws it by `LIFT_FRAME` (art-manifest.js) over the middle of
its square, and its cable from `LIFT_MARKS.foot` (`liftFoot` in `js/render.js`).

## The Sundering Ray

The owner's look B, the Piston Battery (Nov 2026; IDEAS.md, "Megastructures"; the plan for how it works there too).
`b/sunder.js` is the 3 x 3 Ray on its own 30 x 30 pad, framed like the Lance (`longPad(30, 30)`, `frameCompoundOpts({
half: 15.12, width: 0.62, cy: 0.56 })`). `part=base` is the pad and block with the bore tower, its ram bores and plate
sockets empty; `part=site&stage=1|2` its two construction stages; `part=ram&side=-1|1&e=0|1|2` a great ram alone at three
heights and `part=plate&k=0..5&e=0|1` a ram plate alone, seated or raised, each on the same frame with the pad hidden, so
the game lays them over the base and pumps them. Marks: `bore`, `top`, `stackW`, `stackE`, `ramW`, `ramE`,
`plate0`..`plate5`. Run from this folder:

```
bash tools/render_sunder.sh [times of day]   # 24 renders a time of day: base and stages for both teams, rams, plates (~12 min each)
python3 tools/install_sunder.py              # writes the WebP files into ../art, prints SUNDER_FRAME and SUNDER_MARKS
```

It composes like a building (`compose.py`). The game draws it by `SUNDER_FRAME` (art-manifest.js) over the middle of its
square and the glow, smoke, dust and its ripple from `SUNDER_MARKS` (`js/render.js`, the Sundering Ray).

## The Great Uplink

The owner's look A, the Dish Array (Nov 2026; IDEAS.md, "Megastructures"). `b/gup.js` is the 3 x 3 dish array on its
own 30 x 30 pad, framed like the Lift (`longPad(30, 30)`, `frameCompoundOpts({ half: 15.12, width: 0.62, cy: 0.6 })`):
the dish (a lathed paraboloid with a seam texture, ribs at the back, tilted a little north on an alt-az mount), its feed
tripod and horn, three small dishes, the control hut and the floodlights. `state=down` is the Uplink below 30% of its
armor. Marks `feed` (the horn, where the game's beam starts), `dish` (the bowl's middle) and `rim`, `rimL`, `rimR`,
`rimS` (its rim lights). The transmission (the glow, the beam, the ping and the jammed flicker) is drawn in code
(`drawGupSignals` in `js/render.js`). Run from this folder:

```
bash tools/render_gup.sh [out]    # the dish array and the damaged one for both teams at every time of day (~3 min)
python3 tools/install_gup.py      # writes the WebP files into ../art, prints GUP_FRAME and GUP_MARKS
```

The Uplink composes like a building (`compose.py`). The game draws it by `GUP_FRAME` (art-manifest.js) over the middle
of its square, and its signal from `GUP_MARKS` (`gupAt` in `js/render.js`).
## The Atmosphere Engine

The owner's look A, the Rain Tower (Nov 21 2026; IDEAS.md, "Megastructures"). `b/atmos.js` is the 4 x 4 cooling tower on
its own 40 x 40 pad, framed like Arrival City (`longPad(40, 40)`, `frameCompoundOpts({ half: 20.12, width: 0.62, cy:
0.66 })`, the shadow camera widened): the shell turned on a lathe, its column ring and air intake, the waist band and
team stripe, the throat and rim lamps, six fan drums, the control house. Nothing moves in the art. Marks `throat` (where
the game's plume rises), `band`, `bandL`, `bandR` (the waist band's front and ends) and `rimL`, `rimR` (the red lamps).
Run from this folder:

```
bash tools/render_atmos.sh [out]    # the Engine for both teams at every time of day (~6 min)
python3 tools/install_atmos.py      # writes the WebP files into ../art, prints ATMOS_FRAME and ATMOS_MARKS
```

The game draws it by `ATMOS_FRAME` (art-manifest.js) over the middle of its square, and the plume, its night light and
the rain from `ATMOS_MARKS` (`drawAtmos`, `drawAtmosPlumes` in js/render.js).

## The Deep Core

The owner's look A, the Headframe (Nov 21 2026; IDEAS.md, "Megastructures"). `b/deepcore.js` is the 3 x 3 winding tower
on its own 30 x 30 pad, framed like the Lift and the Uplink (`longPad(30, 30)`, `frameCompoundOpts({ half: 15.12,
width: 0.62, cy: 0.6 })`): the shaft collar, the red lattice tower and its sheave deck, the winding house, the conveyor,
three labelled hoppers, the depth gauge and the spoil heap. The plain render has no wheels; `part=work&f=k` is the two
wheels alone (`worklib.js`'s `workLayer`), turned k/8 of 60 degrees (six spokes, so 8 frames loop), drawn over it by the
game. Marks `shaft` (where the game's violet glow rises), `wheelL`, `wheelR`, `g1`, `g2`, `g3` (the gauge's lamps) and
`beacon`. Run from this folder:

```
bash tools/render_deepcore.sh [out]    # the tower for both teams at every time of day, and the 8 wheel frames (~8 min)
python3 tools/install_deepcore.py      # writes the WebP files into ../art, prints DEEP_FRAME and DEEP_MARKS
```

The Core composes like a building (`compose.py`). The game draws it by `DEEP_FRAME` (art-manifest.js) over the middle of
its square, the wheels on top, and its glow, gauge and floodlights from `DEEP_MARKS` (`drawDeep`, `deepLights` in
`js/render.js`).


## The last crude code drawings (ART_GUIDE Batch 65)

Four scenes hold the art for what the game drew crudely in code, each with the owner's pick and the other options
(`?v=a|b|c`): `b/maw.js` (the Horde's Maw round the level-3 Burrow, `c=burrow&s=3&v=b`, the buildings' 57-degree view
in a wide frame, `tod=` for its re-lit sets), `b/crude.js` (`item=tun|rwy|missile|bomb|crate|cargo|feed|armor`: tunnels,
runway, missiles and bombs, the loot crate, loose cargo, feed belts and train armour, straight down; its header lists the
parts), `b/bridgej.js` (the bridge kit's bends and junctions, `style=water|sky|rail&piece=j-<arms>`, `bridge.js`'s camera,
deck widths and grid so the joins meet the straight pieces) and `b/dead.js` (the Murmur dead, `c=swarmer|brute&d=a`).
`tools/render_crude.sh <work>` renders the picks and finishes them with `post/crude_fin.py` (bloom; `--glowlayer` the
additive `-glow` layers; `--teammask` the crate's lid mask) into `<work>/stage`; `tools/install_crude.py <work>/stage
../art` writes the game's WebP (sizes in its header; the tunnels' lamp glow brightened there).


## Bridges, track, pipes and the loot crate (ART_GUIDE Batch 78)

`blend/works_game.py` (Python with Blender's `bpy` module, not the browser) makes every piece in the game now:
`python works_game.py <out> all 0/1` renders all 114 (or `<k>/<n>` a share, to run several side by side; about 40 s a
piece on one core), `<out> <name> ...` some of them (`list` names them, `px=128` a quick look), `<out> install` writes the
WebP into `art/`. `blend/works.py` has the three looks the owner chose from. The scenes below made the art before.


## The rail track (ART_GUIDE Batch 66)

`b/railset.js` is the whole track tileset, straight down (10 units a tile, lit from the top left), in three looks
(`?v=a` "Ballast & centre rail", `b` "Slab track", `c` "Colony guideway", the owner's pick): `piece=straight|curve|tee|
cross|end|level|diag&q=0..3`, each turn rendered on its own so the light stays top-left (the game draws them unrotated).
The beauty pass is the piece; the glow pass is pure white on the power strip and the curbs' light lines and warm on the
buffer's lamps. `tools/render_rail.sh <work> [c]` renders all 21 pieces and finishes them with `post/rail_fin.py` (128 px;
the white parts as the `-strip` mask, the other lamps bloomed as `-glow`) into `<work>/stage`;
`tools/install_rail.py <work>/stage ../art` writes the game's WebP and removes the old single track images.


## The roads (ART_GUIDE Batch 67)

`b/roadset.js` is the whole road tileset, straight down (10 units a tile, lit from the top left), in three looks (`?v=a`
"Kerb & blacktop", the owner's pick, `b` "Track, blacktop & concrete", `c` "Colony grid"): `tier=road|asphalt|xl&piece=…
&q=0..3`, each turn rendered on its own so the light stays top-left (the game draws them unrotated); `piece=gantry&dir=ew|ns
&s=a|b` the sign gantry. The surface is one heightfield shaped from the piece's centre lines (a smooth union, so junctions
get fillets), coloured per pixel from where each point lies along and across its line; besides the beauty pass the scene
hands back masks at the render's size (`L.extra`): `mask` (what the piece covers), `strip` (the kerb's top, a pair's
barrier crest: the owner's colour at night), `verge` (the packed dust either side, tinted per biome) and `glow2` (the
cat's-eyes and studs). `tools/render_roads.sh <work> [a] [name regex]` renders the pieces (about 5 s each; 119 pieces and 4
gantries) and finishes them with `post/road_fin.py` (128 px; the piece with the kerbs' and barriers' shadows on the ground
kept see-through, the masks, the glow bloomed; a gantry's alpha as its `-shadow`, its lamps as `-lit`) into `<work>/stage`;
`tools/install_roads.py <work>/stage ../art` writes the game's WebP (Asphalt shares Road's masks; empty strips skipped).

## The White Hands (the Murmur's new look, not in the game yet)

`b/murmur_dark.js` (`v=mask&c=scuttler|brute|leech|spitter|sapper|harrow`, `a=` an action, `t=0..1`) and everything round it
in `whitehands/`: `suite.py` (every frame and its timing), `render.py`, `voices.js` (the noises), `medals/`, `page/` (the
preview page), `apply.py` (the swap) and `SWAP-MAP.md` (all that the swap touches).

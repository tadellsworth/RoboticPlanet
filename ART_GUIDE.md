# Terrafall art guide

Every building, bot, resource and ground tile now uses custom art (batch 1). Anything without an
image keeps a placeholder drawn in code, so art can still be added **one piece at a time**. The
remaining pieces are listed under [Batch 2](#batch-2-terrain-levels-and-goods-icons), [Batch 3](#batch-3-missiles-batteries-and-army-orders)
[Batch 4](#batch-4-fuel-farms-and-oil) and [Batch 5](#batch-5-robot-types-roads-and-ammo). To give every building a realistic 3D
industrial look, see [Batch 6](#batch-6-realistic-3d-industrial-buildings-a-full-restyle). For Colony wildlife, the Research Lab
and empty Silos, see [Batch 11](#batch-11-colony-wildlife-the-research-lab-and-empty-silos); for the Ropeway and Road Train,
[Batch 12](#batch-12-ropeway-and-road-train). The new defenses are in [Batch 14](#batch-14-bunker-disruptor-tower-and-mortar-pit), and
weapon effects, explosions and building collapses (muzzle flashes, tracers, smoke, bullet pockmarks, rubble) in
[Batch 15](#batch-15-weapon-effects-explosions-and-building-collapses). The Hollow's art, the Murmur's tunnels and the new Fiber
and Oil are in [Batch 16](#batch-16-the-hollow-the-murmurs-tunnels-and-new-fiber-and-oil-installed); the Airship and
the Mooring Mast in [Batch 18](#batch-18-the-airship-and-the-mooring-mast-installed); the Maglev line in
[Batch 21](#batch-21-the-maglev-line-installed); Fiber's Stalks as Lantern Cane, drawn in code, in
[Batch 34](#batch-34-fibers-stalks-as-lantern-cane-installed-drawn-in-code). The Barracks, the Rack Yard, is in
[Batch 47](#batch-47-the-barracks-the-rack-yard-installed); the train cars in
[Batch 49](#batch-49-train-cars-the-troop-car-and-the-tank-car-installed) and the Streamliner in
[Batch 50](#batch-50-the-streamliner-installed); the Refit Works' refit hall in [Batch 52](#batch-52-the-refit-works-installed).

This guide has three parts:

1. [How custom art plugs in](#1-how-custom-art-plugs-in)
2. [Style direction](#2-style-direction): cyberpunk industrial realism, plus a ready-to-paste brief for Claude Design
3. [The asset list](#3-the-asset-list): every image the game can use, in priority order, with a prompt for each

---

## 1. How custom art plugs in

1. Export the image as a **PNG with a transparent background** (SVG also works).
2. Put it in the `art/` folder, e.g. `art/buildings/smelter.png`.
3. Add one line to `art/art-manifest.js`:

   ```js
   const ART_MANIFEST = {
     smelter: 'buildings/smelter.png',
     lander: { src: 'buildings/lander.png', scale: 1.6 },   // scale = size in tiles
   };
   ```

4. Reload the game. That's it.

**Team colors.** You are cyan (`#38d4ff`) and the rival is coral red (`#ff5a6e`). For buildings and
bots you can either:

- make **one** image with neutral (white or gray) lights, and the game draws a colored team marker
  under it, or
- make **two** versions and register them as `smelter@0` (yours, cyan lights) and `smelter@1`
  (rival, red lights). This looks best for Warbots, Outposts and the Command Base.

If it's easier, just send the finished files to Claude Code and ask it to wire them in.

### Technical specs (all assets)

| | Buildings and bots | Command Base | Resources | Ground tiles |
|---|---|---|---|---|
| Canvas | 256 × 256 px | 512 × 512 px | 256 × 256 px | 128 × 128 px |
| Background | transparent | transparent | transparent | **opaque, seamless** |
| Subject fills | ~80% of canvas, centered | ~90%, centered | ~70%, centered | whole tile |
| On screen | 1 tile | 1.6 tiles | 1 tile | 1 tile |

- **Camera:** top-down, slightly tilted (a "three-quarter overhead" view at about 70°): you see mostly the
  roof, with a sliver of the front (south) wall. Keep every asset at the same angle.
- **Light:** from the top-left. Bake a soft shadow falling down-right into the image, kept within the canvas.
- **Bots face right (east).** The game rotates them to face where they walk, so draw them seen from
  directly above, nose pointing right.
- **Readable when small.** On a phone a tile is only 30–45 px wide. Use bold shapes and one strong emissive
  color per building, and avoid fine detail that turns to mush. Check each asset shrunk to 40 px.
- No text, no logos, no letters in the art.

---

### Day and night art

`art/tod/<morning|evening|night>/` mirrors the day art for every 3D sprite (same file names, canvases and anchors, only
re-lit), and `art/tod/shared/` holds the headlight overlays, the light pool and the kit's `time-of-day.json`. To re-lit a
new sprite: render its three versions, save them as WebP at the day file's size under the same path, and add its key to
`art/tod/tod-keys.js`. Sprites without them are color-graded in code, which works but has no lights.

### Sunsets and sunrises (drawn in code; no images)

The owner's ask (Nov 20 2026): lighting is a big part of the game's look, so the sunsets should be beautiful and a little
different per biome. `js/sunset.js` lays a render-only layer over the day-and-night light: no new art, nothing to
re-render. Corvane sets in the west and rises in the east (the evening shadows fall east), so the land is lit from that
side of the screen and falls into a cool shade on the far side. The grade is soft light (the land keeps its contrast:
nothing is washed pale), a color-dodge glow brightens the lit side's light tones, a multiply deepens the far side, and
over everything standing goes a lighter soft-light grade and the low sun's glare.

**The light dusk grade (Auto only).** On a slow device those full-screen blends cost about 25 ms a frame. On Graphics
Auto, when frames at dusk or dawn average over 33 ms across a second (or 1.4 times the day's, from 22 ms), or from the
start of the sunset where the day's frames already take 20 ms, `duskWatch` brings in a lighter grade, faded across in
1.5 s: one soft-light pass over the ground with the same three colors along the sun line (the `sun` made deeper and a
touch brighter on the sun's side for the color dodge's burn, the `tint` across the middle, the `shade` darkened beyond
for the multiply), no heat shimmer, and over everything standing one soft-light gradient from the `sun` into the `tint`
on the sun's half of the screen in place of the tint and the glare. Glints, haze, silhouettes, the Ring and motes stay.
It goes back to the full grade under 20 ms, a change at most every 6 s (longer after one undone at once). High and
Ultra always draw the full grade; Saver keeps its one flat pass. A new palette must read in both: check a biome's dusk
with `DUSK.liteOn = true; DUSK.lite = 1` too (`DUSK_LITE` holds the numbers). The grade's gradients are drawn from a
canvas a quarter of the screen's size, unsmoothed (`duskPaint`): keep them gentle (a step of a shade or more across
four pixels would show as blocks).

The rules a new biome's palette
should keep (`DUSK_BIOMES`: three stops, `sun`, `tint`, `shade`, for golden hour, fire and violet):

| Biome | Sunset | Touches |
|---|---|---|
| The Rust (red desert) | deep amber to blood red, violet shade | glowing dust, heat haze easing off, glints on the pools |
| The Long Grass (savanna) | amber to red, violet shade | acacias silhouetted, gold dust, heat haze easing off |
| The Shoals (tropical) | blazing orange, then pink and magenta | the sea's sheen and a path of glints toward the sun, palms silhouetted |
| The Bloom | teal on the sun's side, violet away from it: no warm light at all | its glow wakes before night, spores drift up catching the light, shafts |
| Greenreach (forest) | soft gold to rose | gold light shafts through the trees, pollen |
| Blackwater (swamp) | dusty pink to mauve | pink fog banks over the ground |
| Emberwood (autumn) | rich copper to plum | shafts, pollen |
| The Polar Caps | pastel peach and pink, long blue shade | ice glints in the air |
| Cinderlands (volcanic) | ember red fused with the lava | the lava glows up early, embers rising |
| Steamwells | gold to rose | steam plumes lit gold, shafts through the steam |
| Argos (the moon) | none: no air to redden the light | the evening's warm cast taken out (the ground goes colorless, the resources keep their colors: `duskResColour`), a hard terminator sweeping east to west in a minute |
| The Hollow | none: it's underground | |

**Long shadows (Nov 2026 redraw, waiting for the owner's approval):** with the sun low every building throws a long, soft
shadow away from it (east at dusk, west at dawn), from half again its height in the golden hour to about four times it
as the sun sets (`duskCastShadows`): its own art as a flat silhouette (made once per building and team), sheared along
the light, drawn in one third-size layer in the shade's color so crossing shadows don't double up. The plants throw
theirs too, up to about a tile long: the whole map's plant silhouettes (`duskSilBake`, now made in every biome with a
sunset) smeared along the light into the same layer. Not on Saver, Argos or the Hollow. The layer is laid over the
screen only around the patches that have shadow in them (worked out from each silhouette's drawn part and the tiles with
a plant), each patch with clear layer around it, and each silhouette is drawn cut to the box around its shadow, so it
looks exactly as before at a fraction of the cost (Nov 27 2026: drawing without the graphics chip, the whole-screen pass
and the silhouettes' empty corners were most of it). A new kind of shadow drawn into the layer has to mark where it
falls the same way (`duskCastShadows`), or it's cut off.

Dawn uses one cooler palette (violet, rose, pale gold) except the Bloom's own (violet, teal, mint), at about 60%
strength. The Ring shows as a faint pale arc low over the top of the view when zoomed out, after the land has gone
into shadow. Robots' drop shadows stretch and turn violet. Keep team colors, buildings and robots clear: the strong
grade goes on the ground, under the buildings, and the one over them is light and eases off zoomed far in.

## 2. Style direction

**Cyberpunk industrial realism.** A frontier mining colony on a dusty alien world, run entirely by
robots. Think heavy machinery that has worked through years of grit and storms: chunky, practical,
worn and dirty, lit by a few glowing neon accents.

- **Materials:** weathered gunmetal and graphite steel, scuffed paint, oxidized orange rust at seams,
  dust caked on lower edges, rubber hoses, bundled cables, bolted plates, vents and grilles.
- **Shapes:** chunky and modular: containers, cylinders, gantries, hazard-striped edges. Every building
  should be recognizable from its silhouette alone.
- **Color:** a muted, desaturated base (graphite, gunmetal, dusty ochre) with **one saturated emissive
  accent** per building (glowing lights, screens, a furnace mouth, energy cores). Team color lives
  in the lights.
- **Mood:** hard sci-fi realism with a neon edge. Grounded and believable, not cartoony, not toy-like.
- **Planet:** rust-ochre sandy ground, deep teal brine pools, dark brown rock plateaus, glowing
  teal fungal "stalk" plants and violet crystal formations.

### Brief to paste into Claude Design first

> I'm making sprite art for a mobile strategy game called **Terrafall**. Robots run a mining colony on a
> dusty alien planet. The style is **cyberpunk industrial realism**: weathered gunmetal and graphite machinery,
> rust, dust, cables and hazard stripes, lit by glowing neon accent lights. It should feel gritty and grounded,
> not cartoony.
>
> Every asset is a **single object seen from above at a three-quarter overhead angle (about 70°)**: mostly the
> roof, plus a sliver of the south-facing wall. Light comes from the top-left with a soft shadow down-right.
> Export each as a **256×256 PNG with a transparent background**, the object centered and filling about 80% of the
> canvas. No text or logos. Each one must still read clearly when shrunk to 40×40 px, so use bold silhouettes and
> one strong glowing accent color per object.
>
> Team lights: player version uses **cyan #38d4ff**, rival version uses **coral red #ff5a6e**. Keep every other
> color the same between the two versions.
>
> Keep all assets consistent in angle, lighting, scale and level of detail, as one matching set.

Then ask for each asset with the prompts below.

### Command Deck interface

The look of the whole game's interface: Contingency's screens (the globe, its panels and sheets, the Campaigns screen and
the new run) and, since the Command Deck in game, everything over a game too (the top bar, goal card, minimap, Army Group
cards, tools, messages, panels, selection bar, the pause menu and the screens over a game), and the main menu. A ship's
command deck seen in the dark: glass readouts over the planet.

- **The screens' dress.** A full screen (Missions, Records, Saved games, Replays, How to play, Lore, About, Welcome,
  Observer, Feedback, Settings, Pause, Statistics, Boosts) stands over a dimmed picture of a region, with a blinking
  light and a small coral line over a big coral-to-white title. `SCREEN_DRESS` in `js/ui.js` lists each one's line and
  region (`initDress`), and the rules are the last block of `style.css`. Over a running game the picture stays off, so
  the map shows. The shared pieces: `.dx-bar` (a thin progress bar), `.dx-gem` (a numbered diamond), `.dx-none` (an
  empty list's picture and words). A new full screen gets a line in `SCREEN_DRESS`; an empty list says what will be
  there and how to get it. A side panel on a desktop is only as tall as what's in it.
- **Two accents.** The game is the **coral Command Deck**: the main menu, its Custom Game setup, and everything in and
  over a game wear the app icon's coral (`#ff6b4a`, peach `#ffb08f`, warm white `#fff1ec` text, quiet text `#b4b9c9`,
  deep navy panels `rgba(12, 17, 30, 0.94)`, dark ink `#2a0d06` on coral). **Contingency is blue**: its globe and screens
  (`#screen-contingency`, `.cg-*`) keep the cyan Command Deck below, tinted by the player's callsign. Alarm red in the
  coral game is a magenta-red, `#ff4d8a` (a crimson `#d1205a` under white text), so a danger never reads as the accent;
  the Missions' light there is cyan `#38d4ff`, the one cool color, so it stands out from everything coral. Amber stays
  the Daily and Weekly Planet's (the Weekly half warmed with coral: it is the harder one) and warnings', violet the Murmur's. Player and team colors on the map are untouched.
- **The main menu** (M2, the cinematic Command Deck): Ithaca I large in the middle, lit from the front by Corvane behind
  its left limb; the TERRA/FALL title top left in the icon's gradient (`#fff6ec` → `#ffb08f` → `#ff6b4a`, clipped to the
  text, a soft coral glow, never dimmed); one console docked along the bottom with Play as its coral cell; a bracketed
  rail on the right; a ticked ring and the planet's name on a leader line. Custom Game: a large preview
  beside the few choices most people make, and Advanced in their place, every tweak in four columns; Start docked, and the bar beside it says what an option does. The same brackets,
  scanlines, Chakra Petch labels and monospace readouts as below, in coral.

- **Palette.** Panels `rgba(5, 12, 20, 0.9)` (near opaque: no backdrop blur, for speed), text `#e3f4fb`, quiet text
  `#93b4c4`. Accents in the player's callsign color, `--c` (COBALT `#38d4ff`, RUBICON `#ff5a6e`, VIRIDIAN `#5be06c`,
  TYRIAN `#b36bff`): the panel hairlines, the corner brackets, section headings, lit diamonds and the primary button
  (dark ink `#031620` on it). Fixed meanings: amber `#ffc457` for warnings and charged weapons, green `#7ee08a` for
  income, violet `#c58cff` for the Murmur, yellow `#ffdc78` for orders, alarm red `#ff5a6e` for a battle.
- **Panels.** Square corners, a 1 px border in the accent at 20%, a 14 × 2 px bracket on each corner in the full accent,
  faint scanlines every 3 px, and a soft drop shadow. Rows inside are split by dashed hairlines. A faint 48 px grid and
  a vignette lie over the globe, and a ticked orbit ring around it.
- **Type.** Labels, headings and buttons in **Chakra Petch** (600 and 700, bundled in `style.css` as a 20 KB latin
  subset, OFL), labels uppercase with wide tracking (0.14 to 0.16 em). Numbers, logs and readouts in the system
  monospace (`ui-monospace`, SF Mono, Menlo, Consolas). Body text in the system sans.
- **Marks.** Status lights (8 px glowing dots), diamonds for Uplinks and stars, short bars for levels, segments for
  meters. Buttons are square, uppercase, at least 44 px tall, with a 2 px white focus ring.
- **In game.** Over the bright, busy map the panels are a touch more solid (`rgba(6, 12, 19, 0.94)`, with a 1 px dark
  outer line to lift them off it) and the accent is coral whatever your color (cyan before Nov 24 2026); your callsign,
  first in the top bar, wears your color. Brackets 14 × 2 px on a computer, 9 × 1 px on a phone. Labels over panel names have a status light
  (coral, amber for standby, magenta-red over a rival's building). The Missions' light is cyan (`#38d4ff`), an outline
  and a soft glow, so it never reads as a selected (coral) button. Army Group badges are diamonds, health a segmented bar. A building's setting badges sit on its top corners on a dark disc: priority and storage arrows top left, and Work under fire top right (an amber hard hat in an orange ring, `drawUfMark`).
- **The top bar holds still.** On a computer it is one row 40 px high that never wraps and never changes size as the
  numbers move: each goods counter is three digits wide whatever it holds, in tabular figures; the rate a minute sits
  small under the number, out of the flow; a shortage is a small magenta-red dot inside the counter's top right corner
  (and its ring), never a dot over the bar's edge. Short of room it gives up, in order, the rates (still in the counter's
  tip), the callsign block and the gaps (below 1600 px), then takes two fixed rows of seven (below 1270 px). Where the readouts would still meet, at any width (all fourteen
  goods, stocks of four digits, a season's chip), it takes the same steps by itself, your local time going before the
  second row and the season and buttons shrinking last (`fitTopbar`), and stays there. A new readout goes in the clock's second line if it can, not in a chip of its own
  (Moving night's countdown: `nightLine`). Panels dock
  under the bar, never over its buttons. Coral in a list is for what needs you or is under way (the bot being built);
  a plain status ("none queued") is quiet gray.
- **Panels and screens fit the screen.** On a computer a long panel goes wider and lays out in two columns (three on a
  very wide screen); Missions, Statistics and the end of a game spread across the width rather than down it. Lists are
  compact: one line a row, small controls side by side (44 px tall to tap; under a mouse on a computer, 30 to 34 px).
  A panel's name line stays pinned at the top while the rest scrolls, its main buttons (Pause, Move, Dismantle) at
  the bottom, both on the solid panel color with a hairline; a long description or hint shows two lines and a small
  coral **More**. Build's All is one wide panel of compact two-line cards (icon 28 px, name, then cost and how many
  you have) in columns under the tab names; Missions and Keys flow down four or five columns. Phones keep one column.
- **The sealed orders' icons** (`CG_ICONS`, js/contingency-orders-ui.js) are drawn in code: strokes 1.8 wide on a 24 by 24
  field, round ends, no fill, in the callsign's color on a 40 px tile. An order open now is headed in amber
  (`--cg-warn`, the panel's color for what waits on you); the two to pick from are radio cards, the one marked in the
  callsign's color; a sealed order is a gray lock.
- **Contingency's setup screens** (New campaign, Campaigns, Replace a campaign; `js/contingency-setup.js`). The planet is the
  picture: whole, undimmed, large on the right, no grid or vignette over it, its night side rimmed with a crescent of the
  callsign's light (white at the very edge) and the same color thrown softly on the sky behind it. The deck on the left is
  720 design px wide at 1600 × 900 and never reaches the globe. One loud thing: the picked callsign's name, 112 px Chakra
  Petch, white falling to its color with a hard line across the middle, over its emblem at 200 px and a ghost of it at 13%
  in the corner. The unpicked emblems stand dimmed (a still `saturate` and `brightness`), their color a short bar on top
  that opens to the full width when picked. Difficulty is five steps that rise, lit up to the one picked. The start is the
  only solid block of color: two cut corners, the emblem as its seal, one sweep of light on hover. Campaign cards: a 4 px
  bar and a wash of the callsign's color, ticked gauges for the year and the territories; only the card the globe is
  showing has a solid Continue. A callsign's plates carry a 3 px bar of its color, the weakness an amber one; the bar under
  them (**Sealed orders**) opens the dossier, a drawer on solid #060e17 like Advanced, its orders a row each, icons in the
  callsign's color. Motion is transforms and opacity only. The start's show: the seal lifts to the middle
  (0.44 s), cracks and bursts at 0.52 s, the order is read over the planet as it flies home, a reticle closes on the home
  and the bars slide in (2.3 s in all).
- **Where it lives.** The Contingency block of `style.css` (`#screen-contingency`, `.cg-*`), and the markup in
  `index.html` (`#screen-contingency`) and `js/contingency-ui.js`; in game, the "Command Deck in game" block at the end of
  `style.css` (all under `body.deck`, which `index.html` sets) and the few lines of markup README.md lists.

---

## 3. The asset list

Make them roughly in this order. The first few change the look of the game the most.

### Priority 1: what you see constantly

| Key | What it is | Prompt for Claude Design |
|---|---|---|
| `lander@0`, `lander@1` | Your main base and the rival's: the landing craft (512×512, `scale: 1.6`) | A large octagonal landing craft that has set down on four splayed hydraulic landing legs. Heavy armored hull plates, scorch marks from re-entry, cargo hatches on the sides, and a glowing team-color energy core dome in the center. Make it the most important-looking object in the game. 512×512. |
| `worker@0`, `worker@1` | Worker bot: carries goods, builds, runs buildings | A small, sturdy utility robot seen from directly above, facing right: a compact rounded body on treads or four small wheels, a cargo cradle on its back, one glowing team-color sensor eye at the front. Chunky and friendly-looking but worn. |
| `warbot@0`, `warbot@1` | Combat bot | An aggressive, low-slung combat robot seen from directly above, facing right: an arrowhead or wedge-shaped armored chassis, twin forward weapon barrels, team-color glowing armor seams and visor. Clearly more dangerous than the worker. |
| `ground` | Basic sand tile (128×128, **seamless, opaque**) | A seamless top-down texture of rust-ochre alien sand and packed dust with small pebbles and subtle wind ripples. Low contrast so buildings stand out on it. |
| `stalk` | Fungal plants, harvested for Fiber (no longer an image: Lantern Cane, drawn in code, [Batch 34](#batch-34-fibers-stalks-as-lantern-cane-installed-drawn-in-code)) | A small cluster of 2–3 alien fungal stalks seen from above: thin dark-teal stems topped with glowing mint-teal bulbous caps, slightly bioluminescent. |
| `boulder` | Rocks, quarried for Stone (each biome's own since [Batch 64](#batch-64-boulders-ore-and-crystal-for-every-biome-installed)) | A cluster of 2–3 pale gray weathered boulders with cracks and dust, seen from above. |
| `ore` | Ore vein, mined for Ore | A jagged chunk of near-black rock seamed with glowing molten-orange metallic veins, seen from above. |
| `crystal` | Crystal cluster, tapped for Crystal | A cluster of 3 tall hexagonal violet crystals jutting from the ground at angles, faintly glowing from inside, seen from above. |

### Priority 2: the production buildings

| Key | What it does | Prompt for Claude Design |
|---|---|---|
| `harvester` | Cuts stalk plants for Fiber | An industrial harvesting station: a squat machine shed with a big circular cutting saw on an arm and a hopper of chopped green fiber. Accent light: teal. |
| `quarry` | Breaks boulders into Stone | A rock-crushing station: a heavy crusher with a hydraulic hammer, a conveyor and stacked cut stone blocks. Accent light: white or amber. |
| `mine` | Digs Ore | A mine head: a reinforced shaft entrance with a drilling rig on a gantry above it and an ore cart. Accent light: molten orange. |
| `tap` | Extracts Crystal | A crystal extraction rig: a pylon with clamps and pipes clamped around a violet crystal, with energy conduits. Accent light: violet. |
| `smelter` | Turns Ore and Fiber into Alloy | A blast furnace building: a squat furnace with a glowing orange mouth, a tall soot-stained chimney stack, and ingot molds. Accent light: orange-hot glow. |
| `fab` | Turns Crystal and Alloy into Chips | A clean-room chip fabrication module: a sealed box with ventilation units, a glowing lime-green circuit pattern on the roof and cooling fins. Accent light: lime green. |
| `foundry` | Builds new robots | A robot assembly factory: a large hangar with an open bay door, robotic assembly arms visible inside, and a gear emblem on the roof. Accent light: ice blue. |

### Priority 3: the rest

| Key | What it does | Prompt for Claude Design |
|---|---|---|
| `outpost@0`, `outpost@1` | Military tower: expands territory, holds Warbots | A fortified round watchtower/bunker with a sensor mast and a team-color banner or beacon light on top, armored slits around the base. |
| `turret@0`, `turret@1` | Defense: shoots enemy bots | A rotating energy turret on an armored circular base, with a long barrel pointing right and team-color glowing coils. (The game rotates it to aim, so the barrel must point **right**.) |
| `depot` | Storage warehouse | A storage depot: stacked shipping containers and crates under a gantry crane, with hazard stripes on the ground. |
| `grower` | Plants new stalk plants | A greenhouse/hydroponics dome with misting nozzles and rows of glowing teal seedlings inside. |
| `site` | A building under construction | A construction site: a square foundation pad with scaffolding, a small crane arm, hazard tape and a few stacked materials. Neutral colors. |
| `water` | Brine pool tile (128×128, **seamless, opaque**) | A seamless top-down texture of deep teal-blue alien brine water with faint ripples and mineral sheen. |
| `rock` | Rock plateau tile (128×128, **seamless, opaque**) | A seamless top-down texture of dark brown cracked rock plateau, rough and impassable. |

### Batch 2: terrain levels and goods icons

The first 27 images are done and installed (sources are in `art/source/`). The game has since gained
**terrain levels** (cliffs, slopes and a buildable Ramp) and the goods icons became swappable, so these
are the remaining pieces. Use the same brief as before.

| Key | Size | What it is | Prompt for Claude Design |
|---|---|---|---|
| `ramp` | 256×256, transparent | Build-menu icon and construction site for the Ramp | A short stepped ramp cut into a rock ledge, seen from above: sandstone steps rising toward the **top** of the image, rough rock walls on both sides, a few hazard-striped edge markers. Same angle and light as the buildings. |
| `slope` | 128×128, **opaque** (installed: 256×256, see-through, Batch 57) | The ground tile of a finished slope between two levels | A square ground tile showing a worn dirt-and-stone ramp rising toward the **top** of the tile: graded steps or tire-packed switchback ruts, lighter at the top (higher), darker at the bottom, low rock edges along the left and right sides. Must sit naturally between the sand ground tiles. |
| `cliff` | 128×48, **opaque** (installed: the Red desert's, Batch 57) | The rock wall you see where higher ground drops to lower ground (stretched along the cliff) | A horizontal strip of layered sedimentary rock wall seen face-on: dark rust-brown strata, small cracks and loose stones, darker at the bottom where it meets the ground. Must tile seamlessly left to right. |
| `icon-fiber` | 64×64, transparent | Fiber, in the top bar and menus | A small bundle of glowing teal plant fiber, tied. Bold, simple silhouette. |
| `icon-stone` | 64×64, transparent | Stone | Two stacked pale gray cut stone blocks. |
| `icon-ore` | 64×64, transparent | Ore | A dark rock chunk with glowing molten-orange veins. |
| `icon-crystal` | 64×64, transparent | Crystal | A single violet hexagonal crystal, faintly glowing. |
| `icon-alloy` | 64×64, transparent | Alloy | A stack of two brushed blue-steel ingots. |
| `icon-chip` | 64×64, transparent | Chip | A small lime-green circuit chip with pins on all sides. |

For the six icons: they show at 16 px, so make them flat-ish, bold and high-contrast, with a thin dark outline.
They can be less detailed than the buildings.

### Batch 3: missiles, batteries and army orders

New buildings, a new good and two new map markers. Same brief and angle as batch 1.

| Key | Size | What it is | Prompt for Claude Design |
|---|---|---|---|
| `charger` | 256×256, transparent | Fuel Station: bots recharge their batteries here | A compact charging bay seen from above: four docking pads around a central power pylon with heavy cables, glowing green charge indicators and warning stripes. |
| `munitions` | 256×256, transparent | Missile Factory: builds Missiles from Alloy, Chips and Fuel | A small armored missile factory seen from above: a blast-proof assembly hall with a half-built missile on a cradle, a loading crane and hazard markings. Accent light: amber. |
| `silo@0`, `silo@1` | 256×256, transparent | Missile Silo (team versions) | A round armored missile silo seen from above: a heavy split blast hatch, partly open, with a missile nose cone visible inside, launch-rail lights in the team color, scorch marks around the rim. |
| `missile` | 128×128, transparent | A missile in flight (drawn facing **right**; the game rotates it). Installed in Batch 65 as team art, `missile@0`/`@1` | A sleek missile seen from directly above, nose pointing right: gray body, yellow warhead band, small fins, and a short bright exhaust flame at the tail. |
| `rally` | 128×128, transparent | Your rally flag where warbots hold an area | A small planted marker flag on a metal pole, cyan #38d4ff banner with a chevron symbol, a little tripod base. |
| `icon-warhead` | 64×64, transparent | Missile, in the top bar | A single small missile pointing up, gray body with a yellow nose band. Bold, simple, thin dark outline. |

### Batch 4: Fuel, farms and oil

Fuel Stations now burn Fuel, grown at a Bio Farm or refined from oil. Same brief and angle as batch 1.

| Key | Size | What it is | Prompt for Claude Design |
|---|---|---|---|
| `farm` | 256×256, transparent | Bio Farm: a worker plants and harvests energy crops | A compact agri-bot station seen from above: a seed hopper and a small greenhouse dome with grow lights, a pink fuel tank with hoses, and a robotic arm folded at the side. Accent light: magenta #ff5c8a. |
| `pump` | 256×256, transparent | Oil Pump, built on top of an oil seep | An industrial pumpjack seen from above at a slight angle: a nodding beam on an A-frame over a wellhead, black oil stains on the pad, yellow hazard paint on the beam. |
| `refinery` | 256×256, transparent | Refinery: Crude → Fuel | A small refinery: two round storage tanks (one rust-brown for crude, one magenta for fuel) joined by pipes, a short distillation column and a flare stack with a small flame. |
| `fueltank` | 512×512, transparent (3D, rendered here) | Fuel Tank: storage for Crude and Fuel, an oil bloc's hub | Three white domed storage tanks with crude-stained feet in a low concrete containment bund, a pipe manifold and a small pump house, team bands and roof beacons. |
| `crop` | 128×128, transparent (installed: 256×256 with `crop-glow`, Batch 57) | Energy crop on fertile soil (drawn smaller while it ripens) | A small row of alien crop plants seen from above: green leafy stems topped with glowing pink energy pods. |
| `oil` | 128×128, transparent | Oil seep | A dark, glossy pool of crude oil seeping out of cracked sand, with an oily rainbow sheen and a few bubbles. |
| `fertile` | 256×256, seamless (installed: 512×512, one for each biome, Batch 57) | Fertile soil (one image spans 4×4 map tiles) | Dark, rich tilled soil seen from directly above, with straight furrows running left to right and a hint of green moss. Must tile seamlessly. |
| `oneway` | 64×64, transparent | Arrow painted on a one-way path (pointing **right**; the game rotates it) | A bold road-marking arrow pointing right, off-white paint with a slightly worn edge. |
| `icon-crude` | 64×64, transparent | Crude, in the top bar | A small black oil drop with a brown rim highlight. Bold, simple, thin dark outline. |
| `icon-fuel` | 64×64, transparent | Fuel, in the top bar | A small magenta fuel cell or canister with a white highlight. Bold, simple, thin dark outline. |

### Batch 5: robot types, roads and ammo

Three specialist robots, four buildings and three goods. Make each robot in both team versions (`@0` cyan, `@1` red),
same angle and scale as the Worker: seen from above, facing **right**. Until they exist, the game draws the Worker
with a small colored badge (amber crate, green leaf, yellow stripe).

| Key | Size | What it is | Prompt for Claude Design |
|---|---|---|---|
| `hauler@0`, `hauler@1` | 256×256, transparent | Hauler: a transport bot that carries two goods | A low, wide cargo robot seen from above on four chunky wheels, with an open cargo bed and two crates strapped in, team-color stripes along the sides. |
| `agribot@0`, `agribot@1` | 256×256, transparent | Agribot: a farm robot | A compact farm robot seen from above on tracks, with a seed hopper on its back, a small planting arm and green indicator lights, team-color accents. |
| `paver@0`, `paver@1` | 256×256, transparent | Paver: a road crew robot | A small road-crew robot seen from above with a hot tar spreader at the back, yellow-and-black hazard stripes and an amber warning beacon, team-color accents. |
| `kiln` | 256×256, transparent | Cement Works: Stone → Cement | A cement plant seen from above: an angled rotary kiln drum, a short chimney with a wisp of dust, and stacked gray cement sacks. |
| `tarworks` | 256×256, transparent | Asphalt Plant: Crude + Stone → Asphalt | An asphalt plant: a black insulated tar tank over a glowing burner, a stone hopper and a mixing drum, dark stains on the pad. |
| `roadworks` | 256×256, transparent | Roadworks: lays asphalt on paths | A road maintenance yard: a parked yellow road roller, cones and a small crew shed with a striped barrier. |
| `armory` | 256×256, transparent | Ammo Plant: Alloy + Stone → Ammo | A compact armored ammunition press with brass shell casings on a conveyor and an amber hazard light. |
| `icon-cement` | 64×64, transparent | Cement, in the top bar | A small gray cement sack. Bold, simple, thin dark outline. |
| `icon-asphalt` | 64×64, transparent | Asphalt, in the top bar | A small dark tar block with a glossy highlight. Bold, simple, thin dark outline. |
| `icon-ammo` | 64×64, transparent | Ammo, in the top bar | Three brass bullets side by side. Bold, simple, thin dark outline. |

### Batch 6: realistic 3D industrial buildings (a full restyle)

This batch redraws **every building** as a realistic, 3D-rendered industrial model seen from a high three-quarter
angle, so buildings look solid and tall instead of flat. They are our own designs; the brief below sets the
look. Do them in one Claude Design chat so camera, lighting and scale stay consistent.

**How to work through it**

1. Paste the **style brief** below first.
2. Make the **Smelter** first and check it in the game before doing the rest. It is the "style anchor".
3. For every other building, paste its prompt and add: *"Same camera angle, lighting, materials and scale as the
   Smelter."*
4. Export each one as a 512×512 PNG with a transparent background, named as listed (for example `smelter.png`,
   `outpost@0.png`), and send them over in a zip. Claude Code will register them in the manifest with the right
   size for each.

**Style brief (paste this first)**

```
I'm making building sprites for Terrafall, a mobile colony-logistics strategy game on a dusty orange-brown alien
planet. Every building should look like a realistic, pre-rendered 3D industrial model: like a detailed miniature
photographed in warm sunlight. Each one is a compact robotic industrial facility standing on a square concrete
and steel foundation pad.

Camera: a high three-quarter view looking down at about 55-60 degrees, square-on to the viewer (not turned to a
diagonal), so the roof and the front face are both visible. Use exactly the same camera for every building.

Lighting: warm sun from the top-left, soft ambient fill, a short soft shadow falling down-right onto the pad. No
shadow beyond the pad.

Materials: weathered painted steel in gunmetal, warm grey and faded off-white; ribbed and riveted panels;
concrete; pipes, ducts, vents and cable runs; catwalks with railings; yellow-and-black hazard stripes; a little
dust and rust on the edges. Each building has one accent light colour that matches what it makes; I'll give it
with each building.

Format: 512x512 PNG with a transparent background. The foundation pad sits on the bottom edge (about 4% margin)
and spans about 75% of the width; the structure rises upward from it, and nothing touches the top or the sides.
No ground around the pad, no text, no logos, no people or robots.

Readability: it is shown at about 50 pixels wide on a phone, so give it a strong, distinctive silhouette, chunky
forms, clear contrast between lit and shaded faces, and a few large details rather than many tiny ones.
```

**Team colors.** The Command Base, Outpost, Pulse Turret and Missile Silo need two versions: `@0` with cyan `#38d4ff`
accents (lights, flags, stripes) and `@1` with red `#ff5a6e` accents, everything else identical. Ask for the second
one with: *"Same image, but change every cyan accent to red #ff5a6e."* Every other building is a single version;
the game adds a thin team-colored bar under it.

**Size on the map** (Claude Code sets this in the manifest; listed so the proportions look right): the Command Base is
the biggest, about 1.9 tiles wide; the Foundry, Refinery, Missile Factory, Outpost and Missile Silo are large, about
1.5; most production buildings about 1.35; the Fuel Station, Repair Station and Pulse Turret about 1.25. Keep these proportions
between images too: a Fuel Station should look smaller than a Foundry.

**The buildings**

`smelter.png` (make this first)
```
A smelter: a squat brick-lined furnace with a glowing orange mouth, a tall chimney with a faint heat haze, an ore
hopper on one side and a stack of pale blue alloy ingots on the other. Accent colour: orange furnace glow.
```

`lander@0.png` and `lander@1.png` (the Command Base; the files keep the old name)
```
The colony's Command Base, the biggest and most important building: a fortified command center built around the
landing craft that brought the colony down. A thick, low octagonal wall of armoured concrete and riveted steel
plating runs around the whole pad, with a squat round bastion at each corner topped by a small twin-barrelled gun.
Inside the walls rises a stepped, heavily armoured command block (the old landing craft, its legs sunk into the
concrete and plated over) with a slanted band of glowing team-coloured windows and a tall communications mast
with a radar dish and a beacon light on top. A heavy blast gate in the front wall stands half open over a short
ramp, flanked by concrete barriers and yellow-and-black hazard stripes. In the courtyard between the wall and the
command block: a row of three charging docks with glowing cells, stacked supply crates and a few fuel drums.
Team-coloured lights run along the top of the wall. It should look like a stronghold, not a spacecraft.
Team colour: cyan #38d4ff.
```

`harvester.png`
```
A harvesting station: a compact shed with an articulated cutting arm and a conveyor feeding a hopper of bundled
teal-green plant fibre. Accent colour: teal #3fd8a6.
```

`quarry.png`
```
A stone quarry rig: a jaw crusher with an intake chute, a short conveyor, and pallets of cut grey stone blocks.
Accent colour: warm white work lights.
```

`mine.png`
```
An ore mine head: a steel headframe tower with a winch wheel over a shaft, an ore skip, and a heap of dark ore
with glowing orange flecks. Accent colour: orange #ff8a3d.
```

`tap.png`
```
A crystal extraction station: a drilling rig with a cluster of insulated probes and a glass-walled containment
tank holding violet crystal shards. Accent colour: violet #b98cff.
```

`fab.png`
```
A clean-room chip fabrication plant: a sealed white-and-grey building with ribbed air handlers on the roof, a
small loading door and a lime-green status light strip. Accent colour: lime #c8f05a.
```

`foundry.png`
```
A robot factory: a large hangar with a wide roll-up door, a robotic assembly arm visible inside, and a gantry
crane across the roof. A little bigger than the other production buildings. Accent colour: sky blue #8ec3e6.
```

`grower.png`
```
A plant nursery: rows of seedling trays under a small arched greenhouse frame, a water tank and a seed-sowing arm.
Accent colour: soft green.
```

`farm.png`
```
An agricultural station: a hydroponic greenhouse with grow lights, a harvesting gantry, and a pink fuel tank with
pipes. Accent colour: magenta #ff5c8a.
```

`charger.png`
```
A robot charging bay: a central power pylon with heavy cables running to four charging cradles on the pad, green
charge indicator lights and a small transformer box. Smaller than the factories. Accent colour: green #7ee08a.
```

`pump.png`
```
An oil pumpjack: a nodding beam on an A-frame over a wellhead, a counterweight, a short pipe to a storage drum, and
dark oil stains on the pad. Accent colour: amber.
```

`refinery.png`
```
A compact refinery: a tall distillation column with ladders, two round storage tanks (rust-brown for crude,
magenta for fuel) joined by pipes, and a small flare stack with a flame. Accent colour: magenta #ff5c8a.
```

`kiln.png`
```
A cement plant: an angled rotary kiln drum on rollers, a tall preheater tower, a storage silo and stacked grey
cement sacks. Accent colour: pale grey-blue #a9b4c2.
```

`tarworks.png`
```
An asphalt plant: a black insulated tar tank over a burner with an orange glow, a stone hopper, a mixing drum and
dark tar stains. Accent colour: amber.
```

`roadworks.png`
```
A road maintenance yard: a small depot shed, a parked yellow road roller, stacked traffic cones and a striped
barrier. Accent colour: yellow #ffcf4a.
```

`depot.png`
```
A storage depot: an open-sided steel warehouse with stacked crates and barrels and a loading bay. Accent colour:
warm white.
```

`outpost@0.png` and `outpost@1.png`
```
A fortified outpost: a round armoured bunker with sloped walls, firing slits, floodlights, and a tall antenna mast
flying a team-coloured flag. Team colour: cyan #38d4ff on the flag and lights.
```

`turret@0.png` and `turret@1.png`: see **Turrets that turn** below; this is the base only.

`armory.png`
```
An ammunition plant: an armoured press building with a conveyor carrying brass cartridges, ammo crates stacked by
the door and an amber warning light. Accent colour: brass #e8c39e.
```

`munitions.png` (the Missile Factory)
```
A missile assembly hall: a long armoured hall with an open bay showing a half-assembled missile on a cradle, a
gantry crane and hazard markings. Accent colour: amber #ffcf4a.
```

`silo@0.png` and `silo@1.png`
```
A missile silo: a round reinforced launch pad set into a raised concrete collar, split blast doors half open
showing a missile nose cone, and team-coloured launch lights around the rim. Team colour: cyan #38d4ff.
```

`repair.png` (the Repair Station)
```
A robot repair bay: an open-sided service shed with three repair cradles on the pad, a robotic welding arm
with a bright spark, a rack of spare plating and a small crane hoist. Smaller than the factories, about the size
of the Fuel Station. Accent colour: orange #ff9a3c.
```

`site.png` (a construction site)
```
A construction site: a square foundation pad with scaffolding, a small crane, stacked building materials and
hazard tape. No finished building. Accent colour: yellow hazard stripes.
```

**Turrets that turn**

A 3D turret can't simply be spun like a flat picture: the lighting and the angle would turn with it and look
wrong. So the turret is made in two layers, and the game swaps the head image as it aims:

- a **base** that never moves: `turret@0.png` (cyan) and `turret@1.png` (red)
- a **gun head** drawn facing **8 directions**: `turret-head-0@0.png` … `turret-head-7@0.png`, plus the same eight
  with red accents as `turret-head-0@1.png` … `turret-head-7@1.png`

In the game the head turns at a steady speed (about 140° a second), only fires once it's lined up, and slowly
sweeps back and forth when there's nothing to shoot at. With 8 directions it steps every 45°; for smoother turning
you can make 16 directions instead (`turret-head-0` … `turret-head-15`, 22.5° apart) and the game uses them
automatically.

The 8 directions, numbered clockwise as seen on screen:

| Number | Gun points |
|---|---|
| 0 | right |
| 1 | down-right (toward the viewer, to the right) |
| 2 | straight down (toward the viewer) |
| 3 | down-left |
| 4 | left |
| 5 | up-left (away from the viewer, to the left) |
| 6 | straight up (away from the viewer) |
| 7 | up-right |

Step 1, the base:
```
The base of a defensive energy turret, without its gun head: a squat armoured octagonal plinth on the foundation
pad, with a round turret ring on top where the head will sit, cable conduits, and glowing team-coloured capacitor
cells on its sides. Leave the turret ring empty. Smaller than the factories. Team colour: cyan #38d4ff.
```

Step 2, the head pointing right (number 0):
```
Now only the turret's gun head, on its own: a rounded armoured head with a twin-barrelled pulse cannon and
team-coloured glowing coils, pointing to the right. Put it on the same 512x512 transparent canvas, in exactly the
position where it sits on the turret ring of the base you just made, so the two images stack perfectly. Nothing
else in the image: no base, no pad, no shadow on the ground. Same camera, lighting and scale as before.
```

Step 3, the other seven: ask for each one in turn, for example:
```
The identical gun head, turned so the cannon points down-right (toward the viewer, to the right). Same canvas,
same position on the turret ring, same lighting from the top-left: only the head has turned, the light has not.
```
Then the same for down, down-left, left, up-left, up and up-right. Check each new image against the last one: the
round turret ring at the bottom of the head should stay in exactly the same spot, or the head will wobble on the
base as it turns.

Step 4, the red team: ask for the base and all eight heads again with every cyan accent changed to red `#ff5a6e`.

If the heads drift between images, tell Claude Design which way and by how much ("the ring is 6 pixels too far
left compared with the right-facing head") and ask it to fix that one.

When these are in, the old flat versions of the same names are replaced; anything not yet redrawn keeps its
current art, so they can be swapped in a few at a time.

### Batch 7: Long haul

The Freight Truck, with a driving animation and two overlays for speeding up and braking. Make it as a 3D-rendered
model like the buildings, so the frames can be re-rendered with only the tires turned. 13 files in all:

| Key | Size | What it is |
|---|---|---|
| `truck@0-f0` … `truck@0-f3` | 384×384, transparent | The truck (cyan), four driving frames; f0 is the main image |
| `truck@1-f0` … `truck@1-f3` | 384×384, transparent | The same four frames, red |
| `truck-brake` | 384×384, transparent | Overlay: rear brake lights glowing, shown while it slows down |
| `truck-boost` | 384×384, transparent | Overlay: dust and motor glow, shown while it speeds up |

**1. The truck** (`truck@0-f0.png`)
```
Make a top-down sprite of a heavy robotic Freight Truck for Terrafall, in the same style as the Hauler and the other
robots: a realistic 3D-rendered model seen from directly above, facing RIGHT.

Design: a driverless armoured cab at the right (front) end with a dark sensor windscreen strip across its nose and a
team-coloured roof panel. Behind it, a long flatbed with low side rails and tie-down points, left EMPTY (the game
draws the cargo crates on it). Three axles of chunky off-road tyres with deep, blocky treads showing at both sides.
Weathered gunmetal and off-white panels, yellow-and-black hazard stripes on the rear bumper, small amber marker
lights at the four corners, two small headlights at the front corners and two red brake lights at the rear corners
(unlit).

Proportions: about 2.2 times as long as it is wide. The truck spans 85% of the image width and sits exactly in the
centre of the image (the game spins it around the centre as it turns).

Lighting: soft sun from the top-left. NO drop shadow and no ground under it: the game draws the shadow itself, so
it stays in place when the truck turns.

Format: 384x384 PNG, transparent background. Team colour: cyan #38d4ff.
```

**2. Driving frames** (`truck@0-f1.png` to `truck@0-f3.png`)
```
Now make the driving animation: three more frames of exactly the same truck, f1, f2 and f3. In each frame, roll the
tyres forward by a quarter of the gap between two tread blocks, so f0, f1, f2, f3 loop smoothly back into f0.
Nothing else may change: same position, size, angle, colours and lighting, pixel for pixel, so the truck doesn't
wobble when the frames play.
```
Then the red team: *"Same four frames, but change every cyan accent to red #ff5a6e"* (`truck@1-f0` to `truck@1-f3`).

**3. Braking overlay** (`truck-brake.png`)
```
Make a braking overlay: a 384x384 transparent PNG with exactly the same framing as the truck, but with no truck in
it. It's empty except for the two rear brake lights lit bright red, each with a soft red glow spilling a little onto
the ground behind the truck. The lights must sit exactly over the truck's brake lights. The game lays this over the
truck while it slows down.
```

**4. Speeding-up overlay** (`truck-boost.png`)
```
Make an acceleration overlay: a 384x384 transparent PNG with exactly the same framing as the truck, but with no
truck in it. It's empty except for a puff of pale orange-brown dust kicked up behind the rear tyres, trailing off to
the left, and a faint blue-white glow from motor vents at the back of the cab. The game shows it while the truck
speeds up and fades it out once it's at full speed.
```
Before exporting the overlays, ask Claude Design to show each one on top of the truck to check they line up.

### Batch 8: driving frames for the other robots

The same pattern as the truck for the Worker, Hauler, Agribot, Paver and Warbot: four driving frames per team
and two team-neutral overlays, 256×256, facing right, centered, **no drop shadow** (the game draws one). Attach the
current robot images as the reference. Per robot: `<robot>@0-f0` … `f3`, `<robot>@1-f0` … `f3`,
`<robot>-brake`, `<robot>-boost`.

**Setup** (paste first, with the reference images attached)
```
I'm animating the robots in my game Terrafall. Attached are the current images: worker, hauler, agribot,
paver and warbot, each in two team versions (@0 has cyan #38d4ff accents, @1 has red #ff5a6e). For each robot
I need a short driving animation and two overlays that match the attached image exactly: same top-down view,
same design, facing RIGHT, same size and position on a 256x256 transparent canvas, centred (the game spins
each robot around the centre of the image as it turns).

Two changes from the attached images:
1. Remove the drop shadow completely: no shadow and no ground. The game draws the shadow itself so it stays
   in place when the robot turns.
2. Make the tracks or wheels clearly visible at the sides, with distinct track links or tread blocks, so
   the movement reads at small size.

Render each robot as a 3D model with an orthographic camera looking straight down and a soft sun from the
top-left.
```

**Frames** (one robot at a time; the Hauler shown)
```
Hauler: make 4 frames of the hauler, hauler@0-f0 to hauler@0-f3. In each frame, roll every tyre forward by
a quarter of the gap between two tread blocks, so f0, f1, f2, f3 loop smoothly back to f0. Nothing else may
change between frames, pixel for pixel. Keep the cargo bed empty (the game draws the crates on it), and tell
me the pixel rectangle of the bed inside its rails.
```
Worker, Agribot: the track links move a quarter of a link each frame. Paver: its tracks, and the front roller
turns a quarter of its surface pattern. Warbot: tracks only. Then *"Same frames for every robot, with every cyan
accent changed to red #ff5a6e"* for `@1`.

**Overlays**
```
For each robot, make two overlays with exactly the same framing as that robot, but with no robot in them:
- <robot>-brake.png: two small red brake lights at the back (the left end) lit up, with a faint red glow on
  the ground just behind.
- <robot>-boost.png: a small puff of pale orange-brown dust kicked up behind the tracks or wheels, trailing
  off to the left.
Show each overlay on top of its robot to check they line up before exporting.
```

### Batch 9: biomes and plant life

New games get a **Biome** choice: the current **Red desert** (the default), a **Jungle** world and a **Polar**
world. Each biome has its own ground, water and rock, and its own **decorative plants** scattered over open
ground: sparse in the desert and on the ice, thick in the jungle. Plants are scenery only. Bots drive straight
over them, and a building, road or construction site simply clears the plants on its tiles.

The game draws placeholder plants and recolored ground until your art arrives, so each piece can be swapped in
on its own.

**Installed:** all of Batch 9 is in the game (`art/biomes/`, and 512×512 desert tiles in `art/tiles/`), converted to
WebP. Plants are drawn centered on the tile with their baked shadows; the minimap takes its colors from the textures.

**What to make**

| Keys | Size | What |
|---|---|---|
| `plant-desert-1` … `plant-desert-6` | 256×256, transparent | Six decorative plants for the Red desert |
| `plant-jungle-1` … `plant-jungle-6` | 256×256, transparent | Six for the Jungle |
| `plant-polar-1` … `plant-polar-6` | 256×256, transparent | Six for the Polar world |
| `ground-jungle`, `ground-polar` | 512×512, **opaque, seamless** | Open ground. One image covers 4×4 map tiles |
| `water-jungle`, `water-polar` | 512×512, **opaque, seamless** | Water |
| `rock-jungle`, `rock-polar` | 512×512, **opaque, seamless** | Rocky crags (impassable rock) |
| `cliff-jungle`, `cliff-polar` (optional) | 128×48, opaque, tiles left to right | The rock wall below a higher level |

The Red desert keeps today's `ground`, `water`, `rock` and `cliff`. Six plants per biome is a good set; the game
uses however many you give it (even one), numbered from 1. Save them as `art/biomes/<biome>/plant-1.png` and so on,
or just send the zip as before.

**Rules for the plants** (paste these with the brief)
```
These are background decoration, not resources, so they must never be mistaken for one:
- No glowing teal mushroom stalks (that's the Fiber plant), no violet crystals, no grey boulders, and no
  glowing orange veins (that's ore).
- Muted, natural colours, a little darker and less saturated than the resource art, so they sit in the
  background. Small accents (a flower, a few berries) are fine.
- Same camera as everything else: three-quarter overhead at about 70°, light from the top-left, a soft
  shadow falling down-right kept inside the canvas.
- Vary the sizes: some low and flat (filling about 40% of the canvas), some taller and bushier (up to 80%).
  Keep every plant inside its own canvas (nothing touching the edges), centred.
- They show at about 32 to 45 pixels on a phone, so use clear, simple silhouettes. Check each at 40×40.
- In the Jungle, a third of all open tiles have a plant, so the six must look good packed side by side.
```

**Red desert plants** (`plant-desert-1` to `-6`)
```
Six hardy alien desert plants for the rust-ochre sand of a dusty frontier world, as a matching set:
1. A flat crust of rust-red and dull-orange lichen spreading over the sand, low and irregular.
2. A small spiny succulent rosette in dark maroon and dusty olive, thick pointed leaves.
3. A dry, wiry scrub bush, bleached pale grey-tan, thin tangled branches.
4. A low creeper with a few dark, leathery seed pods.
5. A fan-shaped dry plant like dead coral, faded brick red.
6. A few tufts of stiff, pale ochre grass.
```

**Jungle plants** (`plant-jungle-1` to `-6`)
```
Six lush alien jungle plants for a humid, overgrown world, as a matching set, deep emeralds, olives and
moss greens with a few warm accents:
1. A clump of broad fern fronds radiating from the centre.
2. A giant leaf rosette: big olive leaves with burgundy veins.
3. A flowering shrub with a few magenta and orange blossoms.
4. A small tree seen from above: a round, leafy canopy with darker shade underneath.
5. A soft moss mat with tiny yellow-green spore heads.
6. A tangle of creeping vines with a couple of plump pitcher pods.
```

**Polar plants** (`plant-polar-1` to `-6`)
```
Six hardy plants for a frozen polar world, as a matching set, frosty blue-greys and dark greens dusted with
snow, with a little pale lilac and rust from lichen:
1. A frost-rimed shrub, blue-grey branches tipped with ice.
2. A small snow drift with dry grass blades poking through.
3. A small conifer seen from above, a dark green star of branches dusted with snow.
4. A low stone patched with pale lilac and rust-orange lichen.
5. A clump of frozen reeds crusted with ice.
6. A frost flower: a delicate pale blue-white crystalline bloom, low to the ground (pale ice blue, not violet).
```

**Ground, water and rock** (one prompt per image)
```
A seamless, tileable square ground texture seen straight from above, 512x512, no objects, no shadows from
objects, even lighting, for a strategy game map (it repeats across the whole map, so no obvious features
that would show the repeat):
- ground-jungle: dark, damp loamy soil with patches of short moss and scattered leaf litter, deep greens and browns.
- water-jungle: a slow, murky jungle river, olive-green and brown, faint ripples.
- rock-jungle: dark wet basalt crags with moss growing in the cracks.
- ground-polar: packed snow and wind-scoured ice, white with pale blue shadows and a few grey grit streaks.
- water-polar: dark, cold blue-black water with thin plates of floating ice.
- rock-polar: grey granite crags with snow lying in the cracks.
```
Optional cliffs: *"A horizontal strip of layered rock wall seen face-on, 128x48, tiling seamlessly left to right,
darker at the bottom: mossy dark basalt dripping with vines"* (`cliff-jungle`) and *"gray granite with snow
ledges and icicles"* (`cliff-polar`).

**Sharper Red desert ground** (for the HD map): today's `ground`, `water` and `rock` are only 128×128 for 4×4
tiles, so they look soft when zoomed in. Re-export the same three textures at **512×512** (same look, just more
detail), with the same seamless-tile prompt as above: *"rust-ochre sandy ground"*, *"deep teal brine water"*,
*"dark brown rock plateau, cracked"*.

Boulders, Ore veins, Crystal clusters and Uranium have a version for each biome
([Batch 64](#batch-64-boulders-ore-and-crystal-for-every-biome-installed),
[Batch 70](#batch-70-uranium-for-every-biome-installed)) but Argos's, which draws the Desert's (and so
every space map: they are Argos's ground); the other resources look the same on every world. Titanium has one for each
biome too, Argos's among them ([Batch 76](#batch-76-titanium-for-every-biome-installed)).

Bridges, tunnels and overpasses are drawn by the game itself for now (they have to join up with each other on any
side); ask Claude Code if you'd like those as art too. An overpass is drawn in two layers: its shadow on the
north-south road, and the east-west deck (with its approach ramps) among the robots, so traffic on the deck drives
over it and north-south traffic passes under it. Art for one would come the same way: a deck over a plain crossing.

### Batch 10: Walls and Gates

Versus games now have **Walls** (a thick Cement block that stops every bot; enemy warbots have to shoot through
it) and **Gates** (a gap in the wall with a road through it and a barrier arm that lifts for your own bots). They
are planned in lines in Paths, so the pieces have to **join seamlessly** with their neighbors. Until art arrives the
game draws them itself (pale concrete blocks with a team-color stripe, Gate posts with team-color lights).

Make them in the same Claude Design chat as Batch 6 (paste the Batch 6 style brief first), with these changes:

- **Orthographic camera** (no perspective), same high three-quarter angle as the buildings, square-on. Without
  perspective, sections line up exactly when placed side by side.
- **512×512 transparent PNG = exactly one map tile wide.** No foundation pad: the wall stands straight on the ground.
- **Neutral colors** (weathered pale concrete, steel caps, hazard stripes). The game adds a team-color stripe or
  light on top, so leave a plain strip along the top of the wall, or ask for team versions (`@0` cyan, `@1` red).
- Each straight section is cut off flat **exactly at the canvas edges**, so two of them side by side make one
  unbroken wall.

| Key | Size | What |
|---|---|---|
| `wall-post` | 512×512, transparent | A single square wall block, centered: where a wall ends or turns a corner |
| `wall-ew` | 512×512, transparent | A straight wall running left to right, filling the full width, ends cut flat at both edges |
| `wall-ns` | 512×512, transparent | A straight wall running away from the camera (top to bottom of the map), ends cut flat |
| `gate-ew` | 512×512, transparent | A gate in a left-to-right wall: two posts with lights, a road running top to bottom between them, the barrier arm **down** across the road |
| `gate-ew-open` | 512×512, transparent | The same with the barrier arm **raised** |
| `gate-ns` | 512×512, transparent | A gate in a top-to-bottom wall, the road running left to right between the posts, arm down |
| `gate-ns-open` | 512×512, transparent | The same, arm raised |
| `wall-icon` | 256×256, transparent | Build-menu icon: a short stretch of wall with a gate, at the same angle |

**Prompt (after the style brief):**

```
Wall pieces for the same game, as modular tiles that join seamlessly. Orthographic camera, same angle and light
as the buildings. Each image is 512x512 with a transparent background and is exactly one map tile wide. A thick,
squat defensive wall of weathered pale poured concrete about half a tile tall, with a steel cap rail along the
top, bolted reinforcing bands, chipped edges and a few hazard stripes at the base. No foundation pad: it stands
on the ground. Straight sections run edge to edge and are cut off flat exactly at the canvas edges so neighbouring
tiles join into one wall. Gates: two heavier concrete posts with a small light on top of each, a paved road
between them, and a striped barrier arm across the road (one version down, one raised).
```

Send them in a zip like the earlier batches. Claude Code will hook them up: the game picks `wall-ew`, `wall-ns`
or `wall-post` for each tile from its neighbors, and the Gate pieces from the road's direction.

### Batch 11: Colony wildlife, the Research Lab and empty Silos

Colony mode now has creature nests and two kinds of creature, the Research Lab, and Silos that look empty until a
missile is ready. Until art arrives the game draws the nest, the creatures and the Lab itself, and uses edited
copies of the Silo images for the empty ones. Make the Lab in the same Claude Design chat as Batch 6 (paste the Batch 6
style brief first, and attach the Smelter as the style anchor). The Murmur's nests and creatures are no longer made in
Claude Design: they come from the 3D renderer, built to LORE.md's art brief (see **The Murmur** just below the table).

| Key | Size | What |
|---|---|---|
| `lab` | 512×512, transparent | Research Lab (one version: the game adds the team bar) |
| `nest-1`, `nest-2`, `nest-3` | 512×512, transparent | The Murmur's Burrow (the nest) at levels 1, 2 and 3 (rendered: see below) |
| `scuttler-f0` … `scuttler-f3` | 256×256, transparent | Scuttler walking frames, facing right, no shadow (rendered) |
| `brute-f0` … `brute-f3` | 256×256, transparent | Brute walking frames, facing right, no shadow (rendered) |
| `silo-empty@0`, `silo-empty@1` | 512×512, transparent | Missile Silo with no missile in it (team versions) |
| `nukesilo-empty@0`, `nukesilo-empty@1` | 512×512, transparent | Nuclear Silo with no missile in it (team versions) |
| `trader-ship` | 256×256, transparent | Optional: the trader ship that hovers over a Command Base during a Planet event |

**`lab.png`** (after the Batch 6 style brief)
```
A Research Lab: a compact high-tech science station on the usual concrete and steel pad. A white-and-graphite
observatory-style dome with a horizontal glowing band of windows, a small satellite dish and an antenna mast on
the roof, a bank of server racks with blinking lights on one side and a sample bay with glass canisters on the
other. Cleaner and more precise than the industrial buildings, but still a little dusty. Accent colour: violet
#b98cff glow in the window band and canisters. Size class: about 1.35 tiles, like the production buildings.
Same camera angle, lighting, materials and scale as the Smelter.
```

**The Murmur: the White Hands, and the nests** (the creatures: `renderer/b/murmur_dark.js`, `v=mask`, to the brief in
LORE.md, "Art brief: the Murmur", with every step in `renderer/whitehands/`; the nests: `renderer/b/murmur_moles.js`)

They are not animals and not quite human. Skin, soil and stone only: no fur, shells, extra legs or slime. Only the Lantern
has wings (skin between long white fingers; the owner's pick, Dec 30 2026, `renderer/b/murmur_bat.js`, `look=lantern`): Horde's flier, 512x512, `lantern-f0..15` flying, `-down-` coming
over a building, `-feed-`, `-fall-` (the last is the body), each with its `-glow`; made by `renderer/whitehands/render.py --only lantern`.

- **Body.** Black and starved: ribs, a standing spine, joints too big for the limbs. It goes on its hands.
- **Hands.** White, too long, five jointed fingers. They are what you see first.
- **Face.** A blank white face with skin grown over the eye sockets. The Brute and the Harrow have a starved skull and a
  jaw that hangs far too low.
- **Palette.** Black, bone white, and the violet of Crystal where they hold it (the Leech's belly, the Spitter's throat).

Each class: the **Scuttler** is the smallest and quickest; the **Brute** is huge, on heavy arms; the **Leech** has a
swollen belly that lights up as it drinks; the **Spitter** has a swollen, lit throat; the **Sapper** has a digger's arms;
the **Harrow** is the largest, with others half sunk in its back.

- **The nest** (`nest-1` to `nest-3`, the Burrow). The Deep coming up, a level at a time (the owner's pick, look D "the Ring with
  roots", Dec 30 2026): a mound of churned earth, white fingers over the rim of its mouth, the Bloom's twisted roots spreading from
  its base, small crystals between them.
  - Level 1: a small mound, one hand, 6 roots.
  - Level 2: a bigger one, two hands, 9 roots.
  - Level 3: the whole ring, sixteen fingers, 13 roots. The Hollow's mound and the Horde's Maw have it too.
  - `renderer/b/murmur_deep.js` (`game=nest&lv=1|2|3`); `renderer/tools/render_deep.sh <work folder>` renders and installs them all,
    each with its `-pulse`: the light its veins add when all are lit, which the game sends outward in rings (`deepPulse`).

Sprites follow the robots: seen from straight above, facing right, centered on the body, with no ground or shadow (the
game draws the shadow). The nests use the buildings'
camera, with no pad. Every one has morning, evening and night versions in `art/tod/<time>/` (the crystal lights up after
dark). See `renderer/RENDERER.md` for all the options.

To re-render the creatures: `python3 renderer/whitehands/render.py` (only the frames that are missing), which writes
`renderer/whitehands/art/`, laid out as the game's `art/`. The nests (from `renderer/`):
```
python3 tools/rerender.py 'buildings/nest-'                                         # renders and finishes every time of day
python3 tools/install_murmur.py out/rerender/art ../art                             # WebP into art/buildings, art/tod
```
`install_murmur.py` saves the sprites as lossy WebP at quality 80 (`--q`), and prints each file's size and the byte
totals before and after. The one-file build is close to its size limit, so keep the new set no bigger than the old.

**Empty Silos** (attach `silo@0.png`, `silo@1.png`, `nuclear-silo@0.png` and `nuclear-silo@1.png`)
```
Attached are four building images from my game: a Missile Silo and a Nuclear Silo, each in two team versions.
Make a copy of each that is exactly the same image, pixel for pixel, except that the missile is gone: the launch
pit is empty and dark inside, and its glowing ring and rim continue all the way round where the missile used to
hide them. Keep the canvas, framing, lighting and everything else identical, so the two images can be swapped in
place. Name them silo-empty@0, silo-empty@1, nuclear-silo-empty@0 and nuclear-silo-empty@1.
```

**`trader-ship.png`** (optional)
```
A small boxy cargo spaceship hovering in the air, seen from above at the same three-quarter angle and lighting
as the buildings: a battered white-and-orange hull, two stubby thruster pods glowing pale blue underneath, a
cargo hatch with a winch on its belly and blinking landing lights. 256x256 transparent PNG, the ship filling
about 75% of the width, no shadow and no ground (it floats; the game draws its shadow).
```

Send them in a zip like the earlier batches (WebP or PNG). Claude Code will register them: the Lab with the same `B3D`
sizing as the other buildings, and the empty Silos replacing the current edited ones. (The nests use `B3D` too, picked
by their level, and the creatures' four walking frames play while they move.)

### Batch 12: Ropeway and Road Train

The Ropeway (two pylon stations joined by a cable, with gondolas) and the Road Train (a tractor unit pulling two
flatbed trailers). Until art arrives the game draws them itself: the Road Train uses the Freight Truck's art for its
cab. Make the Ropeway pieces in the Batch 6 buildings chat and the Road Train in the Batch 8 robots chat.

| Key | Size | What |
|---|---|---|
| `ropeway@0`, `ropeway@1` | 512×512, transparent | Ropeway station (team versions) |
| `gondola@0`, `gondola@1` | 256×256, transparent | A gondola hanging from the cable (team versions) |
| `roadtrain@0-f0` … `f3`, `roadtrain@1-f0` … `f3` | 256×256, transparent | Road Train tractor unit, driving frames, facing right, no shadow |
| `roadtrain-trailer@0`, `roadtrain-trailer@1` | 256×256, transparent | Flatbed trailer, facing right, no shadow |
| `roadtrain-brake` | 256×256, transparent | Brake-light overlay for the tractor (optional) |

**`ropeway@0.png`, `ropeway@1.png`** (after the Batch 6 style brief)
```
A ropeway station: a slim steel lattice pylon tower on a small concrete footing pad, rising to about 80% of the image
height, with a large grooved bull wheel mounted at the very top for the haul cable, a small machine house with the drive
motor and a team-coloured status light at the foot of the tower, and a short loading platform with railings and
yellow-and-black hazard stripes. The bull wheel's centre must sit on the image's horizontal centre line, about 10% from
the top edge: the game attaches the cable there. Slimmer than the production buildings (about 1.1 tiles wide at its
pad). Team light cyan #38d4ff; then "Same image, but change every cyan accent to red #ff5a6e".
Same camera angle, lighting, materials and scale as the Smelter.
```

**`gondola@0.png`, `gondola@1.png`**
```
A small cargo gondola for the same ropeway, seen at the same three-quarter angle and lighting as the buildings: a grip
clamp at the very top centre of the image (about 8% from the top edge, where the cable passes), a short steel hanger
arm down from it, and below that an open-topped steel cargo cabin with a team-colour stripe (cyan #38d4ff; then the
same in red #ff5a6e) and a small crate rack. 256x256 transparent PNG, the cabin about 45% of the width, no shadow
and no ground (it hangs in the air).
```

**Road Train** (in the robots chat; attach the Freight Truck images `truck@0-f0` and `truck@1-f0` as the reference)
```
A Road Train for the same game, matching the attached Freight Truck exactly in camera, lighting, scale and style:
a realistic 3D model with an orthographic camera looking straight down, facing RIGHT, centred on a 256x256
transparent canvas, no drop shadow and no ground.

1. The tractor unit (roadtrain@0-f0 to f3, then the same with every cyan accent changed to red #ff5a6e for @1):
a heavy cab-over-engine prime mover, a little longer than the Freight Truck, with three axles, twin exhaust stacks
behind the cab, a fifth-wheel coupling plate at the back (no bed), and team-colour cyan #38d4ff stripes and roof
lights. 4 driving frames: roll every tyre forward a quarter of the gap between tread blocks each frame so f0 to f3
loop; nothing else changes.

2. The trailer (roadtrain-trailer@0, then @1 in red): a long flatbed trailer with low side rails, two axles at the
rear and a kingpin hitch at the RIGHT end, with a team-colour stripe along each side. Keep the bed empty (the game
draws the crates on it) and tell me the pixel rectangle of the bed inside the rails. The trailer about 60% of the
canvas width, centred.

3. Optional: roadtrain-brake.png, an overlay with the tractor's framing but no tractor in it: two small red brake
lights lit at its back (the left end) with a faint red glow just behind.
```

Send them in a zip like the earlier batches. Claude Code will register them: the station with the `B3D` sizing (and
line the cable up with the bull wheel), the gondola hanging from the cable, and the tractor and trailers in place of
the drawn ones.

### Batch 13: Crawler, Freight rail, 3D bridges, Viaducts and Sky islands cliffs (the final big batch)

**Installed** (from the first version of this prompt): Batches 11–13 are all in the game as WebP, sized to how big
they're drawn. The canyon set's `chasm-wall` serves as the Sky islands tall cliff face (its lower half carries on down
the second tile) and the `chasm-lip-*` overlays as the crumbled rims; the Sky bridge pieces, piers, towers and cables
dress the Viaducts (the rail bridge pieces when track runs across), and the old bottomless-canyon tiles still draw
`T_CHASM` in older saves. The Sky islands cliff and Viaduct prompts below weren't needed.

Everything added since Batch 10 in one go: the Crawler (with its treads, deploy sequence and spinning dish), the
Freight Train, the Rail Station and track, a 3D bridge kit (water and rail), the Viaduct and the Sky islands
cliffs, plus the Batch 11 and 12 assets if they aren't made yet. Until art arrives the game draws all of these
itself. A copy of every prompt from Batches 11 to 13, ready to paste in order, is in
`design/claude-design-final-prompt.md`.

**Master brief (paste this first in a new Claude Design chat; attach the Smelter and the Freight Truck
`truck@0-f0` as style anchors)**
```
I'm making the last set of sprites and tiles for Terrafall, a top-down sci-fi colony and logistics strategy game
for phones and desktop: robots build a mining colony on a dusty orange-brown alien planet, move goods by road,
rail, ropeway and bridge, and fight rival colonies. Attached are two finished assets as the style anchors: the
Smelter (a building) and the Freight Truck (a vehicle). Everything new must look like it belongs with them:
realistic, pre-rendered 3D models, like detailed miniatures photographed in warm sunlight. Materials: weathered
painted steel in gunmetal, warm grey and faded off-white, riveted panels, concrete, hydraulics, cable runs,
yellow-and-black hazard stripes, a little dust and rust. One glowing team-colour accent per asset.

There are three kinds of image. Never mix their cameras:
1. BUILDINGS (stations, nests, the Lab): the Smelter's camera, a high three-quarter view looking down at about
   55-60 degrees, square-on. Warm sun from the top-left, a short soft shadow down-right onto the pad. 512x512
   transparent; the foundation pad sits on the bottom edge (about 4% margin) and spans about 75% of the width.
2. VEHICLES and CREATURES (Crawler, train cars, Road Train, creatures): the Freight Truck's camera, an
   orthographic view looking STRAIGHT DOWN, the vehicle facing RIGHT (its front at the right), centred, with NO
   drop shadow and no ground (the game draws the shadow and turns the sprite to face where it drives). Soft sun
   from the top-left. 256x256 transparent unless I say otherwise.
3. TILES (track, bridges, viaducts, cliffs): straight down like the vehicles, lit like the buildings. Each is a square that
   repeats on a grid, so anything that crosses an edge must cross at exactly the position I give, to join the
   next tile. 256x256.

Team colours: player cyan #38d4ff, rival coral red #ff5a6e. For every team asset make the cyan version first,
then "the same image with every cyan accent changed to red #ff5a6e" (@0 and @1). The game recolours a third,
green team itself.

Animation: each frame is a separate image with an identical canvas, framing and lighting. Only the moving parts
change, and the last frame must loop smoothly back into the first. Driving frames are named -f0, -f1...;
one-off sequences -d0, -d1...; overlays (lights, glows, dust) are separate transparent layers with the same
framing that the game fades in and out.

Readability: a map tile is only 30-45 pixels wide on a phone. Bold silhouettes, a few large details, strong
lit-versus-shaded contrast, the team accent visible at that size. No text, logos, letters or people.
```

| Key | Size | What |
|---|---|---|
| `crawler@0-f0` … `f7`, `crawler@1-f0` … `f7` | 512×512 | Crawler driving frames (8, treads rolling), facing right, no shadow |
| `crawler-dish` | 512×512 | Sensor dish layer the game spins (team-neutral) |
| `crawler-lights`, `crawler-dust` | 512×512 | Headlight and beacon glow; dust plume behind the treads |
| `crawler-deploy@0-d0` … `d9`, `@1-…` | 512×512 | Deploy sequence (played backward to pack up) |
| `crawlerbase@0`, `crawlerbase@1` | 512×512 | The deployed Crawler (vehicle camera, facing right) |
| `freight-loco@0-f0` … `f3`, `@1-…` | 256×256 | Locomotive driving frames, facing right, no shadow |
| `freight-loco-lights`, `-brake`, `-exhaust` | 256×256 | Locomotive overlays |
| `freight-wagon-flat@0/@1`, `freight-wagon-hopper@0/@1` | 256×256 | Wagons, facing right, no shadow, empty |
| `station@0`, `station@1` | 512×512 | Rail Station (building camera) |
| `rail-<straight\|curve\|tee\|cross\|end\|level-crossing\|diag>-<q>` (+ `-strip`), `rail-end-<q>-glow` | 128×128 (glow 64×64) | Track tiles, each turn its own render ([Batch 66](#batch-66-the-rail-track-a-colony-guideway-installed); the catenary is drawn over them in code: "Electrified track") |
| `road-<shape>-<q>` (+ `-strip`, `-verge`), `asphalt-<shape>-<q>[-1w]`, `xl-<piece>-<q>` (+ `-verge`, `-strip`, `-glow`), `gantry-<ew\|ns>-<a\|b>` (+ `-shadow`, `-lit`) | 128×128 (glow 64×64; gantry 144×288) | Road, Asphalt and Express lane tiles and the sign gantry, each turn its own render ([Batch 67](#batch-67-the-roads-kerb-and-blacktop-installed)) |
| `rail-barrier-up`, `rail-barrier-down`, `rail-lights-on` | 256×256 | The level crossing's barrier overlays |
| `bridge-…`, `railbridge-…` (`-ew`, `-ns`, `-end-w/e/n/s`, `-ramp-w/e/n/s`) | 256×256 | The bridge kit in two styles |
| `bridge-pier`, `railbridge-pier` | 256×512 | Piers below a deck tile |
| `cliff-tall`, `cliff-tall-2`, `canyon-floor` | 256×256, opaque | Sky islands: tall cliff walls and the canyon floor |
| `cliff-foot-w`, `cliff-foot-e` | 256×256 | Shadow at the foot of a mesa's side walls |
| `…-jungle`, `…-polar` | same | Optional biome versions of the cliff tiles |
| `viaduct-abutment@0/@1` | 256×256 | Viaduct end (faces right; the game turns it) |
| `viaduct-deck-ew`, `viaduct-deck-ns` (+ `-rail`) | 256×256 | One tile of Viaduct deck |
| `viaduct-pier` | 256×512 | A tall concrete pier, stretched to the drop |

**`crawler`** (vehicle camera, 512×512: it is huge, 1.5 by 1 tiles on the map)
```
THE CRAWLER: a colossal tracked mobile base, part mining crawler-transporter, part sci-fi command vehicle, seen
straight down and facing right. Two enormous tread units run the full length of both sides: wide steel track
plates with chunky grousers, with the drive sprockets and idler wheels showing at the ends. Between them a long
armoured hull: a raised command cab at the RIGHT (front) end with a wraparound tinted window band, a flat cargo
deck in the middle with stacked containers and cargo bay hatches, two folded charging arms clamped along the
sides, and a short folded sensor mast with a dish near the back. Weathered off-white and gunmetal, hazard
stripes on the corners, cyan #38d4ff running lights along the hull and on the cab roof. It fills about 90% of
the canvas width and 60% of its height, centred.

a) Driving frames crawler@0-f0 to f7: the treads crawl forward. Each frame moves every track plate forward
   (to the right) by exactly 1/8 of the gap between plates, and the sprockets and idlers turn to match, so f7
   loops into f0. Add a slight weight-shift: on f2 and f6 the hull sits one pixel further back and lower, as if
   the suspension settles over the plates. Nothing else changes.
b) Overlays, same framing, transparent everywhere else:
   - crawler-dish: only the sensor dish and its mast head, seen from above. Put the mast's pivot at canvas pixel
     (180, 256) and say so: the game spins this layer slowly on that point while the Crawler drives.
   - crawler-lights: only the light: two warm headlight pools spreading ahead of the cab past the right edge,
     and an amber rotating-beacon glow on the cab roof. Bright on transparent, so it can be added on top.
   - crawler-dust: a soft red-brown dust plume streaming back from the rear of both treads toward the left edge.
c) Deploy sequence crawler-deploy@0-d0 to d9, same camera and framing (the game plays it over about two
   seconds when the Crawler stops, and backwards when it packs up):
   d0 identical to crawler@0-f0.
   d1-d3 four heavy hydraulic outrigger legs swing out diagonally from the hull's corners and stamp down on round
         foot pads; small dust puffs burst at the pads on d3.
   d4 the hull lifts a little on its jacks: draw it very slightly larger and crisper, with darker contact
         shadows round the four foot pads.
   d5-d6 the side cargo panels fold down and out like wings, opening storage racks and four charging bays whose
         pads glow cyan.
   d7 the two charging arms swing out over the bays.
   d8 the sensor mast telescopes up and its dish opens (it reads as rising because the dish grows a little and
         its shadow on the deck lengthens toward the bottom-right).
   d9 fully deployed: identical to crawlerbase@0.
d) crawlerbase@0: the deployed Crawler as a standing base: outriggers planted, wings open with containers in the
   racks, four lit charging bays, mast up with a cyan beacon. Keep the vehicle camera (straight down, facing
   right) so the game can turn it to the way the Crawler was parked.
Then the team versions in red #ff5a6e (@1) of the frames, the deploy sequence and the base. The dish, lights and
dust layers are shared.
```

**`freight`** (vehicle camera; each car is its own sprite so the train bends round curves)
```
THE FREIGHT TRAIN: a locomotive and two kinds of wagon, each a separate 256x256 sprite seen straight down and
facing right, about 80% of the canvas wide and 40% tall (0.62 by 0.32 tiles in the game), centred. Each car has
a coupler at both ends exactly on the horizontal centre line, so the cars line up nose to tail. Keep every car
symmetric about that centre line: the game rolls each car along the curve of the track and rocks it a little on
curves.

a) Locomotive freight-loco@0-f0 to f3: a heavy modern freight locomotive from directly above: a long roof with two
   big round radiator fans under grilles, a folded pantograph, an exhaust hatch, walkways with yellow handrails
   down both sides, and a sloped nose at the RIGHT with a wide dark windscreen and twin headlights. Cyan #38d4ff
   livery band along both sides and across the nose. Frames: both roof fans turn a quarter of the way between
   their blades each frame, and the bogie side-frames peeking out under the walkways shift by a quarter of a
   wheel turn, so f3 loops into f0.
b) Overlays for the locomotive, same framing, transparent elsewhere:
   - freight-loco-lights: two long soft headlight beams spreading ahead of the nose off the right edge, warm white.
   - freight-loco-brake: red brake and marker lights at the rear (left) end with a faint glow.
   - freight-loco-exhaust: a thin heat shimmer and smoke wisp rising from the exhaust hatch, drifting toward the
     bottom-right.
c) Wagons, no frames, empty (the game draws the load on them):
   - freight-wagon-flat@0: a long flat container car with low end bulkheads and stake pockets along the sides.
     Leave the deck empty and tell me the pixel rectangle of the empty deck.
   - freight-wagon-hopper@0: an open-topped ore hopper with ribbed sides and a dark empty interior. Tell me the
     pixel rectangle of the opening.
   Both with a cyan stripe along each side. The game alternates them along the train.
Then all of them again in red #ff5a6e (@1). The overlays are shared.
```

**`station@0.png`, `station@1.png`** (building camera)
```
A freight Rail Station: a low steel goods shed with a long barrel-vaulted roof, an overhead gantry crane
spanning a loading strip along its front (south) edge with a container hanging from it, stacked containers and
pallets, loading ramps at both ends and a signal mast with a cyan #38d4ff team light. About 1.2 tiles wide at its
pad. The game draws the railway beside it, so no rails in the image. Same camera angle, lighting, materials and
scale as the Smelter. Then the same image with every cyan accent changed to red #ff5a6e.
```

**Track tiles** (tiles; the first brief, replaced by the rendered tileset of [Batch 66](#batch-66-the-rail-track-a-colony-guideway-installed): its barrier and lamp overlays are still in use)
```
RAIL TRACK TILES, 256x256, transparent outside the track bed, seen straight down and lit from the top-left (the
rails cast thin shadows down-right). Standard track on a grey-brown gravel ballast bed: steel rails with a bright
worn top, dark timber sleepers. The ballast bed is 70% of the tile wide and centred; the two rails sit at exactly
33% and 67% across the tile so every tile joins its neighbours.
- rail-straight: running left to right, edge to edge (the game turns it for north-south).
- rail-curve: a 90-degree curve coming in through the left edge and leaving through the bottom edge, at the same
  rail positions.
- rail-tee: straight left to right, with a branch leaving through the bottom edge through a set of points, with
  the switch blades and a small lever box.
- rail-cross: a flat diamond crossing of two lines, left-right and top-bottom.
- rail-end: a buffer stop at the right end (a red-and-white striped buffer beam on a steel frame), track coming in
  from the left.
- rail-level-crossing: the track running left to right across a concrete road that runs top to bottom (the road
  56% of the tile wide), with rubber crossing panels between the rails and white stop lines on the road.
- rail-barrier-up and rail-barrier-down: overlays for the level crossing: a barrier post at each road edge with a
  red-and-white striped arm, raised (seen from above as a short stub at the post) or lowered across its half of
  the road.
- rail-lights-on: only the two red warning lamps on the posts, lit and glowing (the game flashes it while a train
  passes).
```

**Rail signals and crossing lights** (drawn in code, like traffic lights: `drawRailSignals`, `drawCrossingGates`,
`signalLamp` in `js/render.js`; no art needed). A signal is a dark post and a rounded black head with a red lamp over a
green one, on the right-hand side of the track at the edge of the tile it guards: before each junction, on each Rail
Station platform, and on each Signal the player puts up (a white band on its post). The lit lamp is red while a train
holds the section beyond, green otherwise; the other is dark. A level crossing also shows a small lamp on two corners,
green while the road may cross and flashing red with the art's barriers down while a train comes. At dusk and night
every lit lamp gets a soft glow (additive, scaled by the night lights). In Paths → Signals each section of track is
tinted a color of its own (junction tiles white) so the player sees where one ends.
- If drawn as art later: rail-signal (post and head, lamps dark, track running left to right below it),
  rail-signal-red and rail-signal-green (only the lit lamp and its glow), the Signal piece's post with a white band.

**Track through a Rail Station** (drawn in code: `stationThru` in `js/render.js`; no art needed). A built station with
track on two or more sides has the line run through it (`railThru`). Its tile gets the track piece on the ground under
the station's image (straight, curve or tee, as the track joins it), and over the image, from each side the track comes
in, a short track bed (sleepers and two steel rails) runs a quarter of a tile into the building to a dark doorway
with a gray lintel on its outer edge: the line goes on under the shed. Its colors are graded for the time of day as
the ground is (the same multiply and add), and at dusk and night each doorway glows warm amber (`#ffcf7a`, by the
night lights). Neighboring
track pieces turn toward the station by themselves (their pieces join it), so a line through a station reads as one.
- If drawn as art later: `station-thru-<n|e|s|w>` overlays (a doorway in the station's wall on that side with the track
  running in, transparent elsewhere, 512×512 on the station's camera) and `-night` versions with the doorway lit.

**Bridges** (tiles: the bridge kit)
```
BRIDGES, 256x256 tiles, transparent wherever there is no bridge, seen straight down, lit from the top-left. A
bridge holds one level all the way across and has to look solid and raised: a thick deck slab, girders showing
below it along its south (bottom) side, railings with posts on both edges, and depth beneath it. The road deck is
56% of the tile wide and centred (its road surface 46%), and joins the next tile edge to edge. Draw no shadow: the
game casts the bridge's shadow onto the water itself.

Make two styles, each as the same set of pieces:
1. bridge-...: a concrete-and-steel girder bridge low over WATER (pale concrete deck, steel girders, short piers).
2. railbridge-...: a riveted steel truss bridge for the railway: its deck carries ballast for the track (no rails:
   the game draws the track on top), with walkways and handrails along both sides.

Pieces for each style:
- -ew: a straight deck running left to right, edge to edge. Its south face shows: the slab edge, then the
  girders (for railbridge, a deep riveted truss).
- -ns: a straight deck running top to bottom, edge to edge. The south face is hidden; show the shaded east side
  of the girders as a narrow strip and a lit edge on the west.
- -end-w, -end-e, -end-n, -end-s: the abutment where the deck meets land on that side: a concrete abutment
  keyed into the shore, the railings ending in squat bollards.
- -ramp-w, -ramp-e, -ramp-n, -ramp-s: the last tile easing down onto lower land on that side: the same deck
  sloping down, with grip grooves across it and the railings stepping down.
- -pier (256x512): the support under one deck tile, from the deck's underside at the top of the image downward.
  bridge-pier: a stout concrete pier meeting the water about a quarter of the way down in a ring of ripples.
  railbridge-pier: a lattice steel trestle meeting the water the same way.
```

**Sky islands cliffs** (ground tiles, opaque and seamless)
```
SKY ISLANDS CLIFFS: on this map the islands are towering mesas standing over a canyon floor far below (three
to five levels down), with sheer rock walls all round and no slopes. 256x256 tiles, seen straight down and lit
from the top-left like the rest.
- cliff-tall: the sheer wall seen just below a mesa's southern rim, filling the whole tile: the top edge is the
  rim (a lit, crumbly red-brown lip), then a vertical face of banded sedimentary strata (rust, ochre and
  dark-brown bands running straight across so the tile repeats left to right, a few vertical cracks and narrow
  ledges), darkening as it goes down.
- cliff-tall-2: the next tile further down the same wall, continuing the strata from cliff-tall's bottom edge,
  darker still, ending in a band of deep shadow and a little scree where the wall meets the canyon floor.
- cliff-foot-w, cliff-foot-e: thin overlays (transparent elsewhere) of the soft shadow a mesa throws on the floor
  beside its west and east walls.
- canyon-floor: the canyon floor itself: the same planet ground as everywhere else, but in deep shade (darker,
  a little cooler), with scattered scree, dust drifts and a few fallen boulders. It must tile seamlessly in every
  direction.
Optional biome versions, the same images retinted: -jungle (darker rock, moss and hanging vines on the walls,
a lush shaded floor), -polar (blue-grey rock with ice streaks, snow on the rims and drifts on the floor).
```

**Viaduct** (tiles and a building)
```
VIADUCT: a level concrete-and-steel bridge straight across a dry valley or canyon between two clifftops, carrying
a road (or a railway) high over the ground below, where other traffic passes underneath.
- viaduct-abutment@0 and @1 (256x256, straight down, lit from the top-left): the end of a Viaduct: a heavy
  concrete abutment block keyed into the clifftop, the deck starting out of it toward the RIGHT edge (the game
  turns it to face the span), squat bollards where the railings end, and a small team-colour lamp (cyan
  #38d4ff; then red #ff5a6e).
- viaduct-deck-ew, viaduct-deck-ns (256x256, transparent): one tile of the deck: a pale concrete road deck 56% of
  the tile wide, railings with posts on both edges, and on the east-west piece the deck's slab edge and a steel
  girder showing along its south side. A rail version of each (-rail) with ballast instead of the road surface.
- viaduct-pier (256x512, transparent): one tall tapered concrete pier from the deck's underside at the top down to
  a footing on the ground at the bottom, lit on its left, with formwork lines across it. The game stretches it to
  the height of the drop.
```

Send them in zips by group (Crawler, train and station, track, bridges, viaduct, cliffs) like the earlier batches. Claude
Code will register them: the Crawler frames played by distance driven with the dish layer spinning, the deploy
sequence played on deploy and reversed on pack-up; train cars on the track's curve with the overlays faded in
for headlights, braking and exhaust; track and bridge pieces picked by their joins (rotated where the piece
allows); piers, towers and cables in the bridge rigging pass; the Viaduct deck and piers in its own pass; the cliff
tiles in place of the drawn cliffs.

### Batch 14: Bunker, Disruptor Tower and Mortar Pit

**Installed** (November): all three, both teams, the overlays, the Mortar's 16 tube directions and the morning, evening
and night sets. The brief is kept below for reference. **Added in December:** the Mortar's muzzle flash,
`mortar-flash-0` … `mortar-flash-15` (one 512×512 overlay per tube direction on the pit's canvas, `B3D` 1.3, made like
`bunker-fire`: `renderer/post/defence_overlays.py mortar` paints it on the head render's `muzzle`/`muzzlef` marks, a
long tongue along a tube lying across the screen, a round burst for one facing the viewer). The game draws the one
matching the tube's direction for 0.15 s after each shot, fading, over the `fx-muzzle` sheet; day art at every time.

Three new defenses for the Build menu's **Defend** tab.
Make them in the same Claude Design chat as Batch 6: paste the Batch 6 style brief first and attach the **Smelter**
as the style anchor, plus the **Outpost** so the three read as part of the same military family. Every image is a
**512×512 PNG with a transparent background**, the foundation pad on the bottom edge like the other 3D buildings
(Claude Code registers them with `B3D(...)`). Make the cyan version of each, then "the same image with every cyan
accent changed to red #ff5a6e" (the game recolors a third, green team itself).

| Key | What | Needed? |
|---|---|---|
| `bunker@0`, `bunker@1` | Bunker | yes |
| `bunker-fire@0`, `bunker-fire@1` | Overlay: muzzle flashes at its firing slit, flashed as it shoots | optional |
| `disruptor@0`, `disruptor@1` | Disruptor Tower | yes |
| `disruptor-pulse` | Overlay: coils and orb lit up, faded in and out with each pulse (one version: the pulse color is the same for every team) | optional |
| `mortar@0`, `mortar@1` | Mortar Pit, the pit and sandbags with **no tube** | yes |
| `mortar-head-0` … `mortar-head-7` | The tube on its own in 8 directions, swapped as it aims (one set, no team color; or 16 directions, `-0` … `-15`) | yes, with the pit |
| `mortar-flash-0` … `mortar-flash-15` | Overlay: the muzzle flash at the tube's end, one per tube direction, flashed as it fires (rendered, not briefed: see above) | optional |

The 8 directions are numbered like the turret heads: 0 right, 1 down-right, 2 down (toward the viewer), 3 down-left,
4 left, 5 up-left, 6 up (away from the viewer), 7 up-right.

**`bunker@0.png`**
```
A Bunker: a low, squat reinforced-concrete pillbox for two robots, on the usual concrete and steel foundation pad.
Thick sloped walls of weathered grey concrete with chipped edges and rust-streaked steel plates bolted over them,
a flat armoured roof with a small sensor dome and a periscope, and one long horizontal firing slit across the front
(south) face, dark inside. Concrete blocks and a few sandbags banked against the corners, yellow-and-black hazard
stripes along the roof edge. Team colour cyan #38d4ff in two small status lights on the roof and a thin light strip
just above the firing slit. It should hug the ground: lower and wider than the Outpost, about two thirds of its
height. Size class: about 1.2 tiles. Same camera angle, lighting, materials and scale as the Smelter.
```

**`bunker-fire@0.png`** (optional, right after the Bunker)
```
Now only the muzzle flashes, on their own: two bright yellow-white muzzle flashes with a few orange sparks bursting
out of the firing slit of the Bunker you just made, one left of centre and one right of centre, where its two gun
barrels would be. Same 512x512 canvas and exactly the same position as the Bunker, so the two images stack
perfectly. Transparent everywhere else: no bunker, no pad, no shadow.
```

**`disruptor@0.png`**
```
A Disruptor Tower: an electromagnetic pulse emitter on the foundation pad. A slim armoured mast of dark graphite
steel rises from a heavy octagonal base packed with capacitor banks, cable bundles and a small cooling fan. Three
stacked copper-and-steel induction coils wrap the mast, smaller toward the top, with ceramic insulators between
them, and a glass-and-steel orb crowns it. Warning stripes on the base. The coils and the orb glow a soft electric
ice blue #8fd8ff (the pulse colour, the same for every team); team colour cyan #38d4ff in a light band around the
base. Taller and thinner than the other buildings, with a strong vertical silhouette, on the usual pad. Size class:
about 1.3 tiles. Same camera angle, lighting, materials and scale as the Smelter.
```

**`disruptor-pulse.png`** (optional, right after the tower)
```
Now only the pulse glow, on its own: the three coils and the orb of the Disruptor Tower you just made, lit up
blindingly bright ice blue fading to white at the core, with a soft blue halo round them and a few thin electric arcs
jumping between the coils. Same 512x512 canvas and exactly the same position as the tower, so the two images stack
perfectly. Transparent everywhere else: no tower body, no pad, no shadow.
```

**`mortar@0.png`** (the pit, without its tube)
```
A Mortar Pit, without its gun: a round, sunken artillery emplacement on the foundation pad. A ring of stacked
sandbags and concrete blocks around a dug-in pit, ammunition crates stacked against the inside wall, a small
rangefinder on a tripod and a few spent shell casings on the floor. In the middle of the pit leave a round steel
turntable plate empty: the mortar tube sits there. Accents: team colour cyan #38d4ff on a small signal lamp and a
stripe on the crates, and a warm amber #ffb347 lamp on the rangefinder. Low and wide: the sandbag ring is barely
higher than the Bunker. Size class: about 1.3 tiles. Same camera angle, lighting, materials and scale as the Smelter.
```

**`mortar-head-0.png`** (the tube pointing right)
```
Now only the mortar itself, on its own: a heavy, stubby mortar tube of dark gunmetal on a bipod and a round base
plate, tilted steeply up at about 60 degrees, its muzzle leaning to the right, with a sight on the side and a scuffed
hazard stripe round the muzzle. Put it on the same 512x512 transparent canvas, in exactly the position where it sits
on the empty turntable of the pit you just made, so the two images stack perfectly. Nothing else in the image: no
pit, no pad, no shadow on the ground. Same camera, lighting and scale as before.
```

Then the other seven, one at a time, for example:
```
The identical mortar, turned on its turntable so the muzzle leans down-right (toward the viewer, to the right).
Same canvas, same position on the turntable, same lighting from the top-left: only the mortar has turned, the light
has not.
```
…and the same for down, down-left, left, up-left, up and up-right. The round base plate at the bottom of the tube must
stay in exactly the same spot in all eight, or the tube will wobble as it turns.

**Day and night.** If you also make the re-lit morning, evening and night versions (see "Day and night art" above),
do them for `bunker`, `disruptor` and `mortar` (both teams) and the mortar heads; the overlays glow on their own and
don't need them.

### Batch 15: Weapon effects, explosions and building collapses

Every weapon now has effects, all drawn in code until art arrives. **The game already looks right without this
batch**; these sheets replace the code drawings with richer animation. Do them in any order; each one is used as
soon as it's in the manifest.

**Installed (Nov 2026 redraw, waiting for the owner's approval):** `fx-explosion`, `fx-muzzle`, `fx-impact`, `fx-spark`,
`fx-smoke`, `fx-debris`, `fx-dustcloud`, `decal-scorch`, `decal-pock` and `decal-burn`, painted with the effects library
like the fuel blast (`python3 renderer/fx/battle.py <outdir>`, which also runs `fx/explosion.py`; WebP, about 360 KB
together). The fireball (`drawBoomFx`) and muzzle flash (`drawMuzzleFx`) draw their sheet frame but keep, in code, their
light on the ground, a short hot glow and a few sparks; the blast's shock ring is now a soft band of light, not a drawn
line, and the fireball's late smoke thins sooner than the sheet's. Tracers, the Disruptor's arc and `decal-rubble` are
still drawn in code. Remove a line from the manifest to get the code drawing back.

**What plays when**

| Event | What you see |
|---|---|
| A Warbot, or a Warbot in a Bunker, fires | a muzzle flash at the barrel, a tracer streak to the target, a puff of gun smoke drifting up. Three rounds land: dust kicks up and **bullet pockmarks** pepper the ground around the target (on a building, sparks fly instead) |
| A Pulse Turret fires | its laser beam, a glow at the barrel in team color, a puff of dust and a small **burn mark** where it hits (the beam and glow are drawn in code, in the beam's color) |
| A Mortar Pit fires | a big muzzle flash straight up and a cloud of smoke; the shell arcs over trailing smoke; where it lands: a white flash, a fireball, chunks of debris thrown out, a smoke column and a **scorch mark** |
| A Disruptor Tower pulses | an electric **arc** jumps from its orb to every enemy robot it drains |
| A missile lands | a big blast (flash, fireball, debris, smoke, scorch) |
| A robot is destroyed | a small blast and a scorch mark |
| A building is destroyed (one taken down on purpose comes apart instead: `bsDown`) | it shakes, leans and **sinks into the ground**; a main blast, then two smaller blasts 0.35 s and 0.7 s later; a **dust cloud** billows out from its base; it leaves **rubble** and a scorch mark that fade over about a minute and a half |

**The war on the land** (`js/warfx.js`, all drawn in code, no sheets): what a fight leaves in the air and on the
ground after the effects above are over. The owner's theme: the immense beauty of the planet, torn apart by war, and
healing.

| What | Look |
|---|---|
| Smoke column (a building burned down, a burning wreck, a big blast) | Lumpy billows (`wfxSmoke`: sooty brown-black low down, pale gray up high, shaded at night) rising up to 9 tiles, spreading and leaning further downwind the higher they get; faint at the foot (the robots under it show), thinner zoomed in, lit orange from under while its fire burns. Columns within 1.8 tiles join. Lasts about 3½ minutes (a robot's wreck about 2), thinning over the last part |
| Ground fire | Soft tongues of flame (`fxFlames`, the burning oil's `fxTongue`) licking up from scorched grass around a wreck, a thin curl of smoke off each; a tree on it burns higher and longer. At dusk and night each throws the light pool, flickering, on the ground and buildings around it |
| Ash and embers | Gray flakes drifting downwind and settling, orange embers floating up and winking out (glowing at night), over the 6-tile cells where things burned and blew up |
| Shockwave | An ellipse racing out along the ground to 3.2 × the blast's reach: a dusty band behind a bright warm edge, and a fainter dusty ripple; a flash over the area and briefly the screen (brighter at night; a nuclear blast keeps its own). Reduced motion: no flash, a fainter, slower ring |
| Burning oil (an Oil Pump, Refinery or Fuel Tank destroyed by force) | A roaring jet of flame from the wellhead: one long tongue the whole height with tongues of fire tearing up it, white-hot at its foot, swaying a little with the wind, sooty smoke torn off its top into a thick black column. Blackened, oil-soaked ground around it (`wfxSootBlot`); the ruin is the building's own, wrecked and charred: art, Batch 54 (`oilwell-ruin`, `refinery-ruin`, `fueltank-ruin`; drawn in code while it isn't loaded), with the flame rising from its wellhead or burst tank, red embers in it for a minute after the flame dies. A tank's flame is lower and wider. At night two flickering light pools, strong. The flame stays drawn in code (`fxTongue`: soft, feathered tongues; it leans with the live wind and gutters out, which a baked `fx-oilfire` loop couldn't) |
| Healing ground | Baked into the ground with the scars (`paintScarHeal`): the scorch and ash drawn fainter step by step (glass less), grass tufts in the biome's colors, then small flowers (white, yellow, pink, violet by biome: `WFX_BLOOM`), thickest on crater rims. Craters, stumps and scrap stay as they are |

The collapse uses each building's own art (sunk, tilted and clipped at ground level); what it leaves standing is its
ruin (Batch 56). The white flash, laser beams and the Pulse Turret's glow stay drawn in code.

**Sprite sheets.** An animated effect is one image holding all its frames in a grid, the same size each, read
left to right, then row by row. The game plays the frames once over the effect's life (it stretches or squeezes the
timing to fit), so the **last frame should have faded to almost nothing**. Register it with its frame count and
columns:

```js
'fx-explosion': { src: 'effects/fx-explosion.webp', frames: 16, cols: 4 },   // 16 frames, 4 across, 4 down
'fx-tracer':    { src: 'effects/fx-tracer.png',     frames: 3,  cols: 1 },   // 3 frames stacked
```

Ground marks (`decal-…`) use the same layout, but each frame is a **variant**: the game picks one at random for each
mark, so four variants stop the pockmarks from looking stamped. If it's easier to make separate frames
(`fx-explosion-00.png` … `-15.png`), send those: Claude Code will pack them into a sheet.

**Transparent, not black.** Effects packs are often made on a black background for "additive" glow. These must be on
a **transparent** background with soft, feathered alpha edges: fire and sparks in bright opaque colors, smoke and
dust semi-transparent. A black background will show as black boxes in the game.

| Key | What | Frame size | Frames (grid) | Plays over | How it's placed | On screen |
|---|---|---|---|---|---|---|
| `fx-muzzle` | Gun muzzle flash (Warbots, Bunker, and pointing up for the Mortar) | 256×128 | 4 (4×1) | 0.1 s | **points right**; the barrel's end is the middle of the left edge; turned to face each shot | 0.55 tiles long (Mortar 0.9) |
| `fx-tracer` | Bullet streak from the gun to the target | 512×64 | 3 (1×3) | 0.12 s | **points right**: gun at the left edge, target at the right; **stretched** to the shot's length | as long as the shot, ½ tile thick |
| `fx-impact` | Dust kicked up where a round hits the ground | 128×128 | 8 (4×2) | 0.55 s | the hit point is the center | ⅔ tile |
| `fx-spark` | Sparks where a round hits a building | 128×128 | 6 (6×1) | 0.35 s | the hit point is the center | 1 tile |
| `fx-smoke` | Smoke: gun smoke, blast smoke columns, missile and shell trails, burning | 256×256 | 16 (4×4) | 0.9 – 3 s | the source sits **⅔ of the way down**, centered; the smoke rises and spreads within the frame | 0.4 – 3 tiles |
| `fx-explosion` | The fireball of every blast | 256×256 (or 512×512) | 16 (4×4) | 0.6 s | ground zero sits **⅔ of the way down**, centered | 1.2 tiles (a robot), 2.3 (a mortar shell), 3.3 (a building), 6.6 (a missile) |
| `fx-debris` | Chunks of metal and concrete thrown out by a blast | 256×256 | 12 (4×3) | 0.9 s | the blast point is the center; chunks fly up and out and fall back around it | 1.4 – 3 tiles |
| `fx-arc` | The Disruptor's electric arc | 512×128 | 6 (1×6) | 0.3 s | **points right**: the bolt must touch the middle of the left edge (the orb) and of the right edge (the robot); **stretched** to the distance | as long as the arc, ½ tile thick |
| `fx-dustcloud` | Dust billowing out as a building collapses | 256×256 (or 512×512) | 16 (4×4) | 2.2 s | the building's foot sits **⅔ of the way down**, centered | 2.2 tiles (the Command Base 3.5) |
| `decal-pock` | Bullet pockmarks in the ground | 64×64 | 4 variants (4×1) | fades over 25 s | centered on the hit | ¼ tile |
| `decal-burn` | Laser burn on the ground (Pulse Turret) | 64×64 | 4 variants (4×1) | fades over 30 s | centered | ⅓ tile |
| `decal-scorch` | Blast scorch mark | 256×256 | 4 variants (4×1) | fades over 35 – 70 s | centered | 0.8 – 3.4 tiles |
| `decal-rubble` | The ruins left where a building stood | 256×256 | 4 variants (2×2) | fades over 90 s | centered on the building's pad | 1.2 tiles (the Command Base 1.9) |

Notes on the table:

- **Directional effects** (`fx-muzzle`, `fx-tracer`, `fx-arc`) are drawn pointing right and the game turns them.
  Draw them flat-on, as if seen from above, with no shadow.
- **Stretched effects** (`fx-tracer`, `fx-arc`) are stretched to whatever length the shot is, from 1 to 10 tiles, so
  keep detail spread evenly along their length (no big blob in the middle) and keep the streak in the middle third of
  the frame's height.
- **Ground marks** are painted flat on the ground under everything, seen at the game's 70° camera, so a round crater
  is a slightly squashed oval (about ¾ as tall as it is wide). The game fades them out itself; draw them at full
  strength.
- **Sizes**: the game scales each effect to the size of the blast, so one explosion sheet does a robot and a
  Command Base. Use 512×512 frames for `fx-explosion` and `fx-dustcloud` if they look soft on big blasts.
- Export the big sheets as **WebP** to keep the download small (a 4×4 sheet of 256 px frames is 1024×1024).

**Effects brief (paste this first, in a new Claude Design chat)**

```
I'm making animated visual-effects sprite sheets for Terrafall, a mobile strategy game on a dusty orange-brown
alien planet, run by robots. The game is seen from a high three-quarter overhead camera, like a detailed
miniature: realistic, gritty industrial sci-fi, not cartoony. The effects should match: like real film VFX
(gunfire, dust, fire, black smoke, sparks), simplified into bold, readable shapes because each one is only a few
dozen pixels wide on a phone.

Every sheet is a grid of equal frames read left to right, then top to bottom, on a TRANSPARENT background (not
black): fire and sparks in bright, opaque colours, smoke and dust semi-transparent with soft, feathered edges.
Light comes from the top-left. The animation plays once and its last frame has faded to almost nothing. No text,
no frame borders, no numbers, no ground or background.

Palette: the fire is white-hot yellow at the core, orange, then deep red at the edges; smoke is dark charcoal
grey to brown-grey; dust is the colour of the planet's rust-ochre sand (#b8743f to #d9a066); metal debris is
gunmetal grey with a few hot orange edges.
```

Then ask for each one:

**`fx-explosion`**
```
An explosion sprite sheet: 16 frames of 256x256 in a 4x4 grid (1024x1024 overall). Ground zero is centred
horizontally, two thirds of the way down each frame. Frame 1: a small white-hot flash. Frames 2-5: a fireball
bursts up and out, yellow-white core, orange and red edges, flecks of burning debris. Frames 6-10: the fire rolls
upward into a mushrooming ball, darkening at the edges into thick black smoke. Frames 11-16: the fire dies, leaving
a rising, thinning cloud of dark smoke that fades to nothing. Fill most of the frame at its biggest, without
touching the edges.
```

**`fx-muzzle`**
```
A gun muzzle-flash sprite sheet: 4 frames of 256x128 in one row (1024x128). The gun barrel's end is at the middle
of each frame's left edge and the flash fires to the right, seen from above. Frame 1: a sharp, bright white-yellow
star-shaped burst with a cone of flame reaching two thirds of the frame. Frame 2: slightly bigger, orange at the
tips, with two small side flares. Frame 3: breaking up into orange tongues and a puff of grey smoke. Frame 4: a
faint wisp of smoke, nearly gone.
```

**`fx-tracer`**
```
A bullet-tracer sprite sheet: 3 frames of 512x64 stacked in one column (512x192). Each frame is a thin glowing
streak running the full width of the frame, through the vertical middle, about 6 pixels thick: hot yellow-white at
the right end (the bullet's head), fading through orange to transparent at the left. Frame 1: the full streak.
Frame 2: the tail half gone, the head still bright. Frame 3: only a faint short glint at the right end.
```

**`fx-impact`**
```
A bullet-impact sprite sheet: 8 frames of 128x128 in a 4x2 grid (512x256). A round hitting sandy ground, seen from
above at a steep angle, centred: a small sharp spray of sand and grit thrown up and outward, a few pebbles flying,
then a little cloud of rust-ochre dust that spreads, settles and fades. Frame 1 is a bright little puff; the last
frame is nearly transparent.
```

**`fx-spark`**
```
A sparks sprite sheet: 6 frames of 128x128 in one row (768x128). A bullet striking armoured steel, centred: a
shower of bright yellow-white sparks bursting outward in thin streaks, with a small white flash at the centre in
the first frame. The sparks fly further and fall slightly with each frame, turn orange, then go out.
```

**`fx-smoke`**
```
A smoke sprite sheet: 16 frames of 256x256 in a 4x4 grid (1024x1024). The smoke comes from a point centred
horizontally, two thirds of the way down each frame. Frame 1: a small, dense grey puff. It billows, grows and rises
toward the top of the frame, drifting a little to the right, turning from dark charcoal to lighter brown-grey and
more transparent, and breaks up into wisps that are gone by frame 16. Soft and volumetric, lit from the top-left.
```

**`fx-debris`**
```
A debris sprite sheet: 12 frames of 256x256 in a 4x3 grid (1024x768). From the centre of the frame, 8 to 10 jagged
chunks of broken concrete, twisted gunmetal plate and a few glowing hot fragments are thrown up and out in all
directions, tumbling, then fall back down and land in a rough ring round the centre, the hot ones cooling from
orange to grey. Each chunk casts a tiny soft shadow. Nothing leaves the frame. Fade them out over the last 3 frames.
```

**`fx-arc`**
```
An electric-arc sprite sheet: 6 frames of 512x128 stacked in one column (512x768). Each frame is a jagged,
branching lightning bolt running the full width, from the middle of the left edge to the middle of the right edge,
ice blue (#8fd8ff) with a white-hot core and a soft blue glow round it, with a few small side forks. Each frame is a
different random bolt shape (it flickers). Frames 5 and 6 get thinner and dimmer.
```

**`fx-dustcloud`**
```
A building-collapse dust-cloud sprite sheet: 16 frames of 256x256 in a 4x4 grid (1024x1024). The base of a
collapsing building is centred horizontally, two thirds of the way down. Thick billowing clouds of rust-ochre dust
and grey concrete powder roll outward along the ground in both directions and churn upward, with a few chunks of
rubble tumbling in it; at its biggest it fills most of the frame. Then it slowly thins, settles and fades,
transparent by frame 16.
```

**`decal-pock`**
```
Four small ground-mark variants in one row, each 64x64 (256x64 overall): bullet pockmarks in sandy ground, seen
from above at a steep three-quarter angle. Each variant is a cluster of 2 to 4 small dark craters with a lighter
rim of thrown-up sand, in a different arrangement each time. Transparent background, soft edges.
```

**`decal-burn`**
```
Four small ground-mark variants in one row, each 64x64 (256x64 overall): laser burns on sandy ground, seen from
above at a steep three-quarter angle: a glassy, blackened oval with a faint dark-brown scorched halo and a thin wisp
of a fading orange edge. Each variant a little different in shape. Transparent background, soft edges.
```

**`decal-scorch`**
```
Four ground-mark variants in one row, each 256x256 (1024x256 overall): a blast scorch mark on sandy ground, seen
from above at a steep three-quarter angle, so it's an oval about three quarters as tall as wide: a shallow dark
crater in the middle, charred black ground, radiating streaks of soot and blown sand, fading softly to transparent
at the edges. Each variant a different irregular shape.
```

**`decal-rubble`**
```
Four ground-mark variants in a 2x2 grid, each 256x256 (512x512 overall): the flattened ruins of a destroyed
industrial building, seen from the same high three-quarter camera as the buildings: a low heap of broken concrete
slabs, twisted rebar and steel beams, crushed pipes and a few scorched gunmetal panels with faded hazard stripes,
grey dust over everything, lit from the top-left. Low, almost flat: no wall stands higher than a robot. Neutral
colours, no team colour, no glow. Transparent background, the heap filling about 85% of the frame.
```

**Checking it in the game.** Put the files in `art/effects/`, add the lines to the manifest (with `frames` and
`cols`), or just send them to Claude Code to wire in. Then start a Versus game and send a few armed Warbots at a
rival building: you'll see the gunfire, and the blast and collapse when it falls. If an effect plays too fast or too
slow, tell Claude Code: each effect's length is one number in the code.

### The callsign emblems (`art/contingency/`)

One insignia for each vanguard that sent a colony, as struck metal and enamel: a strong outline first (it must read at 40 px
in the top bar), brushed-steel edges with a real bevel lit from the upper left, enamel fields in the callsign's color with
etched lines, one source of light inside each. No letters. On a transparent ground.

| Emblem | What it shows (LORE.md, the four vanguards) |
|---|---|
| `cobalt` | A road-sign shield: the coast's towers, the tide in bands before them, an arterial road running out to sea with lit dashes. |
| `rubicon` | A peak split by a glowing furnace arch, its pour and ingots below, over half a gear wheel. |
| `viridian` | An ear of wheat over plowed furrows, a rising sun behind, between two leaves. |
| `tyrian` | A planet whose Ring is the beam of a ledger's balance, a pan on each side. |

`<name>.webp` 512 px (the banner, the cards, the start's seal; 35 to 61 KB) and `<name>-s.webp` 128 px (the plates, the top bar;
6 to 9 KB). Drawn by `python3 renderer/post/contingency_emblems.py` (numpy, scipy, Pillow; a few minutes at full size;
`EMBLEM_PX=768` for a quick draft, or `cobalt DIR` for one of them into another folder), with fixed seeds for its brushed grain, so a
change to one shape leaves the rest as they were. Shown by `cgsEmblem` in `js/contingency-setup.js`.

### The Contingency globe (`art/globe/`)

Ithaca I as a survey map come alive: real mountain chains, rivers that run from them to the sea, folded coasts with bays and
islands, polar ice breaking into floes, the sea from shelf turquoise to deep blue; lit from the upper left with a soft
terminator, the sea's glint, thin cloud and a halo of air, the towns' lights on the night side; the territories as smooth
borders over it, each owner's land tinted (soft, stronger at the edge) and outlined in its color with a dark casing. The
owner picked it on Dec 22 2026 from the redesign's options (shape 1, look A) for Contingency, the menu, the skies and the
atlas, replacing the first globe (Nov 23 2026). Drawn by `js/contingency-draw.js` (README: Contingency, the screens).

| File | Size | What |
|---|---|---|
| `globe/ithaca-2048.webp` | 2048×1024 | The surface, equirectangular (longitude −180° at the left edge, north up): each region's own ground (the Rust's red dunes and mesas, Greenreach's deep forest, Emberwood's reds, the Long Grass, Blackwater's wetlands, the Cinderlands' ash, Ringfall Basin and Cinder Rift, the Steamwells' pale terraces, the Shoals' reefs, the Bloom's violet), snow on the high ranges, rivers and lakes, the caps' ice and floes, the relief baked in as light from the upper left. Alpha is the land (255; 224 the sea), for the sea's glint. About 320 KB: the one fetched first. |
| `globe/ithaca-4096.webp` | 4096×2048 | The same, sharper: fetched only when the globe is over `CGL.hdAt` (660) device px across (a desktop screen) and the GPU takes it. About 940 KB. |
| `globe/ithaca-clouds.webp` | 1024×512 | The clouds' cover as gray (the trade winds' puffs, the winter storms' decks and swirls), turned 0.45 of the way around on the globe at the start (`CGL.cloudShift`), then drifting slowly east over the ground (below); half as thick over land (`CGL.landCloud`). It wraps left to right, so it can turn for ever. About 42 KB. |
| `globe/ithaca-clouds-2048.webp` | 2048×1024 | The same clouds at the size they are drawn (`sky.py`), for the main menu's planet, which shows them as fine as its ground. About 95 KB; fetched only with **Menu background** on **Planet**. |
| `globe/ithaca-night.webp` | 2048×1024 | The towns' lights as gray: along the coasts, the rivers and in the territories' hearts, few in the Bloom and none on the ice. Shown on the night side, faint where nobody holds the ground, bright where a colony does (`CGL.lights`). About 27 KB. |

How they're made (reproducible, fixed seeds): `python3 tools/atlas/make.py all` remakes the planet from nothing, about 20
minutes on 4 cores (numpy, scipy, Pillow, gcc); or one step at a time:

| Step | What it does |
|---|---|
| `make.py land` | The land. `shape.py` says where everything is (the first atlas's fields from `first_shape.py`, then what is carved, joined, raised and set as islands; which borders follow mountains and which rivers); `land.py` grows the mountains and runs the rivers down them (the slow part, in C: `planet.c`), to `out/land-4096.npz`. |
| `make.py paint` | The picture: the regions' ground, snow, sea and light (`paint.py`; `grade` is the last step of color, a little richer than a satellite's so regions read through the air), to `out/surface.png`. |
| `make.py pack` | The files above and `lore/ithaca-map.webp`; the clouds and the lights are `sky.py`. |
| `make.py lines` | The outlines, traced from the land into `js/contingency-globe.js`, and the markers' places and the coarse territory map in `js/contingency-atlas.js`. The rules in that file (territories, borders, crossings) are never touched. |
| `make.py data` | `tools/atlas/data/`: the land as small files for other tools (its README.txt). |
| `make.py atlas` | The Lore guide's two atlas pictures. |
| `make.py thennow` | The Lore guide's Ithaca I, then and now (`then_now.py`), from `art/globe/`; not part of `all`. |
| `make.py check` | The land borders on the ground are the rules' own, and every marker and landmark stands on its territory. |
| `finer.py OUT` | The same ground 2, 4 and 8 times finer where the space maps look down on it ("Ithaca I's finer ground"); not part of `all`, kept out of git. |

`node tools/contingency-atlas-test.js` checks the same from the game's side. After a change to the planet also remake what is
drawn from its picture: `python3 tools/atlas/finer.py GROUND`, then `python3 renderer/post/orbital_sky.py GROUND art/orbital`, `GROUND=GROUND python3 tools/ringsky/ringsky.py`,
`python3 tools/menu_icons.py . art/menu`, then `GROUND=GROUND python3 tools/ringsky/ringsky.py lore tools/atlas/out/orbit` and `python3 tools/atlas/make.py orbit thennow`. The light, halo, glint, haze and tints are the shader's (`CGL_FS` in
`js/contingency-draw.js`; the per-pixel globe in `cglShade2d` mirrors it: change both). In the one-file build the pictures
are `dist/globe.js` (2048, clouds and lights) and `dist/globe-hd.js` (4096), fetched when Contingency first opens or
**Menu background** is on **Planet**.

**The clouds drift** (the owner's loose end, Nov 23 2026): they are a layer of their own over the ground, turning a
little faster than it, east, so the globe reads as having weather: `CGL.cloudDrift` (1/1100 of the way around a second,
a lap in about 18 minutes; by the page's clock, never the run's), still when the device asks to reduce motion. The
picture moves as a whole (no bands sliding at different speeds, which would smear it over a long session). In WebGL only
the planet's canvas is drawn again, each `CGL.cloudStep` (0.5) device px of drift; the per-pixel globe keeps the shaded
planet without its clouds and lays them over it again, a few rows a frame, every `CGL.flatCloudMs` (240 ms). To make
them faster or slower, change `cloudDrift`; to make them read more as weather, the cover itself (thicker bands, more
breaks) is `clouds` in `tools/atlas/sky.py`.

### The Lore guide's pictures (`art/lore/`)

The main menu's Lore guide (`#screen-lore` in `index.html`) shows a few pictures of its own. They are plain `<img>`
tags (with `data-src`, loaded when the guide first opens), not manifest keys: to change one, replace the file at the
same size, or point the tag at a new one. Keep them small (WebP; the atlas, the largest, is about 550 KB).

| File | Size | What, and how it was made |
|---|---|---|
| `lore/ithaca.webp` | 1280×720 | Ithaca I from orbit: the planet by day with the Ring across it, Argos, a few ringfall streaks and Corvane top left. The Ring map's own planet painted in full daylight (`GROUND=GROUND python3 tools/ringsky/ringsky.py lore tools/atlas/out/orbit`), put together by `python3 tools/atlas/make.py orbit`, which also crops `art/menu/campaign.webp` from it. |
| `lore/ithaca-then-now.webp` | 1600×840 | Ithaca I, then and now, on the guide's Ithaca I page (Dec 23 2026; it replaced the catalog plate, whose numbered planets read as "Corvane IV"): two globes in two plates, the same face (longitude −106°, latitude 16°), size and light. Left, as the survey found it at T−60: coral rock, dust and ice, the Bloom in wide bands along the ringfall belt and either side of it (LORE.md: Before the garden), hardly any of it in the Rust, which is the same bare ground in both. Right, as it is now: the Contingency globe's own face. Made by `python3 tools/atlas/make.py thennow` (`tools/atlas/then_now.py`, fixed seeds, under two minutes) from `globe/ithaca-4096.webp`, the clouds and `tools/atlas/data/territory.png`: the relief is read off the globe's own picture and lit again over bare ground, so coasts, mountains, rivers, seas, caps and the Cinderlands are the same in both. `FACE`, `LIGHT` and the Ring's `OPEN` and `SLANT` are at its top, the bands in `bloom`. No words in it: the page writes the dates over it, and shows it as two halves (`.lp-pair` in style.css), cut closer on a phone so the globes are bigger. About 180 KB. |
| `lore/atlas.webp` | 2400×1620 | The atlas of Ithaca I (LORE.md: The atlas, approved by the owner): every region, territory, sea and named place, the ringfall belt, Argos in the corner. The planet's own picture lettered, made by `python3 tools/atlas/make.py atlas` (`tools/atlas/atlas.py`: where each name goes, the legend, Argos); shown on the guide's The atlas page, a tap enlarging it. `lore/atlas-globe.webp` (1760×680): three sides of the globe, from the same command. |
| `lore/ithaca-map.webp` | 512×256 | Not in the guide: the menu planet's face for the first moment, till the sharp ground is there (`js/menuplanet.js`; and the Contingency globe without WebGL), equirectangular (longitude −180° at the left edge), with no labels or borders. Its alpha holds the night lights (255 none, 254–225 ever brighter). Written by `python3 tools/atlas/make.py pack` from the Contingency globe's surface and lights, about 36 KB; inline in the one-file build (`window.ITHACA_MAP`). |
| `lore/region-<biome>.webp` | 1280×720 | A photograph of each region (`desert`, `jungle`, `polar`, `autumn`, `savanna`, `swamp`, `volcanic`, `springs`, `tropical`, `alien`, `lunar`, `seafloor`), all real game in photo mode, at 72–100 px a tile, each at its own hour and weather: no colony, no oil, no rows of deposits. `node tools/region-shots.js outDir` takes them again from its table `SHOTS` (map type, seed, place, zoom, hour, weather, the animals' dice); `--find` looks for new places on new planets and `--rows` tries rows of your own. WebP, quality 70, each under about 170 KB. The Hollow has no picture: it was never surveyed. They must read at 360 px wide (the regions page, two across; a phone about 320) and with their lower half darkened under a title: they are also the backdrops of the menus, the multiplayer lobby and the missions' cards (`regionPic` in js/ui.js). Shoot them again when the ground, the plants, the animals or the deposits are redrawn: `node tools/retake-pictures.js regions-1,regions-2 --install` (last: Dec 26 2026, for the natural land). |
| `lore/region-colony.webp` | 1600×900 | Not in the guide: a colony at night in autumn forest, the About screen's picture and backdrop. A real game in photo mode, 62 px a tile (`node tools/retake-pictures.js region-colony --install`). |
| `lore/murmur-<class>.webp` | 480×360 | The Deep (`murmur-deep`: `renderer/b/murmur_dark.js` `v=mask&c=deep&roots=1&hero=1&tod=night&look=ring&pulse=0.35`), the Scuttler, Brute, Leech (feeding, with the power line it drinks from), Spitter and Sapper at night, 3/4 view, built to LORE.md's art brief. Made with `renderer/b/murmur_dark.js` (`v=mask&hero=1&tod=night`) by `renderer/whitehands/render.py`, which remakes them. |

The guide also shows the game's own `buildings/lander@0`, `lander@1`, the night Trade Post, Uplink, Command Base and
*Wren* (`tod/night/...`); the four callsign emblems are inline SVG in the page.

### The scenes behind the main menu (`art/menu/*.gz`, `js/menuscenes.js`)

Not pictures but real colonies, played by the computer and saved, each shown along its own slow camera path (**Settings, Menu background: Classic**). To add one:

1. **A line in `MENU_SCENES`** (`js/menuscenes.js`): `{ id, name, make, time, weather, path }`. `make` is the game to play: a `biome` (`'polar'`) or a map type by its name (`shape: 'The Geode'`), `seed`, `size`,
   `mode: 'colony'` for a large colony at peace (20 to 40 `minutes`) or a battle (8 to 15: somebody wins sooner or later). `far: true` lands the colony at the top of the map, which suits the free upper part of the
   screen; `landmark: ['spire', 36, 9]` puts a landmark near that tile. `time` and `weather` may be left out: a clear day.
2. **Make its file:** `node tools/menu-scenes.js <id>` (a few minutes; it says round which tiles the colonies stand). To look for a good seed first: `node tools/menu-scenes.js --try '{"biome":"polar","seed":7,"size":2,"mode":"colony","minutes":30}'`.
3. **Look at it:** serve the folder (`python3 -m http.server 8000`), then `node tools/menu-scenes-shots.js http://127.0.0.1:8000/ <folder> <id> --map` takes the whole map and the view at each point of the path behind the real menu;
   `--bare` leaves the menu out, `--size 390x844` or `--size 3440x1440` shows other screens.
4. **Set the path** by those pictures: two to four points `[x, y, zoom]`, a tile and how many pixels a tile is wide at 1366 × 768. The point stands in the free part of the screen, between the title and the rail and above the console.
   Changing the path needs no new file.
5. `node tools/menu-scenes-test.js`.

What looks good: the middle of the frame full of buildings, roads and moving robots, with a shore, a cliff, lava or a landmark at its edge; 34 to 46 pixels a tile; a path of 5 to 20 tiles (the camera takes three minutes
along it, slowest at both ends). What doesn't: open ground or fog of a map's empty side, a path that ends on nothing, and very bright ground behind the title (the shading holds over pure white, but the picture looks washed out).
The light moves on by about two and a half of the day's twelve minutes while a scene shows, so choose the hour by both ends of the path: `late` ends in golden light, `afternoon` in the first red of evening (it turns brown and red ground flat red), `golden` in the evening with the lamps on,
`blue` begins with a lit colony at night and ends in full morning light (good for a landmark at the end), `night` stays night. `dusk` soon gets too dark for violet, brown and red ground. Weather over 0.3 grays the picture.
Buildings are lost in a dark ground without lamps, and a landmark at the start of a path must stand right of the title: at least 16 tiles from the map's left edge.

**The set** (Dec 31 2026): 28 scenes, 805 KB. Two are at war (the owner's ask): `siege` (Emberwood, an army and Missiles) and `swarm` (the Polar Caps by night, the Murmur from every side, ended by a nuclear missile 90 seconds in). Their ground is torn up when the file is made (`warStage`, tools/menu-scenes.js) and the fight kept going while they show (`mscWar`, js/menuscenes.js). The rest: Two of the Rust by day (the first visit's), the other eleven regions, three on Ithaca I and the six special maps The Gray Sound, Under the Ice, The Giant Forest, The Geode, The
Salt Mirror and Emerald Caldera (`caldera`: saved half a minute before the lava comes, so it is seen flowing in the first minute), and `blackrock`, a colony in its cavern. Maps of size 2 with the "Lakes" shape give the best coasts; from about minute 16 the colonies have rail. Of the space maps, Orbital platforms is in it (its planet's picture comes with the scene, `mscOrbArt`, and its camera may look past the map's edge); the others are not.

### Batch 16: the Hollow, the Murmur's tunnels, and new Fiber and Oil (installed)

Rendered with the renderer in this repository (`renderer/tools/render_install.sh`, then `renderer/tools/install_art.py`
writes the WebP files; the design sheets came from `renderer/preview/hollow_sheet.py` and `resource_sheet.py`).

**The Hollow** (biome key `hollow`, `art/biomes/hollow/`, the chasm pieces in `art/canyon/*-hollow`). Every key ends
`-hollow`, so it all loads only when the Hollow is played (`LAZY_BIOMES`; in the single file, `dist/biome-hollow.js`
beside the page). It is always night there: the ground and anything drawn with it are lit like the other biomes' and
graded by the night light, with `-glow` images for what gives its own light; the standing pieces are night renders,
drawn as they are (`TOD_NEVER` takes in keys ending `-hollow`).

| Key | What | How it's drawn |
|---|---|---|
| `ground-hollow`, `water-hollow`, `rock-hollow` (+ `ground-glow`, `water-glow`) | Cave floor of gray-violet silt and worn stone flags under the Bloom's moss and root-veins; black lakes with the roof's Bloom reflected; the black cave wall | 512 seamless, as every biome; the rock darkens toward the middle of a mass (`hollowRockDark`) |
| `cliff-hollow`, `wall-hollow` | A ledge face (128×48); the cave wall's face where rock meets floor (128×64, new) | `wall-hollow` on a floor tile under a rock tile, 0.7 of a tile tall (`hollowWall`) |
| `chasm-*-hollow` | The canyon set, its void deeper than any surface canyon's | as the canyon set |
| `plant-hollow-1…6` (+ `-glow`) | Bracket fungus, geode puffballs, a tendril star, gypsum cave flowers, a dripstone, a spore cushion | as every biome's plants; its glow from the art itself zoomed in, `drawPlantGlow`, so keep it crisp |
| `vein-hollow` (+ `vein-glow-hollow`) | The Bloom-vein node, the Hollow's Fiber: root-veins heaving out of the floor round three glowing bulbs | the resource `vein`'s art, 1.4 tiles, anchor [0.5, 0.6145] |
| `floater-hollow` (+ glow) | A floating Crystal mass: a raft with a crust of lilac crystal on top, a crystal beard and roots below | 8.3 tiles, over each mass in `S.hollow.masses`, drawn with each tile under it but only on the platform and the chasm around it (`hollowDecorTile`) |
| `chamber-hollow` (+ glow) | A side chamber's floor: robot parts laid out in rows | 3.35 tiles, over each of `S.hollow.chambers`, on open floor only |
| `pillar-1-hollow`, `pillar-2-hollow` | Stone pillars with spiral grooves the Bloom climbs, fading up into the dark | 3.3 tiles, anchor [0.5, 0.8], on each of `S.hollow.pillars` (`drawPillar`) |
| `deep-mound-hollow` | The Deep's mound: its white fingers around the mouth, roots and crystals around it; `deep-mound-pulse-hollow` is its veins' light (`renderer/b/murmur_deep.js`, `game=hollow`) | 5.6 tiles at the nests' size (`drawMound`) |
| `breach-light-hollow`, `breach-beam-hollow` | The pool of daylight under a breach (a soft mask) and the column of pale gold with dust | under the mask the baked ground shows as by day, warmed (`drawBreachLight`, `drawDayGround`); the column is added over everything (`drawBreachShafts`), 2 × (radius + 0.6) tiles wide, twice as tall, its foot at 0.86 |

The night glow map also carries a faint light along a black lake's shore, a chasm's lip and the foot of a cave wall
(`hollowTileGlow`).

**The Murmur's tunnels, on every map.** The ridges are drawn in code as smooth curves (`tunnelRuns`, `paintRidges`,
`paintRidgeVeins` in `js/render.js`; `renderer/tunnels/ridges.js` is the reference): each run of a network between forks
and ends is one curve through its tiles, each tile's point nudged off its middle, the earth in the ground's own color,
tapering where it's still digging, the veins glowing at night with pulses running back to the nest. The curves are
smoothed so they sweep across the tile grid, and zoomed in they're drawn live at the screen's own resolution (filled
outlines, layer by layer), so they stay crisp at any zoom; zoomed out they come from a baked layer, of which only the
blocks around the tiles that changed are drawn again. The redraw (Nov 2026; proposal): loose spoil spilled either side,
paler and drier than the ground with a damp foot; the shaded flank down-right; the back rounded in narrower, paler bands
toward a pale crest; and here and there a short fissure off the crest where the crust split, with a pale lip (all in
`paintRidges`, baked as before). Exits are art: `tunnel-exit` (1.05 tiles, anchor [0.5, 0.6145], with
morning, evening and night versions) and `tunnel-exit-collapsed` (drawn with the ground while it stays shut).

**Fiber and Oil, on every map** (`art/resources/`). (Both since redone in code: Fiber as Lantern Cane, Batch 34, its
images removed; Oil as a puddle of crude, Batch 20.) Fiber's Stalks were then **Reedcane**: a clump of jointed sage-teal
canes with mint plumes. `stalk` is full grown and `stalk-1`, `stalk-2`, `stalk-3` show it a quarter, half and three
quarters grown back, drawn full size (`stalkKey`); `stalk-glow` and `stalk-3-glow` are the plumes' light at night. All
192 px (glows 128) to keep the page small. Resources are graded with the ground at night, so they have no time-of-day
versions; their light is laid over them on screen, sharp at any zoom (`drawResGlow`). (This batch's Oil look, soaked dark ground with the
Pathfinder's survey stake on each tile, was replaced in Batch 20 by a puddle of crude made in code; the `oil`, `oil-glow`
and `oil-seep` images are gone.)

### Batch 17: the Leech, the Spitter and the Sapper, and the Murmur's light (installed)

**The creatures here were redrawn as the White Hands on Dec 30 2026** (the owner's pick): the same names with more frames
(walk 8, idle 8, hit 7, die 5; leech-feed 8, spitter-spit 7, sapper-dig 8, under 6, up 10; the full list with times is
`renderer/whitehands/suite.py` and `SWAP-MAP.md`). The shot (`fx-spit*`) was made anew the same day. What follows is the
first set: how each key is drawn still holds.

Rendered with `renderer/b/murmur_moles.js` (the owner approved the forms sheet, `renderer/preview/forms_sheet.py`), then
`renderer/tools/install_murmur_forms.py` writes the WebP files (RENDERER.md, "The Leech, the Spitter and the Sapper").
Every Murmur key (the Scuttler's and the Brute's too, re-rendered with the rest) loads only in a game with the Murmur:
`ensureMurmurArt` in `js/render.js`, and in the single file the bundle `dist/murmur.js` beside the page, with their
morning, evening and night sets (`MURMUR_TOD_KEYS` in `art/tod/tod-keys.js`).

| Keys | What | How it's drawn |
|---|---|---|
| `scuttler-f0…3`, `brute-f0…3`, `leech-f0…3`, `spitter-f0…3`, `sapper-f0…3` | Walking frames, 256×256, straight down, facing right, no ground or shadow | The frame `MURMUR_LOOK.size` tiles across: Scuttler 0.62, Spitter 0.73, Leech 0.81, Brute 0.82, Sapper 0.9 (true to one another but the Brute, shrunk to fit the map), turned to face, a shadow under it; the frames go by the distance walked, its weight swaying with each step (`MURMUR_MOVE`, `murmurGait`) |
| `leech-feed-f0…3` | Feeding: the star pressed to the power, pulsing open and lit, the sac swelling with each draw | Looped while `u.pose` is `feed` (0.18 s a frame) |
| `spitter-spit-f0…3` | Wind-up (head back, pouches swollen and burning), the spit (jaws wide, the volley leaving), recoil (head thrust on, pouches emptied, the last grit leaving), recovering | `spit`: 0.42, 0.14, 0.2 and 0.24 s |
| `sapper-dig-f0…3` | Digging in, nose first: each spade hand in turn thrown up and back with a load of soil, clods in the air over its back, a crater of fresh soil around the hole | `dig`, 0.13 s a frame |
| `sapper-under-f0…3` | Under the ground: only a dome of soil heaving and splitting, a short ridge behind it, crystal chips turned up in the cracks | `under`, 0.22 s a frame, only within sight of the colony (6 tiles of its buildings, bots or lamps); its fresh ridge is drawn behind it in code, like the tunnels |
| `sapper-up-f0…4` | Coming up: the ground bursting, star and fingers breaking through, head and hands out, shoulders, climbing out | `up`, 0.17 s a frame, once, held on the last |
| `<every key above>-glow` | The crystal's light alone (and the Leech's sac, the Spitter's pouches): the night render's glow pass, bloomed, one gain per creature | Added over the sprite (`murmurGlow`) as bright as it's charged (`u.charge`), weak by day and full at night, breathing |
| `fx-spit` | The Spitter's shot in flight: a gob of violet slurry with ground Crystal in it, its tail whipping, pointing right: a loop of 10 frames of 320×160 | 1.9 tiles across, its head where the shot is, in an arc with a shadow under it (`drawSpits`) |
| `fx-spit-mouth` | The burst at the mouth: 6 frames of 192 | 1.15 tiles across |
| `fx-spit-hit` | The splash, sinking to a stain: 12 frames of 256 (came from the left) | 1.7 tiles across, turned the way the shot came; the last frame fades over 2.4 s |
| `fx-spit-drop` | 4 small splats of 64: what it sheds on the way | 0.26 to 0.42 of a tile |
| `fx-spit…-glow` | The light of each alone | Added over it, more at night. All made by `renderer/fx/spit_volley.py <folder> install` (Dec 30 2026) |

The sprites are rendered hungry (`charge=0.3`): their light is added by the game, so a hungry one is dull and a full
one burns. Everything else is drawn in code: the violet light on the ground around every Murmur at dusk and night
(the light pool tinted `WILD_COLOR`, as bright as it's charged), lamps and building glow dimming where a Leech drinks, a
shorted building's dark gun and the arcs crawling over it, and the Sapper's fresh ridge. The Lore guide's Spitter
(`art/lore/murmur-spitter.webp`) was rendered again for its brighter pouches.

### Batch 32: the atlas's landmarks (installed)

Drawn anew on Dec 26 2026, each in two halves that install themselves: the landmarks of nature with `renderer/nature/landmarks.py`,
what people made and The Dam's walls with `renderer/blend/made.py` (both below). `renderer/b/landmark.js` has their first look, kept
for reference; its two scripts are gone. Passenger Town has its own (`renderer/b/ptown.js`). The set pieces of a
Contingency battle (`js/landmarks.js`, README, Contingency), at true scale (10 world units a tile) in the buildings'
57-degree view; the town's ground, Glass Lake and Silent Crater straight down. No ground is drawn: an invisible floor
hides what's buried, soft stains blend each foot into the map. Every key starts `lm-`, so it all loads only in a battle
with a landmark (`ensureLandmarkArt`; in the single file, `dist/landmarks.js` beside the page, with its morning,
evening and night sets: `LANDMARK_TOD_KEYS` in `art/tod/tod-keys.js`). About 1,860 KB in all, The Dam's walls among them, and Passenger Town's own
(`lm-pt-*`, about 520 KB) on top, only in a game with that town.

**The landmarks of nature** (the Spire, the Stone Forest, the Long Falls, the Clock Geyser, Glass Lake, Silent Crater) were
redrawn on Dec 26 2026 to look like photographs of real places, as the natural land does (NATURE, `js/nature.js`); the old and the new land show the
same pictures. They come from `renderer/nature/landmarks.py`, not from `landmark.js` anymore:
`cd renderer && python3 nature/landmarks.py <out> geyser`, look at `<out>/geyser-*.png`, then
`python3 nature/landmarks.py install <out> geyser` (WebP into `art/landmarks` and `art/tod`, each within its byte limit in `MOST`).
The standing ones are solid shapes in `scenes.h` (a height or distance function and a material each), lit by a small path
tracer (`trace.c`, built by the script with `cc`) with the sun at the upper left and their own soft shadow in the picture; one trace gives day,
morning, evening and night, each brought to the light the game puts on the ground then. The lake and the crater are height fields
seen straight down (`flat.py`), by day only. After dark a landmark that stands tall gets a little moonlight on the faces turned to it
(`moon`), so that it reads against its own shadow; the Spire's rubble takes the violet its crystals throw, so that it lies on the lit ground
and not in a black hole. `install` stops at a picture that its canvas cuts off (any alpha over 4 in the outermost row or column). It
rounds what is see-through to 64 steps itself (32 or fewer for the pictures in `SOFT`) and packs it without loss: smaller than `cwebp`'s own
`-alpha_q 70`, whose few steps show as rings in soft shadows and glows, and the bytes saved go to the colors. A flat picture's fine detail belongs in
its color, over a smooth see-through part (`smoother` in `flat.py`): the crater went from 82 to 44 KB that way. The Stone Forest has six
shapes; `lmStones` gives each pillar the one whose nearest twin is furthest away, 2% under to 16% over its size. What to keep to when one is changed: its anchor and scale (the solid tiles stand
under its rock; where they do change, give the file a new name, as `lm-spire-b.webp` and `lm-pillar-1b.webp` have: on a slow line `sw.js` shows a
returning player the picture kept from last time, which mustn't be drawn by the new one's measures); earth, scree or snow run up against its foot, thinning out to nothing, never a hard edge; quieter than a deposit, and no color
that could be Ore, Crystal, Uranium, Titanium or Stone unless it is that; look at it in the game at 24, 40, 72 and 110 px a tile, by day
and at night, before looking at the picture itself. What moves is in `js/landmarks.js`, made of a few small soft pictures drawn once from noise
(`lmPuffPic`, `lmFoamPic`, `lmThreadPic`) and tinted to the hour (`lmWhite`), still under reduced motion (`lmStill`). The geyser's jet is a
loop of 22 pictures (`LM_JET`, `lmJetPic`): two thousand drops thrown up in surges, each on its own fall, wrapped round so that the end runs
into the start, soft to nothing before the picture's edge; they are drawn one at a time in the last seconds before an eruption, so that no frame is slow.

| Key | What | How it's drawn |
| --- | --- | --- |
| `lm-hull` | The Pathfinder's hull: the long white joint lander half under the sand it came down in, rippled drifts along it and over its tail, the Accord stripe faded to gray, PATHFINDER worn thin on its side, the seed vault's hatch open with its ramp down | 7.96 tiles, its middle on the line between the two rows of its 5 × 2 tiles; the Seed Vault mission's and Pathfinder salvage's hull too (loaded there as well, drawn the same way over its tile) |
| `lm-spire` (+ `lm-spire-glow`) | The Ring Shard Spire: a split shard of gray moon rock leaning out of the ground it heaved up, six-sided violet crystal growing out of its cracks in uneven crusts, bare rock between them, and broken among the slabs around its foot | 5.54 tiles, anchor [0.46, 0.66]; its glow (the crystals and what they light on the rock) added, breathing, faint by day and full at night |
| `lm-pillar-1…6` | The Stone Forest: rust-brown sandstone in beds of uneven thickness, cracked down its joints, dark varnish and pale dust on it, undercut by the wind; a stout one, a thin one, a hoodoo with its cap, a broken stump leaning on its rubble, a tall one, two on one foot | 3.57 tiles (384 px; wider than the first ones, 2.38, so that the shadow is whole; the rock itself is as large as it was), anchor [0.5, 0.58], one on each pillar tile |
| `lm-falls` (+ `lm-falls-flow`) | The Long Falls: a wet, mossy bluff as wide as the rock behind it, dark smooth water in a notch before it goes over, strands that let the rock show, side trickles running from ledge to ledge, froth in the pool | 4.31 tiles at the cliff's foot (the pool and stream are the map's water); threads of water sliding down inside `lm-falls-flow` (a mask: where water falls), foam and spray in code (`lmFalls`) |
| `lm-geyser` | The Clock Geyser: a pale sinter mound, scalloped terraces that come and go, shallow pools held behind their rims, gold and rust mats where the hot water runs off | 4.02 tiles, drawn (`lmLow`) under the animals and robots walking on it, its cone (`LM_CONE`, cut out of the same picture) again in front of them; its breath of steam, the seething before it goes, the eruption and the steam that hangs after it in code (`lmGeyserPlume`) from the simulation's clock |
| `lm-house-1…3` | Passenger Town's houses in a game saved before Dec 23 2026 (`lmTownOld`): small shelters nobody ever lived in, ribbed sheet roofs (red, slate, green) rusted, patched and slipping, a porch, weeds to the sills, a creeper up one corner, every window dark | 1.72 tiles, on each house tile, each moved and scaled a little on its own; after dark a lamp in one house in three, drawn in code on its right-hand pane (`lmPane`; `LM_PANES` has the pane's corners in each picture, so a house reshaped needs them anew) |
| `lm-sign` (+ `lm-sign-glow`) | The welcome sign: a chipped enamel board leaning back on two posts, WELCOME TO ITHACA, PASSENGER TOWN, a creeper over one corner, its flower bed gone to dry stalks and loose stones, so that it suits sand, snow and grass; its two lamps still come on | 1.82 tiles; `-glow` is the same scene, all of it black but the worn letters and the lamps' wash on the board, added after dark, flickering now and then |
| `lm-town`, `lm-town-s` | The street in front of those houses: cracked asphalt with grass come through it, a worn center line, going to pieces over its last tile, pavements and paths of slabs heaved, turned or lost. The lawns are the game's own ground, a few darker tufts on them | 9 tiles square, straight down, by day only, with the ground (the compact town: one row of houses) |
| `lm-pt-welcome`, `-home` | Passenger Town, the owner's look B, "the district" (`renderer/b/ptown.js`; `renderer/tools/render_ptown.sh`, then `renderer/tools/install_ptown.py`): the avenue's north side, two prefab blocks six stories high with loggias, the second with a tower of ten, WELCOME and HOME in red letters on their roofs. All of the town is Arrival City's concrete and windows, neutral and long empty: moss, ivy, long grass, street trees grown big; after dark the letters and about a quarter of the windows are lit | 3.94 tiles, each on its 3 × 1 |
| `lm-pt-flats`, `-school` | A low L of flats, a mosaic on its gable; the school, its yellow trim, painted court, swing and climbing dome | 2.95 tiles, each on its 2 × 2 |
| `lm-pt-stele`, `-tram` | The clock with the Ring around its top, on the square (as Arrival City's); two tram cars waiting at a glass shelter, grass around the wheels | 2 and 2.6 tiles, on 1 × 1 and 2 × 1 |
| `lm-pt-ground`, `-ground-s` | The town's ground: old lawns, the avenue and side street cracked and overgrown, sidewalks, two tram tracks, the paved square (`-s`: the compact one's three rows) | 11 tiles square, straight down, by day only: the ground's light grades it |
| `lm-pt-shade-n`, `-shade-s` | The shadows its buildings throw on the ground, black and see-through: the avenue's north side, and the rest | 13 tiles square, straight down, one for each time of day (the sun moves; the low morning and evening ones are shortened) |
| `lm-lake` | Glass Lake: ice clear to its bed, dark over the deep, cracks going down into it, bubbles frozen in stacks, a ridge of broken plates from shore to shore, stones and drifted snow at its rim | 12 tiles square, straight down, with the ground |
| `lm-crater` | Silent Crater: a slumped wall in steps, a floor with a central peak and small later craters, rock thrown out around it | 8 tiles square, straight down, with the ground; mostly light and shadow laid over it, so the ground's own grain goes on across it |
| `lm-shaft`, `-2`, `-3` | A shaft of the Breach Fields (three, so that no two beside each other are alike): the ground broken away in a ragged mouth, slabs heaved up on one side of it, a crack or two running out, pale and dark layers of rock on the wall the sun reaches, black below, two or three clumps of dull crystal on the lip, roots over the edge | 1.61 tiles; in code a faint violet low on one wall after dark, and a breath of pale air out of it and in again (`lmShaftGlow`), still under reduced motion. Never more light than that: a bright ring around each reads as a Crystal deposit |
| `lm-wreck-kestrel`, `-survey`, `-halvard` | The failed landings, the hatch toward you: the *Kestrel* (a boxy cargo lander broken in two, half under the marsh, reeds grown up around it), the *Ninth Survey* (a slim craft burnt and banked with ash, its antenna mast and dish down), the *Halvard* (a relay tender nose-down at the end of its furrow, its open cargo bay full of leaves) | 4.94 tiles over its 3 × 2 tiles; a ring fills at the hatch while it's held |

**The landmarks people made** (the hull, the wrecks, the shafts, the sign, the old houses and their street) were redrawn on Dec 26 2026 to
look like photographs from the air, as the natural land does; the old and the new land show the same pictures. They come from
`renderer/blend/` (Blender's Cycles from Python: `pip install bpy`), not from `landmark.js` anymore:
`cd renderer/blend && python made.py <out> hull day quick`, look at `<out>/day/hull.png` on the region's own ground color, then all four hours
without `quick`, then `python install_made.py <out> hull` (WebP into `art/landmarks` and `art/tod`, each within its byte limit in `MOST`).
`kit.py` has the parts: `skin` (a painted metal skin with panel lines, chips, rust, scorch and torn holes, one picture for color, relief and what is
gone), `hull` and `plate` (that skin on a dented form), `Earth` (the ground a thing threw up and lies in, in the region's own color, fading out
in crumbs), `stones`, `blades` (reeds and grass), `litter` (leaves), `concrete`, and the light of each hour, set so that level ground
comes out the color the game's own has then. What to keep to when one is changed: its frame (`FRAMES`: scale, anchor, size), so that the solid
tiles stay under it; nothing whole and nothing straight that has lain there thirty years; earth, sand, mud or leaves run up against
it on every side, never a clean outline; one thing to know it by at 24 px a tile (the split in the *Kestrel*, the *Halvard*'s wings, the hull's drifts);
only what would really give light glows after dark. Look at it in the game at 24, 40, 72 and 110 px a tile, by day and at night, before the picture itself.
The game draws a wreck and the hull in two layers: the whole picture on the ground (`lmApron`, under the robots, with roads, tracks and oil
showing through ragged gaps in it, `lmTorn`, and a covered deposit drawn again on top), then the craft alone standing up in front (`lmDraw`, cut to its outline in `LM_BODY`,
in tiles from the anchor). Move or reshape the craft in the art and its outline has to follow. The shafts are holes, so they are all on the ground.

### Batch 31: the Harrow, the behemoth (installed)

**The Harrow was redrawn as a White Hand on Dec 30 2026**: walk 24 frames, idle 12, bite 8, slam 25, hurt 4, die 15, up 23,
one movement each, crossfaded where slow (`HARROW_POSES`, `HARROW_DEATH`; `renderer/whitehands/suite.py`). It has no
spires, so the shards of its death are gone, and its riders are part of its body. `harrow-crater` and `harrow-cracks` are
unchanged. What follows is the first set.

The owner chose direction A of the behemoth sheet (design/behemoth/BEHEMOTH-SHEET.md): **the Harrow**, the walking siege
mound, with two borrowings (Scuttlers riding in its spine crack, a cave-in crater where it comes up). Rendered with
`renderer/b/murmur_behemoth.js` (`c=harrow&game=1`: every pose centered on the body like the walk, the ground effects
left to the game) at 1024 and composed to 512 by `renderer/tools/render_harrow.sh`, hungry (`charge=0.3`), at every
time of day; `renderer/tools/install_harrow.py` writes the WebP files and the glow images. In the Murmur's lazy bundle
with the rest of them (`MURMUR_ART`, `MURMUR_TOD_KEYS`, `dist/murmur.js`). Made a fifth smaller on the map (Nov 22
2026: 6 tiles to 4.8), its frames went from 640 to 512 (the same pixels a tile), which paid for the new ones: 20 keys
instead of 13 for about the same bytes.

| Keys | What | How it's drawn |
|---|---|---|
| `harrow-f0…7` | Walking, half a step a frame (`f=0, 0.5 … 3.5`), its body dipping as each pair of feet comes down and its shoulders rolling with the leading hand: a badger-mole the size of a hill, its back a mantle of banded geode plate split down the spine where a ridge of crystal spires stands, the core lit through seams in the plate, plated neck and flanks, hands the size of a Hauler, the jaws open on a lit throat. 512×512, straight down, facing right, the frame 18 world units | `MURMUR_LOOK.harrow`: 4.8 tiles across (its body about 3.6 by 2.4), turned to face (swinging round eased, at most 1.4 radians a second, its hindquarters following its shoulders: drawn in two halves, bent up to 0.26 radians at the middle, `drawBent`), a shadow 3.4 by 2 tiles under it, a walking cycle each half tile it walks, each frame fading into the next (`L.blend`: at its size a flipbook shows), its weight dipping and rolling with its steps and leaning out of its turns (`MURMUR_MOVE.harrow`); standing, settled on a stance and breathing (a slow swell, its glow with it: `harrowMotion`, `harrowBreath`) |
| `harrow-slam-f0`, `-f1` | Rearing (the front of it up, hands raised and spread, the star flared) and the slam (hands flat on the ground ahead) | `HARROW_POSES.slam`: `HARROW.rear` s, then 0.6 s; its glow flaring. In code: a crouch first (drawn a little smaller and back), rising toward you as it rears, trembling at the top, then squashed into the ground as it lands; the screen shakes |
| `harrow-bite-f0` | The bite: lunging, head low and forward, jaws thrown wide on the lit throat, one hand swiping ahead | Half a second after each blow (at a robot or a building: `u.cd`), lunging forward 0.2 of a tile and back; its throat's glow flaring |
| `harrow-hurt-f0` | Flinching: head down, rolled away, the star clenched, the jaws wide | `hurt`, after a blow of 6 or more; its glow stuttering |
| `harrow-die-f0` | Dying, staggering: reeled back and rolled, head down, jaws wide, cracks of light racing across every plate (the seams and eight more, blazing) | `HARROW_DEATH` (`drawHarrowDying`): the first 0.9 s, swaying, its glow stuttering and racing out from the core (the glow clipped to a growing disc) |
| `harrow-die-f1` | Toppling onto its side, half its spires snapped off, the light in its seams going | 0.9 to 1.9 s, rolling a quarter tile to its side; the snapped spires are code: 28 shards flung out, tumbling, landing and fading (`drawHarrowDeathFx`) |
| `harrow-fall-f0` | Dead: rolled onto its side, limbs limp, the light gone, spires broken off beside it | Its body where it fell (`S.mur.husks`) from 1.9 s (the thud: a ring of dust in code, the screen shaking), its core gathering light, bursting at 2.8 s (a violet flash and shockwave in code) and going dark; fading out over its last 10 s |
| `harrow-up-f0…2` | Coming up out of the ground: the ground bursting with only its spires and hands through, head and shoulders out, climbing out; a crater of broken earth, torn slabs and lit cracks around it | `up`, `HARROW.up` s, once |
| `harrow-crater` | The cave-in crater it leaves: a dark throat, a heaped rim, torn slabs, cracks lit faintly | On the ground where it came up (`S.mur.craters`), 4.8 tiles, fading over its last minute (`HARROW.crater` s); its light at dusk and night. It stays open as a tunnel exit, so the exit's own art stands in its middle until warbots collapse it |
| `harrow-cracks` | The slam's broken ground: a disc of split earth, the cracks lit violet, slabs heaved up | Where it slammed (`S.mur.cracks`), 6 tiles (`HARROW_CRACKS`: the slam's reach, which didn't shrink with it), fading in 20 s, its light strongest at first |
| `<every key above>-glow` | The crystal's light alone: the night glow pass, bloomed, one gain for every frame | Added over it as bright as it's charged, by day faint and full at night |

Drawn in code: its light pool at dusk and night (7.5 tiles across, `L.light`), the Scuttlers riding on its back
(`drawHarrowRiders`: the Scuttler's own art, 0.45 of a tile, curled along its spine, one fewer each time two jump off), its hp
bar (2 tiles wide) and its ring on the minimap. The slam's dust, ring and flash are the game's own effects.

### Batch 18: the Airship and the Mooring Mast (installed)

The owner chose direction C from the design sheet (`renderer/preview/airship_sheet.py`): the **armored blimp** and the
**armored pylon**. Rendered with `renderer/b/airship.js` and `renderer/b/mast.js` (`v=c`), both teams, at every time of
day, by `renderer/tools/render_airship.sh`; `renderer/tools/install_airship.py` writes the WebP files (jobs.txt lists
each one; RENDERER.md, "The Airship and the Mooring Mast").

| Key | What | How it's drawn |
|---|---|---|
| `airship@0`, `airship@1` (+ morning, evening, night in `art/tod/<time>/bots/`) | The armored blimp: a stubby, flattened envelope in the Cargo Plane's and the Bomber's armor (gunmetal plates, team-color strips along its creases, an armored hood with a sensor visor and lit bridge windows), four ducted lift fans on pylons at its corners, a V-tail; its cargo pod is under the belly, out of sight. Straight down, facing right, 512 px, 30 world units across | `drawAirship` (from `drawPlane`, so a falling wreck's stand-in draws too): 3 tiles across × (0.94 + 0.1 × its height), so a touch bigger as it climbs off a Mast and smaller as it comes down; the hull runs about 2⅓ tiles. Turned to its heading. Moored it hangs at the Mast's mooring cup, 0.75 of a tile up the screen (the cup's mark, [0.5, 0.08] of the Mast's art; `AIRSHIP.lift`), its nose (the art's `dock` mark, 0.3855 of the frame ahead of its middle: `AIRSHIP.nose`) at the cup and its body lying back along the line; it rises off the cup and settles onto it in place, its shadow falling further off as it climbs |
| (code) | Its four lift fans turning | The `fan0`–`fan3` marks (fractions of the frame from its middle, `AIRSHIP_ART.fans`): over each, a dark blur over the art's still blades and three blades sweeping round with a fading motion trail, faster in the air, darker at night (`drawAirshipFans`); none when a fan is under 2.5 px |
| `airship-shadow` | Its silhouette (the day render's alpha), softened, 256 px, black | Down-sun of it like a plane's shadow: 0.8 of a tile down (and 0.7 of that across) moored, 1.05 cruising, at about 0.3 by day and fainter at night |
| (code) | Its light at night | The light pool, in its team color, on the ground where its shadow falls (the night render's windows, nav lights and strips are in the art) |
| `mast@0`, `mast@1` (+ morning, evening, night) | The Mooring Mast: a faceted concrete pylon banded in armor, a fuel line up its side in glowing Fuel-orange collars, an armored clamp head under the mooring cup; at its foot a bunkered loading bay with a lit blast door, a cargo lift and blast walls | `B3D`: one tile (scale 1.4, anchor [0.5, 0.615]), like the other buildings; its site is the shared `site` art |

The line between a linked pair is drawn in code: dashed, in its owner's color, from mooring cup to mooring cup, while
either Mast (or one of its Airships) is selected, its dashes running along it (`drawMastLine`). The Airship's
load (goods and riders) is shown on its panel, not on the sprite: the pod hides it.

**Aircraft shadows are their own shapes** (`artShadow`, js/render.js): the Vulcan Bomber's (twin fins, high swept
wings, napalm runs too: the same art), the Cargo Plane's (T-tail, four engines) and the Ring's craft (`drawCraft`) are
their sprite's silhouette, made once per image from its alpha (at most 256 px, a touch blurred, near-black
`rgb(4,10,16)`, kept on the art as `art.sil`), turned to the heading and drawn down-sun as before (0.7 across for each 1
down, further the higher it flies), at about 0.34 on the ground and 0.2 cruising. No art loaded: the old code outline
(`planeOutline`) or ellipse. The Airship keeps its own softened `airship-shadow`.

### Batch 19: crash sites, the wrecks aircraft leave (installed)

An aircraft Flak brings down falls burning and crashes, and its wreck lies where it came down for the rest of the game
(`S.wrecks`; README, "Aircraft shot down"), overgrowing slowly by biome. Each aircraft has its own crash site: its
broken, burnt airframe lying on the ground at the angle it came in. They were rendered here from each aircraft's own
scene with `renderer/b/wreck.js` (RENDERER.md: the `wreck` scene, its `c=` and `w=`, and the jobs in `jobs.txt`).

| Key | What | How it's drawn |
|---|---|---|
| `wreck-cargoplane` | The Cargo Plane, come down belly first: the nose broken off at the flight deck, swung aside and dug in; the tail snapped behind the wing and twisted away, its T-tail knocked flat; the right wing folded down onto the ground; the left wing missing its tip and its outer engine (they broke away in the fall: the engine lies on its side beside it); the roof burned through behind the wing, its frames showing. 512×512, 26 world units across (2.08 tiles) | Straight down, nose right, no ground, its own soft shadows baked in. Centered on where the wreck lies (`S.wrecks` x, y), turned to its heading (`a`), drawn `scale` tiles across (`ambWreckArt` in `js/ambient.js`, from `drawRemains`, over the burnt ground and under the growth) |
| `wreck-bomber` | The Vulcan Bomber: radome and canopy broken off and rolled ahead, the right wing's tip pod gone, the left fin flat on the ground beside the tail, the right one bent outward, a tailplane bent down, the deck over the engines burned through. 24 units (1.38 tiles) | The same |
| `wreck-airship` | The Airship (the armored blimp, `b/airship.js` `v=c`): settled heavily, its envelope collapsed on itself, long, flattened and buckled into folds, kinked behind the middle, the nose crushed into the ground, burned through in three places to its ring frames; one lift fan torn off and lying on its side, the others hanging off bent pylons, a V-tail fin flat on the ground. 34 units (3.4 tiles) | The same |

All three are neutral (one picture for every team: burnt, their team colors dead) and have morning, evening and night
versions (`art/tod/<time>/bots/`, keys in `art/tod/tod-keys.js`). **How they were made:** `wreck.js` builds the
aircraft with its own scene, then bakes every mesh into world space and cuts it into small triangles (so it can bend and
tear anywhere), gives each triangle to a piece by where it lies (the pieces, their hinges and how each lies are in
`WRECKS` at the top of the file), crumples the pieces (harder where they tore), lays them on the ground, and chars the
paint through its vertex colors: soot over the hottest places, heat-browned metal around them, gray-white ash where the
alloy burned through, scorched paint at the edges; every glow is dead, and the inside of the skin, seen through a tear,
is black. A few torn panels lie around it. A shadow catcher keeps only the shadows; the sun is kept high (52° or more), so
the shadows stay short when the game turns the wreck. Rendered at 1024 and composed with
`compose_any.py --b1 5 --b2 15`, then saved as WebP (quality 82) into `art/bots/` and `art/tod/<time>/bots/`:

```
cd renderer
node run.js out/wreck/day 'wreck:::wreck-cargoplane:c=cargoplane' 'wreck:::wreck-bomber:c=bomber' 'wreck:::wreck-airship:c=airship'
node run.js out/wreck/night 'wreck:::wreck-cargoplane:c=cargoplane&tod=night' ...   # and morning, evening
python3 compose_any.py out/wreck/day wreck-cargoplane wreck-bomber wreck-airship --b1 5 --b2 15
```

The Airship's needs `renderer/b/airship.js` (branch `airship-art` until it's merged). The rest of a crash is drawn in
code: the fall (the aircraft's own sprite drawn by `drawPlane` into a canvas of its own and charred, squeezed as it rolls
and pitches, flames licking back off it, pieces breaking away, its shadow and a thick smoke trail), the fireball, fires
and scorch marks, the burnt ground under the wreck, its smoldering and embers, and what grows over it. An aircraft
added later with no `wreck-<type>` art of its own is drawn as its outline, broken in two and charred, until it has one.

### Batch 20: oil seeps as puddles of crude (installed; no images)

The oil seeps are now puddles of crude, after the owner's reference picture: glossy, jet black, a soft wavy outline of
lobes and pinched waists, a few droplets and small puddles beside it, pale sheen spots inside, a thin white light along
the edges nearest the player. From the design sheet's three directions (`renderer/preview/oil_seep_sheet.py`: A fresh
spill, B spattered seep, C still pool) the owner chose **B, the Spattered seep**: more lobes, tighter waists, a trail of
droplets off one side, the sheen in smaller spots, a slightly thinner rim light, and as it is pumped its waists pinch
off and it breaks into two or three pools. **There is no art for it**: the puddle is made in code from the seep's own
tiles (`js/seep.js`), so any layout of tiles comes out right, and it is baked with the ground (the whole-map bake, the
sharp chunks at 64 and 128 px a tile, and the night glow map), so it costs nothing per frame.

How it is made (`seepGeometry`, a port of `renderer/terrain/oil_puddles.py` direction b): a disc on each oil tile (its
size from how much crude is left, jittered a little), a lobe or two off each, bridges to its oil neighbors, and the
droplets (placed once, just outside the full shape, most in a trail off one side); the union is softened and its edge
pushed about by low-frequency noise (a domain warp, more lobes from another noise), and the 0.5 contour of that field
(marching squares, 16 cells a tile) is the puddle, one `Path2D` in map pixels. It is shaded from its own shape when
drawn (`drawSeepPuddle`): the shape filled white then filled black shifted up a hair leaves the white rim light along
every edge that faces the player; the same trick the other way leaves a faint gray line on the edges that face away;
soft pale spots toward its top are the sheen; a translucent dark fill of the full shape and a soft dark edge are the
damp stain under and around it. At night the rim and sheen are left in the glow map as a faint cool gleam
(`drawSeepGlow`), violet in the Hollow. **Motion:** the sheen spots breathe slowly (`drawSeepShimmer`: one 64 px blob
sprite drawn over each spot with a slow sine, a handful of draws a seep; not on the Saver step, with reduced motion, or
zoomed out past 18 px a tile). **Pumping:** a pump takes from the fullest tile it reaches, so for the picture the
crude of the tiles it reaches is pooled and handed back farthest tile first (`seepFills`): the pump's own tile dries
first, the wet area recedes from the pump and pinches into pools; the puddle is made again only when the seep's amount
crosses one of ten steps, and only its tiles are repainted (`seepFrame`, `redrawRegion`). A dry seep leaves its stain.

**The survey stakes are gone** (the owner, Nov 18): nothing stands on a seep now, on any map. `oil.webp`, `oil-glow.webp`
and `oil-seep.webp` were removed from `art/resources/` and the manifest. **The Hollow's seeps** are the same puddle
with a touch stronger rim light and sheen and a violet gleam (`SEEP_LOOK.hollow`); the Cinderlands' and Blackwater's
(black on dark ash and mud) get a stronger rim and sheen and a paler stain (`SEEP_LOOK.volcanic`, `.swamp`). Droplets
lie only on open ground on the seep's own level (never water, rock, a road or track, a building or another resource);
under a road or track the puddle stops at the curb and the road keeps its dark stain. Since the Nov 2026 redraw (proposal)
the body also holds the sky: a faint cool sheen across its top half, gone toward the bottom, and a thin film of oil's
colors just inside its edge (both baked with it, in `drawSeepPuddle`). Everything is render state (`SEEP`),
read from `S` and never written to it; the simulation never reads it.

### Batch 34: Fiber's Stalks as Lantern Cane (installed; drawn in code)

The owner asked for a new Fiber plant (IDEAS, Nov 18). Six Reedcane directions were drawn inside the running game (on
the Rust and Greenreach, by day and at night, at 80/64/48/28 px a tile, a whole field and one being cut and regrown);
the owner picked **A, Lantern Cane**: tall jointed canes in Fiber's mint-teal, a dark ring at every joint and a few
narrow leaves off the joints. Ripe, the rings turn pale mint, and at night they're lit, so a field after dark reads as
rows of mint lights. Cut canes leave pale stumps, and the canes grow back a joint at a time.

**There are no images** (the old `stalk`, `stalk-1…3`, `stalk-glow` and `stalk-3-glow` WebPs are gone from
`art/resources/` and the manifest): each look is drawn in code (`js/reedcane.js`, a port of the design sheet's
prototype) the first time it's needed, into a small canvas, and kept (`REED.cache`), so it costs one image a clump when
the ground is baked and nothing per frame by day.

| Look | When (`reedState`) | What |
|---|---|---|
| A quarter grown | `S.grow` under 0.375 | Mostly pale cut stumps, a few short shoots |
| Half, three quarters grown | under 0.625, under 0.875 | The canes at about half and three quarters height, a joint at a time, their rings dull green (paler at three quarters) |
| Ripe | 0.875 and up | Full height, the rings pale mint with a white glint |
| Ripe, being cut | `S.amt` down to two thirds or less of a grove's (`RES[R_STALK].amount`) | A third, then two thirds of its canes cut to pale stumps (a rich grove shows full until it's down to a plain grove's) |

- **Size and place:** a sprite is 1.5 tiles square (`REED.scale`, anchor [0.5, 2/3]): the clump's foot at the tile's
  middle and its canes standing up half a tile into the tile above. 128 px a tile (the sharp map's finest). So the
  clumps are drawn after the ground of the tiles around them, row by row (`drawStalks`, from `bakeMap`, `hdBake`,
  `redrawRegion` and `redrawAround`, before the decorative plants), and a tile repainted near a Stalk, or where one
  stood, repaints the tiles around it too (`reedNear`, `R.reedAt`).
- **Variety:** three clumps (`REED.variants`: 10, 12 or 13 canes, a little narrower or wider), each tile picking one by
  its position and nudged a little off the middle (`reedVariant`), so a field isn't one clump repeated on a grid.
- **Shadows:** a soft pool under the clump and each cane's shadow cast down-right, drawn small and laid on enlarged
  (soft in every browser, no canvas filter).
- **Evening and night:** the clumps are graded with the ground, like every resource. Their light: a soft mint halo of
  the rings in the night glow map (`drawStalks` with glow), and zoomed in past 30 px a tile (fully by 46), where that
  map is too coarse for single rings, each ring's own small light (`drawReedLights`: one cached sprite a clump in view,
  each pulsing a little on its own; not on the Saver step). A grove growing back is lit too, dimmer the less grown
  (`REED.lit`: 0.28, 0.45, 0.68, ripe 1); its shoots' tips glow, and a quarter-grown grove's stumps faintly. Under a
  road or track a Stalk shows faintly and gives no light.

All of it is render state, read from `S` and never written to it; the simulation never reads it.

### Batch 21: the Maglev line (installed)

In play, pylons sharing a road or track show their footing on the shoulder, with a support arm connecting to the straight guideway.

The owner chose direction **A, Accord Phase 2**, from the design sheet (`renderer/preview/maglev_sheet.py`), with the two
mixes the sheet suggested: the pylon caps and the Terminal's dock in gunmetal (as drawn) and B's hazard chevrons on A's
pylon caps. Rendered with `renderer/b/maglev.js` (`v=a`), both teams, at every time of day, by
`renderer/tools/render_maglev_game.sh`; `renderer/tools/install_maglev.py` writes the WebP files (jobs.txt lists each
one; RENDERER.md, "The Maglev line").

| Key | What | How it's drawn |
|---|---|---|
| `magterm@0`, `magterm@1` (+ morning, evening, night in `art/tod/<time>/buildings/`) | The Maglev Terminal: a round glass-sided transit hall in pale weathered concrete on the usual pad, a lit platform ring and a railing on its roof, lamp masts, a gunmetal dock at deck height in the platform's middle, and at its door a canopy, a shelter with an empty bench and a timetable board glowing blank. 512 px, the buildings' angle | `B3D` at scale 1.6 (as big as the Rail Station; anchor [0.5, 0.615]), like any building; its site is the shared `site` art. The guideway meets it at the art's `head` mark, `MAGLEV.head` (0.464) tiles up the screen from its tile center |
| `magpylon@0`, `magpylon@1` (+ morning, evening, night) | A slender tapering concrete pylon on an octagonal footing banded in hazard yellow, a gunmetal hammerhead cap with hazard chevrons on its ends and a team-color strip up its front, a red aviation light. 512 px, the buildings' angle, no pad | `B3D` (scale 1.4), its foot on the tile center, drawn by `drawMagPylon` under the band: squashed shorter on ground higher than the line's ends and stretched taller over a dip (`MAG_LEVEL`, 0.3 a level, as the Viaduct's piers); its head is `MAGLEV.deck` (0.343) tiles up |
| `magpylon-cut@0`, `magpylon-cut@1` (+ times of day) | The pylon shot down: a sheared, charred stump with its rebar out, the column lying beside it with its cap still on, broken deck slabs (one with a live power rail), rubble and scorched ground | In every cut of a line, on the fallen pylon's spot, until the Worker rebuilds it |
| `magpod@0`, `magpod@1`, `magpod-empty@0`, `magpod-empty@1` (+ times of day) | The pod: a sleek rounded capsule in pale white, a band of lit windows along each flank with the seats folded inside, a team-color rail along each edge, its roof hatch standing open over the crates when loaded (`magpod`) and shut when empty (`magpod-empty`). Straight down, facing right, 256 px, one tile (10 world units) across | `drawMagPod`: one tile across (`MAGLEV.podFrame`), turned along the line, at deck height (`MAGLEV.head` up the screen from where it is on the ground), a dark ellipse of shadow on the ground `MAG_SHADOW` (0.6 right, 0.55 down) of its height off; loaded art with anything in its hold. One is drawn docked at each Terminal |
| `magdeck@0`, `magdeck@1` (+ times of day, in `art/tiles/`) | One tile of guideway: a slim pale box girder with a team-color power rail along each edge, running east. Straight down, 256 px, one tile | `magBand`: repeated along a straight band from the near Terminal's dock to the far one's (turned to the line, clipped to its length, ending `MAG_END` short of each dock), split at a cut, and as far as it's built on a line going up; its shadow is the same band drawn dark on the ground down-sun (`drawMaglevShadows`, before the buildings); at night a soft ribbon of team light along it (`magGlow`), dim on a line without power |

The band, the pylons and the pods go on after the buildings and robots (so what stands under a line is under it) and
before the air (`drawMaglevs`); nothing of it is baked, because lines come and go. The placement preview is the same
band at 75% (red and dashed past the first blocked spot) with every pylon spot ringed (`MAG_SPOT`: green standing, blue
over a road or track, yellow shifted a tile with a dotted tick back to its spot, dashed white spanned, red with a cross
blocked, the reason in a small dark label beside the first) and a ghost of the far Terminal (and of the hub, labeled,
on a Route via a hub).

Drawn in code since the hubs (Nov 2026), no new images: a **pylon over a road or track** is a portal frame instead of
the pylon sprite (`drawMagPortal`): two slim pale legs on the curb either side of the deck, outlined in the cap's
gunmetal, a crossbeam just under the deck in hazard yellow with dark chevrons (the pylon cap's), and the legs' small
shadows on the road, so the road reads as open under it. A **suspended line** (a Terminal lost) keeps its band, without
the night glow, with an amber dashed stripe down the deck; the lost Terminal is its sprite at 28% on its old tile under a
pulsing dashed amber ring.

### Batch 22: Express highways (installed; drawn in code)

The Express lane (direction A, the Expressway, from the November 2026 design sheet: `renderer/preview/highway_tiles.py`,
`highway_mock.py`, `highway_sheet.py` keep the three directions' painters and mock-ups) is drawn by the game the way its
roads are, in `drawExpress` (`js/render.js`), with no images: a surface a shade darker and bluer than asphalt filling
the tile (28/32), a hard shoulder with a white edge line and red cat's-eyes, a broken white lane line with white
cat's-eyes, and between two lanes running opposite ways the median: an amber edge line, hard standing and the concrete
barrier along the shared edge. Ordinary roads join as ramps (a hazard-striped apron on the shoulder, B's mix) or ends
(the lane narrows onto the road); bends are the lanes' own arms; worn lanes crack and pothole like asphalt. At night
the cat's-eyes light (`drawRoadGlow` in `js/daynight.js`), the asphalt street lamps (`streetlamp-asphalt`) stand on the
median, and a strip in the team's color runs along the barrier. The one-way arrow is the road's (`oneway`, still to
make). The sign gantries are drawn in code (`drawGantry`: galvanized square posts on concrete footings on the verges, a
box-truss beam of two chords and a Warren lattice, and over each lane a catwalk and a blank green board with a white rim
and two lamp hoods; the beam's shadow falls across the road down-sun, from the time of day's shadow; at night the lamps
wash the boards); a sprite could replace them later. Until `oneway` exists, the arrow is drawn as a painted road marking
(`drawRoadArrow`: a slender white arrow with a dark edge and scuffed paint; on an Express lane every other tile).

**Roads, the redraw (Nov 2026; built, approved by the owner Dec 13 2026).** Concrete and asphalt are still drawn in code and baked
with the ground (`drawRoad`, `roadShape`; the Express lane `drawExpress`), so they cost nothing a frame. Each tile keeps to its own square and every
join comes from its neighbors as before, but now: the verge either side is packed dark by traffic; the curb has a shadow
down-right and a lit edge up-left; bends and junctions have a small fillet in each inner corner, so they sweep instead of
meeting square (the outer corner of a bend and a dead end stay round); the wheel tracks are polished a shade darker and a
fine aggregate shows. Concrete: slabs of slightly different shades, a joint across at each tile's edge and a faint one down
the middle, now and then a hairline crack or a stain. Asphalt: one even surface with an oil line down each lane and, on a
two-way straight or dead end, a broken pale-yellow center line (none in a junction). The Express lane has the same curb
and verge, polished wheel tracks in both lanes, and a finer aggregate.
As built: the wheel tracks, an asphalt lane's oil line and concrete's middle joint follow a bend as quarter circles
about its inner corner (`roadLines`), so they sweep round with the curb; every crack, stain, slab shade and grain is seeded
by the tile's place (`hash2` of i, j), so a re-bake never moves them; each arm runs on past the tile's edge under the
tile's clip, so the shifted verge and shadow layers leave no notch at the seams. The Express lane's curb sits just
inside its tile so a thin packed verge shows beside it, and where two lanes of a pair meet the curbs join as one stone
median. Bridges, level crossings and the night's lit road edges (`drawRoadGlow`) are unchanged.

### Batch 23: the Mass Driver and Catcher (installed)

The owner chose look **A, "Coil Ramp"** from the design sheet (Nov 19 2026). Rendered with `renderer/b/massdriver.js`,
both teams, at every time of day, by `renderer/tools/render_massdriver.sh`; `renderer/tools/install_massdriver.py`
writes the WebP files (jobs.txt lists each one; RENDERER.md, "The Mass Driver and Catcher").

| Key | What | How it's drawn |
|---|---|---|
| `mdriver-<dir>@0`, `mdriver-<dir>@1` (dir: e w (lying east-west), n s (north-south); + morning, evening, night) | The Mass Driver, two tiles long on a 2 × 1 pad: a pale concrete ramp with buttresses down its flanks carrying a coil-gun rail of eleven copper coil rings on gunmetal yokes, rising to a flared muzzle with a team-light ring and a red light; a breech house with a hopper at its foot, capacitor banks on both flanks cabled to the coils, three sealed canisters on a rack; the coils' inner bands glow pale blue-white after dark. 512 px, the buildings' angle, framed wide (the pad's two tiles across 0.85 of the frame) | `MD_FRAME` in the manifest (its scale and anchor, from the render: the anchor is the middle of its two tiles); drawn over the middle of its tiles, the end facing its Catcher (`mdDir`); `mdriver@T` (the menu, a Driver not yet aimed) is the east one |
| `catcher@0`, `catcher@1`, `catcher-closed@0`, `catcher-closed@1` (+ times of day) | The Catcher: a wide ribbed steel funnel cradle on an octagonal concrete plinth, its rim lit in the team color, copper braking rings glowing in its throat, four magnetic arms in hazard yellow on legs around it, swung up and out (open) or in over the funnel with their magnet heads lit (closed); a small control cabin, a floodlight pole. 512 px | `B3D` at scale 1.4; the closed art while a canister is landing (`mdArmsIn`) |
| (code) | The shot | `drawMassDrivers`: the coils light blue-white in sequence breech to muzzle as it charges, arcs of light crackling between them and up the rail, a ray along the rail; on the shot every coil blazes and a flash at the muzzle; a faint dashed guidance beam from the muzzle to the Catcher's cradle while a canister flies; the canister, a stubby gunmetal cargo container (ribbed sides, dark corner castings, a band in the team color, an amber running light blinking at its nose) holding its heading along the arc, with a short glowing streak and its shadow on the ground; after dark the coils glow faintly between shots. `MD_ART` holds the renders' marks |
| (code) | The catch (Nov 28 2026: a Catcher only catches; the Catcher's shot back, `drawCatcherLamps`, is gone with it) | A Catcher's four magnetic arms swing in as a canister lands (`catcher-closed`, `mdArmsIn`); `drawMassDriverLamps`: a canister caught at a Driver (one paired with another Driver: both fire) lights its muzzle and the coils down the rail. The canister leaves from a Driver's muzzle and lands at the other end's port (`mdPort`: the other Driver's muzzle, or the Catcher's cradle). No new renders. |

### Batch 24: the megastructures, the Lance of Corvane and the Shield Dome (installed)

The owner chose look **A** for both from the design sheet (Nov 20 2026): the Lance a "Gun Emplacement", the Dome a "Hex
Lattice". Rendered with `renderer/b/lance.js` and `renderer/b/dome.js` at every time of day by
`renderer/tools/render_lance.sh`; `renderer/tools/install_lance.py` writes the WebP files and prints the frames and the
marks the game draws by (RENDERER.md, "The megastructures"). Both are wider than a tile: their frames put the middle of
their square on the frame's anchor.

| Key | What | How it's drawn |
|---|---|---|
| `lance@0`, `lance@1` (+ morning, evening, night) | The Lance's 3 × 3 gun pit (30 × 30 world units on its own pad): an eight-sided concrete-faced berm with buttresses and a team-light band along its crest, beacons at its corners, the pit floor scored in pours with the turntable race (a hazard ring, its rail and bolt circle) and the turntable well EMPTY; four capacitor banks outside the berm in the corners cabled in over it, a coolant plant with two white tanks at the back, a fire-control bunker with lit slits at the front left, a rack of spare Ring Crystal lenses, transformers, floodlights. 512 px, framed wide (the pad's 30 units across 0.62 of it: about 5 tiles) | `LANCE_FRAME` in the manifest; drawn over the middle of its square, then the head |
| `lance-head-0`…`lance-head-15` (+ times of day; no team color, one set for every team) | The gun on its turntable deck turned each of 16 ways (0 east, then clockwise): two armored trunnion cheeks, a finned breech housing with its cable bundles, a counterweight, the long barrel raised 11° with eight dark ceramic charge rings between copper windings, cooling fins, and the focusing head at the muzzle around a pale Ring Crystal lens; warm work lights | `turretHead(owner, b.aim, 'lance')`: the way nearest its aim, which turns slowly toward where it's aimed (`b.aim`) |
| `dome@0`, `dome@1` (+ times of day) | The Shield Dome's 2 × 2 emitter: a six-sided steel plinth with the team band around its rim, a tapered tower wound with three copper field coils and halo rings, a gallery, four claws holding a faceted blue Ring Crystal projector in a halo; six field pylons on a hexagon around it with ceramic insulators and crystal tips, cabled in; a Crystal hopper, a transformer, floodlights. 512 px, framed wide (its 20 units across 0.7 of the frame) | `DOME_FRAME` in the manifest |
| (code) | The Lance's charge, beam and cut | `drawLanceCharge`: the eight rings light one by one, orange to gold, as the charge climbs (the leading one pulsing), all white-hot when full, the lens gathering light (marks for each way in `LANCE_ART`, from the install); `drawLanceBeams`: for 2½ s a white-hot core in orange and red glow from the muzzle across the map, flickering flares along it, the light it throws on the ground, and at night a warm flash over the whole screen; `drawCuts`: the trench for good (a scorched band, a charred furrow, glassy flecks), glowing white, then orange, then dull red as it cools over 45 s, with steam rising off water it crossed for 40 s |
| (code) | The dome | `drawDomes`: the dome's outline (the front half of its ground circle, an ellipse over it), faintly filled pale blue, brighter at the rim; a lattice of hexagon panels on its surface with a shimmer drifting over it; panels flashing and a ring spreading where something hits; flickering when weak, breaking up as it drops; a soft blue light under it at night |

### Batch 30: the Atmosphere Engine (installed)

The owner's look **A** from the megastructure design sheet (Nov 21 2026), the "Rain Tower". Rendered with
`renderer/b/atmos.js` at every time of day for both teams by `renderer/tools/render_atmos.sh`;
`renderer/tools/install_atmos.py` writes the WebP files and prints its frame and marks (RENDERER.md, "The Atmosphere
Engine"). Framed like Arrival City (`ATMOS_FRAME`), the biggest of the megastructures: the shell rises about two tiles
over its square on screen, and the plume twice that again. The plume is the whole idea, so it is drawn in code and moves.
Flavor: "Scheduled in the Pathfinder's plan for T−10. Started late. Running to plan."

| Key | What | How it's drawn |
|---|---|---|
| `atmos@0`, `atmos@1` (+ morning, evening, night) | A 4 × 4 hazard-edged concrete pad; one great concrete cooling-tower shell (a hyperboloid, wider at the foot, pour lines and rain streaks) on a ring of raking X-braced columns with the dark air intake between them; a blue-gray waist band (lit cyan at night) over a thin team stripe; the dark throat with a rim walkway and two red lamps; six intake fan drums with grilles and pipes to the shell; a low control house at the front left (team band, lit windows at night); a fuel line, a power cabinet, crates and two light masts | `renderer/b/atmos.js` |
| (code) | The plume | `drawAtmosPlumes` (`ATMOS_MARKS.throat`): a dozen soft white puffs rising out of the throat, swelling and drifting east, graded for the time of day; thinner and slower while it has no power |
| (code) | Night | pale cyan light from inside the throat up the plume, the waist band's glow (`bandL`, `bandR`, `band`), the rim lamps blinking (`rimL`, `rimR`); dark when the Murmur cut it |
| (code) | Rain | from stage 2, a drizzle at night within about 7 tiles of the tower |
| (code) | The changed land | `drawGreen`, in the ground tiles: Calm a little cleaner, Rain damp dark earth with sprouts, Green grass, Garden deep grass with flowers and young trees |
| (code) | The Storm Front | `drawAtmosStorms`: over the storm's spot, three spiral arms of heaped billows (from `wxCloud`: a dark underside, a slate body, paler tops; blue-gray and dimmer at night) wound around a dense heart and turning slowly, their shadow on the ground, a dashed rim at its 5-tile edge, rain streaks falling all over it; it rolls in over 3 s and breaks up over 2; at the Garden a flash in the cloud now and then. Aiming: `drawStormAim` (the Engine's kept-clear circle in green, the storm's circle at the pointer) |
| (code) | Lightning | fx `stormbolt`: a jagged white-blue bolt from high above down to the building (`boltPath`, a branch), flickering twice, and a white-blue flash where it lands |
| `lm-hull` | Seed Vault's hull | the landmark art (Batch 32), standing among the robots like a Contingency battle's hull; `drawPathfinderHull` (a white half-ellipse hull, its stripe and hatch, sand mounds) only until the art has loaded |

### Batch 29: the Deep Core (installed)

The owner's look **A** from the megastructure design sheet (Nov 21 2026), the "Headframe". Rendered with
`renderer/b/deepcore.js` at every time of day for both teams by `renderer/tools/render_deepcore.sh`;
`renderer/tools/install_deepcore.py` writes the WebP files and prints its frame and marks (RENDERER.md, "The Deep Core").
Framed like the Lift (`DEEP_FRAME`), sized to stand with the other 3 × 3 megastructures: its tower is the tallest thing
on the pad, as tall on screen as the Lift's cable stub and twice the Uplink's dish. What moves and what tells its depth
is drawn in code, so it reads at any zoom. Flavor: "Core sample rig, rated to 40 kilometers. The survey filed the lower
readings as instrument error."

| Key | What | How it's drawn |
|---|---|---|
| `deepcore@0`, `deepcore@1` (+ morning, evening, night) | A 3 × 3 hazard-edged concrete pad; a raised concrete shaft collar with a hazard-ringed dark square shaft and its cage guides; a red steel lattice winding tower (four legs braced in X's) rising to a sheave deck with a team-color fascia and a railing, two raking back legs down to the winding house; floodlights on the deck aimed at the wheels (white at dusk and night) and a red beacon; the ropes from the wheels into the shaft and to the winding house, a long white shed with a hipped roof, a team band under its eaves, a lit window band at night; a skip bin on the tower and a covered conveyor down to three hoppers (rust ORE, violet CRY, green U, labeled, team-color rims) with chutes where Haulers load; the depth gauge, a gray cabinet with three dark lamp sockets; a spoil heap of broken rock in the north-west corner; a fuel line and crates. No wheels: the game draws them | `drawDeep` |
| `deepcore-work-0`…`deepcore-work-7` (day only, graded for the time of day; no team color, one set for every team) | The two spoked red winding wheels alone (six spokes, a pale tab on the rim so the turning reads), frame k turned k/8 of 60 degrees, the left one way and the right the other; every other surface depth only | `drawDeep`: 8 frames a second while it works, held where they stopped when it doesn't (`DEEP_WHEEL`) |
| (code) | The shaft's glow | `deepLights` (`DEEP_MARKS.shaft`): from stage 2 a violet pool in the shaft's mouth and a column of violet light rising out of it, pulsing slowly; at stage 3 bigger, brighter and quicker; faint by day, full at night (`deepGlow`); its light pool on the ground at night too |
| (code) | The gauge | three violet lamps at `DEEP_MARKS.g1`…`g3`, one lit per stage, the next blinking while it works toward it |
| (code) | Floodlit wheels | soft white light over `wheelL` and `wheelR` at dusk and night (dark when the Murmur cut it) |
| (code) | Under construction | the generic megastructure site (`drawMegaSite`): the tower rising out of its dashed footprint as the work goes on |

### Batch 28: the Great Uplink (installed)

The owner's look **A** from the design sheet (Nov 20 2026), the "Dish Array". Rendered with `renderer/b/gup.js` at every
time of day for both teams, whole and below 30% of its armor, by `renderer/tools/render_gup.sh`;
`renderer/tools/install_gup.py` writes the WebP files and prints its frame and marks (RENDERER.md, "The Great Uplink").
Framed like the Lance and the Lift (`GUP_FRAME`). The transmission is drawn in code, in its owner's color, so it reads
at any zoom: the dish's glow, the beam, the ping and the jammed flicker. Flavor: "Landing beacon for the arks.
Transmitting on all channels. Listening on all channels."

| Key | What | How it's drawn |
|---|---|---|
| `gup@0`, `gup@1` (+ morning, evening, night) | A 3 × 3 hazard-edged concrete pad with a painted ring; a round concrete plinth and a turntable with a team-color band, a yoke holding the elevation bearings and a counterweight; one huge white dish, its bowl seamed in rings and spokes with a team-color band near the rim, ribbed truss at the back, tilted a little north to the sky; ten red lights around its rim (lit at dusk and night); a feed tripod of three struts to a feed horn with a team cap; three small dishes on posts at the north-west, north-east and south-west corners, each looking at a different part of the sky; a control hut at the south-east with an amber window band and a team stripe, a mast on its roof; a power cabinet, cable trays and a red Fuel line on the west; four floodlights at the dish's foot aimed up at it (white at dusk and night) | `drawGup` over the middle of its square |
| `gup-down@0`, `gup-down@1` (+ times of day) | Below 30%: the bowl holed and scorched, one feed strut snapped and the horn fallen to the pad, the north-east small dish toppled, scorch, rubble and torn white panels strewn over the pad, floods and windows dark | `drawGup` while `b.armor < 30%` |
| (code) | Rim lights | `drawGupSignals`: red glows blinking in turn at the rim's four marks (`GUP_MARKS`) at night |
| (code) | Transmitting | a glow in its owner's color swelling in the bowl with each pulse (`GUP.pulse` 2.4 s, `gupPhase`); a pale beam rising straight up the screen from the feed horn, its white core fading out, a bright band climbing it each pulse; a ring spreading over the ground from the dish (the ping) |
| (code) | Jammed | the glow and the beam turned red, flickering a dozen times a second, the beam jittering and its pulse broken into pieces; no ring |
| (code) | No power | the glow down to a slow red blink, no beam |
| (code) | Minimap | rings in its owner's color pulsing out from it while it transmits, red while it stalls |

### Batch 28: the Sundering Ray (installed)

The owner's look **B** from the design sheet (Nov 21 2026), the "Piston Battery" (drawn on the sheet as the Seismic
Lance; renamed the Sundering Ray), with the owner's plan for how it works (IDEAS.md): a phased array of hydraulic rams
around a bore tower. Rendered with `renderer/b/sunder.js` at every time of day by `renderer/tools/render_sunder.sh`;
`renderer/tools/install_sunder.py` writes the WebP files and prints its frame and marks (RENDERER.md, "The Sundering
Ray"). Framed like the Lance (`SUNDER_FRAME`). The parts that move are each their own image on the same frame, so the
game pumps them; the glow, smoke, dust, the ripple and the cracks are drawn in code.

| Key | What | How it's drawn |
|---|---|---|
| `sunder@0`, `sunder@1` (+ morning, evening, night) | A 3 × 3 hazard-edged pad; a long dark-concrete block at the back, ribbed, a team stripe along its face and a hazard band at its foot, a steel tread deck with two empty ram bores (orange collars, bolt circles) and white accumulators; in the middle the bore tower over the shot hole: a steel casing in a four-legged lattice, braced, a crown deck with a team band, a yellow sheave and a red beacon; two stacks at the back corners (orange-lit mouths at night); an orange manifold with lines down to six steel-rimmed plate sockets in a row; the control cabin (lit window band, team stripe) and the pump house at the front; amber lamps, floodlights, a team light strip | the art |
| `sunder-site1@T` | Going up: the block's formwork and rebar, the shot hole drilled with the rig over it, pallets and a heap of spoil | under 45% built; `drawSunderSite` |
| `sunder-site2@T` | Going up: the block cast, the bores open, the tower's legs half up in scaffolding, a crawler crane leaning over | 45% to 85%; then the finished art rises over it |
| `sunder-ram-w-0..2`, `sunder-ram-e-0..2` (+ times of day) | A great ram alone, west or east, its head down, half up or full up on its chrome rod: a dark steel cylinder with an orange band and a bolted crown. No team color | `drawSunder` by `sunderAnim` |
| `sunder-plate-K-0`, `sunder-plate-K-1` | Ram plate K alone, seated or raised on its two orange lift rams | the same |
| (code) | The wind-up | the rams pump in turn and the plates drum down the row, faster as it nears the blow (`sunderPhase`); dust lifts off each plate as it comes down; the shot hole glows orange under the tower; the stacks breathe orange smoke, glowing at night |
| (code) | The blow | a white-hot flash and a column of dust out of the shot hole; the rams slam down, the plates slam in a ripple, the far side from the aim first (`sunderOrder`) |
| (code) | The ripple | `drawSunderGround`: a bulge running through the ground (a light crest, its shadow behind, a bright arc at its front: amber for a Quake, violet for Strike the Deep at night), a line of small cracks left along its path; `drawSunderAir`: dust kicked up along it |
| (code) | The landing | rings of heaved ground out to the circle's edge; cracks spreading from the middle, branching, fading over 5 minutes; on Strike the Deep, the caved-in pits (violet-lit at night) |
| (code) | The marks | cracked roads and track (dark zigzags, until repaired), cracks up the walls of cracked buildings, sparks circling stunned robots, the Quake's red ring for its last 20 s (its own side sees the aim, dashed, all the way) |

### Batch 27: the Orbital Lift (installed)

The owner's look **A** from the design sheet (Nov 20 2026), the "Beacon Cable". The anchor pad is rendered with
`renderer/b/lift.js` at every time of day for both teams, whole and below 30% of its armor, by
`renderer/tools/render_lift.sh`; `renderer/tools/install_lift.py` writes the WebP files and prints its frame and marks
(RENDERER.md, "The Orbital Lift"). Framed like the Lance (`LIFT_FRAME`). Everything that moves or reads at a distance is
drawn in code, so it stays sharp at any zoom and takes its owner's color: the cable rising up the screen, its climbers
and warning lights, its shadow along the fall line, and the fall.

| Key | What | How it's drawn |
|---|---|---|
| `lift@0`, `lift@1` (+ morning, evening, night) | A 3 × 3 hazard-edged concrete pad with a painted ring; an eight-sided stepped concrete collar in the middle with a team-color band around its crest; eight clamp housings around a steel clamp ring; the cable's foot, a bright braided stub with four guide rails and the climber dock's yellow buffer ring, two red warning lights on it; two tension winches with fat cable drums led in to the collar; a control house with an amber window band and a team stripe; a power cabinet, a red Fuel feed pipe; four floodlight masts at the corners aimed in, each with a red beacon (white floods lit at dusk and night) | `drawLift` over the middle of its square |
| `lift-down@0`, `lift-down@1` (+ times of day) | Below 30%: scorch over the pad, rubble and torn plates strewn over it, one clamp housing torn open and charred, a crack down the collar, the south-east floodlight mast knocked down across the pad, the floods and window band dark | `drawLift` while `b.armor < 30%` |
| (code) | The cable | `drawLiftBeam` from the cable's foot (`liftFoot`): a soft column of light in its owner's color, brighter at night, fading out up the screen; a white core line; six red warning lights stepping up it, blinking in turn (bright by night); two climber pods riding it, the higher the smaller; swaying when weak |
| (code) | The climber | `drawLiftPod`: a white capsule with a band of windows (amber at night) and its owner's stripe when it carries a drop, coming down (growing) or going up (shrinking) over its 45 s; waiting at the top or bottom without power |
| (code) | The shadow | `drawLiftShadow`: a soft dark line along the ground the way it would fall, flashing red while it's weak for whoever has land or robots on it; on the minimap a faint line, flashing red |
| (code) | The fall | `drawLiftFalling`: for 5 s the cable stands over the gone anchor, swaying harder, its line flashing red; then it comes down from the anchor out, the part still falling hanging from where it struck to its top, dust and smoke where it lands (`addFx`) |
| (code) | The wreckage | `drawCableWreck`, baked into the ground: the braided cable lying along its line through each tile, torn plates of its climber track beside it in its owner's color; sparks along it for a minute after it falls, the Murmur's violet glimmer over it at night |
| (code) | Its lights | the floodlights' four white pools at the pad's corners and its owner's glow under the cable (the light pass) |

### Batch 26: Arrival City (installed)

The owner's look **A** from the design sheet (Nov 20 2026), the "Terraced Arcology". Rendered with `renderer/b/city.js`
at every time of day for both teams, whole and battle-damaged, by `renderer/tools/render_city.sh`;
`renderer/tools/install_city.py` writes the WebP files and prints its frame (RENDERER.md, "Arrival City"). It is the
widest building: its frame puts the middle of its 4 × 4 square on the frame's anchor (`CITY_FRAME`). All its own lights
are off in these images (windows dark glass, lamps unlit): the game adds them.

| Key | What | How it's drawn |
|---|---|---|
| `city@0`, `city@1` (+ morning, evening, night) | The owner's look A, Four Blocks around a Square (a lit-up Soviet-bloc square from the future): four prefab panel apartment blocks of raw concrete, each panel a shade of its own with dark joints and a window, around a central square. A long five-story block across the north (shop windows on its ground floor, loggias, three entrances with canopies; on its roof lift housings, solar panels, dishes, two masts with red lights and WELCOME HOME in big red letters on a steel lattice), two five-story blocks down the sides (a tiled mosaic of the ringed planet on their south gables), a three-story block along the south street split by a gateway under a bridge of flats. An LED strip around every roof edge in the team color. In the square: paving, four curbed lawns with trees, benches and three grazing deer, lamps, a fountain, and a concrete stele with the Arrival clock ("ARRIVAL T+31 YEARS") and the Ring around its top (no statues: LORE.md). A street around it; tram rails and an overhead wire along the south side, an empty two-car tram at a glass stop with a departure board ("ON TIME") | `drawCity` over the middle of its square |
| `city-down@0`, `city-down@1` (+ times of day) | Knocked down by fighting: windows dark and many broken, panels cracked, some fallen out (dark holes, rebar) and four lying on the square, scorch over the faces, roofs and square, the south block's east end blown out into rubble and twisted rebar in the street, the LED strips broken, most trees burnt to sticks, the fountain dry, a mast bent over, the C of WELCOME fallen and some letters burnt, the clock face cracked, lamps knocked askew, the deer gone | `drawCity` while `b.cDown` |
| `city-lit-0`…`city-lit-3` (one set for every team and time) | Its lights as light to add: 0 the street and square lamps, the fountain, the tram, its stop and board, the lamp under the gateway; 1 the ground and first floors' windows and the lobbies; 2 the second and third floors'; 3 the top floors', WELCOME HOME (red), the clock and the Ring (each the glow pass of `part=lit&tier=k`, bloomed; color ÷ alpha). Every window the same warm white | `cityLights`: added (`lighter`) tier by tier as dusk falls, on a timer (`cityLightLevel`), all on by night and in the Hollow; none while it's down or out of Fuel. Its warm light pool and a wide glow around it (`drawCityGlow`) come on with them |
| `city-led` (one for every team and time) | The LED strips around its roofs, white (`part=lit&tier=4`) | `cityLights`: tinted in the owner colony's color (`cityLedTint`, made once per color and size), on with the lamps (a capture changes the color) |
| `city-lit-down` | What still burns on the wreck: WEL OME HOME (the C fallen), the clock, the masts' red lights (`state=down&part=lit&tier=5`) | `cityLights` while it's down, at night: flickering on a failing circuit (steady on Graphics Saver); none out of Fuel |
| (code) | Being taken | `drawCityTaking`: a ring around it filling in the taker's color over 20 s, with a small flag |

### Batch 25: the Skirmisher, the Arc Caster and the Railgunner (installed)

Three army robots in the Warbot's "Lancer" family (the shared `renderer/b/robkit.js`: seen straight down, facing east,
the same armor paint, grime, team light strips, sensor slit, rear lights and brake lenses), modeled in
`renderer/b/rob_skirmisher.js`, `rob_arccaster.js` and `rob_railgunner.js`, rendered at every time of day for both teams
by `renderer/tools/render_units.sh` and written as WebP by `renderer/tools/install_units.py` (102 files, about 670 KB).
Drawn like the Warbot (its size on the map, the warbots' headlights at night, the brake and dust overlays).

| Key | What | How it's drawn |
|---|---|---|
| `skirmisher@0-f0`…`@1-f3` (+ morning, evening, night), `-brake`, `-boost` | A lean arrowhead body slung low between four big all-terrain tires on swing arms (the tread rolls a quarter block a frame), team strips along its flanks, swept tail fins, a swivel with twin short autoguns, two dash thrusters in the tail glowing team color. Smaller than the Warbot in the same frame | `drawArmyLights`: its thrusters flare (a glow and two streaks of team light) while it dashes; `'dash'`: a kick of dust and twin light streaks where it sets off |
| `arccaster@...` | A short boxy tracked hull filled by a Tesla coil seen from above: a plinth, stacked ceramic insulator rings, a fat steel discharge torus with an electric-blue seam around a white-blue core, three lightning rods with lit tips; two banks of capacitor drums with blue charge lights on the rear deck, copper leads | `drawArmyLights`: the coil glows with the bolts left (brighter at night) and flares as it fires, lighting the ground blue; `'chain'`: a jagged blue-white bolt from the caster to each robot it jumps to, re-forming every few frames and forking side branches, a white core, light where it lands |
| `railgunner@...` | A long low tracked wedge with a folded stabilizer spade (hazard stripes) at the tail, a turret set back with a breech block between two big capacitor drums ringed in team light, and a long open rail (two heavy rails, six glowing coil clamps, a muzzle brace with a lit muzzle) reaching to the frame's edge; a rangefinder with a red lens | `drawArmyLights`: the coil clamps light up one after another as it charges; `'railglint'`: a white star swelling and spinning at the muzzle; `'railshot'`: a bright straight streak, white core in a glow of the team color, fading from the back, a ring of air at the muzzle, the line lit on the ground at night; `'railhit'`: a flash and sparks thrown on along the line |

### Batch 74: the cavern far under the caves, "Rivers of root" (installed; ground, light and water drawn in code)

The owner's pick of Dec 23 2026 from three looks: **A, Rivers of root**. One vast cavern lies under each map's caves (`js/deep.js`; its
name is `UC.name`). Pitch dark but for the Bloom: thick roots run from every side to the mound in the middle, and light runs down them.
Black stone underfoot, black lakes with the hanging Crystal mirrored in them, chasms, stone pillars, old robot parts laid out in rows.
The game draws it in `js/deep-look.js` from the layout the rules give it (its colors: `UG_LOOKS.deep`), so no two maps have the same.

**What must stay as it is** (canon, `LORE.md`): nothing shows or hints what is inside the mound, what the pillars are for, or who laid
out the parts; nothing human, no bones. The mound is a closed heap of roots and earth: no opening, no eye, no light from within.

`art/deep/<piece>.webp` (key `cave-deep-<piece>`), 1.6 MB, loaded only once a Survey has heard the cavern (`ensureCaveArt`; in the
one-file build `cave-deep.js`). Rendered standing pieces are lit from the top left; every `-glow` is added over the dark after the light.

| Piece | Size | What |
|---|---|---|
| `ground` | 512, seamless, 4 x 4 tiles | Black stone worn by water: broad slabs, polished tops, fine old cracks. In day values; the game lays the light over it, and in broad patches the same picture again, a little larger and turned over (`DK.turned`), so that its cracks don't come around every four tiles |
| `mat` | 768, seamless, 6 x 6 tiles | The Bloom's finest roots grown into the stone, with their own alpha: shown only along the veins |
| `rock` | 512, seamless, 4 x 4 tiles | The rock's top, folded black crag. It fades to nothing a few tiles in |
| `wall` | 1024 x 384, seamless left to right, 8 x 3 tiles | A face: broken upright blocks and dark ledges. The cavern's far walls, the raised middle's step and the walls going down in a chasm |
| `mound`, `mound-foot` (+ `-glow`) | 1640 x 1280 | The mound, 1.95 times as wide as its ground (`MOUND_W`); `-foot` is what lies on the floor around it, painted into the ground |
| `pillar-1` to `-4` (`-2`, `-3` + `-glow`), `pillar-N-foot` | 480 x 870, 480 x 315 | A turned stone pillar going up into the dark, its top faded out; the rubble at its foot, painted into the ground. Fades where a robot or a building stands behind it |
| `crystal-1`, `crystal-2` (+ `-glow`) | 759, 621 | A great mass of Crystal hanging in the air: drawn over everything, and faded over a robot, a building or the pointer |
| `heap` | 480, 3 tiles | Broken stone: what falls from the roof and lies there (a boulder's tile). The foot of a way down is the Tunneler's own `portal-<n/s/w>` (looking east: the west one turned over, for the east one has the sun's shadow on its ramp): the back of its gate stands at the rock's edge and all of its ramp lies out on the floor (`dlMouthAt`), its heap of red earth is made the cavern's dark stone in code and lost in the rock behind (`dlMouthArt`), and its own lamps are laid on it after the rock's dark, so that no edge of light runs through it (`dlMouthLit`) |
| `parts` | 1120 x 160, 7 of 160 | Old robot parts from above (wheels, arms, plates, motors), one kind a row |

**Made by** `renderer/terrain/terrain_deep.py` (ground, mat, rock, wall: from `renderer/`, `python3 terrain/terrain_deep.py ../art/deep`)
and `renderer/deep/pieces.py` (the standing pieces, with two small C renderers, `march.c` and `relief.c`: build those first, as their
first lines say).

**Drawn in code**, a piece of 8 x 8 tiles at a time over several frames (`dlWork`): the floor's outlines from the tile grid, the far
walls and the chasms' depths, the roots themselves (each a bundle of fibers with its own light and shadow), the lakes and their shores.
The haze along the roots is painted in too. Drawn every frame: the light (a layer the picture is multiplied by, half size or less, laid from one
ready-made picture of the whole cavern), the light running down the roots, the Crystal's reflections, the ripples, the dust, the outermost
roots at the mound's foot, which stir. Standing pieces are drawn from copies shrunk once to about the size they show at and cut to what is in
them (`DK.fit`: a sheet's empty border costs nothing), and a pillar with its light and glow already in it (`DK.shaft`). When the hum stops every root goes dark but the
one they come along. `node tools/deep-scene.js out` photographs all of it in a running game (its first lines say how).

### Batch 73: the caves under the map, three looks (installed)

The owner's pick of Dec 23 2026: all three looks, by biome. A cave takes the look of the ground above its middle, and its natural
opening matches; two looks never mix in one cave. The table is `UG_BIOMES` in `js/caves-ui.js`, the one place that says so:

| Look | Biomes above | What it is |
|---|---|---|
| **sandstone** | The Rust (desert), the Long Grass (savanna), Emberwood (autumn) | Beds of red and ochre stone cut open, dust and rubble on the floor, warm light. The way down to the Underway is a cleft with slabs fallen in |
| **limestone** | Greenreach (jungle), the Polar Caps (polar), Blackwater (swamp), Steamwells (springs), the Shoals (tropical) | Pale stone worn by water, flowstone terraces, small still pools, cool light. Its way down is a round sinkhole |
| **geode** | Cinderlands (volcanic), the Bloom (alien), Argos (lunar) | Black basalt columns with veins of crystal that glow. Its way down is a shaft with a crystal lip |

`art/caves/<look>-<piece>.webp`, loaded only for the looks a map needs (`ensureCaveArt`; in the one-file build `cave-<look>.js`):

| Piece | What |
|---|---|
| `ground`, `rock` | The floor and the rock around it: seamless, 512 px, one picture per 4 × 4 tiles; the game darkens them to the cave's own light and lights them again round lamps |
| `mouth`, `mouth-shut` | A natural opening seen from the surface: a tall rock arch with a dark mouth, and the same filled with rock by a Grader (the owner's pick A of three, Dec 29 2026: "more like an entrance, not a hole in the ground"). 640 px, 5 tiles across, the middle of the opening's tile at (0.5, 0.6): `UG_MOUTH` in `js/caves-ui.js` |
| `mouth-in`, `mouth-in-shut` | The same arch from in the cave, with daylight in its mouth, and filled |
| `mouth-rock` | The arch's shape, white: robots behind the rock are drawn behind it (`ugMouthItems`, `ugMouthCut`) |
| `mouth-glow` | Its faint light at night; the geode's crystals glow a little by day too |
| `open` | The way down to the Underway, a hole in a cave's floor, 3.7 tiles across (`dlWay` in `js/deep-look.js`) |
| `foot` | Broken rock around a dig down that isn't through yet (`dlDigs`) |
| `*-glow` | What stays lit in the dark: the geode's seams |

Made by `renderer/terrain/terrain_caves.py` (run from `renderer/`: `python3 terrain/terrain_caves.py all ../art/caves`), the arches by
`renderer/blend/mouth.py` (`python mouth.py <outDir> sandstone-A-open,…`: kinds open, foot, shut, footshut, mask) and `renderer/blend/mouth_install.py`. Drawn in code: the rock
face under each edge, the rim, the lamps' light round buildings and robots, the outlines of the other level. Each opening is ringed
with a rim (`rim`) strong enough to find on its own biome's ground, by day and at night: checked on all eleven, limestone on snow and coral sand and black stone on ash
and on the Moon among them. Colors, light and rim of each look are in `UG_LOOKS`. Thin glowing lines are drawn straight on the screen, not on the half-size light layer.

### Emerald Caldera's wildlife (installed)

Three kinds of its own, beside the turtles, gulls and Coral Atoll's crabs (`fauna-crab-walk-emerald` is the same file). All
load with the biome (`-emerald`). Who lives where: `FAUNA_LIFE.emerald`; the boar and the fowl keep to the forest's edge, off
the black sand, and nothing lives in the crater or on the lava's way.

| Key | Frames | Scale, anchor | What |
|---|---|---|---|
| `boar-side-emerald` | 28 × 160 | 1.2, [0.4398, 0.686] | Wild boar: dark pale-tipped bristles, a crest down the spine, a long wedge of a head, short tusks. Frames as the deer's (`FAUNA_HERDS`) |
| `junglefowl-side-emerald`, `junglehen-side-emerald` | 16 × 80 | 1.467, [0.5897, 0.8395] | Junglefowl: the cock red-gold with an arching dark green tail, the hen brown (`m.hen`). Walk 0-5, run 6-11, standing 12, head coming down 13, pecking 14, on the watch 15 |
| `junglebird-fly-emerald`, `-shadow`, `junglebird-perch-emerald` | 6 × 64, 3 × 48 | 2.4, 1.6 | A scarlet honeycreeper with black-green wings and a long curved bill. Frames as the songbird's |

The boar and the fowl are `renderer/herd` models (`boar.h`; `fowl.h`, a two-legged rig whose feathers are strands like the
herd's fur, with the tail, wings, comb and legs as parts): `./build.sh`, then `python3 strips.py boar rooster hen`. The bird is
in `renderer/b/fauna.js` (`tools/render_fauna2.sh <out> junglebird`, then `ONLY="junglebird-fly junglebird-perch" python3
tools/install_fauna.py <out>`).

### Batch 72: alligators in the water (installed)

The owner, of Batch 71's alligator: "have them swim around too" (Dec 22 2026). The same model (`renderer/herd`, kind `swimmer`:
`python3 strips.py swimmer`), its legs folded back and its tail sweeping, seen through a water line: the snout, eyes, scutes
and tail crest stand clear, the rest is a darker, thinner shape below. WebP, 64 KB, loaded with Blackwater.

| Key | Frames | Scale, anchor | What |
|---|---|---|---|
| `alligator-swim-swamp` | 15 × 224 | 1.941, [0.618, 0.5] | Top-down, nose east: swimming 0-11 (one sweep of the tail and back), lying still 12-14 with the tail left, straight or right |

No land or hard edge in the picture: the code cuts the walking and the swimming frames at the shoreline while it goes in or comes
out (`faunaGatorDraw`), fades swimming into floating, sinks it when it dives, and draws the wake, rings and splash
(`faunaWater`), the wet hide after it climbs out and the eyes' orange shine at night (`faunaGlows`). One sweep of the tail covers
`GATOR.beat` tiles. Without this strip the walking one shows half through the water; without either, the code shape.

### Batch 71: the wildebeest, bison, deer and alligators, realistic (installed)

The owner's picks from three options each (Dec 22 2026): wildebeest **A**, bison **A**, deer **A** with a stag to match, and
alligator **C**. They replace Batch 61's strips, which were too thin. Sculpted and rendered by a small C++ engine of their own,
`renderer/herd` (`build.sh`, then `python3 strips.py [gnu bison doe stag gator]` writes straight into `art/fauna`): a skinned
body over a jointed skeleton, fur planted as strands, the scene's upper-left sun and soft shading baked in. The unpicked
options are still in the models (`pick` in `kinds.py`), not in the game. WebP, about 470 KB, about 380 KB more than before;
all but the deer load with their biome.

| Key | Frames | Scale, anchor | What |
|---|---|---|---|
| `gnu-side-savanna` | 28 × 200 | 1.461, [0.4442, 0.7123] | Wildebeest: deep chest, sloping back, dark brindle bands, mane, beard and hooked horns |
| `bison-side-springs` | 28 × 232 | 1.287, [0.4756, 0.6871] | Bison: shaggy hump and cape, low bearded head, short horns |
| `deer-side`, `stag-side` | 28 × 176 | 1.505, [0.4261, 0.8652] | White-tailed deer; the stag's sheet when `m.antlers` |
| `alligator-walk-swamp` | 15 × 224 | 1.941, [0.618, 0.5] | Top-down, nose east: broad scuted back, splayed legs, a tail that swings with the stride |

Hoofed frames (`faunaArtFrame`, `FAUNA_HERDS`): walk 0-11, run 12-23, standing 24, grazing 25, chewing 26, head up on the watch
27. Alligator: walk 0-11, basking 12-14 with the tail left, straight or right (whichever is nearest to its last step, then
held). `stride` in `FAUNA_KINDS` is the ground one full turn of the legs covers in the strip, walking and running, in tiles: the
phase moves by the distance walked, so the feet don't slide (change it only with the art). The shadows stay in code, under
the four hooves (`faunaHoofShadow`) and along the alligator's body. Night is `faunaGraded`; the code shapes are the fallback.

### Batch 68: the space maps' last code-drawn parts (installed)

The owner's picks from the round of options for what the space maps still drew in code (Dec 21 2026: "1 A, 2 A, 3 A, 4 C, 5
A, A"): the station deck plating (Orbital platforms and The Void Fleet's home stations), the Flagship's main battery, the
hull under every south deck edge (a station's and a Graveyard wreck's), the drawbridges, the bridge control boxes and the
Graveyard's wreckage piles. Modeled in 3D in the space kit's language (`renderer/b/spaceparts.js` on `spacekit.js`:
Cargo Plane gunmetal, Accord white, thin seams, team glow strips; the other looks are still in it, `?v=a|b|c`), rendered by
`renderer/tools/render_spaceparts.sh`, finished by `renderer/post/spaceparts_fin.py` (bloom, a 2× downsample; the hull's face
cut into tile columns and lifted 1.5×, a south face getting no sun) and written as WebP by
`renderer/tools/install_spaceparts.py`. 31 files, about 130 KB, in `space/`, loaded with the rest of the space art on a space
map only (`SPACE_ART`); the ones the map is baked from (`SPACE_BAKED`: the deck, the bridge deck, the hulls, the wreckage)
count as `bakedArt`, so their arriving bakes the map again. Day art only: the baked ground is graded by the map's light, and
the sprites drawn each frame are graded copies at dusk and night (`drawArt`, `withTod`).

| Key | File | What, and how it's drawn |
|---|---|---|
| `orb-ramp` | `space/`, 864×576 | C **"Armored ramp"**: a drawbridge's deck, ribbed blue plates between Accord-white curbs with blue lamps and a yellow center line, 3 tiles along by 3 across, tileable along. `orbSegCell`: a bridge tile's cell (along: its place down the strip mod 3; across: an edge or the middle row), turned a quarter on a north–south bridge. Baked for a lowered bridge (no code railing on it: the ramp has its curbs); the leaf drawn each frame from the same cells (`orbitalBridges`), squeezed along its length as it swings up (`cos θ`), lifted up the screen and darkened as its underside turns toward us, as today; a raised bridge still a thin lifted strip Repainted on Dec 26 (`space_bridge.py`), see "Space: the shared look" |
| `orb-barrel` | `space/`, 576×288 | The ramp's hinge housing across the strip's low end (north or west), drawn each frame (`withTod`) Repainted on Dec 26 (`space_bridge.py`), see "Space: the shared look" |
| `flagship-gun@T` | `space/`, 256×256 | A **"Twin barbette"**: an armored drum on a barbette ring, a team light ring, two long barrels with muzzle brakes, straight down, barrels east. `drawCapBattery`: drawn 2.9 tiles across (the design's 2.4, a fifth bigger, as its notes suggested), turned to its aim (forward when quiet) and kicked back as it fires; the muzzle flash and smoke in code (`capMuzzle`) 0.45 of its frame out; at dusk and night its team ring lit in code (the graded art goes dark) |
| `obox`, `obox-up` (+ `@T`) | `space/`, 256×256 | A **"Lever console"**: an armored console on a hazard plinth, its screen in the holder's color (pale while no one holds it), a big throw lever, thrown up with a red knob while the bridge is up or moving (`-up`); the buildings' 57° view, anchor 0.5, 0.6145, size a tile / 0.75. `drawOrbBox`: unheld `obox`, held `obox@T` (`artFor`); in code the state lamp's glow (red or green) at its lamp mark, the screen's light in the holder's color at dusk and night, and the BRIDGE label; the pool on the deck is the buildings' pools' (render.js), as before Repainted in the space look on Dec 26 (`renderer/terrain/space_box.py`): same design, files, size and anchor |

The station plating (`orb-deck`), the hull faces (`hull-orb-*`, `hull-grave-*` by column), the corner post (`orb-post`) and the wreckage piles
(`grave-wreck-1..3`) of this batch were taken out on Dec 26 2026: "Space: the shared look" has what replaced them.

Kept as code: the bridges' warning wash and RAISING / LOWERING word, the road's ghost on a raised strip, the lamps' colors,
the Graveyard's torn deck lips and dead running lights, the tow cables, every effect and overlay. While a piece's art is
missing, the code draws it as before.

Two small fixes went with it (the owner, the same day). **Shadows of things adrift** (asteroids, the Graveyard's salvage and
shards, the derelict modules, the Arbiter's relay, the capital ships): their own silhouette now (`spaceShadow` in js/space.js,
`artShadow` as the spacecraft's: offset down-sun, faint, fainter at night), where a dark oval sat on open space (since Dec 26 2026 cut
to the plates and rock under them, `spaceCast`: nothing falls on open space); none while
the art is missing. **Ship wakes** (Container Ship, Tanker Ship, Ferry: `drawShip`): the two straight arms are now curves
that follow where the stern has been (`shipWake`: a point every 0.22 tile kept for 5 s of game time per ship, a look only;
`drawShipWake`: two arms spreading 0.7 tile out by their end and a band of foam down the middle, tapering and fading with
age); the churned foam and the bow wave at the hull are as before.

Drawing only; the simulation is unchanged. Frame cost flat (headless
software rendering, 1440×900, normal zoom, the median of three runs each: Orbital platforms' home deck about 26 ms a frame
by day and 26–27 at night before and after, a drawbridge 25 → 24; The Void Fleet's home station 19 → 19 by day, 21 → 23 at
night, within the runs' spread, the Flagship 19 → 19).

### Batch 67: the roads, curb and blacktop (installed)

The owner's pick A "Curb & blacktop" from three rendered road looks (Dec 20 2026), replacing the code-drawn roads
(`drawRoad`, `drawExpress`, `drawGantry` and the night edge lines of `drawRoadGlow`), closest to them so nothing has to be
relearnt: Road pale cast concrete in slabs with sawn joints, a center joint and polished wheel tracks; Asphalt near-black
with a white edge line, pale-yellow center dashes (two-way only), oil down each lane and a give-way line at a tee's stem;
both a raised concrete curb with its lit top and its shadow. The Express lane is the motorway of the design sheet's A: a
dark lane between dark shoulders, white and amber edge lines, the dashed lane line, red, amber and white cat's-eyes, a
concrete jersey barrier on a pair's median, hazard aprons where a road joins, tapered ends with a crash cushion on the
barrier's nose. Express and Asphalt are told apart by width, barrier and cat's-eyes (checked at normal and far zoom).
Two pieces the design round lacked were made in the same scene: a lane that **stops** with nothing beyond it (a rounded
curb short of the tile's edge, an amber-hatched bay, a white stop line and a row of red studs; a pair's barrier ends in a
cushioned nose) and lanes **meeting** (a tee, where a lane runs into another's side and its shoulder opens into it with a
broken edge line, and a junction of four, a yellow box hatched across the middle). The gantry is a galvanized box truss
with green boards, white rims and lamp hoods. Modeled in 3D (`renderer/b/roadset.js`, straight down, 10 units a tile,
lit from the top left; the other looks still in it, `?v=b|c`), rendered by `renderer/tools/render_roads.sh`, finished by
`renderer/post/road_fin.py` and written as WebP by `renderer/tools/install_roads.py`. 323 files, about 310 KB. There was no
road art before (only the street lamps and the Batch 65 tunnels), so nothing is retired.

The Express **service path** (Dec 21 2026: Workers, Haulers, Agribots and Crawlers go along a lane's outer edge, so no
road is needed beside it) is drawn in code over this art, not rendered: `drawServicePath` in js/render.js lays four pale
concrete slabs with dark joints (`rgba(206,200,184,0.62)`, 7.5% of a tile wide, 3.5% in from the edge) on the outer
shoulder of straight lane pieces (`laneShoulder`: away from the median, a lone lane's right-hand side), none round
bends, tees or junctions, baked with the road layer. The bots on it are drawn `SHOULDER_OFFSET` (0.38 tile) off the
lane's middle. A rendered walkway in a later road batch would replace it.

| Key | File | What, and how it's drawn |
|---|---|---|
| `road-<shape>-<q>`, `asphalt-<shape>-<q>` | `roads/`, 128×128 | `straight` 0–1 (west–east, north–south), `curve` 0–3 (west–south, turned clockwise), `tee` 0–3 (the side with no road: north at 0), `cross` 0, `end` 0–3 (from the west at 0) with its turning bulb, `dot` 0 (a lone pad), `diag` 0–3 (the bends of a staircase of three or more: a road laid on a diagonal, `roadStairAt`; a single step to the side or a U-turn is drawn as round bends), `diag-a` and `diag-b` 0–3 (its first and last tile, narrowed so the curbs meet the straight road's; Dec 22 2026), each turn its own render. `roadPiece` picks it from the joins `drawRoad` always used (`roadJoins`); `drawRoadArt` lays it unrotated (`drawTileArt`), baked with the ground, graded with it. A ramp's road is shaded toward the slope's foot (`roadSloped`, one canvas per piece, slope and size) |
| `asphalt-<shape>-1w-<q>` | `roads/`, 128×128 | One-way Asphalt (`S.road` ≥ 2): no center dashes or oil lines, a polished middle. Falls back to the two-way piece |
| `road-<shape>-<q>-verge` | `roads/`, 128×128, lossless | White mask: the packed dust either side of the curb. Laid first, tinted per biome (`ROAD_VERGE`: dust on the dry maps, plowed snow on the Polar Caps, ash on the volcanic; `roadTint`, a canvas per mask, color and size, no pixels read). Asphalt uses Road's (the same curb) |
| `road-<shape>-<q>-strip` | `roads/`, 128×128, lossless | White mask: the curb's top. Night only (A shows no owner by day): in the night glow map (`roadGlowTile`, from `glowTiles`) tinted the owner's color as a halo and a line, following bends, ends and junctions where the code's lines ran along tile edges. Asphalt uses Road's |
| `xl-<piece>-<q>` (+ `-verge`) | `roads/`, 128×128 | The Express lane, picked by `xlPiece` (`laneMate`, the lane and road neighbors, the lane's axis): `pair` 0–3 (q the median's side), `lone` 0–1, `pair-ramp`/`lone-ramp` 0–3 (an ordinary road joining the side; none under an overpass), `lone-cross` 0–1 (roads both sides), `lone-end`/`pair-end`/`pair-endm` 0–3 (narrowing onto a road ahead; `m`: the median on the other side), `bend`/`bend-out`/`bend-in` 0–3 (a lone bend, the outer and inner lane of a pair's corner), `lone-stop`/`pair-stop`/`pair-stopm` 0–3 (nothing beyond: a lone lane with both ends open stops toward its traffic), `lone-tee`/`pair-tee` 0–3 (q the side with no lane) and `junction` 0. Wear and the one-way arrows stay code over it |
| `xl-<piece>-<q>-strip`, `-glow` | `roads/`, 128×128 lossless; glow 64×64 | A pair's barrier crest (the owner's color at night, with a wider halo) and the cat's-eyes and studs, bloomed, laid three times over in the night glow map so a stud reads at its 16 px a tile |
| `gantry-<ew\|ns>-<a\|b>` (+ `-shadow`, `-lit`) | `roads/`, 144×288 (ns 288×144); shadow half size, lossless | The sign gantry (`a`: the boards on sides [−1, +1] of the beam, `b`: [+1, −1]). `drawGantryArt`: 1.15 × 2.3 tiles about the span's middle, lifted 0.22 tile, its `-shadow` down-sun by the time of day, the footings and posts' feet in code below it, the art graded (`withTod`); at night where the `-lit` wash falls the boards in their day colors (one canvas a size), and a little of the wash added, each lane's lamp by itself (`gantryLamp`) |

Unchanged and meeting them edge to edge: the Batch 65 bridge decks and junctions, the tunnel pieces and portals, the
Batch 66 level-crossing deck (the road pieces underneath: surface 0.40 tile, curb to 0.50), the street lamps on the
verge. Kept as code: wear (cracks and potholes), the one-way arrows, traffic lights, the congestion overlay, paving marks,
the overpass deck. While a piece's art is not in, the code draws the road as before; `bakedArt` takes the `road-`,
`asphalt-` and `xl-` keys, so art arriving late bakes the map again. Drawing only; the simulation is unchanged. On the
owner's late save (Immense, 1191 road tiles; headless software rendering, four runs each) the map bakes a touch faster
(bakeMap about 780 → 750 ms; the night glow map's share about 50 → 60 ms with the roads in it), frames are flat by day
(about 18 ms at normal zoom, 28 ms far out) and a little lower at night (about 44 → 40 ms: the per-frame road lines gone).

### Batch 79: the Command Base on the move (installed)

The Moveable Command Base's truck, the owner's pick A of three, the Hauler: one long flatbed on sixteen big wheels with the base's core and its four gun
bastions aboard. `renderer/b/mcbkit.js` (the truck), `mcb.js` (straight down, facing right, `v=a&f=0..3`, composed with `compose_any.py --b1 6 --b2 16`) and
`mcbpack.js` (the base packing up in the buildings' own camera, `v=a&p=0..1`, and `part=pad`, composed with `compose.py`). Installed at all four times of day
by `renderer/tools/install_basetruck.py`. Blue only: rivals never move theirs.

| Key | Size | What |
|---|---|---|
| `basetruck-f0@0` … `f3` | 320×320 | Driving, the wheels rolling (`bots/base-truck@0-f*.webp`) |
| `basetruck-p1@0` … `p12` | 512×512 | Packing up, played backward to set up, in the Command Base's framing (`buildings/base-truck-p*@0.webp`) |
| `basetruck-pad@0` | 512×512 | The empty pad, which fades as the truck leaves |

### Batch 80: the planet on the setup screen (installed)

The owner's look B of three, a slab of land at a tilt. It is drawn in code from the map itself (`js/planet-slab.js`); the art is one small sheet a biome,
`art/planet/<biome>.webp` (768 by 352: ground, rock and water at 256, then eight cells of 96: Stone, Ore, Crystal, Uranium, two clumps of cane, two empty), cut from
the game's own art by `python3 tools/planet-art.py`. Run it again after a biome's `land-ground`, `land-crag`, `land-water` or deposits change. `deck.webp` is
the space stations' plating.

### Batch 81: the grow lamps (installed)

`buildings/{grovelamp,farmlamp}@{0,1}.webp`, 512 px, and the same under `tod/{morning,evening,night}/`: the two buildings that grow things
in the caves (js/lamps.js), the owner's pick of three looks each (A for both). The Grove Lamp is a gantry over two beds of stalks under violet
panels; the Farm Lamp is a round bed of crops under one big warm lamp on an arm. Scene `renderer/b/growlight.js` (`k=grove|farm`, `v=a|b|c`).
From renderer/: `bash tools/render_lamps.sh && python3 tools/install_lamps.py`. Their light on the cave floor is drawn by the game.

### Batch 84: the factories at work (installed)

Nine buildings' working loops, played while they work (8 frames a second): `buildings/<b>-work-<k>.webp`, the moving parts alone, one set for every
team, cropped to one square a building (`WORK_LOOPS` in `art/art-manifest.js`), and `buildings/<b>-base@{0,1}.webp`, the building without them, where they
leave the place they stand in when idle. The same under `tod/{morning,evening,night}/`. The scenes are the buildings' own (`renderer/b/`), with `part=work`,
`f=` and `n=` (the frame, of how many) or `part=base`; `loop()` in `renderer/b/worklib.js` holds what moves. From renderer/:
`bash tools/render_works.sh out/works <day|morning|evening|night>` for each time, then `python3 tools/install_works.py out/works`.

| Building | Frames | What moves |
|---|---|---|
| Robot Foundry | 16, base | The two arms that weld the robot in the doorway, and the gear over it |
| Chip Fab | 8 | Pulses of light along the big circuit's traces, and its core |
| Armory | 16, base | The press, and the rounds on the belt through it |
| Munitions Plant | 24, base | The crane's trolley bringing a fin to the Missile, and a welder's arc |
| Kiln | 8 | The drum (its idle picture, `kiln@{0,1}`, has ribs so that it can be seen turning) |
| Ore Mine | 24, base | The drill's block going up and down, and the ore cart |
| Quarry | 16, base | The hammer that drops on the rock, and the stones on the belt |
| Crystal Tap | 16 | Rings of light drawn up the crystal, and charges running to the tank |
| Harvester | 8 | The saw blade, and the cut fiber on the belt |

### Batch 83: a building going up (installed)

The owner's look A, "Assembly" (`js/buildsite-ui.js`): the site's pad and materials, the finished building rising over it (its red steel frame first, then
its walls: both made by the game from the building's own picture), a scaffold in front and a crane that swings beams in. Scene `renderer/b/site.js` (`part=base|crane|scaf`,
`swing=` degrees, `load=0`, `lv=1..3`; without `part`, the old whole site, `site@T`, still used by buildings of another shape). From renderer/:
`bash tools/render_site.sh out/site <day|morning|evening|night>` for each time, then `python3 tools/install_site.py out/site`. In `buildings/`, in a
building's usual frame (scale 1.4, anchor [0.5, 0.615]).

The scaffold also stands before a badly damaged building while it is repaired. The holes in a damaged building and the plates that close them are drawn by the game
(`bsBits`), as are a Wall's footing, cables and hook (`bsWall`).

| Key | What |
|---|---|
| `site-base@0`, `site-base@1` | The pad with its slab, rebar, beams, blocks and pipes, for each team (512 px) |
| `crane-1-f0` … `f9`, `crane-0-f0` … `f9` | The crane alone, its jib turned 0 to 54 degrees to the front, with a beam on the hook and without (320 px) |
| `scaf-1`, `scaf-2`, `scaf-3` | The scaffold alone, one to three levels high (320 px) |

### Batch 82: the carts of Machine Parts (installed)

What an Ore Mine, Quarry, Harvester or Crystal Tap that runs on Machine Parts sends out to dig (`partsCart`, js/parts.js): the owner's look A of three, a
tracked cart with a tray, and a tool for each building. Scene `renderer/b/drillcart.js` (`v=a|b|c`, `tool=`, `load=`, `f=0..3`, `view=hero`). From renderer/:
`bash tools/render_drillcart.sh out/cart <day|morning|evening|night>` for each time, then `python3 tools/install_drillcart.py out/cart`. In `bots/`, 192 px,
0.74 tile across, facing right, laid over each other in this order, at all four times of day; they load with Titanium's art.

| Key | What |
|---|---|
| `digcart@0-f0` … `@1-f3` | The body, its tracks rolling; the sides and the roof in its owner's color |
| `digcart-load-ore`, `-stone`, `-uranium`, `-titanium`, `-fiber`, `-crystal` | What lies in the tray on the way back |
| `digcart-drill-f0` … `f3`, `-drum-`, `-reaper-`, `-laser-` | The tool, turning at the deposit (the laser's beam is drawn by the game) |

### Batch 78: bridges, track, pipes and the loot crate, redrawn (installed)

The owner's picks from three looks each (Dec 28 2026): bridges B "Steel And Timber", track C "Dark And Lit", pipes A and
loot crates A "Pale Concrete". Modeled and rendered in Blender's Cycles from Python (`renderer/blend/works_game.py`; the
looks not picked are in `works.py`), 256 px a tile, each turn a picture of its own so the light stays top left. Bridges
and pipes are seen from the buildings' 57 degrees with the ground kept square; the track straight down. They replace the
pictures of Batches 13, 65 and 66 under the same names; there are no separate morning, evening and night copies (the
game grades them with the ground).

| Key | File | What, and how it's drawn |
|---|---|---|
| `<bridge\|skybridge\|railbridge>-<ew\|ns\|end-*\|ramp-*\|j-*>` | `bridges/`, 256×256 | An asphalt deck 0.72 of a tile wide (the owner, Dec 28 2026: road bridges in asphalt, not planks; `paved`), or planks 0.80 wide under the rail bridge's track, with a yellow curb and railing on a rusty truss; at a landing a concrete abutment, iron posts and red lamps; a ramp is ribbed steel plate. `drawBridge`, a Viaduct's `drawViaductDeckArt` |
| `<style>-<ew\|end-w\|end-e\|ramp-w\|ramp-e\|j-ne\|j-nw\|j-new>-under` | `bridges/`, 256×128 | The foot of the truss, over the upper half of the tile below where that is open (`drawBridgeRigging`) |
| `bridge-pier`, `railbridge-pier`, `skybridge-pier`, `railbridge-pier-high` | `bridges/`, 256×512 | A steel trestle on a concrete footing: in water, or tall for canyons and Viaducts. Its top quarter is hidden behind the deck |
| `skybridge-tower`, `skybridge-tower-ns` (+ `-lamp`) | `bridges/`, 256×512 | The suspension tower astride an east-west or a north-south deck, and its two red lamps, blinked by the code. The cables hang from its heads (`drawTowerArt`) |
| `viaduct-abut-<w\|e\|n\|s>` | `bridges/`, 256×256 | A Viaduct's tile on the cliff top |
| `rail-<piece>-<q>` (+ `-strip`), `rail-end-<q>-glow` | `rail/`, 256×256 (glow 64×64) | A dark guideway with pale curbs, lit lines in them and a power strip; pieces, masks and drawing as in Batch 66. `rail-barrier-up`, `-down` and `rail-lights-on` go with it |
| `pipe-<straight\|corner\|tee\|cross\|end>-<q>` | `pipes/`, 256×256 | White pipe with orange bands on concrete feet (`pipePiece`, `drawPipes`) |
| `pipe-<raised\|raised-m\|raised-a>-<q>` | `pipes/`, 256×320 | Over a road, track or water: up and down again on one tile; high all along; up at one end (a quarter tile taller, drawn from its foot). What flows is drawn 0.163 of a tile further up there (`PIPE_LIFT`) |
| `loot-crate` (+ `-team`) | `effects/`, 256×256 | A white molded case with straps, latches and handles, its lid painted the good's color. `drawCrate`: 2.4 × the box's size, the room for its shadow included |

### Batch 66: the rail track, a colony guideway (redrawn in Batch 78)

The owner's pick C "Colony guideway" from three rendered track looks (Dec 20 2026), folding the code-drawn guideway of
"Electrified track" into the art: a low composite trough (0.59 of a tile wide, mid-gray so the dark trains separate from
it) on a pale gravel shoulder, curbs with inset light lines (at ±0.27 of a tile, about where the code's lit edges were),
the two rails on a rubber strip, a center power rail; junctions widened into bays with posts, a rounded end cap with
lit amber chevrons at a buffer, ribbed steel plates at a level crossing. Modeled in 3D (`renderer/b/railset.js`, straight
down, 10 units a tile, lit from the top left; the other looks are still in it, `?v=a|b`), rendered by
`renderer/tools/render_rail.sh`, finished by `renderer/post/rail_fin.py` (the beauty pass at 128 px; the glow pass split
into the white `-strip` mask and the buffers' `-glow`) and written as WebP by `renderer/tools/install_rail.py`. 49 files,
about 60 KB; it replaces the six single track images (and their morning, evening and night copies), which are gone.

| Key | File | What, and how it's drawn |
|---|---|---|
| `rail-straight-<0\|1>`, `rail-curve-<0..3>`, `rail-tee-<0..3>`, `rail-cross-0`, `rail-end-<0..3>`, `rail-level-crossing-<0\|1>`, `rail-diag-<0..3>` | `rail/`, 128×128 | Each turn of each piece (`q`, quarter turns clockwise from `railPiece`: straight west–east, curve west–south, tee west–east and south, end from the west, the level crossing over a road running north–south) is its own render, so the light stays top-left; `rail-diag` is a curve in a staircase (`railStair`: track on a diagonal), straight from edge to edge as the trains glide. `drawRail`: `railArtKey` picks it, drawn unrotated, baked into the ground (and under a Rail Station, `railThru`); graded for the time of day with the ground |
| `rail-<piece>-<q>-strip` | `rail/`, 128×128, lossless | White where the power strip and the curbs' light lines are. `drawTrackPower`: tinted the owner's color (`railPowerColor`; a cold blue for none) and laid on at 0.62 (`railStripTint`: one canvas per piece, color and size, no pixels read), then the catenary's shadows and mast footings (`railCatShadow`, code). At night (`railGlowTile`, the night glow map): the tinted strip blurred as a halo (0.55), crisp (0.75) and a pale core (0.25), so the curbs read in the owner's color |
| `rail-end-<q>-glow` | `rail/`, 64×64 | The buffer cap's amber lamps, added in the night glow map |

A Viaduct's deck lays `rail-straight-0`/`-1` by its direction (`drawViaductDeckArt`, graded) with its strip; the rail
bridges and the Batch 65 bridge junctions and tunnel portals are unchanged and meet it. Moving light stays code
(`drawRailPower`: the strip's flowing light, the train chevrons; the code guideway's lit edges are dropped where the art
is in, `railPowerChunk`), as do the catenary, signals, barriers and the tunnels' rock. While a piece's art is not in, the
code draws the track as before (sleepers, rails and the dark guideway). Drawing only; the simulation is unchanged. Frame
cost flat, if anything a little lower (a busy rail network laid on a late save, 819 track tiles and 16 trains, software
rendering: about 25 → 23 ms a frame by day and 40 → 36 ms at night, the guideway's per-frame edges gone).

### Batch 65: the last crude code drawings (installed; pulses, rings, lights and flashes drawn in code)

The owner's picks from the round of options for the objects the code-drawn report rated crude (Dec 20 2026: "Maw: geode
cage. Tunnels: A. Airfield: asphalt. Missile: A. Loot crates: A. Murmur bodies: A. Do A for the rest except bridges, do
C curves"). Modeled in 3D with the game's renderer: `renderer/b/maw.js` (the Maw, around the level-3 Burrow of
`murmur_moles.js`), `renderer/b/crude.js` (tunnels, runway, missiles, bombs and shells, the crate, cargo, feed belts and
armor: `item=…&v=a`), `renderer/b/bridgej.js` (the bridge kit's bends and junctions, on `bridge.js`'s grid and camera)
and `renderer/b/dead.js` (the Murmur dead); the other options are still in the scenes (`?v=a|b|c`, `d=a|b|c`). Rendered by
`renderer/tools/render_crude.sh`, finished by `renderer/post/crude_fin.py` (bloom, the `-glow` layers, the crate's
mask) and written as WebP by `renderer/tools/install_crude.py`. 111 files, about 580 KB (the Maw and the dead load with the
Murmur's art). The code drawing stays the fallback for every one; drawing only, the simulation is unchanged.

| Key | File | The pick, and how it's drawn |
|---|---|---|
| `maw-mound`, `maw-mound-pulse` | `buildings/`, 768×768; re-lit in `tod/<time>/buildings/` | The Ring (Dec 30 2026, `renderer/b/murmur_deep.js`, `game=maw`): twenty white fingers out of the throat, gripping the mound all the way around, roots and small crystals around it; it replaced the "Geode cage" of crystal spires. `drawMaw`: 8.42 tiles across (`scale`), the mound's middle on the Maw's tile (`anchor` [0.5, 0.56]); the pulse on the ground and the dashed danger ring first (so the roots lie over it), the sprite, then its veins' light running outward (`deepPulse`, quicker as it cracks and while a wave is out), and the violet glow. Murmur art (`MURMUR_ART`, `MURMUR_TOD_KEYS`): loaded with them, as the Maw only stands in a game with them |
| `murmur-dead-swarmer`, `-brute` | `bots/`, 256×256; re-lit in `tod/<time>/bots/` | A "Fallen": the game's own Scuttler (keyed swarmer, as in the renderer) and Brute rolled onto their side, whole (LORE: they take their dead), spade hands limp, crystal dark. `drawMurmurBody`: 1.2 × the living one's size (`MURMUR_LOOK`), turned by the body's turn, faded as before; lying where they fell and dragged off |
| `tunnel-road-<e\|ew\|es\|esw\|x>`, `tunnel-road-portal-<n\|e\|s\|w>` (+ `-glow`) | `roads/`, 128×128 (glow 64×64) | A "Cut-and-cover lid": a concrete lid laid flush in the rock in slabs, gravel verges, vent grilles and amber lamp housings; concrete headwalls with hazard chevrons, two lamps and splayed wing walls at the portals. `drawCrossing` (rock): the piece for the tile's arms turned clockwise to fit (`tunnelPiece`: one arm `e`, straight `ew`, bend `es`, tee `esw`, cross `x`), then the portal for each side opening onto open ground (not turned). Baked with the ground; on natural land `landRoof` lays the crags' broken rock along both its sides. The lamps' light in the night glow map (`roadTunnelGlow`, from `glowTiles`); brightened at install (twice as strong, with a soft halo) so they read at 16 px a tile |
| `tunnel-rail-vent`, `tunnel-rail-portal-<n\|e\|s\|w>` (+ `-glow`) | `rail/`, 128×128 (glow 64×64) | The same lid's vent cap (0.4 tile at `railVent`'s point) and headwalls for rail tunnels (`drawRailTunnel`; the rock over the track and its cut lines stay code); their lamps in `railTunnelGlow` (the owner-colored dashed strip stays) |
| `runway-end`, `-aim`, `-mid` | `buildings/`, 256×256 | "Asphalt airstrip": dark grooved asphalt on a pale shoulder, threshold bars, aiming blocks, center dashes, rubber at the touchdown zones, inset light fittings every half tile. `drawRunway`: end, aim, mid, aim, end along the strip (the far two turned around), graded for the time of day; the edge lights over the fittings and the pegged-out plan stay code |
| `missile@0/@1`, `missile-flame-glow`, `bomb@0/@1`, `bomb-napalm`, `shell@0/@1` | `effects/`, 128×128 | A "Strike missile / iron bomb": a slim white missile with the colony's nose cone, gray bands and clipped fins; an olive teardrop iron bomb with a team band and box tail; a napalm canister; a finned shell with a team cap. `drawMissiles`: the missile as before (`artFor`, nose +x, turned along its arc) over its flame (added, flickering 0.9–1.1); bombs turned along their drop; shells now turned along their arc too. Shadows, trails and the target ring stay code |
| `loot-crate`, `loot-crate-team` | `effects/`, 256×256 | A "Salvage crate": a rugged steel-framed crate (the workers' crate grown up), corner posts and handles, its lid panel in the good's color. `drawCrate`: 1.9 × its old size, the lid's mask painted the good's color (`leftoverTint`, `LOOT_PAINT`: canvas only), made once a good and graded for the time of day; on the battlefield and on a robot carrying loot |
| `load-<good>` (14) | `bots/`, 128×128 | A "Loose bulk": each good in its raw form (ore and uranium lumps, stone blocks, fiber bales, crystal shards, alloy ingots, chip trays, crude and fuel drums, cement sacks, asphalt blocks, ammo boxes, a missile on a cradle, fuel casks). `drawTruckCargo`: one in each of the bed's cells, as many cells as before, 1.3 × the cell; every truck, Hauler, Road Train and freight wagon. Boxed loads keep `drawBoxes` |
| `feed-belt-f0…f3`, `feed-pipe` | `buildings/`, 256×128 | A "Troughed belt": a black rubber belt with cleats on idlers between steel side frames, on legs, its four frames running toward the building fed (shown while goods flow); a plain steel pipe with flanges and saddles for Crude and Fuel. `drawFeedLink`: 0.44 of a tile high (the pipe 0.38), tiled from the link's middle and clipped to the gap; the good rides the belt as a small crate (`goodsCrate`), the pipe's pulse as before; the placing preview stays code |
| `bridge-j-<arms>`, `skybridge-j-<arms>`, `railbridge-j-<arms>` | `bridges/`, 128×128 | C "Curved deck": a bend becomes a quarter-round curved deck with curved railings and lane dashes, a junction gets quarter-round fillets between neighboring arms, for each of the 9 sets of arms (`ne es sw nw nes esw nsw new nesw`, the letters in that order) and each style, on `bridge.js`'s grid so they meet the straight pieces at the tile edge. `drawBridge`: where `bridgePiece` finds no straight piece (`BRIDGE_ARMS`), not turned. Baked with the ground; piers and towers unchanged |
| `armor-loco@T`, `armor-wagon@T`, `armor-gun-base@T`, `armor-gun-pulse@T` (+ `-glow`), `armor-gun-flak` | `bots/`, 256×256 | A "Riveted skirts": heavy riveted side plates up the flanks with a team stripe along the top and end plates, in the freight cars' 10-unit frame; a gun ring, the round pulse turret's head (its emitter's light a `-glow` layer) and the boxy twin flak mount. `drawTrainArmor` (over the cars' art: `trainArmorArt`): the plates at the cars' size turned with them; the ring unturned and the heads turned to their aim at the old points, 0.62 of the car; the emitter's light by night and flaring as it fires, the flak's flash and the assault pennant in code. Code-drawn trains keep the code armor |

### Batch 62: the war's leftovers: healing ground, scrap, bones and burnt stumps (installed; the scorch and ash drawn in code)

The owner's picks from the battle-leftovers round (Dec 20 2026: "Healing ground I like creeping carpet, then scrap piles I
like C, bones I like A, and burnt stumps I like C"). The sprites were modeled in 3D like the groves and resources
(`renderer/b/leftovers.js`: orthographic at 70 degrees, light from the upper left, a transparent shadow catcher; 10 units a
tile; the other options are still in it), rendered by `renderer/tools/render_leftovers.sh` (512 px), finished at half size
by `renderer/post/leftovers_post.py` (the scrap's `-team` masks from the glow pass) and written as WebP by
`renderer/tools/install_leftovers.py`. The carpet is made by `renderer/terrain/heal_carpet.py` (`python3 heal_carpet.py
../art`; `--stages <dir>` also writes the six steps as the game makes them). 179 files, about 2 MB, most of it the
carpets (each biome's loads only with it: LAZY_BIOMES).

| Key | File | The pick |
|---|---|---|
| `heal-<b>`, `heal-flowers-<b>` | `biomes/<b>/heal.webp`, 512×512 seamless; `heal-flowers.webp`, 1536×512 (three layers) | "Creeping carpet": short grass and moss (straw on the Savanna, wind-laid sand ripples with a few tussocks on the Red desert, settling snow on the Polar caps, violet moss with spores on Alien ground and the Hollow), with a lit tip and a dark root on each blade. Flowers in the biome's own colors; none on the Polar caps or Volcanic ground. Eleven biomes; the Moon has none |
| `heal-order` | `scars/heal-order.webp`, 512×512 gray | The growth order shared by every biome: dark grows first, in patches that creep outward |
| `scrap-<bits\|hull\|wreck>-<n>`, `-team` | `scars/…`, 256×256 | "Fallen machines": the game's own robots dead, crumpled, charred and tilted into the ground with a burnt-through hole: bits (a Worker, a Hauler, an Agribot: 3), hulls (a Warbot, a Skirmisher, a Torch: 3), heavy wrecks (a Bulwark, a Railgunner: 2). Team-neutral gray paint; the mask is white where the colony's paint shows (its alpha) |
| `scrap-rubble-<n>`, `scrap-cut-<n>` | `scars/…`, 256×256 | A building's rubble on an earth heap (2); a stripped, salvaged frame (2) |
| `bones-<k>-<n>` | `scars/…`, 256×256 | "Bleached skeleton": a whole skeleton on its side (vertebrae, ribs arching over, pelvis, folded legs): k 0 a fox's or hare's, 1 a deer's with antlers, 2 a bison's with dark horns; two of each |
| `stump-<1\|2\|3\|log>-<g>-<b>` | `biomes/<b>/stump-<v>-<g>.webp`, 256×256 | "Regrowth": short charcoal stumps with alligator-cracked char, a splintered top, flared roots and an ash heap (or a charred fallen log), by the biome's tree family (temperate, conifer on the Polar caps, palm on the Shoals and the Red desert, baobab-thick on the Savanna, ringed stalks on Alien ground and the Hollow), at three stages: g 1 bare, 2 suckers sprouting from the roots, 3 a leafy ring of shoots and a few flowers (fir seedlings, fronds, violet shoots) |

In the game (all of it baked into the ground with the scars, so nothing is added a frame; each falls back to the old
drawing in code while its art isn't in):

- **Healing ground** (`paintScarHeal` → `paintHealArt`, `healStage` in `js/warfx.js`): each of the 6 heal steps
  (`warHeal`, `WARFX.heal.steps`) is an image made once from the carpet, the order and the flowers (the carpet where the
  order is under 0.04 + 0.84 (step/6)^0.85, a soft edge 0.06 of the order wide (0.1 for snow), a darker rim along it (25%,
  12% for snow), and from step 4 the first, then two, then all three flower layers on the grown part). The six are made
  ahead in idle time once there are scars (`healWarm`, a few ms each). A tile draws its slice (one image per 4 × 4 tiles);
  at the edge of the scarred ground it is faded by the fertile soil's soft mask (`fertMask`, from the scarred tiles
  around it), and over a big crater's bowl a soft hole is cut (0.85 of its reach), so the old craters read as hollows in
  the grass. Full heal grasses the battlefield over. The scorch and ash under it fade as before (`paintScarGround`). A
  page opened from the disk can't read its images' pixels: there it is drawn in code.
- **Scrap** (`drawScrap` → `scrapArt`, `SCRAP_ART` in `js/render.js`): the burn under the pile, then its pieces laid out
  as before (as many as robots fell there, up to 7, the first of the pile's own kind) but unrotated, the variant from the
  old rotation hash, the nearest drawn last, 1.2 to 1.35 tiles across. The `-team` mask is tinted with the owner's color
  (the sprite's light × 1.7 × the color, laid over it at 55%: `leftoverTint`, canvas only, one per sprite and color).
  Being salvaged, a pile's machines are stripped to frames as its Alloy goes (whole ones kept in the share of it left,
  against about what one robot of the pile's kind leaves: `SCRAP_ART.worth`); cut out, only a frame is left. The tile is
  baked again whenever a pile changes (`scrapDirty`).
- **Bones** (`drawBones`): the skeleton of the size, 1.4 tiles across, the variant from the position hash, unrotated.
- **Stumps** (`drawStump`): the biome's stump (1 in 5 a log), 1.5 tiles × the plant kind's size, at the stage of its
  tile's healing (`warHeal` under 0.3 bare, under 0.67 sprouting, then leafy); the tile is baked again at each heal step
  already. On the sharp map with live plants (`natPlants`) stumps are drawn each frame as before, an image now in place
  of the paths.

### Batch 64: Boulders, Ore and Crystal for every biome (installed)

The owner's go-ahead (Dec 20 2026, "All look good to me, pls add") for a Boulder, an Ore vein and a Crystal cluster
dressed for each biome. Modeled in 3D like the energy crop and the uranium deposit (`renderer/b/deposits.js`:
orthographic at 70 degrees, light from the upper left, a transparent shadow catcher, 10 units a tile), rendered at 512 px
and finished at 256 px (one tile) with their night glow at 0.4 by `renderer/tools/render_deposits.sh` (which runs
`renderer/post/resource_post.py`), and written as WebP by `renderer/tools/install_deposits.py`. Each deposit has the same
shape in every biome (one silhouette to learn per resource: three cracked boulders; a dark slab seamed with molten-orange
veins and two chips; five violet prisms on a rock base); the biome only dresses it: the rock's color, what settles on it
and what lies at its foot. Crystal keeps its violet everywhere. 62 files, about 570 KB (each biome's loads only with it:
LAZY_BIOMES).

| Biome | File | The dressing |
|---|---|---|
| The Rust (desert) | `resources/{boulder,ore,crystal}.webp`, `ore-glow`, `crystal-glow` | Pale stone, rust sand banked at the foot, pebbles. Also the fallback for any biome without its own (or before it has loaded) |
| Greenreach (jungle) | `biomes/jungle/…` | Moss on the tops, ferns and a vine at the foot |
| The Polar Caps | `biomes/polar/…` | Blue-gray rock under snow caps, drifts around it |
| Emberwood (autumn) | `biomes/autumn/…` | Lichen, fallen leaves |
| The Long Grass (savanna) | `biomes/savanna/…` | Sun-bleached stone, ochre lichen, dry tufts |
| Blackwater (swamp) | `biomes/swamp/…` | Wet, shinier rock, green slime, mud and reeds |
| Cinderlands (volcanic) | `biomes/volcanic/…` | Ash on gray rock, cinders |
| Argos (lunar) | `biomes/lunar/…` (on file, not used) | Regolith dust. Retired Dec 21 2026 (the owner: on the space maps "they're all grayscale and hard to see"): gray on the gray regolith, so Argos and every space map draw the Desert's set instead, and it isn't loaded |
| The Bloom (alien) | `biomes/alien/…`, also `boulder-glow` | Violet Bloom growth with glowing caps |
| Steamwells (springs) | `biomes/springs/…` | Sulfur-yellow crust, mineral-orange foot |
| The Shoals (tropical) | `biomes/tropical/…` | Seaweed, pale sand and shells |
| The Hollow | `biomes/hollow/…`, also `boulder-glow` | Wet cave rock, dark Bloom moss and pale glowing caps |

Keys: `boulder-<b>`, `ore-<b>`, `crystal-<b>` and `<key>-glow-<b>` (`depositSet` in `art/art-manifest.js`; the `-<b>` ending
makes them load with the biome). In the game (`resArt` in `js/render.js`): each tile takes its own region's version
(`renderBiomeAt`, so a two-biome map and Hollowgate's caves pick per tile), else the Desert's; the deposit still shrinks as
it is mined (`resArtScale`). The glow (Ore's veins, the Crystal's prisms, the Bloom's caps) is laid over it on screen, sharp at any zoom
(`drawResGlow`), only with the sprite it belongs to. When a biome's set arrives the map is baked again (`bakedArt`). The
code drawing stays the last fallback. On Argos and the space maps the dawn and dusk grade takes the color out of the
ground; the deposits in view are drawn again over it in `color` blend at the grade's strength (`duskResColour` in
`js/sunset.js`; Boulders at about half), so they keep their colors while the ground goes gray; on the minimap Argos's
Boulder dots are warm sandstone (`[R_BOULDER]` in its `mm`), not gray (on the natural land pale gray, as its Stone is there: `LAND_MINI`).

### Batch 63: the heron (installed; its rings and shadow drawn in code)

The owner's request (Dec 20 2026, "Do the heron"): the last animal drawn in code, in Batch 61's style A, on its own rig
because its neck changes shape with what it does. Modeled in `renderer/b/fauna_heron.js` (the body, the neck as a tube
through the code's own S and strike points, the head, crest, bill and fish, two-bone legs with the heel bending back),
its open wings from `b/fauna.js`'s feather sheets with `WINGS.heron` and `POSES.heron` in `b/fauna_shapes.js`; rendered by
`renderer/tools/render_fauna2.sh <out> heron`, finished by `ONLY="heron-wade heron-fly" python3 tools/install_fauna.py
<out>`, which balances the gray plumage back to the code's slate (`COOL`: the warm sun leaves it khaki). About 50 KB.

| Key (`fauna-…`) | Frames × px | Scale | What it is |
|---|---|---|---|
| `heron-wade-swamp` | 14 × 168 | 2.1 | Side on (anchor the feet): a wading step 0-5 (one stride of the code's leg swing), standing 6 (the S tucked), the strike 7-9 (the neck straightening into one long low sweep, the bill in the water at 9), back up with a fish 10-11, taking off or landing near the ground 12-13 (wings up, wings down, legs hanging). The frame is wide so the raised wings fit |
| `heron-fly-swamp` (`-shadow`) | 6 × 128 | 2.4 | Top-down: the slow beat (spread, down, low, flexed upstroke, up, coming down), broad blue-gray wings with near-black flight feathers, the neck folded back into a pale bulge, the legs trailing past the tail |

In the game (`FAUNA_DRAW.heron`, `faunaArtFrame`'s `wade` pose): the strike frames follow the code's own 0.4 s sine
envelope (`m.strike`), the way back up holding a fish on about half the strikes (from the strike's time, so it doesn't
flicker); taking off and landing while still under 0.25 tiles up (`m.fly`) alternate the wing frames on the code's flap
(`m.ph × 0.45`); a wading heron steps about once a body length (`FAUNA.t × 0.56`: the code's legs held one pose); the
flight frames are the code's flap. Flipped by `faunaSide`, the ellipse shadow and the water rings stay in code, night is
`faunaGraded`, and the code shapes are the fallback.

### Batch 61: the rest of the wildlife (installed; the heron followed in Batch 63, the frog and the bat left in code)

The animals the review rated OK (and then the ones it rated good), in Batch 60's style A "Rendered 3D" so every animal on the
map matches: the same kit, light, sprite rules and hook. Modeled in `renderer/b/fauna_kin.js` (the four-legged walkers, the
membrane fliers, the swimming goose, the perched owls, the fish and the dolphin) and in `b/fauna.js`'s bird rig (the crow,
the raven and the gull: new planforms in `b/fauna_shapes.js`), rendered by `renderer/tools/render_fauna2.sh`, finished by
`renderer/tools/install_fauna.py` (`ONLY="crab-walk …"` redoes just those). WebP; the batch is about 300 KB (the whole
fauna set about 530 KB, most of it loaded only with its biome). The alligator, deer, bison and wildebeest were redrawn in
Batch 71.

| Key (`fauna-…`) | Frames × px | Scale | What it is |
|---|---|---|---|
| `lizard-walk`, `turtle-walk`, `crawler-walk-hollow`, `crab-walk-tropical` | 7 × 56-64 | 1.12-1.45 | Top-down walkers: walk 0-5, still 6. The crab's legs ripple in turn; the crawler's plates ripple down its length |
| `fox-side`, `arcticfox-side-polar` | 14 × 80 | 1.55 | Side on: walk 0-5, run 6-11 (longer reach, the brush raised), standing 12, nose down 13. Dark stockings on the red fox |
| `hare-side`, `snowhare-side-polar` | 7 × 64 | 1.5 | Side on: the bound 0-5 (gathered to stretched out and back over half a turn of the phase, ears laid back), crouched 6. The coat goes by the biome, as in code |
| `switchtail-side-alien` | 7 × 96 | 1.35 | Side on: the two-legged Bloom walker, its two tails flexing apart in the stride, the vanes folded back while it walks. Walk 0-5, still 6 |
| `goose-swim-autumn` | 1 × 64 | 1.1 | Side on, sitting on the water line; the code bobs it and keeps its wake and ring |
| `owl-perch-jungle`, `snowyowl-perch-polar` | 3 × 40 | 0.9 | Face on: the head ahead, half turned, well turned (flipped for the other way). The eyeshine stays in code |
| `crow-perch-volcanic` | 3 × 56 | 1.9 | Side on, the head level, cocked up, cocked down (the code's tilt) |
| `crow-fly`, `raven-fly-polar` (`-shadow`) | 8 × 96 / 112 | 2.0 / 2.1 | The hawk's rig and frames in glossy black: blunt five-fingered wings, the raven's wedge tail |
| `gull-fly` (`-shadow`), `gull-perch` | 7 × 112, 1 × 64 | 2.6, 2.1 | White, pale gray mantle, black tips with white spots, yellow bill. The beat 0-5, coming in to land 6 |
| `bat-fly` (`-shadow`) | 18 × 72 | 1.75 | The dusk bat: membranes over the finger bones. The beat 0-5, then the same banked left (6-11) and right (12-17): one wing shorter |
| `moth-fly-volcanic` | 4 × 24 | 1.5 | The ember moth: charcoal forewings with the ember band, rust hindwings. Spread, half, shut, half |
| `sailwing-fly-alien`, `cavewing-fly-hollow` (`-shadow`) | 6 × 128 | 2.1 | The membrane soarers over one slow beat: warm-ribbed sails (the seam lit), the cavewing's ragged translucent ones |
| `fish-leap`, `dolphin-leap` | 1 × 40, 3 × 96 | 1.2, 1.75 | Side on; the code turns them to the leap. The dolphin's flukes up, level, down |

Same rules as Batch 60, plus:

- **Side-on walkers** (`side` pose) are seen from the perched birds' camera (24° above), ground at the anchor's height; they
  are flipped by `faunaSide` and keep the code's ellipse shadow. Their frames come from the phase the code's legs move on;
  running, sniffing and grazing from the same tests the code uses (`m.sp > K.speed × 1.5`, `m.head`).
- **Colors**: the room's reflections are turned down on these hides (they washed dark coats out to gray) and cool colors
  are modeled a little bluer than the code's (the warm sun turns them).
- The fish and the dolphin keep the code's own night fade (not `faunaGraded`): they never used `faunaCol`.

### Batch 60: wildlife sprites (installed; the rest followed in Batch 61)

The animals the review rated crude up close, in style A "Rendered 3D" (the owner's pick of three, Dec 19 2026): lit from the
top-left like the robots, plants and the Murmur, with real feather and shell materials and a soft self-shadow. Modeled in
`renderer/b/fauna.js` (three.js, the Murmur's `murmur_moleskit.js` for bodies and limbs; the wings and tails are grids bent
into each pose and cut to their feathers by a painted alpha texture with a normal map, the layouts and poses in
`b/fauna_shapes.js`), rendered at 512 px by `renderer/tools/render_fauna.sh`, finished into strips by
`renderer/tools/install_fauna.py` (which also runs `renderer/fx/whaleblow.py`). WebP; the set is about 220 KB.

| Key (`fauna-…`) | Frames × px | Scale | What it is |
|---|---|---|---|
| `songbird-fly`, `-shadow` | 6 × 64 | 2.4 | Sparrow-like: streaked brown back, buff breast, crown stripe, white wing bar. Up, down, spread, down, recover, bound (wings shut) |
| `songbird-perch` | 3 × 48 | 1.6 | Side on from a little above, facing right, feet at (0.5, 0.64): still, pecking, looking round |
| `snowbird-fly-polar`, `-shadow-polar`, `snowbird-perch-polar` | as the songbird | | Snow bunting: white below and on the wing panels, black primaries and back mottling, warm buff cap and cheeks |
| `hawk-fly`, `-shadow` | 8 × 144 | 2.1 | Red-tailed hawk: dark back, paler coverts, barred flight feathers, rust tail with a dark band. Soar, flex, up, down, low, recover, bank L, bank R |
| `vulture-fly`, `-shadow` | 8 × 176 | 2.7 | Turkey vulture: dark brown, six fingers, a held V, small bare red head, pale hooked bill. Soar, rock L, rock R, flex, then the slow flap (up, down, low, recover) |
| `owl-fly-jungle`, `-shadow-jungle` | 6 × 96 | 2.33 | Woodland owl in flight: broad rounded barred wings, big round head, short tail. Glide, up, mid, down, low, recover |
| `snowyowl-fly-polar`, `-shadow-polar` | 6 × 96 | 2.42 | The same in white with gray bars and spots |
| `goose-fly-autumn`, `-shadow-autumn` | 6 × 96 | 2.2 | Canada goose: long black neck and head stretched ahead, white chinstrap, gray-brown wings with pale edges, black tail over a white band. Up, mid, spread, down, low, recover. The V uses it too |
| `hinge-walk`, `-glow` | 8 × 128 | 1.35 | Four domed plates a side over a soft body, the warm seam along the spine, jointed legs. Walk 0-5 (tripod gait), still, plates open. Loaded in every biome (the Bloom and the Hollow both have it) |
| `beetle-walk-volcanic`, `-glow-volcanic` | 8 × 64 | 1.4 | Ash beetle: six legs, glossy dark ribbed wing cases, the ember seam between them and a crack across the shield. Walk 0-5, still, cases parted |
| `whale-blow` | 8 × 128×192 | | A 2D effect sheet: a bushy two-lobed column rising from the blowhole at (64, 180), leaning to the right and drifting off as mist |

Sprite rules (for any kind added to the set):

- **One strip per kind and pose**, square frames, facing right (east), no ground. Fliers, the hinge-back and the beetle are seen
  straight down and turned in code to the heading; perched birds are side on and flipped by `faunaSide`. `scale` is the frame's
  width in the kind's size `s` (`K.size × zoom`), matched to the size the code shapes drew; `anchor` the body's center, or
  the feet. A species of one biome has the biome on its keys (LAZY_BIOMES) and loads with it.
- **Shadows**: fliers' `-shadow` strip (the silhouette in black, softened about 1 px) is drawn where the code drew its shadow
  pass, at the same alpha. Walkers and perched birds keep the code's soft ellipse.
- **Night**: no re-lit sets; `faunaGraded` applies `faunaCol`'s grade to a copy of each frame drawn, keeping `max(K.lift, sheet
  lift)` of its own color, re-graded when the light moves a step (0.03). A `-glow` strip (the render's glow pass: the seam's
  light) is added `'lighter'`, at 35% by day and full at night. Eyes and eyeshine stay in code.
- **Frames** come from the phases the code already moves on (`faunaArtFrame`): the songbird's flap per 2π of its phase,
  bounding two beats in five; the hawk's and vulture's cadence and flap share, and the same turn the code rolls their wings by
  (bank or rock frames); the owl's beat at 0.6 of its phase, then a glide; the walk per 2π, the plates breathing open
  standing still; the blow by its age.
- **Fallback**: every `FAUNA_DRAW` entry keeps its code shapes for when the art isn't loaded, is missing, or is drawn under
  3 px. The simulation never sees any of it.

The two wings of a model are one grid mirrored; a double-sided material turns a back face's normal round, so the
mirrored wing's triangles are wound to face the camera (it rendered dark, lit from below, in the first concepts).

### Batch 59: The Hard Crossing's river ice (installed; its frost, cracks and the change drawn in code)

The ice on The Hard Crossing's frozen rivers (the map the owner picked, Dec 18 2026). Made by the same script as the fords and
flats, on the shared `tex.py` (`python3 renderer/terrain/water_ground.py <outdir> iceA`). Saved as WebP (quality 88). One
file, about 70 KB.

| Key | File | What it is |
|---|---|---|
| `ice` | `tiles/ice.webp`, 512×512 seamless | "River ice": gray-blue ice, clear and dark where thin, milky where thick, a net of pale cracks with a dark seam beside each, a few long pressure cracks across them, strings of frozen-in bubbles, wind-blown snow lying in drifts and faint scratches; a glassy sheen lit from the top-left. One image for every biome. |

In the game:

- **The ice** (`drawIce` in `js/render.js`): on a winter river tile (ground then), a pale ice ground, the image (one per 4 × 4
  tiles) faded at its edges by the soft mask the flats use (`softOverlay`, so it never fades into the bank's soil), and
  a thin dark line where it meets the bank. The seasons repaint the river (`setFrozen`: `S.dirtyTiles`). In summer the
  river is plain water, its shores rounded like any other.
- **In code** (`pevSeason` in `js/planetev.js`, each frame, graded with the ground): before the freeze a skim of ice and
  frost creeping out from the banks in three fading bands; the freeze, a white rime fading off the new ice in 4 s;
  before the thaw cracks spreading down the river (each tile's joining the one above's), and in its last 20 s dark water
  welling up; the thaw, floes breaking up and melting away over 6 s. The minimap shows the ice pale blue.
- Without the image the ice is a pale fill with two cracks a tile, drawn in code.

### Batch 58: fords, tidal flats and the lava fumaroles (installed; their edges, the high tide and the steam drawn in code)

The owner's picks from the second round of map art (Dec 18 2026: "Lava A, fords A, tidal C"). The fords and flats are
made by `renderer/terrain/water_ground.py` on the shared `tex.py` (`python3 water_ground.py <outdir> fordA flatC`), the
fumarole in 3D like the groves (`renderer/b/fumarole.js`, `?v=a&W=7`, then `renderer/post/vent_post.py --W 7` to fade
its ground disc on a ragged edge and `renderer/post/resource_post.py --day 0.08`). Saved as WebP (quality 88). 4 files,
about 200 KB.

| Key | File | The pick |
|---|---|---|
| `ford` | `tiles/ford.webp`, 512×512 seamless, see-through | "Stepping stones": flat-topped stones, large and small, strewn over it (laid anew Dec 27 2026 from the first picture's own stones and gravel, which stood on a staggered grid and showed as even rows; a path whichever way the river runs), each with a wet band and ripple rings, on a gravel bar seen through clear shallow water. One image for every biome. |
| `flat` | `tiles/flat.webp`, 512×512 seamless | "Weed and shells": soft ripples in wet sand, patches of sea lettuce and wrack, shells, pebbles and small pools. One image for every biome. |
| `vent`, `vent-glow` | `resources/vent.webp`, `vent-glow.webp`, 256×256 | "Sulfur cone": a low black cinder cone, its rim crusted sulfur-yellow and pale sinter, a dark throat with a dull ember deep in it, bombs strewn on its flanks; the glow is the throat's light. |

In the game:

- **Soft edges** (`softOverlay` in `js/render.js`): a ford or flat tile is the image (one per 4 × 4 tiles) masked by the
  fertile soil's soft edge (`fertMask`, `FERT_EDGE`) made from the fords, or flats, around it, so a ford's bar fades out
  at its sides and ends and the flats' edges wander and fade into the beach. It is drawn on the tile only. An edge tile's
  masked image is kept (`R.softMasks`, up to about 24 MB), so the tide repainting all the flats costs what drawing them
  in code did.
- **The tide** (`drawFlat`): at high tide the same image at 40% (`FLAT_FLOODED`) is drawn over the water, the sand seen
  through the shallows, in place of the old pale square tint. The tide repaints the flats as before (`setTide`).
- **Fumaroles** (`lavaVentSprite`, `drawLavaLife` in `js/fx.js`): the cone is drawn where the code one was, `v.size`
  tiles square; `vent-glow` is added ('lighter') by the night's strength (dusk and night) and pulses with the old glow.
  (Tried at 30% by day as in the mock: it washed the ember out to a white disc, so none by day.) The steam stays in code.
- Without the images all of it falls back to the old drawing in code.

### Batch 57: ramps, fertile soil, the Red desert's cliffs, the energy crop and uranium (installed; fertile soil's edges drawn in code)

The last map pieces still drawn in code (the owner, Dec 18 2026: "for ramps do A, soil do A and maybe add rounded edges
around the soil patches so it looks more natural, cliffs do A, energy crop do A, uranium do A"). Made by the same
scripts as the shipped terrain (`renderer/terrain/tex.py`): `renderer/terrain/ramp.py`, `fertile.py` and
`cliff_desert.py` (`python3 <script> <outdir> A`), and the two resources in 3D like the groves
(`renderer/b/nature.js`, orthographic at 70 degrees, top-left sun, a shadow catcher, then
`renderer/post/resource_post.py --day 0.1`). Saved as WebP (quality 85 to 90). 18 files, about 1.1 MB.

| Key | File | The pick |
|---|---|---|
| `slope` | `tiles/slope.webp`, 256×256, see-through | A "Graded track": the tile's own ground (painted first, so one image sits in every biome) cut into a ramp, wing walls of the cliff tapering away down its sides, soft graded benches, two worn wheel ruts and rubble berms. Uphill at the top; the game turns it. |
| `fertile`, `fertile-<biome>` | `tiles/fertile.webp` (the Red desert's), `biomes/<b>/fertile.webp` for the other eleven, 512×512 seamless | A "Furrowed field": plowed east-west furrows, lit ridges and shaded troughs, a row of seedlings along each ridge, in each biome's own soil with a touch of it: straw (Red desert, Savanna), leaf litter (Forest, the Shoals), frost in the troughs (Polar), fallen leaves (Autumn), standing water (Swamp), ash (Volcanic), grit (Argos), sulfur grit (Steamwells), spores (Alien), mycelium (the Hollow). |
| `cliff` | `tiles/cliff.webp`, 128×48 | The Red desert's small cliff faces, "Banded sandstone": strata of rust, ochre and pale cream with undercut ledges and a sand cap. |
| `crop`, `crop-glow` | `resources/crop.webp`, `crop-glow.webp`, 256×256 | "Pod rows": two rows of leafy stalks, each crowned with a cluster of pink energy pods; the glow is the pods' light alone. |
| `uranium`, `uranium-glow` (retired Dec 22 2026: the owner preferred the code drawing, dark rock with bright green spikes; [Batch 70](#batch-70-uranium-for-every-biome-installed) is that look in the others' finish) | `resources/uranium.webp`, `uranium-glow.webp`, 256×256 | "Pitchblende outcrop": lumpy black ore rock bristling with bright green crystals; the glow is the crystals' light. |

In the game:

- **Ramps side by side are one ramp** (`drawSlope`): where the tile across the slope is a ramp facing the same way, the
  image's middle is drawn again on that side instead of its wing wall, so a two-wide ramp has walls only on its outer
  sides. (Compared with every tile walled, Dec 18 2026: joined reads as one ramp; the walls met in the middle before.)
- **Fertile soil per biome** (`fertileArt`): a tile uses `fertile-<its biome>`, else `fertile`. On a map of two biomes
  each tile takes its own region's soil and, where the two blend, the other's is blended in by the same weight as its
  ground (`paintFertile`, from `drawTile`).
- **Soft, rounded field edges** (`paintFertile`, `fertMask`, `FERT_EDGE` in `js/render.js`): the farmland of the 3 × 3
  tiles around a tile is blended between the tiles' centers, so a field's outside corners come out rounded and its inside
  corners filled in (reaching a little into the tile beside it), a lone tile is a round patch; the edge is moved in and
  out by noise in map coordinates (so it runs on unbroken from tile to tile) and fades into the ground over about a
  seventh of a tile. Tiles wholly inside a field are the plain texture; an edge tile is masked by a 24 × 24 mask, smoothed
  up. It is all baked with the ground, once: a tile is painted under the level's tint, the cliffs and ramps, and when
  farmland changes (composting, silt, scorching) the tiles around it are painted again with it (`redrawAround`, `fertNear`).
  Without art, fertile soil is the old code-drawn furrows (`drawFertile`).
- **Night glow** (`drawResGlow`): `crop-glow` is drawn over the crop, on screen, at the resource's own
  size (`resArtScale`); a crop's pods glow dimmer until it is ripe. Like the other resources they have no morning,
  evening or night versions (the baked ground is graded as a whole).
- Without the images all of it falls back to the old drawing in code.

### Batch 56: building ruins (installed; the soot, rubble scatter, smoke and embers drawn in code)

What a building destroyed by force leaves where it stood (README, "Ruins"; `js/ruins.js`; the owner's wish, Dec 17
2026: "blow up an enemy's base and it leaves tons of visible ruins"). One scene breaks any building: `renderer/b/ruin.js`
(`s=<the building's scene>`, `seed`, `keep`, `topple`), then `renderer/tools/render_ruins.sh` (composed with
`compose_any.py --b1 3.5 --b2 10 --glow 1.4`) and `renderer/tools/install_ruins.py`. 36 files, about 590 KB.

| Key | Broken from | Drawn for |
|---|---|---|
| `ruin-industry` | the Smelter (`smelter.js`) | works: Harvester, Quarry, Ore Mine, Crystal Tap, Smelter, Seam Drill, Thermal Plant, and anything not listed |
| `ruin-plant` | the Chip Fab (`fab.js`) | plants: Chip Fab, Cement Works, Asphalt Plant, Roadworks, Composter, Tree Nursery, Water Pump, Bio Farm, Generator, Fuel Station, Grove Planter |
| `ruin-fort` | the Bunker (`bunker.js`) | forts: Outpost, Bunker, Barracks, Drop Outpost, Missile Silo, Nuclear Silo, Mortar Pit, Minigun Nest, Ammo Plant, Missile Factory, Refit Works, Repair Station |
| `ruin-tower` | the Disruptor Tower (`disruptor.js`): fallen whole across its pad | towers: Pulse Turret, Disruptor, Flak Gun, Point-Defense Turret, Mooring Mast, Seed Mast |
| `ruin-depot` | the Depot (`depot.js`) | yards and stores: Depot, Port, Airfield, Rail Station, Maglev Terminal, Mass Driver, Catcher, Trade Terminal, Launch Pad, Research Lab, Tunnel Portal |
| `ruin-mega` | a generic megastructure (`s=mega`: a 3 × 3 platform, a great ribbed core with buttresses and a lattice mast, a dome shell, a hall, pylons, tanks) | every megastructure, scaled to its square (2, 3 or 4 tiles) |
| `ruin-lander`, `ruin-keep`, `ruin-foundry` | the Command Base (`hq.js`), the Keep (`keep.js`), the Bot Foundry (`foundry.js`) | those three, at their own art's size |

The oil buildings' ruins are their burning-oil art (Batch 54), drawn for good. A breached Reactor keeps its own
(`js/radfx.js`). **How they are made**, as the oil ruins but by one rule instead of a hand-placed list: the building's
scene is built as usual (its camera, frame and anchor), every mesh but its contact-shadow decals baked into world space
and cut into small triangles (faces turned to the ground dropped: once it's broken open they only fight the floors), then
each triangle kept, toppled or burned away by a ragged line over the plan: `keep` of its height (noise over the plan, one
or two corners left standing tall, a blast hole or two down to the floor, never below the plinth; a tower, taller than
2.2 times its width, is cut low and falls whole). What stood above the line in a few sectors falls in on itself, tilted
and crushed down onto the rubble (a tower falls sideways across its pad, slid back into the frame); the rest is gone.
Everything crumpled at two scales and charred through the vertex colors (soot over the hottest places and along every
broken edge, heat-browned and rusted metal, gray-white scale where it burned hottest), every glow, lamp and window dead,
the inside of every broken shell black. The pad stays, scorched black in the middle. Rubble heaped at the walls' feet and
thrown out around it (charred concrete chunks, torn sheet, rusted bars) and bent, twisted I-beams standing out of the
heaps. A shadow catcher keeps the shadows on the ground. Team-neutral (a gray team color). Marks `smoke0..` (the
standing corners' broken tops) and `heart`: where the game's smoke and embers rise (`RUINFX.marks`, printed by the
install script). The morning, evening and night versions mix the 3D re-lit render with the day render graded as the game
grades the ground (`art/tod/shared/time-of-day.json`): a ruin has no lamps, and lit only by the night sky it drew as a
black hole on the night ground.

In the game: drawn among the buildings by its foot, fading in as the building sinks; under it one stamp of soot and
rubble thrown out around it (four cached sprites a time of day), so ruins side by side run into one field; thin smoke off
its broken tops for five minutes and embers after dark for fifteen, drawn in code.

### Batch 55: the Mandate Array, the Crown Dish (installed, at every time of day, with its build stages; its dish turns, Dec 18 2026)

A 3 × 3 megastructure that forges a rival colony's command authority (README, "The Mandate Array"). Four looks rendered
with `renderer/b/mandate.js` (`v=a..d`) on the Great Uplink's pad and frame, by day and at night, for the owner to choose:
**A** Crown Dish (a red-and-white lattice tower, a big dish near its top turned to the horizon, a violet feed); **B**
Phased Wall (a curved wall of 18 square emitter panels on a raked frame, violet and team-color cores); **C** Spire (a
tall tapered spire on a finned foot, three tilted rings with lit inner bands, a blazing tip); **D** Mast Cluster (six
guyed lattice masts around a ribbed emitter dome with a lit coil crown). The owner picked **A** (Dec 17 2026); the other
three stay in the scene as options (they cost nothing there). The override's light is a hard violet-white
(`#e6d4ff` at night), the one color the other megastructures don't use, with the team color on bands and pods.
**The dish turns** (the owner, Dec 18 2026: "like a turret"): look A comes in two layers on one frame, as the Lance:
the tower without its head (`part=base`) and the head alone (`part=head&rot=K&n=16`: the turned mount with its team
band, the dish tilted up 33 degrees with its team rim, feed struts, violet feed horn and red rim lights), turned each of
16 ways (0 east, then clockwise seen from above; way 6, south-west, is the look the owner picked). The head has team
color, so both teams' heads are rendered. The mast and its light are gone (the dish sweeps through where they stood):
red lights hang under the deck's corners instead. The base layer keeps a round shadow-only disc where the dish is, so
its shadow is there whichever way it faces. `renderer/tools/render_mandate.sh a` renders the tower and the 16 heads
for both teams at every time of day (`SITES=1` the two build stages too: `site=1|2`, from `t5kit.js`'s `site`: the
footing and a crawler crane, then the tower rising in scaffolding, unchanged by the head, which is above the cut);
`renderer/tools/install_mandate.py` writes `mandate@T`, `mandate-head-K@T` (and the stages if rendered; `tod/<time>/`)
and prints `MANDATE_FRAME` (the Uplink's scale, anchor 0.68: the tower needs the room), `MANDATE_HEADS` (for each way,
the feed horn, where the beam leaves it) and the deck's two front beacons. In the game `drawMandate` draws the tower,
then the head nearest `mandateHeadAim` (render only: it slews at `MANDATE_SLEW.rate` toward the Command Base of the
colony it locks onto or holds, idle back to south-west and a slow scan). At night `megaNight` lights the tower
(`MEGA_LAMPS.mandate`: the pad's LED edge, the deck's red beacons, the two floods at the tower's foot) and the feed horn
glows in the owner's color where the head has it. Flavor:
"Accord arbitration relay, ruled void. Still knows how to sign for a colony."

| Key | What | How it's drawn |
|---|---|---|
| `mandate@0`, `mandate@1` (+ morning, evening, night) | A 3 × 3 pad; a red-and-white lattice tower on a concrete footing; a deck at its top with a rail and red lights under its corners; a control hut with an amber window band and a team stripe; power cabinets and a red Fuel line on the west | `drawMandate` over its square |
| `mandate-head-K@0`, `mandate-head-K@1`, K 0 to 15 (+ morning, evening, night) | The head alone on the same frame: the turned mount with a team band; a big white dish with a team-color rim and four feed struts to a lit violet feed horn, tilted up to the horizon and turned way K (0 east, clockwise); red lights around the rim | `drawMandate` over the tower, the way nearest its aim; the lock's beam and rings (`drawMandateBeams`) in code, from `MANDATE_HEADS[K]` to the target's Command Base |
| `mandate-site1@T`, `mandate-site2@T` (+ morning, evening, night) | Going up: the footing poured with formwork, pallets, a site hut and a yellow crawler crane; then the lattice tower cut off at 11 units inside scaffolding, the crane beside it | `drawSunderSite` (as the Ray's): stage 1 to 45%, stage 2 to 85%, then the finished art rising over it |

### Batch 54: burning oil's ruins (installed; the flame, smoke, soot, embers and firelight drawn in code)

What an Oil Pump, a Refinery or a Fuel Tank destroyed by force leaves while it burns and smolders (README, "Burning
oil"; `WARFX.oil` in `js/warfx.js`). Before this the ruin was drawn in code: a stump and a line for a beam, or a ring for
a tank. Now each is the building's own scene, broken: scene `renderer/b/oilruin.js` (`c=pump|refinery|fueltank`),
`renderer/tools/render_oilruin.sh`, then `renderer/tools/install_oilruin.py`. Composed as the buildings (`compose.py`).

| Key | What | Frame |
|---|---|---|
| `oilwell-ruin` | The Oil Pump: the walking beam and horse head come off the samson post and lying on their side in front of it, the post's legs snapped halfway up, the bridle and rod gone, the wellhead standing alone and burnt black (the flame rises from it); the storage tank burst, its roof gone and its shell torn to a ragged ring; the pump house roof burned through; a counterweight down; the floodlight pole down | The buildings' 57° camera and frame (B3D: `scale` 1.4, `anchor` [0.5, 0.615]), 512 px, no pad (it went down with the building), its shadows on a shadow catcher fading out past the pad's edge |
| `refinery-ruin` | The Refinery: the tall column toppled forward across the pipe rack, which sags under it; the short column's top blown off; the big sphere burst, its bowl left on its legs; the small sphere fallen over on one side; a product tank burst, the other's roof gone; the flare stack bent over, its flame out; the heater's and the control room's roofs burned through | The same |
| `fueltank-ruin` | The Fuel Tank: the big tank burst open, its shell torn down to ragged shards (the flame rises from it); the second tank's roof fallen in and its top torn; the third buckled and roofless; the catwalk fallen between them; the bund and pipes charred; the pump house roof burned through; the floodlight pole down | The same |

Team-neutral (the team strips and every lamp dead), with morning, evening and night versions (`art/tod/<time>/buildings/`,
keys in `art/tod/tod-keys.js`). **How they were made:** as the aircraft wrecks (Batch 19, whose helpers `oilruin.js`
imports from `wreck.js`): the building is built by its own scene, every mesh but the pad's is baked into world space and
cut into small triangles, each triangle given to a piece by where it lies (`RUINS` at the top of the file: burned away,
toppled about a hinge and laid on the ground, sagged, or crushed), the pieces crumpled, and the paint charred through
the vertex colors: soot over the hottest places, heat-browned and rusted metal around them, gray-white scale where it
burned hottest (so the ruin still reads on the black soot under it), scorched paint at the edges. Glass and every glow
go to soot, the lamps' lights are removed, and the inside of a burst shell is black.

In the game (`drawWfxOilGround`): the ruin is drawn where the building stood, like the building, fading in over a second
as the building sinks (the collapse), over the soot blot; it fades out over the last 30 seconds of the smolder, or in
3 seconds when something is built on the spot. The flame and its smoke rise from the ruin's fire mark (`WARFX.oil[...].at`,
printed by the install script: the wellhead, the burst tank). The embers (around the mouth and through the wreck), the
soot, the smoke column and the light pools stay drawn in code. The flame stays drawn in code too, and was improved
instead of replaced: its tongues (`fxTongue`, in `js/fx.js`) are soft teardrops feathered all around, with licks at their sides,
where the plain flame sprite's hard, bright foot made them read as stacked blocks close up. Every other fire now uses
the same tongue (Dec 2026): a wreck's or a burning building's fire, napalm, a Torch catching the grass and the fuel
blast's burning ground (`drawFireFx`), the grass and trees burning (`drawWfxFires`), a falling aircraft's fire
(`crashFlames`, the tongue turned to stream back off it) and a fallen wreck's small flames after dark
(`ambWreckNight`): `fxFlames` draws a few flickering, swaying tongues with their feathered feet sunk under the fire and
a soft white-hot heart (a glow) where the old hard foot was. Their light at night is unchanged. A Torch's spray keeps
its own cone (a jet from a nozzle, not a fire with a foot). A baked `fx-oilfire` loop was
not made: the jet leans with the live wind and sways and surges with it, grows and gutters as the well burns down, and
is drawn at three heights and widths; a looping sheet would lose all that, or need shearing that breaks it up.

### Batch 52: the Refit Works (installed)

The Refit Works (Build, Defend, `E`; Upgrades on Full only; Dec 10 2026) refits the army to Mk II, Mk III and Mk IV. Its
own render (Dec 10 2026; it borrowed the Repair Station's bay until then) is `renderer/b/works.js`, on the Repair
Station's camera, pad and specs (512 px, anchor 0.5 0.615, `compose.py`, accent `#ffb02e`, one image per team): an
**Accord settler-pattern refit hall**. Across the back a low dark hall, its flat roof painted with **two gold Mk chevrons**
(stenciled, scuffed) and a wide hazard-framed door lit amber inside, lit windows either side; in front of it the open
refit bay under a **tall portal gantry crane** on rails (yellow A-frame legs, a deep hazard-striped girder, a cab at
the left end, amber work lamps under the girder), a stripped warbot hull jacked up on a cradle with its turret ring
open, the crane lowering its railgun turret back on, two fitting arms at it (the right one welding, a resting spark),
a lifted skirt panel, crates of parts, a rack of spare rails and coil rings, and the usual power kit (transformer,
junction box, control desk, floodlights). Team color on the light strips, the cradle's status strip, the arms' collars
and the beacons only. At 40 px it reads as the dark roof with the gold chevrons over a striped gantry, where the Repair
Station is a bright sawtooth roof.

Files: `art/buildings/refit-works@0.webp`, `@1.webp` (day) and `art/tod/{morning,evening,night}/buildings/refit-works@0|1.webp`
(`works@0`/`works@1` in the manifest, already in `TOD_KEYS`), WebP quality 88 like the bay (about 36 KB each). The
jobs (in `renderer/jobs.txt`, after the bay's in each time of day):

```
art/buildings/refit-works@0.png	main	works:#ffb02e:#38d4ff:refit-works@0	compose.py
art/buildings/refit-works@1.png	main	works:#ffb02e:#ff5a6e:refit-works@1	compose.py
art/tod/morning/buildings/refit-works@0.png	main	works:#ffb02e:#38d4ff:refit-works@0:tod=morning	compose.py
art/tod/morning/buildings/refit-works@1.png	main	works:#ffb02e:#ff5a6e:refit-works@1:tod=morning	compose.py
art/tod/evening/buildings/refit-works@0.png	main	works:#ffb02e:#38d4ff:refit-works@0:tod=evening	compose.py
art/tod/evening/buildings/refit-works@1.png	main	works:#ffb02e:#ff5a6e:refit-works@1:tod=evening	compose.py
art/tod/night/buildings/refit-works@0.png	main	works:#ffb02e:#38d4ff:refit-works@0:tod=night	compose.py
art/tod/night/buildings/refit-works@1.png	main	works:#ffb02e:#ff5a6e:refit-works@1:tod=night	compose.py
```

Then `Image.open(png).save(webp, 'WEBP', quality=88, method=6)` into the art folder. The scene also places marks
`arm` (the welding tip, image 0.643 0.642) and `hook` (the hoist's hook block).

In code: while it refits, `drawWorksSparks` in `js/render.js` flickers the welding arm's tip (the `arm` mark: 6.4 and
1.2 thirty-seconds of a tile right of and below the anchor) and throws a few sparks. Without art the code bay
(`case 'repair'`) is still drawn with `drawWorksMark` over it (a hazard-striped gantry, a claw, a lamp).

**Still open:** a `works-work-0…7` loop (the arms moving, the hoist lowering, a welding light) could replace the code
sparks.

#### Refit marks (drawn in code)

A robot, vehicle or defense whose kind has been refitted at the Works wears its marks (`drawRefitMark` in
`js/render.js`; Dec 10 2026): one gold chevron (`#ffcf4d`, pointing up, with a dark rim so it reads on sand, snow and
every team color) for each tier past stock, stacked upward: Mk II one, Mk III two, a Warbot's Mk IV three. A robot's
sit at its lower left, clear of the health bar (top), battery bar (top right), group tags and the low-ammo bar (below);
an aircraft's by its health bar in the air layer; a defense's at its lower left corner. A fifth of a tile wide
(8 px at least), left off below 14 px tiles and in clean screenshots. No sprite work is wanted for them: they are an
interface mark like the health bar, so a sprite should not paint chevrons of its own.

### Batch 53: the Tunneler, its portals and spoil (installed, at every time of day)

The owner's pick of Dec 12 2026: option A, **"Auger"**, from the concepts canvas
https://claude.ai/artifact/SesDTo2qrsmPX7ary9FFck (README, "The Tunneler and tunnels"; IDEAS, "Underground roads and
rail"). Scenes `renderer/b/tunneler.js` (`v=a`), `renderer/b/portal.js` (`v=a`) and `renderer/b/spoil.js` (`v=a`);
`renderer/tools/render_tunneler.sh`, then `renderer/tools/install_tunneler.py`. Composed as the robots
(`compose_any.py --b1 3.5 --b2 10 --glow 1.4`). Drawn by `js/tunnel.js` (`drawTunneler`, `tunDrawPortal`,
`tunDrawSealed`, `tunDrawSpoil`), which draws each in code while its art isn't loaded.

| Key | What | Frame |
|---|---|---|
| `tunneler@0/@1-f0..f3` | A squat armored tank on wide treads with a conical spiral auger, deck hopper and belt; team color on the light strips and sensor eye. Four frames: the auger's flight a quarter of its half-turn on, the treads and belt a step | Straight down, facing east, 26 world units across (2.17 tiles: manifest `scale`), 256 px. Turns while it cuts or drives |
| `portal-s/n/e/w@0/@1` | The steel ring collar in a concrete headwall, sodium lamps, the team strip; the road running in on its own tile, the earth berm over the bore behind it. The letter is the way the mouth faces (away from the bore) | The buildings' 57° camera on a 1 × 2 pad, 512 px; the manifest's `anchor` is the center of the mouth's tile (the portal's own), `scale` 2.45 tiles. East and west were rendered for the game (new) |
| `portal-s/n/e/w-sealed` | The same caved in: the mouth choked with rubble, the headwall broken, the lights dead (team-neutral) | As above: drawn on a tunnel end whose portal was lost |
| `spoil-1`, `spoil-2` | The spoil heap by an entrance: fine dark subsoil cuttings, fresh (under 8 tiles cut) and grown | One tile, the buildings' camera, 256 px, `scale` 1.5; drawn beside the entrance portal |

**Times of day (installed, Dec 13 2026):** the Tunneler's eight frames are re-lit for morning, evening and night as the
other robots (`art/tod/<morning|evening|night>/bots/tunneler@<team>-f<0..3>.webp`, listed in `TOD_KEYS`): the same
`lib.js` light set-ups, its hood lamps and amber beacon lit at evening and night (`gradekit.js`), the team strips and
eye throwing their light, and a cool low rim light from ahead and behind at evening and night (`b/tunneler.js`; its big
hull is beyond its lamps' reach), tuned so it keeps the Worker's, Warbot's and Grader's brightness at each time (about
0.8, 0.7 and 0.5 of the day's). `render_tunneler.sh` renders them into `out/tunneler/<time>/`, `install_tunneler.py`
installs them; the day art is unchanged (re-rendered byte for byte). **The portals and spoil (Dec 13 2026)** are re-lit
likewise as the other buildings and ground pieces (`art/tod/<time>/buildings/portal-<s|n|e|w>@<team>.webp`,
`portal-<s|n|e|w>-sealed.webp`, `spoil-<1|2>.webp`, in `TOD_KEYS`; the same compose as their day art): an open portal's
sodium lamps light the headwall and the approach at evening and night (`b/portal.js`) and its team strip glows; a sealed
one stays dark. Checked in the game beside a Depot, the ground and the Tunneler at each time, they keep the day art's
code-tinted brightness (night: about a quarter of the day's for a portal, a tenth for the spoil, as the Grader's earth),
so no rim light was added. The normal and Underground views' lines, glows and dots are drawn in code (`tunMarks`,
`tunUnderView`) after the canvas's mock-ups.

### Batch 51: the Track Layer car (installed)

A third Freight Train car (Dec 9 2026; README "Train cars", `TRAIN_CARS.layer`): it lays the track planned on from the end
of its line, tile by tile, from Cement and Alloy it carries, and puts up a Rail Station there (Deploy station). It runs
right behind the Troop Car (wagon 2; wagon 1 on a Streamliner without a Troop Car: `trainCarAt`). Rendered in 3D in the
other cars' styles: the sleepers, rails and gantry are one kit (`renderer/b/layerkit.js`) that `renderer/b/freight.js`
(`part=layer|layer-rails|layer-arm`, `fill=2|1|0`) builds on the flat car's frame and plank bed and
`renderer/b/streamliner.js` (the same parts) in the Needle goods car's faired well; rendered by
`renderer/tools/render_layer.sh`, written as WebP by `renderer/tools/install_layer.py`. Drawn by `drawTrainCarArt` in
`js/render.js` (the code drawing in `drawTrainCar` stays for when the art isn't in).

The same 256×256 frame and scale as the Batch 49 cars (facing right, no shadow, coupler to coupler 8 of the frame's 10
units, 0.62 tiles apart along the track); re-lit for morning, evening and night (`TOD_KEYS`). The moving parts are their
own layers, so they stay live: the car's art at three fill levels, its rails over it, its gantry over those, turned about
its turntable.

| Key | What | How it's drawn |
|---|---|---|
| `freight-car-layer@0/@1` | The flat car's frame, bogies, skirts and hazard headstocks (as `freight-car-tank`), a plank bed with low end bulkheads, concrete sleepers stacked three layers deep in three strapped bundles on dunnage, and the gantry's turntable at its front (x 2.62) | While its hopper holds more than half its Cement (`layerFill` 2) |
| `freight-car-layer-half@0/@1` | The same, the front bundle gone and the middle one part used (a loose top layer, unstrapped) | `layerFill` 1: some Cement left |
| `freight-car-layer-empty@0/@1` | The same, bare dunnage on the bed | `layerFill` 0: no Cement |
| `freight-car-layer-rails` | Two lengths of rail on chocks down the sides of the bed, alone (no team color) | Over the car while its hopper has Alloy |
| `freight-car-layer-arm@0/@1` | The slewing gantry alone: a broad hazard-yellow box beam across the car with striped ends and amber tip lamps, two hoist trolleys with cable drums and grabs, A-frame legs, a gunmetal operator's cab with a team strip, the team lamp on top of the beam | Over the rails, turned about the turntable (x 2.62 of the frame's 10 units): still while it runs, swinging ±0.25 rad while it lays a tile (`layerSwing`, as the code drawing's) |
| `stream-car-layer@0/@1`, `-half`, `-empty`, `-rails`, `-arm` | The same for a Streamliner: the Needle goods car's graphite faired shell, closed gangway shrouds and team spine ends, the sleepers in its open well, the gantry on a pedestal at its front (x 2.45); brighter team lamp at evening and night, the cool rim light, as its other cars | As above (turntable x 2.45) |

### Batch 50: the Streamliner (installed)

A Freight Train refitted for speed (Dec 5 2026; README "The Streamliner", `TRAIN_STREAM`): about twice as fast, a
locomotive and **two wagons**, or one wagon and at most one car (a Troop Car at wagon 1 or a Tank Car at wagon 2:
`trainCarAt`). It must read at a glance as the fast one beside the plain freight trains. Rendered in 3D: the owner's pick
C **"Needle"** from the three directions on the design canvas (A "Lancer Dart", B "Phase 2 Express", C "Needle"), scene
`renderer/b/streamliner.js` (`v=c`, the default; `a` and `b` stay as the other directions), rendered for both teams at
every time of day by `renderer/tools/render_streamliner.sh` with the train cars (Batch 49) and written as WebP by
`renderer/tools/install_streamliner.py`. Drawn by `drawStreamlinerArt` in `js/render.js` (the code drawing in
`drawStreamliner` stays for when the art isn't in).

The same 256×256 frame and scale as `freight-loco` and the wagons (facing right, no shadow, coupler to coupler 8 of the
frame's 10 units); the cars sit 0.62 tiles apart along the track, as the Freight Train's.

| Key | What | How it's drawn |
|---|---|---|
| `stream-loco@0/@1` | A graphite armored dart, low (roof 1.8 units), a long knife-point nose tipped in hazard yellow reaching past its front coupler (to x 4.85 of the frame's 5), a bright team light spine down the roof, tail fins, a sensor-slit eye, flush skirts with team light bars. One frame: its skirts hide the wheels | Its headlights at dusk and night: `tod/shared/stream-loco-headlights` (lamps at x 4.3, z ±0.22) |
| `stream-loco-brake` | Its red tail lenses (x −3.74, z ±1.15) and their glow | While it brakes (`u.drive < 0`) |
| `stream-wagon@0/@1` | Its goods car: a faired open well with closed gangway shrouds | The load (or its boxes) drawn in code in the well: x 50–206, y 93–163 of 256, smaller than the flat car's deck |
| `stream-car-troop@0/@1`, `stream-car-troop-lights` | Its Troop Car: a closed graphite coach, the team spine, six windows down each side on its curved roof | As the freight coach's (Batch 49) |
| `stream-car-tank@0/@1` | Its Tank Car: a faired silver tank, the dome ringed in team color, hazard bands, a split team spine | As the freight tank's (Batch 49) |

**At night** the Needle's dark hull would fade into a dark map, so its evening and night renders (only) brighten its team
spine and widen it a little, light its nose's amber marker lamps and tip lamp, and add a cool low rim light that catches
its edges; the day look is unchanged.

### Batch 49: Train cars, the Troop Car and the Tank Car (installed)

The Freight Train's two cars (Dec 4 2026; README "Train cars", `TRAIN_CARS`), rendered in 3D in its gunmetal Lancer style
(`renderer/b/freight.js` `part=troop|tank|troop-lit`; `renderer/tools/render_streamliner.sh`, then
`tools/install_streamliner.py`). Each takes a goods wagon's place in the train, in the same 256×256 frame as
`freight-wagon-flat` and `freight-wagon-hopper` (facing right, no shadow, coupler to coupler 8 of the frame's 10 units,
0.62 tiles apart along the track). The **Troop Car** runs right behind the locomotive (wagon 1), the **Tank Car** last
(wagon 4; an armored train's flak gun sits on top of it then). Drawn by `drawTrainCarArt` in `js/render.js` (the code
drawing in `drawTrainCar` stays for when the art isn't in); a Streamliner's own cars are in Batch 50.

| Key | What | How it's drawn |
|---|---|---|
| `freight-car-troop@0/@1` | A troop coach on the flat car's frame (bogies, skirts with team light strips, hazard headstocks): dark olive (`#4a5240`) armored sides, chamfered shoulders with **six windows down each side**, a lighter roof with the team band down its middle, two vents and a grab rail, sliding-door seams, end doors with gangway bellows | The windows dark; one lit per two riders aboard from the `-lights` image, clipped window by window (`TROOP_WINDOWS`) |
| `freight-car-troop-lights` | The 12 windows' glass alone, lit amber with their glow | (never re-lit or graded: `-lights`) |
| `freight-car-tank@0/@1` | A silver-gray tank (`#a9b0b7`) with rounded heads on saddles, two dark hoops, a dome with its hatch ringed in team light, an orange hazard band and FLAMMABLE diamonds, a walkway and ladder at its rear, a red marker lamp at its tail (lit at night) | A gauge along its top in its load's color (Crude, Fuel), as long as it is full, drawn in code |

Everything is re-lit for morning, evening and night (`TOD_KEYS`). **Explosion:** a loaded Tank Car uses the fuel blast
(`fx-fuel-blast`, `BLAST.tankcar`); no new art needed.

### Batch 48: Container yards, the gantry crane and the boxes (installed)

Containers, phase 1 (Dec 3 2026; README "Containers, phase 1", `docs/containers-design.md`): a **container yard** is an
upgrade bought on a Depot's, a Rail Station's or the Command Base's panel, not a building of its own, so it sits **on
that building's own tile** (the Command Base's 1.45 tiles), at the front left. Freight Trucks, Road Trains and Freight
Trains loading there take their goods in **boxes of 8 goods of one kind**, and a crane lifts each on or off in a fifth
of a second. The art (Dec 13 2026) comes from the repo's 3D renderer, `renderer/b/yard.js`, as a set of overlays in the
buildings' camera and frame, so the game swaps image for drawing piece by piece and the parts that move stay live
(`drawYardArt`, `yardTint`, `YARD_ART` in `js/render.js`). The code drawing (`drawYard`'s own path, `drawBoxes`' plain
boxes) stays as the fallback while an image is missing.

**What was made:**
- **The slab** (`yard-pad`): dark stained concrete with pour joints, oil and rust under each bay, the four bays' worn
  painted outlines and their twistlock plates, tire marks, a yellow edge, and the crane's two rails sunk in it with
  yellow-and-black end stops; and the crane's shadow on the ground everywhere it falls, over the building's pad too (the
  crane casts it unseen onto a shadow catcher that fades out past the pad), so the stack is drawn over the shadow and
  the crane over the stack.
- **The gantry crane** (`yard-crane`, no trolley): a safety-yellow rail-mounted portal: on each side a sill on two
  wheel trucks on the rails, two slim legs with knee braces and a portal beam; two box girders across with a trolley
  rail on top, ties under them and a striped end, running on as a **cantilever boom over the building** to about a third
  of a tile past its middle, held by dark tie rods from an A-frame over the right legs; a walkway with a handrail along
  the front girder, a ladder up the front left leg, the gray machinery house (with its grilles and roof fan) and the
  glazed operator cab at the left end, and lamp heads at both ends of the front girder. Kept slim so the building's
  roof and door read under it.
- **The trolley** (`yard-trolley`): a dark carriage on the girders' rails, its hoist drum and motor and a work light
  under it, rendered parked over the middle of the stack. Parked there when idle. While a vehicle handles boxes there
  the code runs **one real crane cycle for every `yardPer()` boxes** (`yardCycle`), paced so all the vehicle's boxes go
  across in its actual handling time (`CONTAINER.lift` a box; `yardWork` keeps the time running smoothly between the
  sim's steps). Since `lift` became 0.09 s (Dec 17 2026) that is two boxes a cycle, the second drawn stacked on the
  first under the spreader, so a cycle still takes `YARD_CYCLE` (0.18 s) and reads as motion, not a blur.
  Loading: down onto the stack's top box, lift, carry it out, lower it onto the vehicle, let go, back. Unloading the
  other way around, the vehicle's last box first. The box count on the vehicle and the stack change with each lift
  as its boxes are lifted or set down (`boxGoodsOf` with `bxShow`; the load's boxes stand on top of the store's stack, with
  room kept for them). The trolley rides the girder (`YARD_ART.reach`: its run from the parked spot) to over the box's
  bay and tier (`bay00`..`bay11`, `boxH`) and over the vehicle's slot.
- **The vehicle at the crane** (code, `yardPark`, `drawYardVehicle`): in the sim a vehicle handling at a yard waits
  inside the building (hidden); the drawing stands it on the track or road beside the building instead (the right side
  first, the boom's end, then left, front, back), across from the girder, facing on from where it came. A Freight Train
  draws up a car at a time so the slot being filled or emptied is under the hook (`yardSlotBack`: each vehicle's box
  slots as `drawBoxes` lays them); Freight Truck, Road Train (two trailers) and Long Trains alike.
- **The reach arm** (code, in `drawYardArt`): when the vehicle stands beyond the girder's ends (or below or above it),
  a yellow lattice arm runs out of the girder at the trolley's level to over it (`armLow`: how far the spreader drops
  there), in the crane's yellow re-lit for the time of day, and the trolley carries on along it.
- **Small touches** (`yardTouches`): an amber lamp blinking on the trolley while it works (glowing at night), a puff of
  dust and a short flash where a box is set down, and a quiet clank (`sfx('clank')`) when zoomed in close.
- **The spreader** (`yard-spreader`): the yellow telescopic frame with its end beams, slide housings, headblock and
  twistlocks. The code lowers it (`spr` to `sprLow`, a world unit apart on screen) and draws the two cables down to it
  from the trolley's sheaves (`cableA`, `cableB`); a box hangs under it (`hang`).
- **The boxes** (`yard-box`): one 20-foot box on the stack's back-left bay, **painted white**: ribbed sides, a ribbed
  roof, corner posts and castings, doors at its left end, a data plate, a soft contact shadow. The code colors it per
  good (`yardTint`: the picture multiplied by `boxCols(g).body`, the good's color toned down a quarter to gray, so its
  light and shade stay) and stencils the good's name in white on its side (lit as the side is), cached per good and per
  time-of-day image; then stacks up to 8 (two rows of two, two high, back row first: `bay00`..`bay11`, a tier `boxH`
  up), as many as the store is full (`yardStack`, unchanged). One sprite serves every good, Fiber to Uranium.
- **The box from above** (`yard-box-top`): the same box top-down in the robots' 10-unit frame, facing right, the roof
  ribbed across, the doors' header at the back, white; `drawBoxes` stretches it over each deck slot of a Freight Truck,
  a Road Train trailer or a Freight Train wagon, colored the same way (zoomed out under 22 px a tile, the plain blocks
  as before). After dark the day's box is drawn under the time's re-lit one at a little over half, so a load still reads
  (as the code's boxes were only graded part way).
- **Going up** (the 20 s after it's bought): the crane, trolley and spreader at 45%, as before. No `yard-crane-site`.
- **Team color:** none; the building carries the team.

**Times of day:** each part re-lit for morning, evening and night (`art/tod/<time>/buildings/yard-*.webp`, in
`TOD_KEYS`). After dark the crane's lamps light the slab and the stack in the render (a floodlight under the front
girder and the lamp heads' spill). The lamps' glow, the work light under the trolley and the warm pool on the slab stay
in code (`fxGlow`, `fxGround`, scaled by `TOD.state.lights`), now at the art's marks.

| Key | File | Registered as |
|---|---|---|
| `yard-pad`, `yard-crane`, `yard-trolley`, `yard-spreader`, `yard-box` | `art/buildings/yard-<part>.webp` | each cropped square around what it shows, so its own scale and anchor (printed by the install) in the buildings' frame; drawn at the tile's center, the Command Base's 1.45 times bigger |
| `yard-box-top` | `art/buildings/yard-box-top.webp` | a plain image, stretched over a deck slot |
| the same names under `art/tod/morning/`, `art/tod/evening/`, `art/tod/night/` | re-lit for each time of day | in `TOD_KEYS` (`art/tod/tod-keys.js`) |

How to remake it, from `renderer/`:

```
bash tools/render_yard.sh            # every part at every time of day (out/yard-game), about a minute
python3 tools/install_yard.py        # the 24 WebP files into ../art; prints the manifest lines and YARD_ART
```

If the layout in `b/yard.js` (the `Y` table) changes, paste the printed manifest lines into `art/art-manifest.js` and
`YARD_ART` into `js/render.js`.

**Cost:** measured with 25 busy yards on screen (README, "Containers, phase 1"): the crane, stack, arm and touches
cost about what they did before; the vehicles now drawn at the yards (hidden inside before) cost what they cost on the
road. The yard is a dozen image draws (slab, up to 8 boxes, crane, trolley, spreader, a hanging box), two cable lines
and, when the vehicle is beyond the girder, the arm's few strokes; each box color is made once per good per image and
kept.

### Batch 47: the Barracks, the Rack Yard (installed)

The Barracks (Build, Defend, `C`; Nov 29 2026) comes from the repo's 3D renderer: `renderer/b/barracks.js`, branch
`barracks-art`. The owner chose concept C, **the Rack Yard** (`v=c`), from three options on a design canvas: A, a
Prefab Hall of container modules, and B, a quonset Hangar (out: its arch reads like the Foundry). C was then refined
for 45 px.

**What it shows:** an open-sided steel shelter under one solid mid-gray roof slab with one bold team band along its
front edge. Under that edge, three warbots stand docked in charging racks, with lit lamps and floor pads at each
bay. A second row of racks is hidden under the roof. At the left end is a two-story command cabin with a glazed
control room, a team roof panel and a tall mast with the beacon, which makes the outline asymmetric. In front, a
chain-link yard with an open gate holds two more warbots and floodlights. It has no guns and no thick walls. Team
color is only on light strips, lamps, the beacon and roof panels. It uses the powered realism of
`b/powerkit.js` (transformer, conduits, junction box) and has ochre dust at the foot of the walls. At night the
charging lamps, the control-room windows, the floodlights and the beacon light the pad.

| Key | File | Registered as |
|---|---|---|
| `barracks@0`, `barracks@1` | `art/buildings/barracks@0.webp`, `barracks@1.webp` (cyan and red; the game recolors a third team) | `B3D('buildings/barracks@0.webp')` (anchor `[0.5, 0.615]`, scale 1.4) |
| the same names under `art/tod/morning/`, `art/tod/evening/`, `art/tod/night/` | re-lit for each time of day | `barracks@0`, `barracks@1` in `TOD_KEYS` (`art/tod/tod-keys.js`) |

How to remake it, from `renderer/`:

```
bash tools/render_barracks.sh            # both teams at every time of day, and the hero view (out/barracks)
python3 tools/install_barracks.py        # the 8 WebP files into ../art
```

The render script starts one browser per job and retries a render that comes back blank, or whose glow pass came
back as a second beauty pass: SwiftShader in a long-lived browser does both now and then. The Field Manual's card
(`tools/guide/assets.json`, key `barracks`) is the day art at 160 px. The code placeholder (`case 'barracks'` in
`drawBuilding`) is gone. No construction or damaged state is needed: it is built under the shared site art, and like
the Bunker it is wrecked outright when it falls (rubble and collapse effects come from Batch 15). Its ground light
pool is drawn with every building's (`buildingNightOn`).

### Batch 46: Living lava, fumaroles and steam, rounded lava shores (drawn in code; no new images)

Lava on every map that has it (the Volcano's crater and rivers, every lake of the Cinderlands, the Cinderlands half of a
big two-biome map) moves, from the one lava texture it always had (`biomes/volcanic/water.webp`, the `lava` key). All of
it lives in `js/fx.js` (`lavaLife`, `lavaArt`, `drawLavaFlow`, `drawLavaLife`, `drawLavaBubbles`, `drawLavaVents`):

- **The flow.** Each body of lava has its own motion: the Volcano's crater turns slowly on its middle, its rivers run
  down the flanks away from it (about a tile every 12 s), a long lake or river elsewhere drifts along its length and any
  other lake churns slowly around its middle. The texture is a pattern fill per body per 16-tile chunk on screen, over the
  same art baked below (so where two bodies meet, the join doesn't show), with a smaller copy of the art zoomed out so it
  never shimmers. The banks' dark rims are drawn again on top and a cliff falling into the lava is left as baked, so the
  lava meets its banks exactly as baked. It is drawn with the ground, so the time of day grades it.
- **The light** (added after the grading): the molten channels of the same art on their own (`lavaArt` makes them once
  from the texture's pixels: bright where it's bright, black on the crust), faint by day and strong at night, pulsing
  gently; cracks in the crust that open and close on that glow (four frames of a wavy tileable Voronoi, drawn only on
  the dark crust, each crack opening in its own frames, each frame held 2 s and faded into the next over 1 s; each frame carries a quarter of the
  glow, so by day glow and cracks are two fills, and the rest of the glow is a third once the light fades; zoomed out
  under about 22 device pixels a tile, the glow alone, from a small copy); the thin drifting highlights
  (`lavaCurrentTexture`) now running with the flow, a little faster than the crust. All of these move with their body. Zoomed in (16 px a tile and more),
  bubbles swell on the lava, carried with it, and pop in a ring and a spark or two (at most 14 a frame, more on
  High and Ultra). The flat wash over the lava and its halo onto the banks are `drawLavaGlow` (the wash is faint with
  living lava, so the crust stays dark between the glowing channels).
- **Fumaroles** on the banks (one ground tile in nine beside lava, never two within two tiles, not on plants or
  deposits): a sprite made once in code (`lavaVentSprite`: ash around a low cinder cone, sulfur-yellow and white crust
  on its sunny side, a dark throat with a red-hot lip), its throat glowing after dark, and a column of steam rising
  from it and bending away with the wind (`ambWind`), now and then billowing. Scenery only: anything built or laid on
  the tile hides it, and the game never knows of it.
- **Steam**: wisps off the lava's edges (as before, fewer) and, where lava meets water (the Volcano's rivers running
  into its lakes, the Cinderlands half of a two-biome map), a thick low bank of steam all along the edge.

On **Saver**, and for a device set to reduce motion, none of it is drawn: the lava is the baked art with its glow, as
before (on the Cinderlands the night glow map then carries the lava's glow, `glowTiles`; with living lava it leaves
lava out, since the glow moves with it). Everything is made once a map (again when roads, rails or the tide change
it) and only what's on screen is drawn.

**Rounded lava shores** (the owner's ask, Nov 28 2026; `js/render.js`, "Rounded lava shores"): lava used to meet its
banks in square tile edges while water's shores are rounded (`shoreRounds`). It now rounds the same way, with the same
quarter circles (`SHORE_R`, 0.42 of a tile): a corner of a lava tile with ground on both sides and beyond is filled
with that ground, one with water all around with that water (where lava meets water: the Volcano's rivers at its lakes,
the edge of the Cinderlands on a two-biome map), and a corner of plain ground or water with lava on both sides and
beyond is filled with lava. `lavaRounds` decides it per tile; `lavaTileShape`, `lavaCornerShape`, `lavaRimShape` and
`lavaBand` draw it, and every layer uses those same shapes: the baked tiles (`drawLava`, `lavaCorners`), the living
lava's fills and its dark rims (`lavaLife`'s paths, so the flow, glow, cracks and currents are clipped to the rounded
shore, never the square tile), the wash over the lava and its halo (the shape baked once, 4 px a tile, blurred about a
tile, so the light spills evenly around every curve), the steam where lava meets water (placed along the curve) and the
night glow map (`glowTiles`). The dark crust (3 px of `rgba(28,12,8,0.75)` at 32 px a tile) runs around each curve
and stops where a curve takes over from a side. Left square, as for water: lava against rock or chasm, a corner where
ground and water meet the lava together, and the top of a tile a cliff falls into (its face is baked square over the
lava); a bridge tile and ground with anything on it (a building, road, rail, ramp, deposit, farm or burnt ground) are
never rounded. The corners as baked are kept (`R.lavaRnd`); when one changes in play (a building beside the lava) the
living lava is shaped again and the tiles beside it rebake their crust. Saver shows the same rounded shores, still.

### Batch 45: Space expansion, phase 3: The Void Fleet's capital ships (installed; shields, engines, broadsides, launches drawn in code)

The Void Fleet (Nov 2026; README, "The Void Fleet") follows the space canvas's capital-ship and shield boards
(https://claude.ai/artifact/FrQDjBZCg84NA1mcfXRxSz: "Capital ships (exploratory)" and "Capital-ship shields"). The canvas
drew one concept of each, the owner's call for the Flagship already made (a vanguard Carrier's **tender**, option a), so
both are built as drawn: the **Tender** for the Flagship and the **Line** for the Line Ship. In phase 1's kit
(`renderer/b/spacekit.js`), but the capital hulls are a paler Accord gray (`#8b9198`, `#787e85`, `#5c6269`) than the small
craft's gunmetal, as the canvas drew them, with the team color in long glow strips down both flanks.

- **The Flagship, a Carrier's tender** (`renderer/b/capital.js c=tender`, 68 units across, straight down, nose east: drawn
  6.8 tiles long): a long faceted hull, broad through the middle and blunt at the stern; the **docking collar** near the stern
  it rides clamped under its Carrier by (a raised steel ring, dark inside, eight amber lamps around it); a **flight deck** along
  the spine (brown deck plating with grime, yellow hazard bands at both ends, a seam down the middle, white edge lamps) with
  **two launch rails** lit in the team color and two Gunships (small Lancets) parked on it; a forward **command block** with
  the team visor; hangar doors along both flanks; **four point-defense sponsons** on short arms (a drum and a twin rotary gun);
  **four great engines** in a row at the stern (cold: the game draws their glow); navigation lights at the bow, white lamps
  at the stern; panel seams and vents over its back. `launch=1`: the rails lit bright and a white catapult glow at the head of
  one, one Gunship gone from the deck (`flagship-launch`).
- **The Line Ship** (`c=line`, 50 units across: 5 tiles): a narrow armored hull, **belt plates** along both flanks with a team
  strip above them; **two big twin turrets** on the spine (a round house, a cheek box, two long barrels, a team light on the roof;
  `rot=` their training); the **spinal mass-driver gun** the length of the bow, four coils lit in the team color; the bridge
  aft with its visor; **four small PD turrets**; **three engines**. `fire=1` with `rot=-90` or `90`: the turrets trained to port
  or starboard, their muzzles flaring white and orange (a broadside: `line-fireL`, `line-fireR`).

`renderer/tools/render_capital.sh` (four at a time; `post/space_post.py` blooms the glow pass, no plumes), then
`install_capital.py`: 40 files, about 870 KB, both teams, re-lit in `tod/<morning, evening, night>/` (night is the eclipse:
the deck lamps, the rails and the strips glow), all in the lazy space-art bundle:

| Art | What | Sizes |
|---|---|---|
| `bots/flagship@T`, `flagship-launch@T` | the Flagship straight down, nose east, 68 units; its rails lit, a Gunship going up | 768 |
| `bots/line@T`, `line-fireL@T`, `line-fireR@T` | the Line Ship, 50 units; its turrets trained to port or starboard, firing | 576 |

Drawn by js/fleet.js. **In code**: the Flagship's **main battery** (the owner's call, Nov 2026: two heavy turrets; art since
[Batch 68](#batch-68-the-space-maps-last-code-drawn-parts-installed), this its fallback; drawn over the hull, `drawCapBattery`): a squat armored dome on the centerline fore and aft (about 2 tiles
from the middle, `CAPITAL.flagship.battery.at`), shaded steel gray (`#8d949c` to `#3b4148`) with a ring in the team color,
twin dark barrels trained on what it fires at (forward when quiet) that kick back as it fires; the muzzle flash and smoke as
a Line Ship's broadside's (white core, `#ffae4a` orange, gray puffs), and heavier shells (`capshell` `big`: half again as
thick, the burst 1.4 times as wide). A later art batch could render the turrets into `flagship@T`; the **engines' flames** (small, one at each nozzle, longer
under way: `spaceFlame`); its **shadow** on the plates or rock it flies over; the **shield** round the
hull as an ellipse fitted to it (`FLEET_LOOK.hull`, 0.75 tiles out; since Dec 26 2026): a soft pale-blue bubble (rgb 120, 200, 255), nearly clear in
the middle, brighter toward its edge and toward the sun, no line around it; **the hexagon panels around the place a shot lands
light up and fade** (on the side it came from), a blue crackle all round for a Disruptor's drain, **flickering** under a
quarter, **breaking up** as it fails (shards flying off the rim), nothing but a few motes while it is down, **closing back round
from the stern** as it recharges (the leading edges glowing) and a flash all over when it is back; no team tint (the hull's strips carry the team, as the canvas recommended). The **broadside**: the fire frame, with
muzzle flashes and smoke puffs at the three guns on that side and the **shells** (`capshell`: a bright slug and trail
arcing to the mark, a flash where it lands). The **launch**: the launch frame, with a streak of team light racing up the rail
and a glow at its head while the Gunship climbs off the deck. The ship **breaking up** (`capdie`: the hull in two halves
drifting apart, dark, fires flickering, fading). Two **bars** over the ship (shield pale blue over hull), the dashed
selection ellipse, a bar along its heading on the minimap (the Flagship's ringed). With no art the hulls are drawn in code.

### Batch 44: Space expansion, phase 2: The Graveyard (installed; edges, ribs, the flank, the beacon, cables drawn in code)

The Graveyard (Nov 2026; README, "The Graveyard") follows the space canvas's Graveyard board
(https://claude.ai/artifact/FrQDjBZCg84NA1mcfXRxSz: a landable hulk, towable debris, the prize relay ship and a layout
sketch), in phase 1's kit (`renderer/b/spacekit.js`): the Cargo Plane's gunmetal for the dead hulls, Pathfinder-era Accord
white (`#b9b6ad`) for the Arbiter and the salvage, Trade Post amber (`#ffc860`) for a light still answering, the holder's
team color once held. The backdrop is The Ring's ("Shadow pass", Batch 40), the wreck field adrift in it.

- **Hulk deck plating** (`b/grave.js c=plate`): a 4 by 4 sheet of deck plates straight down, one plate a tile (40 units,
  rivets around each plate, the heavy seams on the 2-tile grid), with hatches, vent grilles, faint scorch and a thin gouge
  from the old fight (a shade darker than the plate, never black), hazard stripes, conduit runs and dead deck lights (dark lenses). `v=0` the dead hulls' weathered gunmetal
  (`#4b4f54`, `#41454a`, `#373a3e`); `v=1` torn up (plates gone, the ribs and the dark hold under them showing, a curled
  edge); `v=2` the Arbiter's Accord white, its deck lights still glowing faintly. Day only: the map's ground is baked and the
  game's light grades it, eclipse included.
- **Towable debris** (`c=salvage`): `v=0` a torn-off engine bell on a bent hull plate, ribs torn off with it, two amber tow
  eyes; `v=1` hull plates around a ribbed cargo pod, ribs sticking out of the torn edge. Straight down, 12 units.
  `tow=1`: in its tow harness (a clamp band, three claws with amber lamps, the cable led off west), a 14-unit frame.
- **Debris lane** (`c=junk`): a cloud of twisted Accord-white and gunmetal plates and beams, loose, 24 units.
- **The Arbiter's relay** (`c=arb`): the old arbitration relay ship's superstructure over its 4 by 4 relay tiles: the beacon
  drum (an octagonal tube banded three times), a great shallow relay dish on a yoke forward with its feed horn, a mast array
  aft (five masts on armored feet tied by a lattice frame at deck level, each with a cross of yards narrowing upward and a
  lamp ring on top, so from straight above it reads as a frame of crosses, not dots), conduits and clamps down onto the deck,
  the beacon lamp on its spine. `cap=0`
  derelict: the bands dark, the dish rim plain, the lamps a dim amber, scorch on its back; `cap=1` held: the bands, the dish
  rim, the masts' lamps and the clamp lights in the holder's team color. 46 units across.

`renderer/tools/render_grave.sh` (four at a time; `post/space_post.py` blooms the glow pass, no plumes), then
`install_grave.py`: 35 files, about 470 KB, the sprites lit in the game since Dec 26 2026 ("Space: what floats and flies"):

| Art | What | Sizes |
|---|---|---|
| (`space/grave-plate-0..2`, the hulks' plating, was replaced on Dec 26: `grave-hulk`, `grave-arbdeck`, "Space: the shared look") | | |
| `space/grave-salvage-0`, `-1` (these four rows: modeled anew on Dec 27, "Space: the loose pieces") | the towable wreckage straight down, 12 units | 256 |
| `space/grave-salvage-0-tow`, `-1-tow` | the same in its tow harness, 14 units (turned to its Shuttle) | 256 |
| `space/grave-junk` | a debris lane's shards, 24 units | 256 |
| `space/grave-arb`, `grave-arb@T` | the Arbiter's relay straight down, 46 units: derelict (no team), and held | 448 |

Drawn by js/grave.js. **In code**: the hulks' **torn edges** (a dark lip of buckled plate along every side with space
beyond, its broken edge pale, rib ends showing through it, a dead running light now and then: dark red, slate or amber, the
Arbiter's still lit), **piles of wreckage** for the crags (heaped plates and a beam), the **void beside a hulk** (snapped
ribs sticking out past a torn edge; under a southern edge the ship's flank going down, ribbed, a row of dark ports, one now
and then still glowing, a hole torn in it, fading into the void and tapering, ragged), the plates picked per tile from the
sheet (no repeat), and a faint wash and old scorch per tile. The **Arbiter**: its relay drawn 5.6 tiles across over the
relay tiles, its shadow on the deck, its **beacon pulsing** (slowly, amber, while derelict; faster, in the holder's color, once
held), a dashed ring around the relay in its holder's color (amber for no one, red and flashing while jammed), a light pool
at night, and a ringed diamond on the minimap. Salvage and shards **tumble slowly**; a towed wreck shows its harness and turns to its
Shuttle on the cable (as a towed rock's). With no art, plain shapes.

### Batch 43: Space expansion, phase 1: spacecraft, the Launch Pad, Point-Defense, drifting asteroids, derelict modules (installed; lasers, tracers, thruster glow, cables drawn in code)

Space expansion phase 1 (Nov 2026; README, "Space") went through Claude Design: the concept canvas
https://claude.ai/artifact/FrQDjBZCg84NA1mcfXRxSz showed two or three concepts of each in the Cargo Plane's armor
language (faceted gunmetal, thin seams, team glow strips, a sensor visor, no canopy glass: nobody rides in them), in the
game on The Ring and Orbital platforms by day and in eclipse. The owner's picks:

(All of this batch's art, and its morning, evening and night sets, loads only on a space map: `ensureSpaceArt` in
`js/space.js`, the keys `SPACE_ART` matches and `SPACE_TOD_KEYS` in `art/tod/tod-keys.js`; in the single file the bundle
`dist/space-art.js` beside the page. A new space sprite's key must match `SPACE_ART`, in `js/space.js` and
`tools/build-single.js` alike, or it loads on every map.)

- **Launch Pad: concept A, Cradle Ring**: a round blast deck on a plinth, a lattice service tower with a swing arm, two
  fuel spheres, a hut. Accent **pad lilac `#d9c8ff`** on the deck's signal lamps.
- **Shuttle: concept A, Frame Tug**: an open cargo frame with six containers in plain view, a sensor cab, four corner
  thruster pods on outriggers, twin aft mains, a **tow claw** at the stern.
- **Dropship: concept A, Clamshell**: a deep hull, thruster sponsons each side, four legs, a **stern ramp** the squad
  walks out down.
- **Gunship: concept A, Lancet** (the owner's pick over the designer's B): reworked for the game so it can never be taken
  for the Vulcan Bomber at game zoom: short and broad-backed (an arrowhead, widest at the stern, not a long fuselage
  with wings), two long cannon barrels running out past the nose like a tuning fork, short straight stubs ending in
  round vertical lift pods and two more at the tail corners (four glowing discs from above), no jet nozzle, wings or tail
  fins, and a team chevron across its back instead of the Vulcan's long double line. Its fire: **purple lasers**, drawn
  in code (below).
- **Point-Defense Turret: concept A, Twin Rotary**: an armored drum, a yoke with two six-barrel rotary guns and a
  fire-control radar dome between them, on the shared pad; tracers. Accent **orchid `#ffb8ff`**.
- **Drifting asteroids** (redrawn since: "Space: the shared look"): plain (the Ring's gray-coral regolith), Ore-bearing (rust-orange nodules breaking the crust,
  faint ember glints) and Crystal-bearing (violet Ring Crystal clusters, faintly glowing); a tow harness (a clamp band,
  three claws, the cable led off west).
- **Derelict modules**: the Solar Array (a solar wing on its truss), the Docking Ring and the Salvage Hulk (a stripped
  transport hull, cargo spilling); derelict in Accord white with Trade Post amber lamps, captured lit in the holder's
  team color (the Hulk with a cutting rig clamped on).
- The Graveyard's prize, "the Arbiter", is named for phase 2.

Renders (`renderer/b/spacekit.js`, the shared kit; `ships.js` c=shuttle_a, drop_a, gun_a; `launchpad.js` v=a;
`pdturret.js` v=a; `drift.js`; `module.js`; finished by `renderer/post/space_post.py`, which blooms the glow pass and
paints the thrusters' plumes from the scene's nozzle marks; `renderer/tools/render_space.sh` (four renders at a time,
raw passes deleted as it goes), then `install_space.py`: 192 files, about 2 MB. Since Dec 26 2026 the pictures in the game are made from the same
models by `render_space_things.sh` and `space_things.py`, and lit in the game: "Space: what floats and flies"):

| Art | What | Sizes |
|---|---|---|
| `bots/shuttle@T`, `shuttle-park@T` | the Shuttle straight down, nose east, 18 units across: flying (thrusters lit) and parked (gear down) | 320 |
| `bots/dropship@T`, `dropship-park@T`, `dropship-ramp1@T`, `dropship-ramp2@T` | the Dropship, 18 units: flying, parked, its stern ramp half and all the way down (`bots=0`: its own robots left out, the game's walk out) | 320 |
| `bots/gunship@T`, `gunship-park@T` | the Lancet, 15 units: flying and parked | 256 |
| `buildings/launchpad@T` | the Cradle Ring, empty (the game parks its craft on it), the buildings' 57-degree view, drawn over its 2 by 2 tiles | 512 |
| `buildings/pdturret-K@T` (`pdturret@T` is K 7, for the menus) | the Twin Rotary with its guns at heading K (K x 45 degrees clockwise from east; `rot` is -K x 45 in the scene), raised 30 degrees | 256 |
| `space/rock-plain`, `rock-ore`, `rock-crystal`, `rock-ore-tow`, `rock-crystal-tow` | the drifting asteroids straight down (7 units in a 12-unit frame; in harness, a 16-unit frame) | 256 |
| `space/mod-<k>`, `mod-<k>@T` (k solar, dock, hulk) | the derelict modules straight down, 26 units: derelict (no team) and captured | 384 |

Drawn by js/space.js. **In code**: the craft's **hover bob** (a slow sine, up the screen), drawn a touch up the screen
and 8% bigger at flying height, their **thruster glow** (a small, tight one under each lift pod, `SPACE_LOOK.pods`), a flame at each main engine
(`SPACE_LOOK.jets`), longer the faster it goes, and their shadow (their own shape, `spaceCast`) on the plates and rock under them, further off the higher they fly. The **Gunship's laser** (`drawLaserFx`): a short bolt (0.8 tile) racing from the alternating nose cannon to
the target in 0.11 s, a white-violet core `#f3eeff` in an indigo-violet glow `#7d5cff`, a muzzle flash, then a flare
where it hits (a violet bloom and four short rays, `#b8a4ff`). The purple is bluer than the Murmur's violet (`#a46cff`,
their nests and glow) and far from Point-Defense's pink orchid. **Point-Defense's tracers** (`drawPdTracerFx`):
orchid-white dashes (`#fff3fd` core, `#ffb8ff` glow) from its twin muzzles, two a burst, and a light pool at night as it
fires. A towed rock's **cable** from its harness to the Shuttle's claw (dark, a thin amber line along it). The modules
bob slowly; a dashed ring around each shows its holder (team color), no one (amber) or a jam (red, flashing); a
stripped Hulk is shaded. With no art, plain shapes.

### Batch 42: Terraforming stage 5, the Reservoir and the Leveler (installed; the lake, the banks, the cut, the meter drawn in code)

Stage 5 of terraforming (Nov 2026; README, "Terraforming, stage 5") went through Claude Design: the concept canvas
https://claude.ai/artifact/VHV4A3euU7amL1QHzfrif1 showed three Lake Makers (Dew Towers, Ice Cradle, Aquifer Engines),
three Mountain Movers (Bucket Wheel, Dragline, Gantry Saw), the basin filling and the mesa cut in the game, the greening
meter's top bar, panel and minimap layer, and the greening victory. The owner's picks:

- **Reservoir: concept A, Dew Towers** ("a condensation machine makes more sense than dropping ice from space. Gives Dune
  vibes"; no ice drop): three tall finned condenser towers along the back, a big five-bladed fan in a shroud on each,
  mist breathing off the fans, their downpipes into a long concrete cistern of the game's water, a stepped spillway off
  the pad's front-right corner, a control house at the front left. Team color on the towers' twin bands and the house;
  the accent, **basin teal `#0ad5d8`**, on the towers' level lamps and the cistern's rim lamps (the basin's gauge). Red
  beacons on the fan shrouds' rims, floodlights on the back corners and over the cistern.
- **Leveler: concept A, Bucket Wheel**: a tracked excavator on four track units and a turntable, its lattice boom out
  over the pad's north-west edge to a ten-bucket wheel, the spoil up the boom's belt and out along a discharge boom to a
  stacker over the Stone heap, the **STONE** hopper on the front edge where Haulers load, a counter-boom and its weight
  raking back south, a control cabin with the cut plan on its board. Team color on the house's band and the hopper's
  rim; the accent, **cut-stone tan `#d8b18c`**, on the hopper's label frame and the cut-plan board.
- **Greening** has its own interface color, leaf green `#7be05a` (the ring, the GREEN tag, the Greening panel, the
  win card, the VICTORY flare), never on a building: it sits beside VIRIDIAN and the Nursery, so in Versus every bar keeps
  its colony's callsign color.

Renders (`renderer/b/reservoir.js`, `leveller.js`, the shared kit `t5kit.js`: framed as the Deep Core, a 3 x 3 pad of
30 x 30 units, the pad 0.62 of the frame, anchor 0.5, 0.6; `renderer/tools/render_t5.sh`, then `install_t5.py`):

| Art | What | Sizes |
|---|---|---|
| `buildings/reservoir@T`, `leveller@T` | without their moving parts, both teams; re-lit in `tod/<morning, evening, night>/` | 512 |
| `buildings/reservoir-work-0..3` | the moving parts alone (`part=work`, `worklib.js`): the fans a fifth of a turn a frame (five blades: the loop closes), the mist risen, the cistern's ripples, the spill's foam; one set for every team, graded in code | 512 |
| `buildings/leveller-work-0..3` | the wheel a tenth of a turn a frame (ten buckets), the belts' load run on, the track pads, the dust at the wheel | 512 |
| `buildings/<k>-site1@T`, `<k>-site2@T` | the build stages: footings, formwork and a crawler crane (shown to 45%), rising in scaffolding (45 to 85%), then the finished art rising over it | 512 |

In the game (`js/terraform5.js`): the base art at the time of day with its lamps at night (`MEGA_LAMPS`), the work frame
over it at 6 a second while it works (still where it stopped), dark while knocked out. Drawn in code: the lake itself (the
basin's tiles become the game's water, its shore and foam), the banks as watered ground (stage 2's look), the basin's
outline while placing (teal; red where something is in the way) and while it fills, the hill a Leveler cuts (tan,
dashed) and the dust and a pulsing tan square at the tile it bites, the meter's ring, the panel and the minimap layer.
About 32 files, 450 KB.

**The boom slews toward its work** (Nov 2026, with the ridge mode): `renderer/b/leveller.js` takes `hd=1..3`, the upper
works (crawler, house, boom, wheel, counter-boom) turned around the turntable to north-north-east, south-east (a little
short of a quarter turn past it, so the wheel stays in the frame) and south-south-west; the discharge boom runs from the
side of the house nearer the stacker. `renderer/tools/render_t5_slew.sh` then `install_t5_slew.py`: `leveller-hH@T`
at every time of day and `leveller-hH-work-0..3`, 36 files, 421 KB. In the game `t5Heading` picks the heading nearest
the tile it cuts or piles onto (the plain art is heading 0, west-north-west) and keeps it when it stops; each heading
has its own beacon in `MEGA_LAMPS` (`leveller-h1..3`). It snaps from one to the next.

**The ridge** is drawn in code (`t5Marks`, `t5RidgeTiles`, `t5Dust`): while planning, the Leveler's reach as a dashed tan
ring, the plan's tiles tinted cut-stone tan by how far they rise with each tile's new level in white, the line dashed
white from a ringed start, and what it leaves out outlined and crossed in red; while it rises, the tiles still to go
outlined dashed tan (each one's level when the Leveler is selected), and at the tile it piles onto a heap of spoil
growing toward the next batch, clods falling into it, the dust and the pulsing tan square of the cut. The raised ground
itself is the game's own levels and cliffs.

### Batch 41: Hollowgate's cave mouths, the Rock Arch (installed; throat, light and minimap drawn in code)

On Hollowgate (README, Hollowgate) the gaps in the wall between the surface and the caves were plain square
notches: the sand met the cave floor at a hard line and nothing said "a way through". They went through Claude Design (Nov
27 2026): the canvas https://claude.ai/artifact/2xisTdvTUURmUHkeXE1jWs showed three concepts, each at a narrow gate and
a wide mouth, both ways the map faces, day to night, its kit and in-game screenshots with robots passing: **A, Rock
Arch** (natural: layered rock cheeks and a span over the gap), **B, Accord Portal** (cast pylons, a lit, striped lintel, an
apron, a stenciled ADIT 3 / UNSURVEYED BEYOND THIS MARK plate) and **C, Collapsed Breach** (tilted roof slabs, roots,
rubble ramps, a fallen block). The owner said to go with my pick: **A** is installed (it belongs with the Hollow's stone,
keeps the gap's floor clear, and adds no lore; B's adit would be new history, and "breach" already means the Hollow's
shafts).

**How it is made.** `renderer/b/cavemouth.js` (`c=arch|portal|breach`, `face=s|n`, `part=all|floor|rock|lip|key`, `w=` a
gap closed up for the heroes, `nokey=1`) renders one wall section in the terrain's own projection: straight down for the
ground, one map tile = 2 world units = 64 px after compose, so the pieces sit on the tile grid exactly, with heights shifted
up the screen by cot 57° (the buildings' camera angle) so faces looking south show as on a building. The frame is 30 × 10
tiles, the line where the roof begins across its middle, the cheeks' inner faces 7 tiles either side of the middle. The
cheeks are heightfields over the wall's band, highest at the gap and fading into the flat wall over six tiles (vertex alpha),
in the Hollow's own rock texture lifted; the span is a swept section with drips and Bloom knots. A shadow catcher keeps the
shadows. `face=s` is the map with the surface south of the wall, `face=n` north (cavesMap turns half the seeds over end to
end); the mouths always run east to west, so there is no other orientation. `renderer/tools/render_mouths.sh <out> arch`
renders the ten layers (about a minute and a half), `renderer/tools/install_mouths.py <out> arch ../art` downsamples them,
fades the lip's ends into the cheeks, crops each and prints `MOUTH_ART` (the crops' places) for `js/mouths.js`.

| Key | What | How it's drawn |
|---|---|---|
| `mouth-floor-<s|n>-hollow` | What lies flat: scree along the wall's foot, the cheeks' and the span's shadows | With the ground, before its grade (`mouthsFloor`): graded like the tile under it |
| `mouth-rock-<s|n>-hollow` | The cheeks: the wall rising either side of the gap | After the ground's grade, under the robots (`mouthsUnder`), in the caves' light (`CAVE_LIGHT`, a copy made once), as the wall is |
| `mouth-lip-<s|n>-hollow` | The span over the gap, its roof faded back into the caves | Over the robots (`mouthsOver`), caves' light: robots pass under it for about a tile |
| `mouth-key-<s|n>-hollow` | The keystone: a hanging lobe with a Bloom knot (4 × 4 tile frame) | Over the join of the two halves |
| `mouth-glow-<s|n>-hollow`, `mouth-keyglow-<s|n>-hollow` | The Bloom knots' light, bloomed | Added, at 45 % by day and full at night |

Every layer is drawn cut at the middle and closed up: the strip's left part up to w/2 tiles past the left cheek's face, its
right part from w/2 tiles before the right one, so a gap of any width (1 to 13 tiles) gets the same art. Drawn in code: **the
throat** (a dark gradient over the floor under the span and into the caves), a shade over a column whose surface ground runs
on past the mouth's line (the wall's middle wanders a row across a wide mouth; the mouth's line is the one furthest out;
on the natural land one deep, even shadow under the whole arch instead),
**daylight** falling in onto the cave floor by day and **the caves' violet glow** spilling out onto the surface after dark (both
off on Graphics Saver), and on the **minimap** a pale violet bar across the wall at each mouth. Looks only: `cavesMap`, `S.cave`
and what can pass are untouched. All of it ends `-hollow`, so it loads only with the Hollow's art (`LAZY_BIOMES`).

### Batch 40: The Ring's space backdrop (installed)

The Ring (`SHAPE_PRESETS` asteroids) is set in high orbit round Ithaca I, among the Ring's rocks. Its backdrop was drawn
in code (a gradient, sprites and a small turning planet); it is now painted pictures, from a Claude Design canvas of three
concepts (https://claude.ai/artifact/TtNr58yaFT34Bdfby21YnX), installed while the owner slept as Claude's pick:
**A, "Shadow pass"**. The rocks go round through Ithaca I's shadow once a day, so the backdrop keeps time with the map's
day: by day Corvane stands clear in the upper left and the planet is lit gibbous from the top-left (the one key light);
at dusk the star sinks to its left limb and the planet thins to a crescent; at night Corvane is behind it, a black disc
edged with thin lit air, the colonies' lights on its face, the Ring glowing with the light it lets through and the drifting
rocks dark; at dawn the star comes out on the right limb. The asteroids keep the game's own day and night grade
(`ringClipLand`; the line between day and night that sweeps over them at dusk and dawn is drawn into that light:
`duskLineLight`).

Painted again in Dec 2026 ("Space: the shared look"): everything out there is calmer and darker than the decks and rocks in front of it.
Then the planet once more (Dec 27, the owner: "make sure the background image of Ithaca is accurate and high quality"): it is now the
true Ithaca I, every coast, range, river and town where the atlas has it, and sharp to the pixel on the largest usual screens.

| File (`art/ring/`) | Size | What |
|---|---|---|
| `sky.webp` | 2048×1280, opaque | The deep sky: a blue-black, nearly one color (about 20 of 255), the galaxy's band as faint folded cloud with lanes of dust before it, a hint of violet, the Ring's own far rubble strewn across it in drifts, a grain of faint stars. Scaled to cover the view. About 60 KB |
| `ithaca-day.webp`, `ithaca-evening.webp`, `ithaca-night.webp`, `ithaca-morning.webp` | 1392×1392, alpha | Ithaca I, 648 px in radius, for each time of day, seen from over 26° north, 90° west (`view` in `ring-art.js`): the Rust with its rivers toward you on the left, the Spine's snow down the middle, Greenreach to its right, the tan east and the strait beyond, the ice cap at the top, the Shoals' teal shallows at the lower right. Every place is where `tools/atlas/view.py` says, its color and height read from the finer ground ("Ithaca I's finer ground"), its slopes lit from the picture's own sun, so the relief turns over between evening and morning. A little real weather over it, off the coasts, ranges and ice that make the face known: fronts drawn out along the wind and wound around a few storms, thin high ice cloud in threads, each lit and throwing its shadow; the continents that make the face known (the Rust, Greenreach, the Long Grass) lie clear. The snow of the ranges lies on worn ridges with a ragged edge (`snows`). The air: blue toward the limb, warm along the line between day and night, a thin rim of light that is gone on the far side. After dark just enough light from the Ring to know the coasts, and the towns as hundreds of small amber lights, thickest at each town's heart. The Ring's part that passes in front is in this picture, with its shadow on the ground. Mean brightness about 62 of 255 by day, 33, 17 and 31 at evening, night and morning; the Ring before it about 110 by day, 50 at evening and in the morning. 145 to 300 KB each |
| `ring-day.webp`, `ring-evening.webp`, `ring-night.webp`, `ring-morning.webp` | 2472×1032, alpha | The whole Ring as a picture of its own (the planet 600 px in radius), drawn behind the planet: three gaps and many ringlets, coral cream, grayer inside, the planet's shadow falling across it with a soft edge, slanted −0.32 rad as everywhere else. Nothing is painted where the planet will hide it. Solid under the bands, falling off in 16 soft steps toward its edges and gaps; its color is worked out for the sky it's laid on (`SKY`), so that it runs on without a step into the part that passes before the planet. 34 to 57 KB each |
| `argos-day.webp`, `argos-morning.webp`, `argos-night.webp` | 224×224, alpha | Argos (radius 110): highlands, darker maria, craters, a few rayed, in a dark gray; lit from the left by day and in the evening, from the right in the morning, as the planet is, and backlit as a thin crescent with coral planetshine. 5, 5 and 3 KB |
| `corvane.webp` | 384×384, additive | The star: a small white disc too bright to look at, a tight glow going orange outward, short faint threads of glare. Drawn with `lighter`. 7 KB |
| `drift.webp` | 960×480, alpha | Six drifting Ring rocks, a row each, at 12 turns (80 px cells) with the light always from the upper left; the near rocks' recipe (`renderer/terrain/space_rock.py`), darker and a step out of focus. The game shows two neighboring turns, one fading into the other. 52 KB |
| `ring-art.js` | | `window.RING_ART`: each picture's size (and the middle and radius of the planet, the Ring and Argos), `view` (which side of the planet it is and where the light comes from) and the layout: where the planet and Argos sit and how big (a share of the view's shorter side; `wide` and `tall` for an upright phone), Corvane's place for each time of day in the planet's radii from its middle (night: behind it), its size, how many rocks |

How they're drawn (`js/ring.js`): the sky, two tiles of crisp code-drawn stars, Corvane, the Ring, the planet over it (the time of day's
pictures crossfaded into the next, by `todNow`, each laid on whole pixels) and Argos make one far layer (`rspFar`), a canvas 4% bigger than the view
each side, made again only when the view's size or the backdrop's day changes (1/24 steps of a crossfade); each picture is
scaled once to the size it shows at (`rspFit`, halving first). A frame draws that layer once, slid 2% of the pan against
it (clamped to its margin, and always by whole pixels: a layer this size costs twenty times as much laid down a fraction of a
pixel off), then while Corvane is out its flare (it flares often, LORE.md) and the lens (a thin streak
and four faint ghosts toward the middle of the view), now and then lightning in the planet's night (`skyFlashes`), seven rocks drifting and turning slowly (sliding 8 to 30% of the
pan, darkened as the rocks go into the shadow) and the ringfall streaks. Graphics Saver: no rocks, ghosts or ringfall;
reduced motion: nothing moves. Loaded only for The Ring, The Graveyard and The Void Fleet (`ensureRingArt`); in the one-file build
`dist/ring-art.js`. Of the planet and the Ring only this time of day's pictures and those due in the next 45 seconds are loaded and kept
(`ringKeep`; the night's too once a Ring eclipse is announced, and all four under Moving night); after a jump in photo mode the last ones stay till the new are in.
The planet is laid on whole pixels, the Ring around its middle to a part of one, so that the two always meet. They are sent for as soon as one of these
maps is chosen, the planet of the hour a game starts in before any other picture (`ensureSkyArt`, `spaceHour`). Till they're in (or if they fail), a plain deep sky
and the planet's dark disc; then they fade in over 0.6 seconds (`farKeep`, `farDraw`; at once under reduced motion).
One set serves every screen: drawn 1 to 1 at 1440×900 with a pixel ratio of 2, smaller on 2560×1440 and 1920×1080.

To change it: first the finer ground, once (`python3 tools/atlas/finer.py folder disc`), then `GROUND=folder python3 tools/ringsky/ringsky.py
[look] [folder] [names]` (numpy, scipy, Pillow; about a minute a planet, 2 GB) paints every picture, or only the ones named, and writes
`ring-art.js` into `art/ring/`; `RP=300 SS=1` before it paints small quick ones, to try things. Then `python3 tools/planet-check.py` has to
pass: it lays the atlas over the finished pictures and says whether the regions' colors, the coasts, the ice, the towns, the brightness and
the grain are right. How bright each hour is: `expo` in its line of `LOOK` (`lights` the towns, `ring` the Ring, `ice` the ice cap, `glint` the sun on the water,
`red` how red the low sun). The look `lore` paints the same planet in full daylight, for the Lore guide.
The cloud is one height map (`weather`), placed by hand over the true map (longitude, latitude, half its width and height in degrees, turn,
how much): `FRONTS` the banks, `WISPS` the high veils, `PUFFS` the small ones (few: from this far a scatter of them reads as dust), `STORMS` where it winds up, `CLEAR` what stays free of it;
`cloud_light` works out how much it hides, its light and the shadow it casts. Paint all four hours
after a change, or the clouds change shape as the day turns. The light directions, the planet's turn, the Ring's tilt and opening, the
layout and Corvane's places are in the `LOOK` blocks at the end; the Ring's bands in `RING_BANDS`; the sky's band and
nebulae in `sky_layer`. The other two concepts are looks of their own: `crescent` (one still view, a big crescent low in
the corner with Corvane just off its limb, the Ring thrown wide) and `ringplane` (the Ring nearly edge-on, a bright blade
across the sky, more rocks); either drops into the game with no code change.

### Batch 39: Orbital platforms' backdrop, Ithaca I from the decks (installed; stars drawn in code)

The owner asked for "a nice background" on Orbital platforms (Nov 27 2026). It went through Claude Design: the canvas
https://claude.ai/artifact/TtwzU6nmnCU3uTq9GH32ZQ showed three concepts in the game, and the owner took the recommended one, **the
Limb**: looking out over the planet toward its curved edge from about a third of its radius up, the thin blue air along it and the
Ring rising past it on the right.

**The true planet** (Dec 2026). The owner asked that the picture of Ithaca be "accurate and high quality". The first pictures made
their ground up from the 4096 globe: a storm hid the coast, and the hills under it were noise. Now everything below the decks is the
atlas's own, at its own place: the view stands over longitude -82, latitude -10, looking 14 degrees east of north. The Rust fills
the left with its great river, its lake and its snow ranges; the deep strait runs down the middle; the Shoals lie to the right of it, and
Greenreach behind them, out to the limb. Look the same places up on the atlas and they are there.

**How it's made.** `renderer/post/orbital_sky.py` ray-traces the planet in numpy over Ithaca I's finer ground
(`tools/atlas/finer.py`, below: "Ithaca I's finer ground"), four samples to a pixel.

1. *The ground without its light* (`skin`). The atlas paints a soft light from the upper left into its ground. It is worked out
   again from the heights and divided out of the colors, so each hour can light the ground from where Corvane really stands. The
   flat faces that the rivers' carving leaves on the steepest slopes are rounded, their edges bent a little, and gullies run down
   them. The camera stands nearer to the Rust than the painting's finest detail bears, so there the dry ground is worn once more (`rust`):
   side valleys and stream beds, ragged sheets of dark rock, dunes, a few fields along the rivers, and the rivers half as wide with clean banks. The snow lies on
   the crests with a ragged edge (`snow`), and every coast comes down to the water with a thin line of sand (`shore`). No range, coast or
   river is moved.
2. *The hour's light* (`VIEW`, `LIGHT`). Corvane's place in the sky gives the lit and dark sides and the cast shadows
   (`planet.c`), redder the lower it stands; the sky fills the shade; the water has a soft sheen. By night the Ring's light shows a
   trace of the land, and the towns are the atlas's own lights, gathered along streets, none of them on the water.
3. *Weather* (`WEATHER`): one small storm over the deep strait, wound around its eye, a few soft white banks and a thin veil or two, each
   placed off the coasts and ranges that tell you where you are, the same at every hour. It covers about 2% of the planet and casts its shadow on the ground.
4. *Air*: a thin blue veil that thickens toward the limb, the glow along the limb, and the Ring with its bands and its gaps. (The Ring's own
   shadow on the ground is left out. By this geometry the whole view would lie in its soft edge by day, an even dimming that would
   not read as a shadow.)

```
python3 tools/atlas/finer.py GROUND                                 # once: the finer ground, kept out of git
python3 renderer/post/orbital_sky.py GROUND art/orbital             # all four hours, about 25 minutes
python3 renderer/post/orbital_sky.py GROUND DRAFT 1600 day dusk     # a half-size draft of some hours
python3 tools/planet-check.py orbit-day orbit-dusk orbit-night orbit-morning    # is it still the true planet?
```

Fixed seeds: the same command makes the same pictures. Paint all four hours after a change, or the clouds change shape as the day
turns. `planet-check.py` must end in PASS: it holds each picture against the atlas (coasts, colors, snow, brightness).

**Calm under the decks.** By day the planet's average is about 50 of 255 and its brightest hundredth 125 (cloud and snow), at dusk and
morning about 20, at night 12. The decks average 55 to 85 by day, 25 to 40 at dusk and night, so nearly all of the ground is darker than what
stands on it. Only the Rust's palest country, west of the upper left platform, comes near bare plates (about 76 by day, 43 at dusk); there the
decks stand out by their cool gray, their smooth plates and their bright rims. Don't light it more than this.

| File | What | How it's drawn |
|---|---|---|
| `art/orbital/orbit-day.webp` (4096 × 2560) | The whole view by day, opaque: space, the limb, the planet, the Ring | Behind the decks, drawn to cover the screen 1.2 × over (`ORB_SKY.cover`: 1.08 screen pixels to a painted one at most, on a 1440 × 900 screen at twice the pixels), slid by where the view is on the map, at most a tenth of the screen's longer side (`ORB_SKY.slide`): toward the north end of the map the sky opens, toward the south the planet fills the view |
| `orbit-dusk.webp` | Evening: Corvane low on the left, the east already dark, the first towns lit | Evening |
| `orbit-night.webp` | Night: the towns' lights, the Ring still sunlit | Night |
| `orbit-morning.webp` | Morning: Corvane low on the right, the west still dark | Morning. A picture of its own: dusk's mirrored would put the east where the west is |
| `orbit-cloud.webp` (512², tileable, RGBA) | Cloud (`orbital_sky.py GROUND DIR cloud`) | Three soft-edged wisps are cut from it and tinted for each light (`orbWisps`); five of them drift over the planet, a little faster than the picture (`ORB_SKY.wisps`), faint near the limb |
| `orbital-art.js` | `window.ORBITAL_ART`: the size, the limb circle (as fractions of the width), the names, and `view`, the camera and Corvane at each hour | The stars are clipped above the limb with the circle; `planet-check.py` reads the view |

Drawn in code (`js/orbital.js`): **the stars** above the limb (`rspStarTile`, sharp at any size, brighter as the light goes), and
in the dark **lightning** far below (`skyFlashes`). The game's time of day crossfades the pictures (`todNow`). The picture for the
light, crossfaded, and the stars are one ready-made layer (`orbFar`), made again only when the size or the light changes and laid
down by whole pixels: 1 ms a frame without a graphics chip. **Graphics Saver** draws the picture and the stars only (no wisps, no
lightning, no drift); **reduced motion** holds everything still.

**Loading.** Only for an Orbital platforms map, and only the pictures the hour needs (`orbKeep`): this light's and, from 45 seconds
before the light turns, the next one's; the others are let go. One open picture takes 42 MB, so the game holds 42 to 84 MB of them. The first is sent for as soon as the map is chosen
(`ensureSkyArt`, js/ring.js), before any other picture, and fades in over 0.6 seconds (`farDraw`; at once under reduced motion). A
game starts in the morning, so its first picture is `orbit-morning.webp` (315 KB; day is 623, dusk 290, night 334). While a picture loads the last light's stays; before
the first is in there is a dark planet under the same stars (`orbFar`, `ORB_SKY.wait`). In the one-file build all of them are in a
bundle beside the page (`dist/orbital-art.js`, `window.ORBITAL_BUNDLE`).

The Ring map's space (js/ring.js) is a different place in the same sky: out among the asteroids with Ithaca I whole
beside them (Batch 40); here the planet is close below and fills half the view.

### Batch 38: Terraforming stage 4, the earthworks, the Sluice and the Sap Head (installed; floods, grooves and saps drawn in code)

Stage 4 of terraforming (Nov 2026; README, "Terraforming, stage 4") went through Claude Design: the concept canvas
https://claude.ai/artifact/XFAcyN9iEgNpPoSe4mMitp showed two or three concepts for each earthwork, three Sluice Dams,
two tunnel bores, the flood and the cave-in. The owner said "your picks for all": **Earth Bank** (Berm concept A, the
rounded bank of turned earth), **Fire Trench** (concept A, Revetted), **Dragon's Teeth** (Tank traps concept B, concrete
pyramids), **Sluice** (Sluice Dam concept A, Radial Gates), **Sap Head** (Tunnel Bore concept A). The canvas rendered
whole dioramas; the game needs pieces:

- **The earthworks** are per-tile pieces that join like the Walls (`renderer/walls/b/earthwork.js`, the walls'
  orthographic 57° camera, so a tile's arms meet the next tile's on screen): a **post** (the middle of the tile, with the
  team's color: the bank's survey stake, the trench's lamp post, the tooth's cat's-eye) and four **arms** (n, e, s, w,
  out to the tile's edge; the same for every team), each at three looks: **intact**, **worn** (slumped by a quarter,
  cratered, sandbags and sheets gone, teeth chipped and leaning) and **breached** (the bank's middle gone to slumped ends,
  the trench filled with spoil, the teeth toppled to rubble). The ground is left out (transparent, shadows on a catcher):
  the game bakes them over its own ground and grades them with it, so there are no time-of-day renders; the posts' glow
  pass is their night light. A bank's bumps repeat every tile (sines of whole periods), so the arms of neighbors meet
  without a seam. The Fire Trench is cut below the ground: an invisible occluder stands for the ground around the cut.
- **Sluice** (`renderer/b/sluice.js`, shipped without the concept's land and water, which the game draws): the concrete
  sill and apron, three piers, two curved steel radial gates on trunnion arms, the deck with its railings, a hoist house
  over each bay (the team strip; the accent lamps lit while it runs), a floodlight and a beacon; for each side its water
  can be on (`dir=n|s|e|w`), shut and open (the gates swung up, the spill sheet and its foam), both teams, every time of
  day, framed like the Mass Driver (two tiles).
- **Sap Head** (`renderer/b/tunnel.js` `c=sap`, the canvas's scene): a steel-arched adit ramping into the ground under an
  A-frame headframe, skips on rails tipping spoil onto a conveyor to a heap, a vent fan, a winch house; four frames of its
  work (the skip's run, the fan, the spoil), both teams, every time of day. Its break-out, the **Sap Exit** (`c=exit f=1`):
  heaved slabs around a ragged hole, a ring segment showing, lights rigged on two posts, the team strip.

`renderer/tools/render_t4.sh` renders them all (54 earthwork pieces, 104 building renders, about ten minutes),
`renderer/tools/install_t4.py` installs them as WebP.

**Accents.** Every accent was checked on the canvas as distance in Lab color space against all the others, the team
colors, the Murmur's violet, lava, Ring Crystal and the lamps:
- **Sluice: spillway mint `#b8ffe8`** (pale foam green), nearest the Harvester and Grower (ΔE 26) and the Uplink (27),
  far from the Water Pump's blue.
- **Sap Head: tunnel-lamp salmon `#ffa38c`**, nearest the window glow (29), the Composter (33), Rubicon (35): warm
  like work lamps underground, not the Murmur's violet.
- **Earthworks: team color only**, like Walls and every defense: stakes, lamps and cat's-eyes in the owner's color.

| Key | What | How it's drawn |
|---|---|---|
| `ew-<kind>-post-<d>@0`, `@1` (kind bank, trench, teeth; d 0 intact, 1 worn, 2 breached) | The tile's middle: a mound with a survey stake (bank), a square of the cut with a lamp post at its lip (trench), one big tooth with a cat's-eye (teeth); 256 px | Baked with the map (`t4PaintTile`, `ewDraw`) after the arms north, west and east and before the south arm, as the Walls are layered; 1.4 tiles across (`B3D`) |
| `ew-<kind>-<n|e|s|w>-<d>` | An arm out to that edge: the bank's profile, the trench's cut with steel sheets, duckboards and sandbag lips, two staggered teeth on footings | One for each side joined to an earthwork of the same kind; a lone tile gets east and west |
| `ew-<kind>-glow-<d>@0`, `@1` (d 0, 1) | The post's lights: the stake's tip, the lamp, the cat's-eye, from its glow pass, softened, 128 px | In the night glow map (`t4Glow`); none when breached |
| `sluice-<dir>@0`, `@1`, `sluice-<dir>-open@0`, `@1` (+ times of day) | The Sluice with its water on side `dir`, shut and open | At its two tiles' middle (`bCentre`), the side from `sluiceDir`; the open look while it pours |
| `saphead-f0`…`f3` `@0`, `@1` (+ times of day) | The Sap Head and its work | `f0` standing, the four in turn (3 a second) while it digs |
| `sapexit@0`, `@1` (+ times of day) | A sap's break-out | As any building |

Drawn in code (`js/terraform4.js`): **the flood** over the ground each frame (only a flood's own tiles, graded with the
ground): pouring (pale foam), spreading (brown-blue water), under water (deep blue, slow ripples), wet mud (dark, a
gloss), dried silt (pale, cracked), streaks running away from the Sluice, the mint foam at an open Sluice's gates;
**the groove** of a caved-in tunnel, baked: the ridge slumped to a trough along the tunnel with its spoil either side and
dead gray veins across it; **your saps** over the graded ground: the route dashed in salmon, solid where dug, the head
ringed and pulsing, the end boxed; **a tremor** you feel: amber rings spreading where the ground shook. While the
earthwork pieces load (and if one is missing) they are drawn in code in the same layout and looks. The minimap shows
earthworks as dark earth (the teeth pale), a flood blue, mud brown, a groove dark.

### Batch 37: Terraforming stage 3, the Seam Drill, Seed Mast, Thermal Plant and the Crystal Seedbed (installed; seams drawn in code)

Stage 3 of terraforming (Nov 2026; README, "Terraforming, stage 3") went through Claude Design: the concept canvas
https://claude.ai/artifact/Hcjo7wWok4Xri35aFSt5kJ showed three concepts for each building, the hidden seams step by step,
the seed field's stages and the geothermal ground. The owner said "your picks for all": **Seam Drill concept A
"Derrick"**, **Seed Mast concept B "Charge Mast"** (it grows a **Crystal Seedbed**), **Thermal Plant concept A
"Cooling Tower"**. Rendered with `renderer/` as stage 2 was (the 57° view on the shared pad, 512 px, `B3D` framing; both
teams, the third and fourth recolored from the rival's, `recolorArt`; morning, evening and night), each with an
8-frame working loop of only its moving parts (`part=work`) at every time of day. Scenes: `renderer/b/seamdrill.js`,
`seedmast.js`, `thermal.js`, `seedbed.js` (shared parts in `t3kit.js`: the Deep Core's red lattice steel, labeled
hoppers, lava, steam, Ring Crystal and grown Crystal); `renderer/tools/render_t3.sh` renders them all (about 150
renders, half an hour on three renderers), `renderer/tools/install_t3.py` installs them as WebP.

**Accents.** Every existing building accent was checked (the render jobs' list, ART_GUIDE's, the four team colors,
lava and Ring Crystal), measured as distance in Lab color space:
- **Seam Drill: orchid `#d94dff`**, the canvas's: the widest gap on the wheel, between the Lab's lilac and the Bio
  Farm's pink, and it echoes the Deep Core's violet shaft glow.
- **Seed Mast: rose `#f78fc0`** (rose quartz), not the canvas's indigo `#5c6bff`, which sat beside the Refinery's blue
  `#5b8cff` and the Crystal Tap's `#8f7bff`. The saturated hues are all taken; this pale rose is the farthest of any
  candidate from every accent and team color (nearest: the Rubicon team and the Bio Farm, both well off), and it
  reads beside the lilac Crystal it grows. The seed pins on the bed tiles carry it too.
- **Thermal Plant: pale sulfur `#c9ef8f`**, not the canvas's `#e4ff3a`, which was too near the Generator's `#ffe23d` and
  the Chip Fab's lime. It keeps the Steamwells' sulfur idea, paler and greener than any yellow, cool against lava.

| Key | What | How it's drawn |
|---|---|---|
| `seamdrill@0`, `@1`, `seamdrill-base@0`, `@1` (+ times of day) | The Deep Core's headframe in miniature: a slim red lattice mast over a raised shaft collar, its orchid glow in the bore, a crown block, a pipe rack, a driller's cabin, a core tray of banded cores, ORE and CRY hoppers. `-base`: without the top drive and string | `seamdrill-base` under the loop while it drills (as the Nursery's) |
| `seamdrill-work-0`…`7` (+ times of day) | The yellow top drive feeding the string down the mast and hoisted back, the tool joints turning, the bore's glow brightest as it bottoms out | Over it while it works, 8 a second |
| `seedmast@0`, `@1` (+ times of day) | A slim mast with three emitter rings in a round bed of seed pins and grown Crystal sprigs, guy wires, a capacitor bank, a transformer, a seed-stock kiosk | As any building |
| `seedmast-work-0`…`7` (+ times of day) | The rings lit in turn low to high with arcs down to the pins under them, then a beat with all three low | Played at 4 a second (`WORK_FPS`) |
| `thermal@0`, `@1` (+ times of day) | A squat hyperbolic cooling tower (its mouth glowing faintly from the heat below at night), a turbine hall, a heat well cut through the pad showing magma under a grating, a wellhead and insulated pipes. No plume in the art | As any building; its plume is the game's steam from the tower's mouth (`BUILDING_EMITTERS.thermal`, from the render's `plume` mark), only while it runs |
| `thermal-work-0`…`7` (+ times of day) | The turbine hall's windows lit in turn, the wellhead breathing steam | Over it while it works |
| `seedbed-0-1`…`seedbed-4-3` | A Crystal Seedbed, one tile (12.5 units across), 256 px, on a shadow catcher, seen like the plants (orthographic, 70°): a raked dark bed in a steel edging ruled in a 3 × 3 grid, a seed pin in each square with a rose cap. Look 0 prepared, 1 seeded (caps bright, seed grit glinting), 2 sprouting, 3 ripe (a cluster of grown Crystal in each square), 4 starved (gray, no glow); three variants | Baked with the map (`t3PaintTile`) in place of everything else on the tile, its ripe Crystal too (the cluster is a plain Crystal resource for the Taps): graded with the ground, 1.25 tiles across, the variant from the tile's hash |
| `seedbed-0-glow`…`3-glow` | Its night light: the pins' caps and the Crystal tips, from the night render's glow pass, softened, 128 px | Laid over it on screen (`drawResGlow`) |

**Grown Crystal** came out nearly white-lilac by day on the canvas. Toned down (`t3kit.js`): by day a deeper lilac
`#6a50d8` with less reflection and dim tips, so it reads as Crystal at once; still clearly not Ring Crystal (`#5440e6`
in one wild cluster): lighter, in a ruled grid, on lit pins. At night the canvas's brighter lilac `#7b5cf0` and lit tips.

Drawn in code (`js/terraform3.js`), to the canvas's look: a found seam's cracks (short random walks from the tile's
hash, orange `#ff8a3d` for Ore, violet `#b084ff` for Crystal, dimmer as it's worked down) inside a dashed outline along
the seam's edge, the ground a touch darker, baked with the map and glowing at night; the survey mark (the goods' own
icon in a dark ring, five pips under it; gray and crossed out once worked out) and a drill's dashed orchid line to its
seam, over the ground after the night's grade; the survey ring as the shared ring effect. While placing: the drill's
survey (now and at its farthest) and the power ring, the Mast's bed squares, the hot tiles beside a Thermal Plant. The
minimap shows found seams in their goods' color and beds dark violet.

### Batch 36: Terraforming stage 2, the Composter, Tree Nursery, Water Pump and groves (installed; soil, water and the shift drawn in code)

Stage 2 of terraforming (Nov 2026; README, "Terraforming, stage 2") went through Claude Design: the concept canvas
https://claude.ai/artifact/1bsbpFiHTePyrnikd7Mxgn showed three concepts for each building, the groves, the soil, the
irrigation, the biome shift and the Grader's new jobs. The owner said "do your picks": **Composter concept A "Drum"**,
**Tree Nursery concept C "Pivot"**, **Water Pump concept B "Screw Lift"**. Rendered with `renderer/` like the other
buildings (the 57° view on the shared pad, 512 px, `B3D` framing; both teams, the third and fourth recolored from the
rival's, `recolorArt`; morning, evening and night), each with an 8-frame working loop of only its moving parts
(`part=work`, the rest depth only: `renderer/b/worklib.js`) at every time of day. Scenes: `renderer/b/composter.js`,
`nursery.js`, `wpump.js`, `grove.js`, `sprinkler.js` (shared parts in `t2kit.js`); `renderer/tools/render_t2.sh`
renders them all (about 140 renders, 40 minutes), `renderer/tools/install_t2.py` installs them as WebP. Drawn by
`js/terraform2.js` and the usual building code.

| Key | What | How it's drawn |
|---|---|---|
| `composter@0`, `@1` (+ times of day) | A long rotary drum on roller cradles, fed by a conveyor from a hopper of straw, spilling humus onto a heap; a vent stack over a biofilter, a control hut, bagged humus on pallets. Its accent is an earthy amber (`#d6a04a`), not the Chip Fab's lime | As any building |
| `composter-work-0`…`7` (+ times of day) | The drum turning one rib's pitch a loop (seamless: seven ribs, no hatch on it) and the steam off the stack and the heap | Over it while it composts, 8 a second |
| `nursery@0`, `@1`, `nursery-base@0`, `@1` (+ times of day) | A round bed of saplings in rings, older at the rim, a center pivot; a seed store and pump skid. `-base`: without the boom | `nursery-base` under the loop while it works (as the Oil Pump's `pump-base`) |
| `nursery-work-0`…`7` (+ times of day) | The pivot's two-armed boom on wheeled towers, sweeping half a turn a loop, its drop sprinklers misting | Played at 4 a second (`WORK_FPS`): a full sweep every 4 s |
| `wpump@0`, `@1` (+ times of day) | An Archimedes screw in an open trough lifting water from a sump on the water side to a header tank; pipes out of the front; a drive house, a kiosk. Key `wpump` (the Oil Pump has `pump`) | As any building |
| `wpump-work-0`…`7` (+ times of day) | The screw's flights turning a full turn a loop, the spill into the tank | Over it while it works |
| `grove-1-1`…`grove-3-4` | A grove, one tile (14 world units across: the crowns reach a little past it), 256 px, on a shadow catcher, seen like the plants (orthographic, 70°): stage 1 staked saplings with mulch rings and guards, 2 young trees, 3 mature broadleaves and spruce; four variants of which trees stand where. Re-cut from the canvas's 3 × 3 groves | `t2Ground`, with the ground (graded for the time of day with it, so no re-lit versions): 1.4 tiles across, the variant from the tile's hash; a mature grove bearing Fiber shows pale seed tufts |
| `sprinkler` | An impact sprinkler head on a riser, a brass collar, a stake with an orange flag, 128 px | At a watered pipe's open end (`pipeSprinkler`), with its spray in code: a jet sweeping round, drops falling in a ring (not on Saver) |

Drawn in code (`js/terraform2.js`), baked with the map: humus darkening barren ground as it enriches, with crumbs
(rich soil is drawn as the fertile soil it becomes); wet ground greening with tufts and a darker damp edge; the biome
shift blending the next biome's own ground texture in through noise (the two-biome blend's look, `biomeMixAt`), its
scenery (the new biome's plant art) taking root. Leaves swirl around a robot slowed in a foe's grove (`t2SlowTell`).
The Grader's Spread soil and Reclaim use its existing work frames and the Earthworks' ground (`tfSiteGround`: humus or
fresh earth laid across from its side) with their own glyphs (furrows, a sprout). The minimap shows groves dark green,
watered ground green and shifted land its new biome's color.

### Batch 35: the Grader and the Earthworks (installed; the ground and the plans drawn in code)

Stage 1 of terraforming (Nov 2026; README, "Terraforming, stage 1") needed a new robot and a new kind of site. Their
look went through Claude Design (IDEAS.md, "Redraw the code-drawn art through Claude Design"; the canvas:
https://claude.ai/artifact/HDT4AcWrYxcKd7Wvn1NTjU, with four concepts, storyboards, the ground and the planning
overlays). The owner picked **concept A, "Dozer"** (Nov 26 2026). The Grader is rendered with `renderer/` like the
other robots; the ground being worked and the plans are drawn in code to the canvas, in `js/terraform.js`, the only
file that draws them. Looks only: nothing here touches the simulation (`hashState` is the same).

**The Grader** (`BOTS.grader`): a compact, heavy crawler dozer in the Lancer line (`renderer/b/robkit.js`: seen
straight down, facing east, 10 world units across, 256 px, no drop shadow). Wide exposed tracks under narrow fenders
with team light strips, an earth-ochre engine hood (the terraforming crews' paint) with louvres and an exhaust stack, a
cab set back with a pale work-paint roof, the team-lit sensor slit and an amber beacon, a wide curved blade on push arms
with two lift rams (hazard stripes along its top, a worn bright cutting edge), and a three-shank ripper at the tail.
Hood lamps and roof work lights light up in the evening and night renders. Modeled in `renderer/b/rob_grader.js`
(helpers in `renderer/b/gradekit.js`: the game's own ground texture as fresh earth, a heap of it, lamps, the beacon),
rendered by `renderer/tools/render_grader.sh` (compose_any.py `--b1 3.5 --b2 10 --glow 1.4`, as the other robots) and
installed as WebP by `renderer/tools/install_grader.py` (82 files, about 590 KB). The scene loads textures, so
`renderer/index.html` now awaits an async scene and `renderer/run.js` serves the game's `art/` folder at `/art/`.
Drawn half a tile across (like the civilians), turned to its heading; the third and fourth teams are recolored from
the first two (`recolorArt`), as every robot. With **Colorblind colors** on (`js/colorblind.js`) the red, green and purple
teams wear orange (`@5`), yellow (`@6`) and purple (`@3`) versions, made from the same two pictures: no art of its own.

| Key | What | How it's drawn |
|---|---|---|
| `grader@0-f0`…`@1-f3` (+ morning, evening, night) | Driving, the blade raised: the tracks roll a quarter link a frame (`driveSet('grader')`) | `drawGrader`: by distance driven (`driveFrame`), with `grader-brake` / `grader-boost` as the other robots |
| `grader-work@0-f0`…`@1-f3` (+ times of day) | At work, the blade down | `graderPose` cutting, pushing, filling or finishing: the frames at 8 a second; it noses up to the tile it works from the one beside it and pushes in and backs off (finishing: slow passes back and forth), rocking as the blade bites |
| `grader-load-1`…`3` (+ times of day) | The heap of earth ahead of the blade at three sizes, team-neutral, in the Grader's framing (the scene's `part=load`) | Under the sprite (the blade stands in front of it): cutting, it builds up 1 → 3 and dumps; pushing, a full 3; filling, it spreads 3 → 1; none while finishing |
| `grader-brake`, `grader-boost` | The brake lenses and the dust kicked up (`post/robot_overlays.py`) | As the other robots, while driving |
| `tod/shared/grader-headlights` | Two hood lamps' long beams and two roof work lights' wide, short flood (`post/grader_post.py`; 3 × the sprite, halved to 384 px) | `drawHeadlights` at dusk and night (`TOD_VEHICLES`); at work the amber beacon pulses and the work lights throw a pool over the tile (`drawEarthwork`) |
| `fx-grader-clods` | 8 frames (4 × 2) of 128 px, a loop, facing east: clods and dust off a blade biting in, spilling off its ends (`renderer/fx/terraform.py`) | Ahead of the blade while cutting, pushing or filling, turned with it; graded for the time of day (`tfGraded`) |
| `fx-grader-splash` | 8 frames: earth dropped into water, a crown of muddy spray and droplets, a foam ring spreading | At the front of a Fill shallows tongue while a Grader works it |
| `fx-mud-plume` | 3 variants of 256 px: silt spreading in the water | Ahead of a tongue of new land, thinning as it nears done; over a freshly dug tile, fading out |

Code exhaust (three soft gray puffs off the stack) while it idles or works.

**The ground** (`tfGround`, called before the time of day's grading, so it is re-lit with the ground; `tfSiteGround`
for each site, `b.tf.k` and `b.progress` 0 to 1). Fresh soil is each biome's own earth (`TF_SOIL`: the Rust's red-brown,
darker and browner in Greenreach and Blackwater, gray on Argos), a 96 px grain tile made once a biome (`tfSoil`) laid as
a pattern that scrolls and zooms with the map. Heaps are 128 px sprites made once a kind (`tfHeap`: spoil, fill with
blade furrows, gray Stone), lit from the upper left with clods around their foot. All shapes have ragged, seeded edges
(`tfRagged`), so they keep their shape frame to frame.

| Job | What | How it's drawn |
|---|---|---|
| Lower, Flatten down (`down`) | The cut opens from the side the Grader works from (west to east until one is there) and its face moves across: exposed soil, darker the deeper the job, the near walls in shade and the far ones lit, a dark edge where the blade bites; a spoil heap growing beside it | nothing until work starts |
| Raise, Flatten up (`up`) | Fill heaped onto the tile with blade furrows, spread, then leveled: a pad of fresh soil with its new south face as a dark band; a small gray Stone heap in a corner while Stone brought for it waits to be worked in | |
| Fill shallows (`fill`) | A tongue of wet new land pushed out from the shore, a foam rim around it, a mud plume spreading ahead; a splash at its front while a Grader works | |
| Dig channel (`dig`) | A trench cut in from the water with spoil berms either side, the biome's water following it in behind with a muddy front; near done it widens to the whole tile | |
| Finished | New ground stays fresh soil and weathers into the biome's over three minutes of game time (`TF_FRESH`); a dug tile has silt settling in its water and banks of fresh soil on the land around it | `R.tfFresh`, noted when a site finishes (`tfSites`) |
| Track marks | Two bands of cleat prints where each Grader drove, fading over 45 s | `tfTracks`, from each Grader's trail (`R.tfTrail`) |

**The plans** (`tfPlanTile`, on the site in the buildings' pass: interface, so full strength by night with a slight
glow), in the road plans' language (`drawPlans`): an inset dashed outline, amber for yours and faint red for a rival's,
a pale fill in the job's tint (paler once work starts), and the job's glyph: warm up-chevrons (Raise), cool
down-chevrons (Lower), pale level bars (Flatten: the tiles of a Flatten you planned, `R.tfFlat`), waves over new ground
(Fill shallows), a channel band with flow arrows toward the water (Dig channel). While a Grader works it, a gray bar
fills along the bottom and the tint rises from the bottom. Waiting for its Stone (`tfReady` says no): the sparser
orange dash and a small gray Stone pip, as roads waiting for goods. The plan being drawn in the Terraform mode
(`tfDrawPlan`) uses the same tiles, its new level small in the corner, refused tiles crossed out in red. Survey stakes
(a pale post, an orange band, a tip in the owner's color, glowing at night) stand at each site's corners (`tfStake`).

**Cost:** every sprite is cached (per biome, kind, team color); the site list is refreshed twice a second. On the
Saver graphics setting the extras are left out: track marks, plumes, clods, splashes, exhaust and fresh soil.

### War scars (drawn in code; the leftovers' art in Batch 62)

The owner's War scars (Nov 19 2026: README, "War scars"): a long war turns the land into a World War One battlefield.
Everything is drawn in code into the baked ground (`js/render.js`: `paintScars`, `scarBigCrater`, `scarHole`,
`scarPatch`, `drawScrap`, `scrapBits`, `scrapHull`, `scrapWreck`, `scrapRubble`, `drawBones`, `drawStump`,
`drawScarPuddles`; colors in `SCAR_COL`), so it is re-lit for the time of day with the rest of the ground and costs
nothing a frame. The look: earth browns and grays whatever the biome (mud is mud on snow or sand), light from the upper
left like the art (a lit lip on each crater, its far wall in shade), team color only as a faded chip of paint on scrap.

| What | How it's drawn |
|---|---|
| Light scorch | Ragged patches of dry, browned ground over the grass, stronger at first, fading in three steps back to grass. |
| Ash for good / glass | Gray-black earth flecked with pale ash and cinders, flush to scarred neighbors and ragged at the edge; a nuke's glass near-black with streaks of sheen. |
| Shell hole | A lip of lighter thrown earth, a dark bowl, its shadowed far side; up to seven a tile. |
| Churned mud | Brown mud with dark and light ridges where four or more holes overlap. |
| Big crater | A spray of thrown earth and clods, a raised rim with a lit lip, a deep graded bowl; spills onto the tiles around it. With rain: a dark puddle with a sky glint and raindrop rings. |
| Scrap | A burn under each pile, then up to seven pieces: bits (twisted plates, a wheel), a warbot's hull broken in two and burnt through (a leg strut, its head rolled off), a heavy wreck on its tracks (burnt-out cab, rust, torn plating), a building's rubble (concrete chunks, rebar). Cut up for salvage: a stripped, paler frame. |
| Bones | A bleached spine, ribs, skull and a leg bone with a soft shadow, at three sizes. |
| Stumps | A charred split stake with an ashen lit side and its shadow, or a burnt fallen log. |

**The Nov 2026 redraw (waiting for the owner's approval).** The ground is no longer flat tile-sized patches:
`paintScarGround` paints each scarred tile pixel by pixel from fields with a value at every tile's middle (`scarFieldsAt`:
the blight, a light scorch, ash or glass, torn earth and churned mud), blended between the four nearest tiles, its edges
broken by a world-space noise (`scarNoise`, a 256 px tileable value noise made once) so neighboring tiles meet with no
seams, in ragged organic shapes, fading out before a tile with no scars. The grain, ash flecks and cinders, glass sheen
and the churned mud's ridges come from the same noise. A changed scar repaints the tiles around it too (`flushDirtyTiles`).
Shell holes and big craters are lit heightfields (`renderer/fx/scars.py`): `scar-hole` (8 variants, 64 px) and
`scar-crater` (4 variants, 256 px; the rim at 0.3 of the frame), earth browns with a lit lip, a far wall in light and
thrown clods; they are baked art (`bakedArt`), so the map is baked again when they arrive. Without them the code holes
are drawn.

Scrap, bones, stumps and the healing ground's grass have art since Batch 62 (the code drawing above is their fallback);
keep any new leftovers flat on the ground and small, since they are baked at 32 px a tile and redrawn at 64 or 128 close up.

### Batch 33: Passenger Town's buildings, streets and sentries (installed)

The owner's art direction (Nov 22 2026): the mood of the dense sci-fi cities of *Industries of Titan*, not their
content: our own buildings, in our camera view. A dense grid of blocks packed with mid-rise and taller buildings of
varied heights and footprints (not a sparse suburb); chunky blocky forms with rooftop clutter (vents, tanks, fans,
landing pads, antennas); many small warm-lit windows (amber, cream) and cool accents (cyan strips, glyph signs, a few red
panel signs); a few landmark towers and a big civic block; wide streets with dashed lanes, curbs and street lamps, a
plaza or two; low haze over it, thickest at dusk and night, deeper toward the map's edges; empty and abandoned, its
lights still running on automatic (LORE: empty, waiting). By day the same forms in muted grays, browns and teal panels,
lights off. A stripped building leaves a cleared lot: a foundation slab, rubble and rebar.

**The buildings** have been the *Deep Stack* look since Dec 27 2026 (the owner's pick of three): dark blocks of weathered concrete and steel piled up,
long ribbon windows, pipes and ducts, great roof fans, hanging signs and cyan light strips. They are 3D models in Blender's Python
(`renderer/blend/town.py`, with `kit.py`; the two looks not picked, `a` New Arrivals and `b` Old Quarter, are still in it). One building on its lot, square on
in the buildings' 57-degree view, y stretched to make up for the lean, so neighboring lots join exactly; the lot's front-left corner (`fl`) is put on
the lot's front-left corner on the game's ground. A building is the same one by day and at night: draw its random numbers either way.

| Kind | What |
| --- | --- |
| `house` (walk-up flats) | A narrow block of four to six floors a tile of its front, rooms hung on it, a downpipe, a hanging sign, a lamp over the door; a deep lot climbs toward its back |
| `shop` (shopfront) | A glazed ground floor, some shutters down, under a cyan strip and a sign; three to five floors set back over it with a tall red sign and a row of condensers |
| `flats` (apartment block) | A front block with balconies and a cyan strip down its middle, a taller one behind, a lift house on that |
| `tower` (residential tower) | A podium of shops with a roof garden, a shaft of 13 to 15 stories between two fins, two walkways and a red sign down it, an annex, a landing pad on top |
| `school` | An L of two and three floors around a fenced court, a stair tower with the clock, an observatory dome |
| `hall` (civic hall) | A row of piers with cyan strips along its front, steps, long roof lights, a high chamber with a great fan on it and the clock |
| `spire` (civic tower) | The tallest thing in town: four steps with cyan corners, a red sign, a lattice mast with the beacon and a red light |
| `arcade` | A stepped glass roof on dark steel over the street, fans along its ridge, stalls under it |
| `car` | A dusty wedge of a runabout in three colors |

Being stripped (`Lot.stripped`, made from the standing building's own blocks): `s1`, the top floors off, scaffold and a green net over the front, girders
over a dark hole, columns still up; `s2`, only the frame, some of its slabs, rubble and rebar.

`renderer/blend/town_game.py` makes every lot in `renderer/tools/town_footprints.json` (each kind and size townSetup lays, with how often:
`node tools/town_footprints.js` writes it again when the layout changes), in three looks for the commonest lots (a 2 x 2 walk-up, a car), two for any lot
at least 0.3% of the town and one for the rare ones. 96 px a tile (72 for a rare lot: under 0.1% of the town), the stripped looks 64, shadows 16:

    python town_game.py jobs [kind ...]              the 520 pictures, one a line
    python town_game.py render <work> <job> ...      makes them, skipping what's there (THREADS=1, four at once: about an hour)
    python town_game.py install <work>               crops them and writes art/town/ and town-art.js

| File | What |
| --- | --- |
| `<kind>-<w>x<h>-<v>.webp`, `-n.webp` | By day; at night, lights on automatic, under a moon bright enough that the roofs read |
| `<kind>-<w>x<h>-1-s1.webp`, `-s2.webp` | Stripped, scaffold and frame, by day only, the lot's first look whichever look it was (the scaffold covers the change): their lights are cut, so the game grades them at night (`TOWN_NIGHT`, a little lighter than the land) |
| `-sh.webp` | The shadow alone (black, its alpha the shadow) at 16 px a tile, as the town's ground |
| `town-art.js` | `window.TOWN_ART`: each lot's looks and their marks in the sprite's pixels: `fl` (the lot's corner), `roof`/`roofG` (the sentry's post, which the roof keeps clear, and the ground under it: the drawn height), `mast` (a tower's red light), `beacon` (the civic tower's), and at night `flick` (a few lit windows the game lets falter) |

All of it loads only for a Passenger Town map (`ensureTownArt` in js/city.js: the list first, then the pictures of the
lots that town has, the stripped ones once stripping starts); in the one-file copy it's a bundle beside the page
(`dist/town.js`). Morning and evening are made in the game: the day render graded for the time, and at evening the night
render laid over it at the share the lights are on. A lot size the art doesn't have uses its kind's nearest, stretched
across; with no art at all (still loading) a building is a plain block.

**The streets, lamps and sentries** are rendered too (Dec 30 2026; `renderer/blend/town_street.py`, the same materials, light and view):

    python town_street.py render <work> [name ...]   the 27 pictures (THREADS=1, four at once: a few minutes)
    python town_street.py install <work>             art/town/st-*.webp, sentry-*.webp and street-art.js

| File | What |
| --- | --- |
| `st-road`, `st-walk`, `st-plaza`, `st-paint` | Asphalt, sidewalk slabs, plaza paving and worn paint: 4 x 4 tiles at 64 px a tile, repeating without a seam. The game fills shapes with them |
| `st-manhole`, `st-drain`, `st-patch1/2`, `st-crack1/2`, `st-weed1..3` | Wear on the street, each with its middle marked (`fl`) |
| `st-fountain`, `st-planter`, `st-bench`, `st-median1/2` | A plaza's furniture; the curbed islands down the avenue (one planted, one dry) |
| `st-lamp` | A street lamp, on its foot; its light is the game's |
| `sentry-0` ... `sentry-7` | The roof sentry, an old white Accord security robot with cut corners, a blue band, a narrow cyan visor and its carbine, facing east and then around by way of north, 128 px a tile |
| `st-lamp-g`, `sentry-0-g` ... | Its own lights alone (visor, strip, aerial), laid over it in the dark |
| `street-art.js` | `window.TOWN_STREET`: each picture's px a tile, size and `fl`. In the one-file copy it is in `dist/town.js` too |

**What the game draws with them** (`js/city.js`):

| What | How it's drawn |
|---|---|
| Streets and lots (`townGroundCanvas`) | One picture of the whole town at 40 px a tile (`townGroundPx`: fewer for a big town, 9 million pixels at most), made again only when a building comes down, its look changes or the roads on it change, drawn with the ground (graded with it at dusk and night; halved copies when zoomed out): the rendered asphalt, block slabs with a stone curb and its shadow, dashed lane lines down every street and light thin zebra crossings in worn paint, patches, cracks, manholes, drains and weeds (the same every time), parking bays, plazas (paving, planters, benches, a dry fountain), stripped lots. Roads on it (the avenues, old Accord roads, and any a colony lays) are cut out in the shape the map draws roads, so they show through, with a planted island in the gap where four road tiles meet. A square town (four colonies) fades out on all four sides; a round one (three) is clipped to its outline (`townEdge`) and fades out around it. Every building's shadow goes on it as one layer (where two fall together they don't darken twice), at 45%. |
| Buildings (`townDraw`) | The sprite for the time of day (halved copies for drawing it small; a few graded versions made a frame, kept while in use), sorted with the robots by their foot. A building in front of one of your robots (or one you've selected) fades to 35% while it's behind it. At night a few lit windows falter now and then. |
| Sentries (`townSentryDraw`) | The rendered robot on its look's `roof` mark, lit for the time of day. It turns, an eighth at a time, toward the nearest robot in its reach, the one it shoots (`townSentryFace`: looks only); its armor bar once hit. |
| The rest | The civic tower's beacon pulsing from dusk to dawn and a tower's red light blinking (on their marks), street lamps at the crossings (`st-lamp`, lit at night, with light pools), the WELCOME TO ITHACA sign (the landmarks' `lm-sign` art and glow) at each end, the haze (`townHaze`: a band over the town, thicker at the map's edges, banks of it drifting east) and the name in atlas lettering zoomed out. |

### The Walking Factory (installed)

The owner picked look A, the **Foundry Crawler** (Nov 23 2026), of three concepts (B the Accord Strider, a pale ceramic
hull on long insect legs; C the Factory Block, a works shed and control tower on braced columns). It belongs with the
Foundry, Refinery and Smelter: a heavy gunmetal box-girder chassis on six box-section legs with hydraulic rams,
Accord-yellow knee drums and wide pad feet; at the back a foundry block with twin sooted stacks, a refinery column, a
crucible of molten alloy and a slewing yellow crane over the deck; in the middle a big open square of tread plate
(about 2.7 × 3.2 tiles) with a painted muster ring and yellow rails, where the robots aboard stand; at the front an
open-roofed fabrication bay with a lit floor and a hazard-striped chute down to the ground ahead (its exit). The
holder's color is on the flank bands, the bay's door lights and the corner lamps. At night the furnace glows, the deck's
floodlights and the works' windows are lit. Hull 5.4 × 3.4 tiles; a tripod gait, one leg cycle per 1.3 tiles walked,
three feet always down, the feet 3.35 tiles out from its middle line (`WALKER_LOOK.reach`, where the yard's ruts are).

**How it was made:** `renderer/b/walker.js` (the concept kit and scene A merged), with the renderer's own `lib.js`
materials, sun, time of day and glow pass. `renderer/tools/render_walker.sh` renders the game's set, `view=top`:
orthographic straight down, facing right, `W=20` world units (10 tiles) across at 2560 px, centered on the deck (the
riders stand around its middle), the sun nearly overhead so the baked shadow sits under it whichever way the game turns
it; composed with `compose_any.py --b1 7.5 --b2 20` to 1280 px (128 px a tile). Then `renderer/tools/install_walker.py`
writes `art/walker/` as WebP (q82; the team layer q85 at half size): 29 pictures, about 1.4 MB.

| File | What | How the game uses it |
|---|---|---|
| `walker-f0` … `walker-f5` (+ `tod/<morning\|evening\|night>/`) | Walking: the six frames of the gait, the holder's parts dark plate (`part=base`), the bay and furnace lit | `walkerArtBody` (js/walker.js): 10 tiles across at its middle, turned to its heading (eased round for the eye: `walkerFace`), frame `floor(od / 1.3 × 6) mod 6`; the time of day's frame, faded into the next as drawArt does |
| `walker-rest` (+ the same) | Dormant in its cradle: every foot down, the hull lowered, the work lights, furnace and bay out (`rest=1&dim=1`) | While it hasn't woken (`ph` 0) |
| `walker-team` | The holder's parts alone in white with their glow (`part=team`), every other surface depth only; one layer for every frame (the hull is the same in all of them), 640 px | Tinted to the holder's color (`walkerTint`, a little white kept in the hot middles) and laid over the frame, pulsing a little; no one's: dim Accord amber, 55% walking, 30% dormant |
| `walker-art.js` | `window.WALKER_ART`: the frames, the stride, and the marks in tiles from its middle (u ahead, v right): `exit` (the chute's foot), `stacks`, `crucible`, `deck` | The chute's foot glows in the holder's color as the next Warbot nears; smoke rises from the stacks while it walks (`walkerArtSmoke`) |

It loads only for a Walking Factory map (`ensureWalkerArt`, from `walkerGround`): the list, then every picture. In the
one-file build it's a bundle beside the page (`dist/walker-art.js`, `window.WALKER_BUNDLE`). Until the day frames are in
(or if they fail), the old drawing in code stands in. The ring, claim arc, countdown, CONTESTED and its name are drawn
in code over it (`walkerMarks`). To regenerate: change `b/walker.js`, run `tools/render_walker.sh` (about two minutes on
four cores), then `python3 tools/install_walker.py`; the concept renders were `view=hero` (the buildings' 57° camera,
with a crew and a Warbot on the line).

### The callsigns' special units (installed: the owner's picks, Dec 23 2026)

Contingency's four special units (`BOTS` with `special: true`; CONTINGENCY.md, Special units). Three looks were drawn for
each; **the owner picked** the Quartermaster's A "Breakwater", the Crucible's B "Furnace Sled", the Rainmaker's A "Rain
Gun" and the Landing Beacon's A "Lantern". The other looks stay in the scenes.

| Unit | Scene (`renderer/b/`) | Reads from above as |
|---|---|---|
| Quartermaster (COBALT) | `rob_quartermaster.js?v=a` | one tall ribbed wave of blue steel across the nose, ammo crates and Fuel drums behind it, a road roller at the tail |
| Crucible (RUBICON) | `rob_crucible.js?v=b` | a line of fire down a brick kiln, a toothed jaw at the front, a glowing warbot on the tray behind |
| Rainmaker (VIRIDIAN) | `rob_rainmaker.js?v=a` | a round teal tank in a coil of hose on two tracks, a long gun with a brass nozzle |
| Landing Beacon (TYRIAN) | `rob_beacon.js?v=a` | a violet lantern in two rings on a slim four-wheeled rover |

Top-down like the robots: 256 px, facing east, composed with `compose_any.py --b1 3.5 --b2 10 --glow 1.4`. Keys:
`<unit>@<team>-f0`…`f3` (+ morning, evening, night), `<unit>-brake`, `<unit>-boost`. `renderer/tools/render_special.sh`
(about five minutes a unit), then `python3 renderer/tools/install_special.py`. In the game (`js/contingency-units-ui.js`,
`SP_LOOK`: size, lamps, where each one's light sits) they are 1.08 to 1.12 tiles across; code draws what moves: the melt's
glow, metal flying into the jaw and the pour onto the tray, the jet, wet ground and dripping robots, the landing light
and its pods, and the reach rings. Swapping a look: render it, install it, and set its `SP_LOOK` line and its
`robot_overlays.py` line to where its lamps are.

### The Troop Carrier (installed: the owner's pick B, "Drover")

The Troop Carrier (`BOTS.carrier`, Dec 1 2026; built in a Barracks' vehicle bay). **The owner picked direction B,
"Drover"** from the concept sheet (below): a troop carrier, not an armored vehicle. It is the Freight Truck's Lancer
cab on a troop body: a covered bay on five hoops over two benches of four, eight rider lamps on the cover, and when
it's empty the cover rolled up against the cab so the benches show. Scene `renderer/b/carrier.js` (the concept's B,
reworked); rendered by `renderer/tools/render_carrier.sh` (about fifteen minutes on four cores), installed by
`python3 tools/install_carrier.py <out> [<game>/art]`. Top-down like the robots: 256 px, facing east, 10 world units
across (the vehicle about 8.6 long), composed with `compose_any.py --b1 3.5 --b2 10 --glow 1.4`.

**What changed from the concept** (the two weaknesses in the concept review):
- *Reading apart from the Freight Truck at game zoom.* One broad **team band down the middle of the cover's roof**
  (the truck shows two glowing lines along its edges) with the **eight rider lamps on the roof**, two rows of four
  either side of it; no light strips along the bay walls; the **six wheels evenly spaced** under their own arched
  fenders (the truck has a steer axle and a close rear pair half under long skirts); a **steel brush guard** across the
  nose and a **spare wheel** on the cab's back. At 40 px a tile it is a dark block with a colored stripe and amber
  dots; the truck is a pale ribbed flatbed with crates.
- *The tan cover was the desert's color.* The canvas is now **dark olive-gray** (`#4a4e43`, matte, the hoops showing
  as ribs, light grime): dark against the Rust and the snow, grayer and darker than the forest's greens.

| Key | What |
|---|---|
| `carrier@<team>-f0`…`f3` (+ morning, evening, night) | Driving with riders aboard: the cover shut, its lamps **unlit**; the tires roll a quarter tread block a frame (`carrierFrame`, by distance as `driveFrame`) |
| `carrier-open@<team>-f0`…`f3` (+ the same times) | Driving empty: the cover rolled up, the two benches of four and the tailgate's team stripe showing; also the three parked in a Barracks' bay (`u.parked`, 0.62 of the size) |
| `carrier-brake`, `carrier-boost` | Brake lamps, and dust off the rear wheels pulling away (`post/robot_overlays.py`) |
| `tod/shared/carrier-headlights` | A copy of `truck-headlights` (the same cab and lamps, drawn at the same size, `s × 0.9`) |

The rider count stays readable: the art's lamps are rendered dark (an amber lens in a socket) and the game lights one
for each rider aboard (`drawCarrierLamps`, js/render.js), from the tailgate forward a pair at a time, with a soft amber
halo that grows toward night. Their places, `CARRIER_LAMPS`, are the scene's `lamp0`..`lamp7` marks. The team color
on the roof band, the fenders' small strips and the tailgate stripe is recolored for the green and purple teams as the
other vehicles (`recolorArt`). Until the art has loaded (or if it fails) `drawCarrierCode` draws the old flat version.
The art goes in the `bots` bundle of the one-file build (`dist/art-bots.js`)
and its re-lit frames in `dist/tod-<time>.js`.

**Concepts (Dec 1 2026):** `renderer/b/carrier_concepts.js` models the three directions the owner chose from, in the
Lancer line: **A, Bastion**, a one-piece sloped APC hull with eight round roof hatches; **B, Drover**, the Freight
Truck's cab on a covered troop bay (chosen, and reworked as above); **C, Rhino**, a heavier six-wheel MRAP with the
riders' heads up through eight roof ports. Each has `load=0|1`, the four driving frames, the brake pass and a 3/4
`view=hero`. The sheet recommended A; the owner chose B (it's a troop carrier, not an armored vehicle).

### The Dam (installed)

The Dam map's walls are pictures since Dec 26 2026, made like the landmarks people made (Batch 32: `renderer/blend/made.py`, pieces
`dam-<way>` and `dam-<way>-burst`): old poured concrete, its lifts and joints stained and mossed, the road on its crest, a gatehouse, an intake tower on
the lake's side, three gates over a spillway, RESERVOIR 4 worn thin on its face, its ends run into the crags under broken rock; burst, two tiles of the middle gone, the
broken ends with their steel hanging out, blocks down the valley. One picture for each way a dam can face (`damWay`: `s`, `n`, `e`, `w`, and with three
colonies `ne`, `nw`), six tiles long (a five-tile wall draws it a little shorter; a three-tile breach draws its halves apart), by day only: the hour's
light is laid on in the game. Keys `lm-dam-*`, 12 pictures, and the rim of the basin each spillway has scoured (`dam-pool-<way>`, 6 small ones, a hole in the middle),
about 350 KB together, loaded only on that map (`ensureLandmarkArt`). Until they are in, the wall is
drawn from its corners as before.

One set of pictures serves every region: `DAM_LAND` (`js/dam.js`) has what each makes of it, and `damDressed` lays it into the picture once
(snow, ash, sand or dust on what lies flat, more or less moss, the broken rock at its ends in the color of the crags). A new region needs a row there.
The water in the basin is the region's own (`damPool`), and so are the flood's silt and the mud it leaves. Where the lakes are lava nothing runs over the
spillway, the basin is a scorched hollow, and what comes through the breach is lava that skins over, cracks and cools.

In code, looks only and still under reduced motion: moving water is a veil of threads or foam (`DAM_VEILS`, `damTint`) run on under a shape that stays where it
is (`DAM_FLOWS`, `damFlow`): `fall` down the three bays, `foam` over the basin, `jet` through the breach (thick with silt, white only on its crests).
Up to 12 cracks (`damCracks`, the same for a dam every time: a dark split, a lit lip, hairs, chips) spreading as it weakens, wet stains under them below half,
chips flying while it's hit, a strength bar while it's hurt, your order as a dashed outline (red: demolish; green: reinforce). `damGeo` has how a dam's
picture lies on its tiles: `at` puts a spot of the wall (along, across, high) on the screen and `skin` a spot on its face, the way the pictures have it (change one with the
other), and a dam on the slant is turned a little to the steps its tiles make on that map. The picture is laid on the ground whole (`damLow`), and the wall alone is
drawn again in front of who walks behind it (`damDraw`, cut to `damBody`). The flood and the lakebed are one small canvas a dam (`damSoak`, 16 px a tile,
worked out again only for the tiles that changed): silty water drawn out along its flow with a foaming front, then wet silt and puddles as it goes down, dark mud where the
lake was, drying to a faint stain.

### Weather (drawn in code; no images)

`js/weather.js`. **The Nov 2026 redraw (waiting for the owner's approval):** the haze, mist, dust and driven snow are
layers of soft noise (`wxTex`, from the war scars' `scarNoise`; `wxLayer` tiles one over the view as a pattern),
stretched along the wind and scrolling at different speeds, instead of round blobs: the sandstorm and blizzard a darker
body, lighter billows and fine bright streaks whipping past; the rain's mist banks and gusting sheets; the swamp fog's
slow banks and quicker wisps; the ashfall's smoke. Rain falls in three depths (a fine far haze of drops, the main fall,
a few big near streaks), heavier where a gust sheet passes; splashes throw a crown of droplets; lightning lights one part
of the sky most. Saver draws one layer of each and no far rain. Colors stay those of the old drawing.

### Electrified track (drawn in code over the rail art; the guideway is in the art since Batch 66)

The owner, Dec 2026: trains are electric (they run off the track's power), so the track should look powered, and read at
night. Of three looks tried in code (a center power rail, overhead catenary, a lit guideway, a third rail), the owner
chose **overhead catenary over a lit guideway**: drawn over the `rail-*` art, in code (`js/render.js`), in the
powered-realism style.
- **The guideway** (since [Batch 66](#batch-66-the-rail-track-a-colony-guideway-installed) part of the track art, its
  strip and curb lines tinted the owner's color; what follows is the code's drawing, kept while the art is not in; baked
  with the ground, `drawTrackPower`): a sleek dark bed in place of the sleepers (`#191d22`, its top
  `#272e36`, a soft shadow down-right, pale beveled edges, a dark panel joint every half tile), the two running rails
  redrawn polished (`#b9c4cc` on a dark seat, 0.18 of a tile either side of the middle, the gauge the trains run), and
  down the middle a recessed strip in the **owner's color** (a cold electric blue, `#7fe3ff`, for track with no owner),
  quiet by day. It follows each piece (straight, curve, tee, cross); on a **staircase of curves** (track laid on a
  diagonal) it runs straight from edge to edge as the trains glide (`railGlide`); it stops at a buffer and at a level
  crossing's road with a chrome end block and a small light. A Viaduct's deck carries it too.
- **The catenary** (drawn every frame over the trains and buildings, `drawCatenary`): a portal **gantry** right across a
  straight every third tile (two masts, `#353b41` with a pale cap, and a steel beam), a single mast and arm on the outside
  of a lone curve, on every third tile of a diagonal and at a buffer, none on junctions; a copper **contact wire**
  (`#2a2520` with a `#d0a468` glint) down the middle with fine droppers, hung from a white insulator at each gantry. It
  runs on over level crossings. The wire's, masts' and beams' **soft shadows** fall down-right on the ground (baked, with
  each mast's concrete footing). Far out the wire alone as a fine line, and none at the farthest zoom.
- **Moving light** (every frame, the track in view only): by day faint dashes of light flow along the strip (zoomed in).
  Each **train** rides on a glow in its owner's color; the strip brightens for two and a half tiles **ahead** of it with
  white **chevrons** running the way it goes, faster as it runs; the wire over it is lit, and its **pantograph** flickers
  with a flash and blue-white arcs while it runs.
- **Dusk and night** (as `TOD.state.lights` rises): the strip and the guideway's **two edges** (with the Batch 66 art, its curbs' light lines) glow in the owner's color,
  a lit channel, with a pale core (baked into the night glow map, `railGlowTile`, and crisp zoomed in); the contact wire
  glows thin and bright (`#e6f6ff`); a warm lamp on each mast (`#ffd8a0`); the feed under each Rail Station's platform, a
  pool of light; the pantograph's arcing lights the ground under it.
- **Signals** are fed from the catenary: a feeder from the head to the wire, an insulator where it meets it, and a small
  light in the owner's color at the post's foot. **Planned** track shows the guideway's edges as dashed pale-blue lines
  and the wire as a dashed copper line (dead until laid). Track **torn up by raiders** arcs at the cut ends (bolts and a
  small blue glow), dying away over 40 seconds. None of that light in a rail tunnel (under the rock) or where the Murmur
  put the lights out.
- **Rail tunnels** read through the rock, a touch and no more (`drawRailTunnel`, `railTunnelGlow`, both baked): by day a
  faint darker band over the bore with a pale cut line each side, and every fifth tile a small concrete vent-shaft cap
  with a dark grille (never at a portal); at dusk and night a dim dashed strip in the owner's color along the route
  with a soft halo (about half the open track's light, still a touch under the rock), a warm lamp (`#ffc878`) on each vent cap, and a lit header
  strip over each portal's mouth. Trains are drawn over the rock as on open track. Road tunnels already show their
  bore, roadway and lamps, so they keep their look.

The rail art was redrawn in Batch 66 with the guideway in it.

### Light pools (drawn in code; no image)

The glow buildings, blasts and robots throw on the ground at dusk and night (`lightPool` in `js/daynight.js`, one per
color, made once): light from a lamp above, so nearly white and hot in the middle, falling off as light from a height
does (1 / (1 + (r/r0)²)^1.5) through the color itself to a long faint tail, finely dithered so it never bands. It
replaced the tinted `art/tod/shared/light-pool.webp` (kept for `renderer/`'s mock-ups; no longer loaded). The street
lamps' own pools are still art (`streetlamp-*-pool`).

### Megastructures at night (drawn in code; no images)

The owner, Nov 25 2026: the megastructures stood dark beside a lit base, their night renders' lamps too dim. So at dusk
and night (as `TOD.state.lights` rises) each one but Arrival City (its own `cityLights`) gets, over its sprite
(`megaNight` in `js/render.js`):
- **A light layer**, made once per night image and colony color (`megaNightLayer`, 512 px, kept with the image) and laid
  on additively in one draw: the night art multiplied by itself three times (only its lamps and lit windows left) and
  bloomed (a 96 px and a 32 px copy scaled back up); the deck floodlit warm-white (`#ffd9a8`) from the middle of its pad
  (the day art, faded out toward the edge, at 34%); an LED strip in the owner's color around the pad's edge, with a soft
  glow. Only blending, no pixel reads, so it works on a page opened from a file.
- **Beacons** (`MEGA_LAMPS`: the pad's edge and each lamp as fractions of the sprite): red warning lights blinking slowly
  on the tall parts (the Lift's anchor and huts, the Ray's stacks and bore tower, the Deep Core's headframe, the Engine's
  rim, the Uplink's small dishes, the Lance's corner rigs and its muzzle, `lanceTipLight`, which turns with the gun);
  white floods on lamp heads; a lamp in the owner's color on the Dome's emitter and the Lift's anchor.
Their own lights stay as they were (the Lift's cable, the Uplink's rim, the Deep Core's shaft, the Engine's plume, the
Lance's charge glow, the Dome's shimmer). Knocked out or offline (`megaOut`) it is dark: its graded day art in place of
the lit night art (`drawMegaArt`), no layer, no pools, its Lift cable dim and unlit, and only its amber lamp blinking
(`drawMegaDark`). Their moving parts go dark with them (Nov 26 2026): the Sundering Ray's rams and plates and the Deep
Core's winding wheels are drawn through `drawMegaArt` too, so no lit night frames sit on a dark structure. A site is drawn as any site. Moving a lamp: change its `[u, v]` in `MEGA_LAMPS` (read off the night
render, 0..1 across and down).

### The nuclear missile (drawn in code; no images)

The owner, Nov 26 2026: longer and more rounded, like a modern ICBM, still menacing; painted in the Garrison look. It replaced
`markers/nuclear-missile.webp` (the old black-and-yellow rocket) and the missile baked into `nukesilo@T`: the Nuclear Silo
is now always drawn with its open shaft (`nukesilo-empty@T`) and the missile in code standing in it.
- **The sprite** (`icbmArt` in `js/render.js`, made once, 768 px square, nose to the right, kept as an art entry so
  `drawArt` grades it for morning, evening and night like any image): `ICBM.len` 1.85 tiles long, `ICBM.dia` 0.155 wide
  (12 : 1). Three stages, each a little narrower (radius 0.5, 0.47, 0.435 of its width), darker separation bands with
  rivet rows, a rounded ogive nose (about 1.9 calibers, blunt at the tip).
- **The Garrison look** (the owner's pick from the design sheet of six looks, Nov 26 2026; it replaced the first
  off-white, red-marked body): matte olive drab (`#5b6444`, bands `#363c2b`), a matte black re-entry body on the nose
  (`#1f2120`, its last tenth), a yellow live-warhead band (`#d8b326`) just behind it, white stencils (a serial block, a
  data plate, a small trefoil; `rgba(232,230,218,0.8)`), olive fins (two edge-on, one face-on), tan dust on its
  underside, heavier soot toward the base and a dark nozzle. Shaded as a cylinder lit from above (multiply), with only a
  faint sheen (it's matte) and a cool reflected rim below.
- **Readable on any ground**: olive on rust is the hardest pairing at 48 px a tile, so it has a slightly lighter rim
  (`rgba(196,206,150,0.3)`, a stroke following the profile just inside its lit edge) and a soft dark halo around the whole
  silhouette, fins included (blurred, about a screen pixel at normal zoom), under a fine dark outline. Checked on the
  Rust, Greenreach, the Polar Caps and Argos, by day and at night, in the Silo, at liftoff and falling.
- **Drawing it** (`drawIcbm`): turned to any angle, flipped so its lit side stays up and to the left; at night its day
  colors come back at 45% (floodlit by its Silo, then its own fire); `drawIcbmFlame` is its exhaust (three additive
  layers, a white-hot core, flickering) with a glow; re-entry adds a hot glow at the nose.
- **In the Silo** (`drawSiloIcbm`, `NSILO_HOLE`: the shaft's mouth in tiles from the square's middle): standing in the
  shaft, cut off at the mouth (the back half of the rim behind it, the front lip over it), falling into shadow down the
  shaft; armed, `ICBM_OUT` (24%) of it shows; it rises into place over `SILO_RISE`. During a strike, `drawNukeSiloAlarm`:
  four red beacons turning around the pad (a sweep of light each), the hatch rim flashing red faster toward liftoff, white
  steam (`steamPuff`) from four vents, and in the last 1.6 s fire and smoke out of the mouth as it shakes.
- **Climb and fall** (`drawNukeClimb`, `drawNukeFall`): see README (Nuclear race). Smoke puffs are laid every third of a
  tile of the climb (so the column has no gaps however fast it goes), white steam with gray smoke mixed in, drifting
  downwind as they age; the fall is a white-hot streak 7 tiles long behind it.

### The relay mast (Territories; borrowed art, a pass of its own later)

The masts of the Territories victory use the Uplink's image (`uplink`), drawn at 0.82 of its size with a ring in the
holder's color (`drawTerrMast` in `js/territories-ui.js`); a capture fills the ring. The borders (dotted survey pegs), the
tint, the names and the minimap diamonds are drawn in code. A picture of its own would be a slim lattice mast on a survey
stake's footing, clearly smaller and plainer than an Uplink: Pathfinder work, bone white and weathered, one amber lamp, no team color in the art.

### The minimap (drawn in code)

`minimapDetail` makes its picture at a few pixels a tile whenever the land, the borders or the roads change: the tile
colors softened, the relief (higher ground lit along its top-left edges, a little shade down-right), a pale line of surf
on every shore, the roads as fine light lines, each colony's border as a crisp line in its color over a lighter tint,
and the resources as small dots in their colors. Buildings have a dark rim and a lit top; the view is a thin white
frame with a dark edge and brighter corners.

### Wind, water, sky and the planet view (drawn in code; no images)

The owner's theme for these: the immense beauty of the planet, being torn apart by war. All of it is drawn in code
(`js/nature.js`, `js/menuplanet.js`) and none of it takes art of its own (the menu's planet wears the Contingency globe's), but these are the looks to keep if any of it is ever
redrawn as images:

- **Wind.** One wind for the whole map, blowing the way the clouds drift. Up close the trees and plants lean a few
  pixels downwind and shiver; gusts roll across them as waves. On the grass the gusts show as long crests of light
  (`255,248,214`) with the darker side of the grass (`58,54,40`) just upwind, rolling with the wind at about three tiles
  a second, faint enough that roads, buildings and robots read as before. A blast shoves the plants outward and sends a
  ring of flattened grass out from it.
- **Water.** By day: short horizontal flecks of sun on the ripples, warmer in the morning and evening, thickest toward
  the top of the view. At night: Argos as a soft glow with a broken column of light under it, the Ring's band as a long
  streak of glitter, a few stars; all of it fixed on the screen, as reflections are. On every shore a soft line of foam
  runs up and slides back (one unbroken line around every bend where the region has a soft shore: Soft shores, below).
- **Wet ground and frost.** After rain the land is a shade darker and cooler, roads glossy, puddles pale with the sky;
  at night lamps and lit buildings leave long streaks of their color on the wet ground. Frost is small white six-armed
  crystals and pale patches over a cool tint, creeping in from the hollows of a noise field at dawn (the old look; the natural land's is a
  film of ice from `land-frost`).
- **The night sky on the land.** The Ring's light is silver and faint, a little stronger on one side of the map; its tint
  and angle differ by planet (`NATFX.ring`). Auroras: green, sky blue and violet on the Polar Caps, violet and rose in the
  Bloom, pale blue and teal on Argos.
- **The planet view.** Past the map's edge, the map's own ground carries on, mirrored and faded into a haze in the biome's
  color (`NATFX.haze`: ochre for the Rust, gray-green for Greenreach, pale blue for the Polar Caps, near-black for Argos
  and the Hollow), thickening outward (the natural land has soft haze alone there: "Beyond the map" in its section); a soft dark line marks where the usable land ends. Zoomed right out the camera
  tilts a little and the far side is a little lost in haze.
- **The main menu: Corvane's system** (only what LORE.md has in the sky). Beside the card (across the top on a phone),
  Corvane glows orange-white with a breathing corona, a thin anamorphic streak and faint lens rings, flaring now and then.
  Ithaca I sits large and still, Corvane behind its left limb, turning west to east. It is the planet behind the space maps
  and has to stay so (since Dec 27 2026; `js/menuplanet-face.js`, the numbers those of `tools/ringsky/ringsky.py`): the same
  ground (`art/globe/ithaca-2048.webp`, 4096 where it is large) seen from 26 degrees north with the pole leaning right, sharp at
  the screen's own pixels, white clouds thinner over land with their shadows on it, a warm band where the day ends, the sun's
  glint on the seas, blue air thickening toward the limb and a thin bright edge of it (never a wide glow), and on the
  night side the colonies' lights along the coasts and in the territories' hearts (few in the Bloom, none on the ice). The war is down there, kept distant: small orange-white bursts in a few
  fronts near the lights, a red glow (and by day a smudge of smoke) where they fought, now and then a missile's thin
  line arcing between colonies and a brighter strike with a fading ring; after a few minutes on the menu, rarely, a
  nuclear blast (a white flash lighting the night side and the Ring, a pale ring spreading, an orange glow fading over
  half a minute). The Ring is the space maps' too: cream to pale coral, fine ringlets and clean gaps, 28 degrees from the
  equator, the planet's shadow across its far side; Argos going around, drawn sharp at the screen's own pixels, never soft
  like a glow (since Nov 26 2026: `mplMoonMap`, `mplMoonShade`):
  pale cool-gray highlands (about `#cdcac4` lit), darker brown-gray maria (about `#6a6866`, mostly on the face toward
  Ithaca I, as it's tidally locked), craters of every size with dark bowls and bright rims, a few young ones with rays;
  airless, so a hard terminator with crater walls catching the low light, a thin warm-white rim on the limb toward
  Corvane, and on the night side only a faint coral planetshine; the four vanguard Carriers as tiny white specks with a blinking light; ringfall streaking
  into the atmosphere; the Wren's speck and thruster trail coming in from the system's edge. A deep starfield (far stars
  and a faint nebula, nearer stars drifting a little), and a soft dark shade behind the card.

### The Walking Factory (drawn in code; no images)

The old Accord mobile works on its map (`SHAPE_PRESETS` walker) is drawn in code, in `js/walker.js` (`WALKER_LOOK`: its
sizes and colors). Straight down like the rest of the map, its stacks and crane standing up toward the camera:
weathered gray plate with rust streaks, old Accord yellow (`#d8b04a`: knees, crane, the Accord's ring-of-four mark), its
holder's color on its flanks (with hazard chevrons), corner lamps, stack bands and a pennant on the crane. Six legs in a
tripod gait, stepping by the tiles it has walked, their knees raised; a grating deck at the front where the robots
aboard stand (drawn under them), the works at the back, its line's ramp at the front glowing as the next Warbot nears;
its stacks smoke while it walks (not with reduced motion). The yard around it is a paler disc with two worn ruts of
footprints and the cradle's dashed pad in the middle. On top: the deck's ring (dashed in its holder's color; flashing
red and white when contested), the claim's arc in the claimant's color, the next Warbot's countdown arc, and THE
WALKING FACTORY with its state over it. A rendered sprite set (a walk cycle in eight headings) could replace it later.

### Radiation (drawn in code; one optional image)

Fallout zones and breached Reactors (README, Nuclear race, "Radiation"; `js/radfx.js`). All drawn in code:

| What | How it's drawn |
|---|---|
| A zone on the ground | The grass under it drained of color and dulled (a plain gray wash on Saver), a sickly green-yellow haze (`#96be28` to `#cee448`) thickest toward the rim and soft past it, a dark-backed dashed ring of `#def85c` on the edge, creeping round, and a small yellow-and-black trefoil on its north side close up. At night the haze adds light. |
| Motes | Small green-yellow and pale mint specks drifting up through the haze (more on High and Ultra, none on Saver). |
| A robot in a zone | A green glow around it, flickering, and specks rising off it. |
| The reactor ruin | The owner's Reactor art, grayed and darkened, its cooling stack cut off along a jagged line (a charred rim, bent rebar, a dark mouth), a hole torn in its dome, burns across the pad and pieces of the stack on it; a darker blue-gray copy fades in at night. While it's hot, the stack's mouth glows green and the dome's hole blue. |
| The light column | At night, over a hot ruin: a beam of light straight up from the stack, pale green-white at the bottom through green to blue, fading into the sky about 12 tiles up, with a wider soft halo (not on Saver) and its light on the ground around the ruin. |
| Minimap | A ringed green-yellow disc for each zone; a green dot for a hot ruin, gray for a cold one. |

`reactor-ruin@0` / `reactor-ruin@1` (optional, 512 px like the Reactor, same anchor): a painted ruin would replace the
code-made one by day; keep the broken stack's mouth near (160, 140) and the dome's hole near (302, 176) of the 512, where
the glows and the light column are drawn (`RADFX.stack`, `RADFX.dome`).

### The Campaigns hub pictures (`art/menu/`)

Each card on the main menu's Campaigns page has a 320×320 WebP shown at 160 px. **Contingency** (`contingency.webp`) is
Ithaca I from orbit, made from the Contingency globe's own picture (`art/globe/ithaca-2048.webp` and the clouds) with
the same top-left light, sea glint, blue limb and Argos beside it. **Missions** (`missions.webp`) is the tutorial's first
order: the Command Base on the red ground, a Worker and a dashed route to a glowing objective ring; **Co-op scenarios** (`coop.webp`) is
two Command Bases joined by a gold line with a crate on its way. Contingency's is made by `python3 tools/menu_icons.py . art/menu`, the other
two are the game itself with the marks drawn over it, `node tools/retake-pictures.js menu --install`. The Main Campaign's is a crop of `art/lore/ithaca.webp`.

### Taking the pictures of the game again (`tools/retake-pictures.js`, Dec 26 2026)

Most still pictures of the game's ground come from one script: the regions' (`art/lore/`), the Campaigns cards, the link preview
(`icons/og-image.jpg`), two cards in What's new (Titanium's and the land's), and the screenshots and the deposits' little pictures in the how-to-play guide
(`tools/guide/assets.json`). Run it when the land, the water, the plants, the deposits, the roads or the buildings are drawn anew.

- `node tools/retake-pictures.js` lists the pictures, by part, with each one's size and the most it may weigh.
- `node tools/retake-pictures.js guide-land` takes a part (or one picture, or several with commas) into `dist/retake/`, each with a sheet
  that shows the old one beside the new. **Look at every sheet**; then the same command with `--from --install` puts those very pictures in place.
- Each picture is a scene laid out in the script: a planet number, ground cleared, roads, robots, the hour, the dice. A picture that comes out wrong is
  repaired there, never by hand. The Missions menu shows the regions' pictures, so `guide-missions` comes after `regions-1` and `regions-2` are in place.
- A scene that shows a landmark says so (`landmark: true`), so that it can be found when those are redrawn. None does at present.

### The What's new pictures (`art/news/`)

The row of pictures over Play on the main menu (js/whatsnew.js) shows the newest five big additions, one 720×450 WebP
each, 70 KB at most, the same file for the large tile and the small ones. Each belongs to a card in js/news.js, whose
header says how a card is added, and is made from any screenshot of the game, photo mode's best (1400 px wide or more):

`node tools/news-card.js shot.png caves 60,45,1.5`

cuts it so that what matters (here 60% across and 45% down the screenshot, seen 1.5 times nearer) lies a little right of and
below the middle, writes `art/news/caves.webp`, and draws the menu's row with it as the newest, the second and an older
picture in `dist/news-card.jpg`. Look at that before you commit. What works:

- One subject, large: a building, a creature, one move of an army. A whole base turns to crumbs in a tile 180 px wide.
- Dark and calm at the top left, where the name stands (the tile shades it a little too). At night or at dusk reads best,
  with the lamps and the glow on the subject.
- The real game as it looks on High, at that moment: no interface, no lettering, no frame, nothing that isn't in it. (A few percent of light
  or color more or less, so five stand well side by side, is fine: the first five have that.)
- Unlike its neighbors in color, so the five tell apart at a glance.
- A narrow tile keeps the part a little right of the middle; `focus: '90% 50%'` on the card moves that.

`tools/help-coverage-test.js` checks each picture's size and weight, and names an old one to delete.

### The Special maps' pictures (`art/maps/`)

Each card on the Special tab of the map picker is one photograph of its map, an 800×450 WebP of 60 KB at most, named by the
map's `pic` in js/defs.js. (A Classic map's card draws its map in code: no picture.) For a new map, add a row to `CARDS` in
tools/map-cards.js, which says where on which planet, how many tiles across, at what hour, and what stands there: its helpers
put down buildings, roads, a corner of a colony, robots and an army with its trail. Then

`node tools/map-cards.js the-salt-mirror --png`

lands on the map in photo mode, sets the scene, waits until every picture is in, and writes `art/maps/the-salt-mirror.webp` and
the full 1600×900 picture beside it, to look at closely (delete that one after). `--row '{"hour":330,"wide":20}'` tries other
values without changing the row. Then open the picker and look at the card between its neighbors. What works:

- The one thing that sets the map apart, in the upper half and right of the middle: the shade, the name and the line cover the
  lower half, New the top left corner and the players the top right.
- 16 to 28 tiles across. A card is 280 px wide on a common screen, so wider than that a robot is a crumb.
- By day (`hour: 209`), unless the map is about the dark or a glow: the cards stand on navy, and a light one is seen first.
- The real game on High, as it looks at that moment. No names, rings or panels: the script leaves them out.
- Unlike its neighbors in color, so that they tell apart at a glance.

Take a map's picture again when its look changes. `tools/help-coverage-test.js` checks that each is there, its size and weight.

### The Colony at night menu background (`art/menu/colony-night.webp`)

The main menu's default backdrop (js/menucolony.js) is one 3840×2160 WebP (650 KB): the core of a big
colony around its Command Base at night, seen straight down, rendered by the game itself at night with its lights on, the
Command Base a little right of and above the middle and brightest there. The moving cars, trains, beacons and Airship are
drawn over it from `art/menu/colony-night.js`, which gives the tile grid (`ox`, `oy`, `tile` = 60 px, `RW`×`RH` tiles),
which tiles are road and rail, the beacons (x, y, color) and the core's center (`cx`, `cy`, where the view drifts
round). A new picture can replace it as long as it keeps that size and its roads and lines on that grid, or the
.js is remade with it; keep the edges dark enough for the title and the console to read (the menu shades them too).

### Batch 70: Uranium for every biome (installed)

The owner's pick, option B of three (Dec 22 2026). He had asked for the drawing in code back in place of Batch 57's
"Pitchblende outcrop" ("maybe we can stylize it a little but I liked how it looked... maybe do a per biome version of it...
so it fits in with the other resources' looks"), so this is that drawing in the other deposits' finish: a **low dark rock**
and a **plain upright fan of up to five bright lime shards**, the two greens in turn (`#7be22b`, `#b8ff6a`), on a faint
green glow. Not lumpy ore with many small crystals, which he turned down. The rock is a faceted slab like the Ore's, with
two chips; the shards are flat four-sided spikes. The rock stays dark and the green the same in every biome, so it reads
as Uranium anywhere; the biome only dusts the rock's upper-left shoulder and its foot, as Batch 64 does (rust sand and
pebbles, moss, ferns and a vine, snow, fallen leaves, dry tufts, slime and mud, ash and cinders, Bloom moss and caps,
sulfur crust, pale sand and shells).

- **Files** (256×256, one tile; 56 files, about 630 KB): `resources/uranium-<left>.webp` (the Desert's, and the fallback)
  and `biomes/<b>/uranium-<left>.webp`, for 4, 3, 2 and 1 Uranium left: one shard more than that, going from the outside
  in, each leaving a stump. Keys `uranium-<left>` and `uranium-<left>-<b>` (`depositSet`).
- **Light at night**: `resources/uranium-<left>-glow.webp` for every biome, but the Bloom and the Hollow have their own
  (`biomes/<b>/uranium-<left>-glow.webp`), their caps' light in it. A full lime: the pale green washed out white over the
  blue night. Laid over the deposit on screen (`drawResGlow`).
- **In the game** (`resArt`): picked by the tile's own region and by what is left in it (4 or more is the whole), at full
  size: it loses shards as it is dug instead of shrinking (`resArtScale`). Argos and the space maps draw the Desert's, as
  with the others. The Hollow's set is also what Hollowgate's caves draw, where all that map's Uranium lies. Without the images, the drawing in code (`drawResource`).
- **Made by** `renderer/tools/render_uranium.sh` (`renderer/b/deposits.js`, `?c=uranium&n=<left>&bio=<b>`, finished by
  `renderer/post/uranium_post.py`), then `renderer/tools/install_deposits.py`.

### Batch 76: Titanium for every biome (installed)

The owner's pick, option B of three (Dec 24 2026), for the Titanium switch (README, *Titanium*): a **low dark rock** with
**bright silver slabs** standing out of it at a slant, faceted like the other deposits. The silver is plain and pale, not violet like
Crystal's or brown like Stone's, and it is the brightest deposit by day. The rock stays dark in every biome, which only dusts its
shoulder and its foot, as Batches 64 and 70 do.

- **Pale ground**: where the ground is so light that silver would be lost on it, the rock is darker and the slabs a shade deeper
  (`PALE_GROUND` in the scene). So on the Polar Caps' snow (darkest), the Shoals' sand and the Steamwells' crust. The Cinderlands'
  ash is kept off the rock, which would be as gray as the ground. The Long Grass and Argos, pale too, were tried in the game and
  need no change of the silver.
- **Files** (256×256, one tile; 96 files, about 860 KB, of which a game loads its land's 8 and the Desert's 8, about 145 KB):
  `resources/titanium-<left>.webp` (the Desert's, and the fallback) and `biomes/<b>/titanium-<left>.webp`, for 4, 3, 2 and 1
  quarters left of its 240: a slab or two fewer each time, a stump where each stood. Every one has its own `-glow`, the bare metal
  in the moonlight: a soft white, never a lamp. Keys `titanium-<left>`, `titanium-<left>-glow`, and with `-<b>` (`titaniumSet` in
  `art/art-manifest.js`).
- **Argos and the space maps** have a set of their own, `biomes/lunar/`: the same slabs on a chunk of rock with silver veins across it
  and no dust. (The other deposits draw the Desert's there.) The Gray Sound has no Titanium.
- **In the game** (`resArt`): picked by the tile's own region and by what is left, at full size, as Uranium is. The pictures load only
  in a game with Titanium on (`ensureTiArt`; in the one-file copy they are a bundle beside it, `biome-titanium.js`). Without them, a
  drawing in code of the same look (`drawResource`).
- **On the minimap and in FIND**: silver (`#cddef6`), a dot in a solid ring as dark as its rock (`minimapDetail`), so it shows on snow
  and isn't a robot's dot or Stone's.
- **Made by** `renderer/tools/render_titanium.sh` (`renderer/b/deposits.js`, `?c=titanium&n=<left>&bio=<b>`, finished by
  `renderer/post/titanium_post.py`), then `renderer/tools/install_deposits.py`.

### Batch 69: the naval war, the Destroyer and the Coastal Battery (installed)

The owner's picks from three options each (Dec 21 2026): the Destroyer **A "Shard"** (sleek and faceted: a knife bow,
tumblehome sides in dark blue-gray, one faceted deckhouse with a dark bridge slit and a faceted mast, launch-cell hatches
and a team chevron on the foredeck, a low faceted gun house with one long slim barrel, a compact faceted laser box aft)
and the Coastal Battery **C "Rampart"** (a heavy two-tier fortress block on a buttressed sea wall, its sea face to the
front, a twin-barrel armored turret). Modeled in 3D (`renderer/b/destroyer.js`, `renderer/b/coastal.js`; the other
options are still in them, `?v=a|b|c`), rendered day and night by `renderer/tools/render_naval.sh`, finished by
`renderer/post/naval_fin.py` (bloom as the ships and the buildings, a 2× downsample, the hull's soft shadow, team masks)
and written as WebP by `renderer/tools/install_naval.py` (228 files, about 865 KB, with the re-lit sets: the night
renders, morning and evening graded from the day art as `tod_post.py` grades). The laser beam, the shells, their trails
and the splashes stay in code.

| Key | File | What, and how it's drawn |
|---|---|---|
| `destroyer@0`, `@1` (+ `tod/<time>/`) | `bots/`, 512×512 | The hull, straight down, bow east, 24 world units (2.4 tiles) across. `drawDestroyer` (from `drawShip`, over its wake): turned to its heading, over `destroyer-shadow` (the softened silhouette, 256 px, down-sun by s × 0.06, 0.09 at a third) |
| `destroyer-gun-0` … `-15` (+ `tod`) | `bots/`, 208×208 | The gun house by where it aims, 16 ways (0 east, clockwise, as `turretHead`), unturned, 0.975 tiles, centered on the hull's gun mark (`DESTROYER_ART.gun`, 0.52 tiles toward the bow, turned with the hull) |
| `destroyer-aa-0` … `-15` (+ `tod`) | `bots/`, 80×80 | The laser mount by where it last fired (or the bow), 0.375 tiles, on the aa mark (0.59 aft); its glow as it fires in code |
| `destroyer-flash` | `bots/`, 128×128 | The muzzle flash, 0.6 tiles, at the gun's muzzle point for its way (`DESTROYER_ART.muzzle`, fractions of the gun's frame), turned to the aim, faded over 0.15 s |
| `coastal@0`, `@1` (+ `tod`) | `buildings/`, 512×512 | The base, `B3D` at scale 1.45 (anchor [0.5, 0.615]); its site is the shared `site` art |
| `coastal-dmg@0`, `@1` | `buildings/` | The base battered, below 40% of its armor (graded at dusk and night) |
| `coastal-head-0` … `-15` (+ `tod`) | `buildings/` | The twin-barrel turret by aim, untinted, at the base's scale (`turretHead(owner, aim, 'coastal')`) |
| `coastal-flash-0` … `-15` | `buildings/` | The muzzle flash for each head direction, faded over 0.15 s (as `mortar-flash-K`) |

While a piece is missing the code draws a stand-in (`drawDestroyer`'s gray hull and turret, `drawCoastalHead`).

### Batch 74: the Machine Shop, and the icons of Titanium, Plate and Machine Parts (installed)

The owner's picks of Dec 24 2026, look B for each. All of it loads only in a game with **Titanium on** (`ADV_ART` and
`ensureAdvArt` in `js/render.js`; the one-file build's bundle `titanium-art.js`).

**The Machine Shop** (Build, Make, `E`) is the one with the robot arm: a roofless bay in the green of old lathes, a small
tin-roofed office at the back left, four machine cabinets along the back wall, and one big pale arm on a lit turntable, setting a brass
gear on a round table. A belt with gears and closed boxes runs along the front, the power kit and a bin of gears before it. The
team's color is on the light strips, the turntable's ring and the arm's strip. Scene `renderer/b/machshop.js`, on the Refit Works' camera
and pad (512 px, `B3D`); `renderer/tools/render_machshop.sh`, then `renderer/tools/install_machshop.py` (WebP, quality 88), then
`renderer/tools/machshop_swing.py` (the numbers that carry the arm from one pose to the next, `MSHOP.swing`).

| Key (+ `tod/<time>/`) | File in `buildings/` | What |
|---|---|---|
| `machineshop@0`, `@1` | `machine-shop@T` | The whole shop, the arm at rest over the gear. Also the picture in the Build menu and on its panel |
| `machineshop-base@0`, `@1` | `machine-shop-base@T` | The same without its arm |
| `machineshop-work-1` … `-11` | `machine-shop-work-K`, 390×390 | The arm alone with its shadow, from the table around to the belt, one set for every team; cropped to one square, so the manifest gives it a scale and an anchor of its own |

Drawn by `drawMshopArm` (`js/render.js`, `MSHOP`): the arm fits the gear for a few seconds, a weld's sparks at its claw
(`mshopSparks`), turns to the belt, sets a part down and turns back, about seven seconds a round. At the table the whole
picture is drawn; on its way, the shop without the arm and the arm's pose over it, its light strip drawn in the side's color
between the marks `strip0` and `strip1`. Between two poses the nearer one is drawn moved the rest of the way, so the arm turns
smoothly at any frame rate, and just off the table the whole picture fades into it, so its light doesn't jump after dark. It
stands where it stopped while the game is paused, without a Worker or goods, or with the store full; with less motion asked for
it rests at the table. There is no level 2, and as for the other factories its building site, its damage and its ruin are the
shared ones.

**The icons** are SVG, sharp at any size: `icon-titanium` (three pale bars), `icon-plate` (a blue riveted plate), `icon-mparts` (a
cog and a spring) in `art/icons/`. They show wherever a good's icon does (`.gi.<good>`, `applyGoodIcons`). Until they have loaded, the old
shapes in `style.css` stand in.

`tools/titanium-art-test.js` checks the lists, the files and the bundle.

### Batch 75: the Plate Mill (installed)

The owner's pick of Dec 24 2026, look B, **the big press**. Like the rest of Titanium's art ([Batch 74](#batch-74-the-machine-shop-and-the-icons-of-titanium-plate-and-machine-parts-installed))
it loads only in a game with **Titanium on**.

**The Plate Mill** (Build, Make, `P`): a four-column forging press in deep blue (Plate's color) with three pale cylinders on its
crown, over a real pit with a hazard-striped curb; on the die in the pit's open front a curved plate, glowing hot. Pale raw slabs on the left,
finished blue Plate on the right, a small cabin and a tank behind, the usual power kit. The team's color is on the light strips, the ring round
the middle cylinder and the beacons. Scene `renderer/b/platemill.js`, on the Refit Works' camera and pad (512 px, `B3D`);
`renderer/tools/render_platemill.sh`, then `renderer/tools/install_platemill.py` (WebP, quality 88), which prints the numbers below.

| Key (+ `tod/<time>/`) | File in `buildings/` | What |
|---|---|---|
| `platemill@0`, `@1` | `plate-mill@T` | The whole mill, the press up and its plate run out. Also the picture in the Build menu and on its panel |
| `platemill-bed@0`, `@1` | `plate-mill-bed@T` | The pit under the press, without the table: laid over the mill while the press works (all around the pit it is the mill's own picture, so its edges don't show) |
| `platemill-die` | `plate-mill-die` | The die table with its hot plate, one for every team |
| `platemill-ram` | `plate-mill-ram` | The press's ram down on the plate, its rods up into the crown, one for every team |

The last three are cropped to a square each, so the manifest gives each a scale and an anchor of its own.

Drawn by `millDraw` (`js/plate.js`, `MILL`): the table runs back under the press on its rails, the ram comes down on the plate three times,
the plate flaring for a moment as it lands, and the table runs out again, about seven seconds a round. The pieces are moved in code, not
played as frames, so the press is smooth at any zoom and costs three small pictures. It stands where it stopped while the game is paused, without a Worker, goods or
power, or with the store full; with less motion asked for, and further out than 14 px a tile, the whole picture is drawn. There is no level 2,
and as for the other factories its building site, its damage and its ruin are the shared ones. Tests: `tools/plate-mill-art-test.js` (the press) and
`tools/titanium-art-test.js` (the lists, the files and the bundle).

### Batch 77: armor on robots, and a building that runs by itself (drawn in code)

The owner's picks of Dec 24 2026, look B for the armor and look A for the building. Neither has a picture: both are drawn in code over the
art as it is, in a game with **Titanium on** (README, *Titanium*), and only read the game.

**Armor on a robot** is **a chest plate**: two pieces over the front deck in the side's own color with a pale edge and a dark outline, the gun
lying in the slot between them. `plateDraw` in `js/plate.js` draws it over the robot's art and the glow of its lamps,
for each of the six that wear Plate (Warbot, Bulwark, Torch, Skirmisher, Arc Caster, Railgunner) while any is left (`u.pl`), from 24 px a tile and in
full from 32. It must not read as a rank mark (chevrons, stars) or as a Bulwark's shield.
- **Its shape** is `PLATE_AT`: for each robot the corners of the left half, in parts of the picture's width from its middle, front to the right; the
  other half is its mirror image. **A robot whose picture changes at the front deck needs its corners measured again.**
- **Its light**: the sun stays at the upper left whichever way the robot turns, and `plateInk` grades the colors for the hour. The pale edge
  keeps most of its light after dark: it is what tells an armored robot from a bare one then, the plate being in the side's own color.
- **Kept as pictures** (`plateArt`, `PLATE_PICS`): one for each kind, color, 24 ways it turns, size and hour, made as it is first needed, 48 MB at
  most. When the light or the zoom moves on, four a frame are drawn anew and the other robots show the one before for a few frames.
- What is left of it is the short blue piece past the green of the health bar (`plateBar`).

**A building that runs by itself** (`selfRun`) has **a steel cog lying on its roof**, flat like the roof, with a hub and a shadow. `partsDraw` in
`js/parts.js` (`PARTS_COG`) draws it on each of the eleven that can, from 14 px a tile, never in photo mode.
- **It turns while the building works**, slowly, and stands where it stopped while the building does, while the game is paused (or a replay stopped)
  and with less motion asked for. It goes as fast as the game does. **In the last minute** of its last Machine Part (`partsLow`) it is gold, glows, and catches as it turns.
- **Its place** is `PARTS_COG.at`: the middle of a flat, still piece of roof in parts of the picture (scale 1.4, anchor [0.5, 0.615]), with a third number where
  that roof is small. **A building whose picture changes needs its place looked at again**; so does one that joins `PARTS.types`.
- **Clear of the marks over a building**: High or Low priority at the upper left, the hard hat (Work under fire) and the pause sign at the upper right, a
  Quarry's *out of boulders* at the top. Where the only flat roof is under the two at the upper right, they step aside for it (`PARTS_COG.aside`). A damaged
  building's health bar still crosses it on a Quarry and an Asphalt Plant.

`tools/titanium-art-test.js` checks that every robot that can wear Plate has its shape and every building that can run by itself its place, clear of
those marks, and when the two show.

**Beside the pictures** of Batches 74 to 76 the three goods keep a flat color each (`i.g.*`: Titanium `#dfe6f2`, Plate `#6f9bff`, Machine Parts
`#e2b04a`): crates, charts and the guide use them.

**Still wanted, no choice needed:** a Hauler's load of each of the three goods. (The cart that goes out with nobody in it: Batch 82.)

### The natural land: how it is drawn and made (Dec 26 2026)

Every region on land has natural ground, coasts, cliffs and rock, and realistic deposits, soil, oil, stalks and crops.
`js/land-look.js` paints it, `js/land-looks.js` holds one entry a biome, `js/land-water.js` does the water. All of it goes into the
baked map once; only what moves or glows costs anything a frame. **Judge everything in the game**, on its own ground, at 24 and 40 px a
tile first, then close up and at midnight; never from the picture alone.

**What makes it look natural.** A picture that comes around again gives the tiles away. So the pictures that repeat are calm and hold
nothing the eye can find twice, and everything large (drifts, depth, shallows, wind) is laid over them by the game from the place itself.
The ground is always quieter than what stands on it.

**Outlines.** The rules know square tiles; the drawing lays a natural outline through them.
- An edge wanders well under half a tile (`LAND.core`, `LAND.wander`; a biome's roughness is `amps`). The middle of a tile always shows
  what the tile is: a blocked one never looks open, or the other way around.
- Anything new that follows the land's edge uses that outline and never the tiles' squares: `landCut` in the baked ground, `landFirmPath`
  for something laid over the screen. A rectangle clipped together with it is wound the same way (negative height), or the two cancel out.
- Open ground is water, lava, chasm or flat (what the tide covers), each painted its own way inside the same outline. Lava has a broken
  black crust along its banks, lit from below. A chasm shows a rim, a wall going down and broken ledges in the dark below, never a flat
  color (`landDeep`, `landPit`), and nowhere is it lighter than the ground around it.
- A cliff that falls away to the north or the west shows no face from above. Its rim is bare rock with a dark line on the low side
  (`LAND.lip`, `landLip`), and it must be found at a glance at 32 px a tile. A drift must never look like one: where the two are mixed up,
  the drift gets calmer (`drift` in the biome's entry).
- An edge that goes down slantwise is a stair of tiles in the rules. It wanders more than a straight one (`LAND.stair`), or it runs like a ruled line.
- Light and shade that follow a height or a rim are worked out from the place alone, the same on every piece of the painter's work
  (8 x 8 tiles), whatever else the piece holds. Anything that is only drawn where a piece has something in it shows as a square.
- Caves and knolls follow the same outlines. Metal decks, hulls and plating keep their straight edges.
- A road tunnel's lid lies open to the sky, sunk between the crags, with a little broken rock come down over its sides, and its mouths show
  (`landRoof`). It must read as a way through at 24 px a tile by day; rock laid over it, however thin, hides it.

**A biome's entry** (`js/land-looks.js`): `step` (how much darker the ground is, for each level below the highest) with `lift` (brightness, which makes
up for the steps; pale ground clips to white much above 0.2), `drift` (how strongly the drifts show), `vary` (two faint tints in very large
patches, under a quarter strength), `flat` (wet sand: damp, drying, wet through), `foam` (the shore line by day and night), `mass` (how solid the
rock reads), `rockGain` (1.6 at most), `way` (ramps), `bed` (the disturbed ground under a deposit) and, where they need their own, `moon`. Its rock and
water on the small map: `LAND_MINI`.

| What | Made by (from `renderer/`, `PYTHONPATH=terrain python3 …`) |
| --- | --- |
| Ground, drift, crag, cliff, bits: The Rust, Greenreach | `terrain/land_look.py` |
| The same: Polar Caps, Emberwood, Long Grass, Shoals, Steamwells | `terrain/land_look_1.py` |
| The same: Blackwater, Cinderlands, Argos, Bloom, Hollow | `terrain/land_look_2.py` |
| Water, floats, ice, frost, the ground's and the water's glow, lava's life | `terrain/land_water.py` |
| Fertile soil | `terrain/land_soil.py` |
| Stone, Ore, Crystal | `b/land_deposits.js`, `post/land_deposits.py` (`tools/render_land_deposits.sh`, then `tools/install_land_deposits.py`) |
| Uranium, Titanium | `b/land_metals.js`, `post/land_metals.py` (`tools/render_land_metals.sh`, then `tools/install_land_metals.py`) |
| Stalks and energy crops | `cane/` (`cane.js`, `run.js`), `post/land_cane.py` |

Each takes an output folder, then the biomes, then the kinds; the head of the file says more. Save as WebP, method 6, alpha 90: ground and bits at
quality 84, cliff 82, crag 79, drift 76. **After changing a ground picture, make its drift again; after changing a drift, run `land_water.py`** for the
Hollow, the Bloom, Cinderlands (glow), Argos, the Polar Caps and Emberwood (frost), or the light no longer lies in the cracks.

**The ground.** Marks between an eighth and half a tile wide stay near 2 to 4 percent of its brightness, or it turns into snake skin from far out.
Snow is painted a little darker than it should look and `lift` brightens it; small flecks of blue on it read as open water. Each biome's rock is a
shape of its own, not a recolor: frost-split plates, worn blocks, heaped boulders, pitted limestone, stacked travertine, drowned boulders, basalt
columns, dripstone. The crag picture is 8 tiles across and would show as a grid on a broad massif: always draw rock with `landRock`, which lays
slabs from elsewhere in the picture over it, each in its own place and ending along its own cracks. A slab may be turned over along the light's way
(across the line from the north-west), never otherwise, or its light comes from the wrong side.

**Cliffs** are slices of the look's strip (`landSlice`), in one of four shades for the way each piece of the edge faces, and that also says where along
the strip it is cut. A piece narrower than `LAND.facet` that faces another way than both its neighbors takes their side (`landFacing`): on its own it is
an upright bar in the rock. Corners that turn step by step keep their steps.

**Water** must be taken for water at a glance, at 20 px a tile, at every hour and on the small map: darker and cooler than the ground beside it, with the
sky on it. A dry land's water is no exception (the Long Grass: dark blue-gray waterholes with a damp bank, never olive or straw).
- A pond of up to six tiles (`LAND.pond`) lies on one level, the one most of the ground beside its sides has (`landPonds`; a corner tile lower down never
  sinks it), and that ground goes all the way round it: no cliff crosses it or comes up out of it. It has the lakes' shore line, by day and by night, or it is lost.
  - Two tiles wide somewhere: the lakes' own outline, shore and foam, with a deep middle. A box of 2 x 2 or 2 x 3 gets bays and points of land (`landPondBays`); in any other shape each straight side of three tiles or more gets one of each, or it looks like a hat or a stair.
  - One tile wide all along (a pool, `landPool`): an outline of its own (`landPondCut`), a hollow for each tile, each side reaching out by chance. Hollows that meet
    side to side or at a corner are one water, never a row of puddles. It covers most of each of its tiles, for they are blocked.
  - What lies on the water ends at the shore as it is drawn, not at the tile's side: Argos and the Ring, mirrored in it at night, are cut there (`natWaterMask`, `js/nature.js`).
- The foam and the bright rim run along the shore as it is drawn (`landShore`), swell and die away, and never end hard or cross themselves.
- What floats (`land-float`) fits whole inside its cell of the picture, clear of the sides, or it is cut off straight (`floe` in `land_water.py`). On Ithaca I
  weed and lilies keep to rivers and ponds, off the open sea.
- A ford takes its stones and gravel from its region (`LAND.ford`: two colors a look; of `ford.webp` only the light and dark are used), lighter than the
  water, and its sides wander and thin out. Over lava the crust has closed (`landFlow`) and slabs lie on it.
- Flood season's water (`lakeSpate`) is the region's own water with silt in it. It joins the river, ends in a bent line on open ground and stops at rock and
  higher ground. Its warning has the same shape.
- Dry tidal flats lie a little paler than the marsh and the water at night (the last number of `moon`), for they are often the only way across.

**Ramps** have no picture. A ramp is the ground itself, worn into a slope: half-clear earth, two uneven tracks that fade out, crumbling sides, loose
stones at the head. `way` is `[earth, track, 1 or -1]`; -1 where worn earth is darker than the ground (Polar Caps, Shoals, Steamwells). Take the earth
from the biome's own soil and keep the two colors close: strong contrast between them looks like striped cloth. Every ramp must be found at 24 px a tile,
by day and by night.

**Night.** `LAND.moon` holds the moonlight on shores, rock, cliff edges and ramps, and how much more each higher level gets, so that high ground reads
lighter than low. It is faint, and there so that a player can read the land. The light of high ground lies on open ground alone, never on rock. The
night layer has 16 px a tile: no fine grain in it.

**The five deposits tell apart at a glance.** Ore is near-black rock with bright orange, Crystal violet, Uranium green, Titanium the *cool* one (pale
silver slabs with dark sides), Stone the broken, rounded boulders of the land's own rock: cream to gray, on Argos and the space maps (which use its set) a
neutral gray, never blue. The others keep their colors in every region; only the rock at the foot takes the region's touch.
- Stone is paler than its ground on dark ground and darker on pale ground (`TONE` in `post/land_deposits.py`, and `AGAIN` for what that left too warm or too flat:
  Argos' and the Shoals' were toned once more from the finished pictures, `--again`). Each boulder has a lit side and a dark one. No Ore fills its tile as a square.
- Where the land itself is orange, Ore must part from it by more than its color. Emberwood's lies in a black patch of its own, wider from far out (`bed`, its fifth
  number), and its veins are a bright amber, paler than any red or orange crown, on blacker rock (`VEIN` in `post/land_deposits.py`). Judge it at 24 px a tile among the trees.
- Uranium stands from several places in black rock: one fan reads as a plant. Titanium is three broad slabs, one clearly the tallest; thin ones turn into stripes.
- None sits exactly in its tile (`landShift`, `landSize`: from its place on the map, never from the game's dice).
- Things that glow by themselves breathe; moonlight (Stone, Titanium) holds still.

**Below ground** no sand, snow or fern lies around a deposit: caves and The Underway draw Argos' set, the one whose stones lie bare, fetched when the view first
goes down (`landBare`; in the one-file game `land-bare.js`). A single pillar of rock is a standing stone of the cave's own rock with a lit and a dark side
(`landPillarPic`), never a square tile of wall. Pillars and what lies on the floor are painted row by row from the back to the front (`ugPaintAs`), so that a pillar's
top stands before the deposit behind it.

**Soil, oil, stalks, crops.** Soil is dark and brown with furrows running across, for that is how players know it, and lets a little of the ground through
(`LAND_SOIL.thin`); what lies in the furrows is the region's own. A field beside a crag runs on under it (`landSoilAt`), for the crag stands back from its tile's
side here and there and a bare strip with a straight edge would show. No soil lies on a cliff's brink, its wall or the rubble at its foot (`landBrink`): stripes running
on over a cliff hide it. The Grand Canyon's meadow is tufts of grass over the soil (`landMeadow`), and ends at the drawn foot of the cliffs. Oil has no picture:
`js/land-seep.js` works each seep out as thick wet crude, black in its body from 24 px a tile on, with no outline and no straight side. It ends where the drawn shore,
rock, cliff or ramp begins, runs down over the bare rock of a rim where it lies on two levels (`landOiled`), lies over the light picture (dust and shade would turn it gray), leaves a stain only round tiles that still hold oil, and is the same
thin film on the plates of The Graveyard as on a station's deck. Stalks may shift in tone (`LAND_CANE.tone`) but stay blue-green and lighter than trees. A ripe
crop carries a head of rose-red pods about a quarter of a tile across, so that it is told from a nearly ripe one by day at 24 px.

**Where two regions meet** the ground changes over in patches and tongues (`landMeet`), never a straight fade; rock changes from crag to crag; only water
fades. Close up (64 px a tile and more) the border breaks into ragged crumbs (`landGrains`), for the mask it is made of is coarse and would show as
blurry squares. Plants, stones and beds follow the ground drawn there. **Ground a game changes** grows in soft patches (`landPatches`, `landGrown`): never lay a square
fill over it. War scars are part of the ground and lie under cliffs, ramps, water and light. `js/land-scar.js` paints them: scorched ground is the ground itself made
darker (multiplied, never a brown laid over it), as one soft field across all its tiles; a crater or a shell hole shows the region's own earth (`LAND_SCAR.look`).

**What lies on the land** follows its own line too, never its tiles. After rain a road shines as far as its own piece reaches (`natWetGround`); a bridge's shadow is a
few soft strokes along its deck, around a bend with it (`bridgeShade`). What is drawn over the baked map each frame (a planned or unfinished road or track) is not
darkened with it: draw it through `withTod`, or it lies in daylight at night.

**Beyond the map** lies nothing to look at: the edge's own colors in soft patches that thin into plain air within `NAT_FAR.reach` tiles, as wide as the screen
is (`natFarPic`, `js/nature.js`). No mirror image, no roads or landmarks, no black. A patch shows only where the map's edge is of its kind (a river runs on a
little way; no island lies off a sea's edge, no dark pool off dry land), rock hardly shows, and clouds cast no shadow there (`AMB.cloud.past`): on plain air every dark
patch is a smudge of smoke. The air has a color for each region (`NAT_FAR.air`), a little dimmer than its ground and as warm or cold: pale over snow, never a dull gray.

**The small map** has colors of its own for rock and water (`LAND_MINI`, `js/land-ready.js`). Rock, ground and water stay at least 15 apart there (the
distance between their colors, CIE Lab), most of them over 25; a new ground color is checked against both.

**Long shadows** at dusk come only from what stands up. A plant's picture that lies flat (a hot pool, a crust) is listed in `LAND_LOW` (`js/land-look.js`).

**Costs.** Code that reads the baked map (`R.map`) calls `landShown` for that place first. One changed tile repaints the pieces near it, and the 8 x 8 blocks it lies in are worked out again once nothing has changed in them for `LAND.quiet` ms (`landDue`; till then the changed pieces lie over them, and it looks the same), at once where water or lava has another shape; many at once go
through `landMany`, a few a frame. Large pictures of regions away from the view are let go, and those of a region coming near are made ahead.

### The realistic plants (Dec 26 2026; the owner's yes the same day)

Eighteen of the decorative plants look like real ones seen from above. **Sown from Earth:** Emberwood 1 (red maple), 2 (yellow birches), 3 (brown oak) and
6 (crimson barberry), Greenreach 3 (dark tree), 4 (pale tree) and 5 (mossy log), the Shoals 6 (sword fern). **Native:** all six of The Bloom with their glows, the
Cinderlands 4 (ember flower), Blackwater 4 (bush on stilt roots) and 6 (red-podded plant), the Shoals 3 (great star-leaf). They stand in both looks of the land.

**For all of them:**
- 256 x 256, see-through, the sun from the upper left, the shadow to the lower right and part of the picture, the foot at the same spot as the plant before
  it, and at most about 1.5 times that one's bytes.
- **Judge it in the game first**, on the region's own ground, several together, at 24 to 60 px a tile, and only then close up.
- **Quieter than any deposit or robot.** By day the brightest twentieth of an Earth plant stays at or below about 160 of 255; no pink, no pure yellow, no orange near Ore's.
- **Fewer, bigger parts** of clearly different size, with a light side and a dark side: fine detail alone turns to noise from far out.
- The game never turns or mirrors a plant: no even rings, no evenly spaced dots, no odd one-off mark, for each comes back on every tile.
- Uneven growth, a few dead, torn or eaten leaves, dark insides; no outlines and no plastic shine.
- **By night** only the parts that would glow do (lips, ribs, berries, a thin edge), in one family of color, below Crystal and no brighter than Ore, measured in a
  night picture of the game: the game lays the glow over the dimmed day picture and lets it pulse.

**Earth plants:** `python3 plants_real_earth.py <outDir> [name ...] [quick]` in `renderer/terrain/`, then `python3 plants_real_earth.py install <outDir>`; the light, leaves and wood are
in `plants_real_light.py`. A tree is a crown of separate boughs with gaps between them, made of thousands of small leaves, never one ball of big ones. Each plant sets how
dark (`op`) and how soft (`soft`) its shadow is. Install `cwebp` first (Debian's `webp`): plain WebP saving turns gold leaves beside dark gaps gray. `MOST` holds each file's size limit.

**Native plants:** `python3 plants_real_native.py <outDir> [names] spp=324` (one to three minutes a plant; `spp=49` for a quick look), then copy them to
`art/biomes/<biome>/plant-<n>.webp` and `-glow.webp`. Fine meshes, lit by a small path tracer (`plants_real_studio.py`, `plants_real_trace.c`; it needs scipy and a C
compiler); day and glow come out of the same pass. Each is based on a real living thing (toadstool, pipe sponge, sundew, winter cherry, coleus, pitcher plant,
mangrove, giant taro), named in its note in the script. `NIGHT` holds how strongly each glows.

### The natural land's pictures: how they load and are bundled (Dec 26 2026)

The look that is on for everyone in the twelve biomes on land (README, "The natural land"). To see the old one for comparing,
open the page with `?oldland`. The old pictures stay in the repository: `?oldland` draws them, and The Graveyard does. The Gray Sound,
Under the Ice, The Sunlit Reef, The Geode, The Salt Mirror and Stormhold have ground of their own.

| Files, in `art/biomes/<b>/` | What for | Fetched |
| --- | --- | --- |
| `land-ground`, `-drift`, `-crag`, `-cliff`, `-bits` (small things lying about) and `-water`; where a biome has them also `-float` (what drifts on its water), `-frost`, `-ice`, `-glow` and `-water-glow` (light at night), `-lava-life` | the land itself | with the biome's map |
| `boulder-<1..3>`, `ore-<1..3>`, `crystal-<1..3>`, with `-glow` (light at night) and `-rich` (the glints of a rich one); the Desert's are in `art/resources/` | Stone, Ore and Crystal, three shapes of each | with the biome's map |
| `uranium-<left>-<1..3>`, `titanium-<left>-<1..3>`, with `-glow` | the metals, three shapes, with 4, 3, 2 or 1 quarters left | only on a map that has the metal, and only the stages lying in it now: the next one is sent for when digging gets there |

- **To replace a picture**, save the new one under the same name. A new kind of file `land-<name>.webp` has to be
  asked for by the code as well: one line, `landMore('<kind>', '<name>', ['jungle', …])`, beside the code that draws it (the
  comment at the top of `js/land-ready.js` has the three steps). It is then fetched, waited for and painted in like the
  others. (Those there are: `landArt` in `js/land-look.js`, `js/land-water.js`; the deposits: `landResSet` and
  `LAND_METAL_ART` in `art/art-manifest.js`.)
- **After replacing one, run `python3 tools/land-small.py`** and commit `js/land-small.js` with it. That is one sheet with a very small copy of each picture the land
  can't do without (the ground 112 pixels a side, rock 96, soil 72, water and drifts 48, a quarter of the cliffs' strip, plants 36, one shape of each deposit 40, frost 64; 251 KB in
  all). It comes with the code, so it is there before anything is fetched, and stands in until the picture itself is in: a map opens in its own look at once,
  only softer. `--check` says whether the sheet is up to date, `--see sheet.png` saves it to look at.
- **If one is missing** nothing breaks: its small copy stands in for the whole game, or another of the
  three shapes, and the browser's console says which file it was.
- **The one-file game** (`node tools/build-single.js`) writes them beside the page, each loaded only with its biome:
  `land-<b>.js` (`LAND_DATA`: the land and the Stone, Ore and Crystal, 1.2 to 2.4 MB), `metal-<uranium|titanium>-<b>-<left>.js`
  (`METAL_DATA`: one stage, about 0.2 MB) and `biome-<b>-old.js` (the old ground and deposits, 0.3 to 0.5 MB, asked for only by The
  Graveyard or with the look off). A biome's new ground is in `biome-<b>.js` with its plants, because the menus' pictures of the
  biomes show it; the Desert's is in `art-other.js`. The build takes every `land-*.webp` it
  finds, and the deposits from the lists above.
- **Offline play** needs nothing added: `sw.js` keeps whatever the page has fetched.
- **The size matters**: a biome's first game downloads 1.4 to 2.2 MB of the biome's own pictures (0.4 to 1.1 MB before). A start
  waits 2.6 seconds at most for them (then the painting, a second or so; on a slow machine more), and begins with the small copies where they
  aren't in: they take the place of these a region at a time.

### Not swappable yet (ask Claude Code if you want these)

- Logo
- Laser beams, the white blast flash and the Pulse Turret's glow (the other effects are in Batch 15)
- The work animations: a builder's weld, repairing, paving, loading a crate, and the gathering moves (scything Reedcane
  and Bloom veins, drilling Ore and Uranium, hammering boulders and rock faces, the Crystal cutting beam, an Agribot
  picking and planting) are drawn in code, with the tool on a drawn arm (`drawToolArm`: a heavy upper arm with its
  hydraulic ram, a lighter forearm, bolted joints, its shadow). The tool heads are small sprites made once in code
  (`workTool`, `WORK_TOOLS`: the scythe blade, the drill head and bit, the hammer head, the gripper's palm, the welding
  torch, the repair wrench, the screed bar (workers spread concrete with it; the Paver drags it as a heated screed over its asphalt, with a glowing seam of hot mix and spitting flecks); 64 px, straight down, lit from the top left), so painted ones could replace
  them one for one (same keys, pointing +x). Sparks are short hot streaks that cool from white to orange (`workSpark`);
  a weld's sparks fall and skip off the ground. Repairing (a Worker repairing a building) works one spot, then moves around;
  a Worker's load is small steel-framed crates with the good's color on the lid (`goodsCrate`), and when it picks one up
  or sets it down its arm lifts the crate on or off (`drawHaulMove`, watched from `carry` alone, nothing kept in S). The
  chips, dust, motes and glints stay code-drawn
- App icon: its source is `icons/icon.svg` (the planet, ring and T in flat colors). To change it, replace the PNGs in `icons/` (`icon-192.png`, `icon-512.png`, `icon-1024.png`,
  `apple-touch-icon.png` at 180×180 and `favicon-32.png`), all square and opaque
- 3D buildings: the set from Claude Design is installed (harvester, quarry, mine, tap, smelter, fab, foundry, depot,
  grower, site, outpost@0/@1), and so is the second set (charger, farm, pump, refinery, kiln, tarworks, roadworks,
  ramp). They use `B3D(...)` in `art/art-manifest.js`: scale 1.4 and anchor [0.5, 0.615], the center of the pad's top
  surface. New buildings in the same style can use the same helper
- All six robots now drive with Batch 8 frames (`worker`, `warbot`, `hauler`, `agribot`, `paver`, `truck`, each
  `@0/@1-f0…f3` plus `-brake` and `-boost`, stored as WebP in `art/bots/` and listed with `driveSet()`); the hauler's
  crates are drawn on its bed. The military buildings, the 3D Command Base, the Repair Bay (`repair`) and the nuclear
  set (`reactor`, `nukesilo@0/@1`, the `nuke-blast` 6×4 sprite sheet and `nuke-scorch`) are
  installed too. Any robot can use this pattern: `<type>@<team>-f0…f3` driving frames (played by distance driven), `<type>-brake` and
  `<type>-boost` overlays, and `shadow: true` in the manifest when the art has no shadow of its own.
  Installed since: the Batch 14 defenses, streetlamps (`streetlamp-road`/`-asphalt`, `-lit`, `-pool`) and the Pulse
  Turret's `fx-pulse-laser` and `fx-pulse-hit`. Rendered here with `renderer/` and installed: the **3D Pulse
  Turret** (`turret@0/@1` base and `turret-head-0…15@0/@1`, anchor [0.5, 0.615], scale 1.4, every time of day) with
  its charge-up sheets (`turret-charge-0…15`, 8 frames each) and barrel tips (`PULSE_MUZZLES` in `art/emitters.js`);
  the electrified **Walls and Gates** (`renderer/walls`: `wall-post`, `wall-n/e/s/w`, `wall-hub-ew/ns`,
  `gate-ew/ns-closed/open`, each `@0/@1` with six spark frames, every time of day); the **Viaduct's abutment**
  (`viaduct-abut-w/e/n/s`, the bridge scene's `abut-*` piece); and the working loops of the **Oil Pump**
  (`pump-base` plus `pump-work-0…7`, re-lit too), **Refinery** and **Smelter** (`refinery-work-`, `smelter-work-0…7`,
  light).
  Installed from the Fuel update: the **Tanker** (`tanker@0/@1-f0…f3`, `-brake`, `-boost`, time-of-day frames and
  `tanker-headlights`), the **Generator** (`generator`, time-of-day versions and the working loop `generator-work-0…7`,
  played at 8 fps while it runs; any building with `<type>-work-0…7` art gets the same), new **Freight Truck** frames
  with exhaust stacks, and the diesel smoke sheets (`fx-exhaust`, `fx-exhaust-heavy`, listed as `smoke-exhaust` and
  `smoke-exhaust-heavy`). Smoke points live in `art/emitters.js`: `EXHAUST_POINTS` (truck, tanker, Road Train stack
  tips) and `BUILDING_EMITTERS` (chimneys and vents, from the animation brief's `building-emitters.json`). Smoke and
  black smoke and steam use the exhaust sheets for now; flame, sparks and dust points wait for their own sheets.
  Rendered here with `renderer/`: the **pipe pieces** (`art/pipes/pipe-straight`, `-corner`, `-tee`, `-cross`,
  `-end`, `-raised`: redrawn in Batch 78; the game picks the piece from the pipe's neighbors, and uses the raised one
  where the pipe crosses a road, track or water) and the
  **fuel blast** (`fx-fuel-blast`, 16 frames in a 4 x 4 grid from `renderer/fx/fuelblast.py`, played over 1.15 s
  and scaled to the blast). Still to make: `oil-scorch` (the blast leaves the ordinary scorch mark for now).
  Rendered here for the oil blocs: the **Fuel Tank** (`fueltank@0/@1`, every time of day, from `renderer/b/fueltank.js`
  with eight lines in `renderer/jobs.txt`, accent `#ff9a3c`): three domed tanks with crude-stained feet in a concrete
  bund with hazard stripes, a catwalk between the two big roofs, a pipe manifold along the front into a small pump
  house, and the powered-realism layer (team bands around each tank, roof beacons, a bund strip, a floodlight, a
  junction box and conduit). `B3D(...)` like the other buildings; re-render with `python3 tools/rerender.py 'fueltank'`.
  **Renderer:** the three.js renderer that made all the 3D art is in `renderer/` (see `renderer/RENDERER.md`), so new
  sprites can be rendered in the same style right here.
  **Design system:** the Terrafall design system for making new art lives at
  https://claude.ai/artifact/GAdLBz6kefeJeTRz57TTV7 (it can be added to the Claude Code chat so art is designed there).
  Still missing: resource `oil` (a seep is drawn in code, Batch 20), markers `rally` and `oneway` (`missile` came in Batch 65), and the 12 goods icons

### Tips

- Make the Worker and Command Base first, then check them in the game before doing the rest. It's much easier
  to adjust angle, lighting and scale with two assets than with twenty.
- If a building looks too small or too big in the game, change its `scale` in the manifest rather than
  re-exporting. `scale: 1.2` draws it 20% larger.
- Stalks show how far they've grown back (stumps, then canes a joint at a time, then ripe: Batch 34); Ore and Crystal
  shrink a little as they are mined out.


### Deer and wildebeest

The Greenreach and Emberwood deer use white-tailed deer proportions, with a slender neck,
tapered face, pale underside to the tail and antlers on some adults. Long Grass wildebeest
have a deeper chest, a back that slopes toward the rump, a dark mane and short shoulder bands.
Both use jointed legs for their walk and run. Their horns, antlers and coats follow the scene lighting.
The rendered sheets are Batch 71; these are the code shapes drawn until they load.

### Steamwells (geothermal basin)

Steamwells uses pale limestone, sulfur ochre, and turquoise and sage mineral water. The
terraces have bright carbonate lips and darker seams, with the same upper-left lighting as the
other terrain. The 512 px textures tile seamlessly. The six centered transparent scenery sprites
show baths, stacked pools, a geyser cone, a dry sulfur shelf and vents. The geyser and vents use
the same tile offsets for their animated steam. The Sky islands use layered limestone canyon art.
On the natural land look the baths, the stacked pools and the vents' eyes have fallen dry: `landDry` (`js/land-look.js`) turns
whatever is blue or green in those sprites to cream, sulfur and rust with cracks in it (plates of all sizes, no two alike: cracks at even steps look like a chessboard), once, as the picture is first drawn. Nothing
that may be walked on or built on shows open water there: the only blue on Steamwells is water that blocks.
The bison are rendered sheets (Batch 71); the code shapes in `js/wildlife.js`, drawn until they load, have a tall shoulder hump, a low bearded head and short
upswept horns. Those shapes carry the silhouette at game zoom. The fur accents appear only closer in.

Regenerate the WebP set with
`python renderer/terrain/terrain_springs.py art/biomes/springs` using the renderer's Python environment.


### The Shoals (tropical coasts) and lava motion

The Shoals' tropical sand has warm ripples and pale coral grit. Two rendered palm silhouettes, broadleaf
plants and low shoreline vegetation use the same camera and light as the other biome sprites.
Warm sand shows through turquoise reef shallows. Seagulls have white bodies and dark wing tips.
Small waves drift across open water. Fish, dolphins, and whale blows are canvas
scenery, with water ripples and muted silhouettes at night. Lava moves: see Batch 46 (living lava).

Generate the Shoals' (tropical) WebP assets with
`python renderer/terrain/terrain_tropical.py art/biomes/tropical`.


### Soft shores (drawn in code; no images)

Since Dec 24 2026 three regions meet their water in one soft band, with no line and no square edge in it (`js/render.js`,
"Soft shores"; the band's colors and width are the region's `shore` in `BIOME_LOOK`):

| Region | The band, from the land out | Width (tiles) |
|---|---|---|
| The Shoals (`tropical`) | pale coral sand `220,220,167`, light green `161,215,180`, turquoise `60,201,184`, then the reef water | 0.60 to 0.86 |
| Blackwater (`swamp`) | dark mud `40,40,24`, olive `46,50,31`, then the black water | 0.32 to 0.56 |
| The Rust (`desert`) | wet sand `124,82,50`, darker `102,82,62`, then the river's blue | 0.26 to 0.42 |

What it repaired: the Shoals' shallows were a straight fade from each side of a tile that touched land, so a tile with land
only at its corner stayed deep blue, a hard square in the sea; Blackwater and the Rust wore every region's pale aqua line
(`159,217,208`) beside the foam, two lines along the water, and on the Rust's orange that line looked like a green seam.

- **The band** is worked out from how far each point of the water is from the land, the rounded corners (`shoreRounds`,
  `SHORE_R` 0.42) included, so it goes around every bend and runs on from tile to tile. Its width wanders a little along the
  shore. It is part of the baked ground, so it is the same at every zoom.
- **The foam** (`natSoftShore` in `js/nature.js`) is one thin line that follows the same bends, a little nearer the land or
  further out as it runs up and slides back. It goes around the foot of a cliff that falls into the water.
- **A new shore** for another region: give its look a `shore`, `depth` (narrowest and widest, in tiles) and `ramp` (how far
  across the band, then red, green, blue, strength). Take the first colors from the region's own wet ground, never a line
  lighter than both the land and the water, and let the last fade to nothing. The regions without one keep the pale line.
- **Several regions on one map** (`shoreSoft`): a tile wears the band only where the land across the shore has one too, so
  on Ithaca I, whose sea is the Rust's, the Bloom's and the springs' coasts keep the pale line.
- **The Grand Canyon's meadows** (`meadowLay`, `paintMeadow`) fade the same way: the green of the watered floor is blended
  from tile to tile, where each tile was a square of its own green along the river.


### Wildlife silhouettes

Deer have a high, slender neck, articulated legs, pale rump and occasional branching antlers. Wildebeest have
a heavy shoulder, lower rump, mane, hooked horns and dark hooves. Their rendered sheets are Batch 71; the shapes in
`js/wildlife.js` stand in until they load. Blackwater alligators have low gray-olive bodies, broad rounded snouts, paired rows of
raised scutes and muscular tails. Short legs and splayed feet carry each step; in the water only the snout, eyes, back and tail crest show (Batch 72). The Bloom’s fauna shares
dark plum plates, warm amber eyes and soft rose highlights. Six-legged hinge-backs open overlapping
plates along a warm seam. Switchtails balance on hooked feet with two flexing tails and raised sensory vanes.
Sailwings bank on ribbed membranes around a narrow body. The hinge-back also uses this art in the Hollow.
The Hollow’s sailwing has a pale body, a thin line of cartilage and translucent violet membranes with
scalloped edges. Its blind crawler has overlapping bone-colored plates, hooked legs and long feelers.
Shoals crabs have red shells, broad pincers and four pairs of walking legs. Their body faces across
the direction of travel during a sidestep.
Red foxes have dark shins, sharp ears and a long white-tipped brush. Arctic foxes have a deeper coat,
shorter muzzles and rounded ears. Geese carry a white cheek patch in both poses, with a long neck stretched
forward in flight and a widening wake on the water. Turtle shells have a domed profile, a pale rim and
separate scutes. Cinderlands ash beetles have six legs and a warm seam between dark wing cases. (The songbirds, snowbirds, hawks, vultures, owls and geese in
flight, the hinge-back and the ash beetle are rendered sprites now: Batch 60; nearly all the rest followed in Batch 61 and the heron in
Batch 63, all but the frog and the unused bat; these shapes are their fallback.) Ember moths
have charcoal forewings, rust-colored hindwings and bright bands that flicker as they flap.

Blackwater herons fold an S-shaped neck while wading and extend it in a fishing strike. In flight,
the neck tucks in and the feet trail behind broad wings. Woodland owls have feather tufts and darker
facial discs. Snowy owls have round heads and barred pale feathers. Both use the same positions for
their eyes and eyeshine as they scan. Rock lizards have a low, sand-colored body, splayed toes and
a tapering tail that swings through their darting gait.

The dolphin’s pitch follows its leap, with a swept dorsal fin, moving flukes and a splash fixed
where it reenters the water. Gulls have gray mantles, black primaries and white wingtip spots.
They bank while flying and pull their wings in as they approach the ground. Hares alternate a
crouched body and a long bound. Dry-biome hares have sandy coats. Polar hares keep white coats.

Dusk bats have dark brown bodies and scalloped membranes stretched along visible wing fingers.
Each bat varies its wingbeat and banks into turns. The wings compress asymmetrically during a
bank, so the motion reads at game scale.

Soaring birds have species-specific profiles in `SOARING_BIRDS`. Hawks have broad wings and a broad
rust-colored fan. Vultures rock gently on long, fingered wings. Crows beat more often and spread a
rounded fan, while ravens coast longer between beats and show a wedge tail. Both the flight and shadow
draws use the same outlines.

### The Bloom tide (code-drawn, `drawTide` in `js/render.js`)

The Bloom tide's patches (a planetary event on the Bloom) are drawn in code over the ground, roads and track, in the
Bloom's own palette (`AMB_GROW.alien` in `js/ambient.js`): a mat of dark moss (`#3e2866`, overlapping blobs filled as one shape)
spilling a little past the patch's edge so it reads as growth, not a square, speckled with tufts (`#5d4389`, `#8a62c8`); a
branching root-vein across each tile (`#a066ee`) lit by a pulse running out from the patch's heart (`#cfa3ff` at its crest); and on about two tiles in
five a bulb (`#cfa3ff`) with a breathing glow (`#b070ff`), brighter at night. A patch swells in over 3 s and fades over
its last 40 s. On the minimap, each tile a violet dot (`drawTideMinimap`). No warm light, as the Bloom has none.

### The Gray Sound: the giant squid and the Pike (art in, Dec 24 2026)

The owner's picks on the ocean floor's design page: the squid **A, Red Giant** (model `renderer/b/sea_squid.js`) and the attack
submarine **B, Pike** (model `renderer/b/attacksub.js`). Both point right.

| File (`art/sea/`) | Size | What |
|---|---|---|
| `squid-swim00`…`23` | up to 512 px, alpha | One stroke of its swimming, a loop. |
| `squid-strike00`…`15` | same | Out of that loop's first picture: the arms flung open, then shut around a submarine lying across them. Played backward when it lets go. |
| `squid-hold00`…`15` | same | The squeezing, a loop, out of the strike's end. |
| `over-strike…`, `over-hold…` | same | Only the arms that lie over the submarine's hull, drawn on top of it. |
| `pike@0`, `pike@1` | 1.5 tiles across at 512 px | The hull with its lights on, the screw's blades left out. |
| `pike-screw0`…`3@<team>` | | The seven blades, each picture a quarter of the way to the next blade. |
| `pike-still@<team>` | | Engines and lamps off, only a faint team strip. |
| `pike-shade`, `torpedo@<team>` | | Its soft shadow; a torpedo. |

Two neighboring pictures of the squid are blended, so it moves smoothly at any speed. The places in `sea-art.js` are in the
squid's units from the middle of the submarine it holds, and in tiles from the middle for the Pike. To make them again:
`renderer/tools/render_squid.sh` (about ten minutes) and `renderer/tools/render_pike.sh ../art/sea` (about three).

### The Gray Sound: Lantern Kelp and the hiding kelp (installed, Dec 24 2026)

The owner's pick on the ocean floor's design page: **C, Lantern Kelp** (model `renderer/b/kelp.js`, `v=c`): tall ribbons of olive and
gold-green leaves with glowing yellow lanterns. On this map only it takes the place of Lantern Cane as Fiber's Stalks. The hiding
kelp is the same plant, taller, thicker and nearly black, its lanterns out.

| File (`art/sea/`) | Size | What |
|---|---|---|
| `kelp-<0, 1, 2>-<stage>` | 112 px a tile, up to 2.2 tiles across, alpha | Three clumps, each at every stage the cane has (`reedState`): `0` cut stumps, `1` shoots, `2` half grown, `3` full grown, `3a` a third of it cut, `3b` two thirds cut. |
| `…-light` | 32 px a tile | Its lanterns' light, laid over it (`screen`); it breathes. The wider pool on the silt under it is part of the sea bed's light (`seaFlare`, `KELP.throws`; on Saver `kelpPool`, laid over it). |
| `…-shade` | 32 px a tile | Its soft shadow. |
| `kelp-h<0, 1, 2>`, `…-shade` | as above, 2.6 tiles across | The hiding kelp, its lanterns out: dull olive husks (`husk` in `install_kelp.py`), so it's never taken for the kelp that is cut. |
| `kelp-h…-lit0`, `-lit1` | 72 px a tile | What each half of its lanterns adds when lit, laid over it (`screen`) as they flicker (`hideStir`). |

Places in `sea-art.js` are in tiles from the middle of the tile it stands on; `KELP.at` and `HIDE_LOOK.at` move it down and left a little,
for its top streams off up and to the right. It isn't baked with the ground: `js/ocean-kelp-ui.js` draws it each frame, leaning with a slow
swell, out of sixteen pictures in which a ripple runs along the leaves (made in the game from the one picture, strip by strip, a few a
frame; none with reduced motion or on Saver). Fields are drawn under the robots, and the fronds
in front of a robot once more over it, thinly.
The hiding kelp stands two clumps a tile, one behind the robots there and one before them (`js/ocean-hide-ui.js`). In all about 363 KB.
To make them again: `renderer/tools/render_kelp.sh ../art/sea` (about five minutes), which ends with `renderer/tools/install_kelp.py`.

### The Gray Sound: fish and sharks (installed, Dec 24 2026)

The owner's picks on the ocean floor's design page: fish mostly **A, Silver and Blue**, with some **B, Lantern Dark** (model
`renderer/b/sea_fish.js`, `v=a` and `v=b`), and the shark **B, Lantern Hunter** (model `renderer/b/sea_shark.js`, `v=b`), with its line of green
lights. Seen from straight above, the head to the right.

| File (`art/sea/`) | Size | What |
|---|---|---|
| `life-silver` | 256×256, alpha | The silver shoals' fish: sixteen pictures of one stroke, four by four, 64 px each. |
| `life-lantern`, `life-lantern-light` | same | The lantern fish, and only the lights it gives itself (laid over it, so that they stay lit in the dark). |
| `life-big` | 640×640, alpha | The one big slow old fish, 160 px each: nearly a tile long. |
| `life-shark` | 1024×512, alpha | The lantern shark, 256×128 each: about 1.6 tiles of body. |
| `life-shark-glow` | 96×48 | Its lights as they fall on the silt under it. |

`js/ocean-life-ui.js` draws them. It keeps the small fish at the few sizes it needs, in four strengths of light and with a flash for a turn,
and a soft shadow of each (`lifeSheet`). The shark and the big fish are bent to where their backs are at every moment, strip by strip, between two
of the sixteen pictures and into their turns (`lifeBody`), by the curves in `sea-art.js` (`life-shark-back`, `life-big-back`: measured off
the pictures). They are lit once, in the deep's own light, never by the time of day. In all about 266 KB. To make them again:
`renderer/tools/render_life.sh ../art/sea` (about forty minutes: the shark takes over a minute a picture), which ends with
`renderer/tools/install_life.py`.

### The Gray Sound: War scars (installed, Dec 25 2026)

The same fish and kelp as above, dead and torn: models `renderer/b/sea_fish.js` (`amp`, `turn`, `sag`, `out`; `who=bones` and `who=bigbones`) and
`renderer/b/kelp.js` (`torn=1`, `torn=2`).

| File (`art/sea/`) | Size | What |
|---|---|---|
| `life-silver-dead`, `life-lantern-dead` | 256×128, alpha | A dead small fish rolling over, eight pictures of 64 px, four by two; the fifth is it on its side. The lantern fish's lights are out. |
| `life-big-dead` | 640×480, alpha | The big one, twelve pictures of 160 px; the tenth is it on its side. |
| `sea-bones-a1`…`a4`, `b1`, `b2` | 112×112, alpha | Skeletons of the silver and the lantern fish, lying flat. |
| `sea-bones-g1`, `g2` | 256×256, alpha | The big one's. |
| `kelp-<0, 1, 2>-<2, 3, 3a, 3b>t` | as the kelp | Torn by a blast: stalks snapped, leaves shredded, lanterns gone or out, bits on the floor. With `-shade`. |
| `kelp-…r` | as the kelp | Coming back: green, shorter, a few small lanterns. With `-shade`, and `-light` where it gives any. |

`js/ocean-scars-ui.js` draws the fish and bones and says which kelp is torn; `js/ocean-kelp-ui.js` draws the kelp, one picture growing into the
other. The torn kelp is sent for at the first blast. In all about 328 KB. To make them again: `renderer/tools/render_scars.sh ../art/sea`
(about two minutes), which ends with `renderer/tools/install_scars.py`.

### The Gray Sound: the Airlock (installed, Dec 24 2026)

The small building in the middle of a built Pressure Dome, in the dome's own style (model `renderer/b/airlock.js`): a ring with eight
buttresses and its team's strips, a round dogged hatch with its handwheel, the pump house, two air bottles and a lamp.

| File (`art/sea/`) | Size | What |
|---|---|---|
| `airlock-whole@0` and `@1`, `airlock-crack@…`, `airlock-flood@…` | 128 px a tile, about 1.2 tiles across, alpha | Lit as it stands in the dome: whole, cracked (its hatch's light turns amber), flooded (every lamp out). |

Places in `sea-art.js` are in tiles from the middle of its tile. `drawAirlock` (`js/ocean-ui.js`) draws it with a pool of its team's light; its lamp
(green, amber, out) is drawn in code over the glass (`airlockLamp`), so that it shows at any zoom. About 60 KB. To make it again:
`renderer/tools/render_airlock.sh ../art/sea` (half a minute).

### The Gray Sound: the Barge and the Sledge (art in, Dec 24 2026)

The owner's picks on the ocean floor's design page: the Cargo Sub **B, Barge** (model `renderer/b/cargosub.js`) and the Troop Sub
**C, Sledge** (model `renderer/b/troopsub.js`; each model still holds the two looks not picked). Both point right, and are drawn
by `js/ocean-freight-ui.js`. Accent `#38d4ff` for team 0, `#ff5a6e` for team 1.

| File (`art/sea/`) | Size | What |
|---|---|---|
| `barge@<team>` | 1.67 tiles across at 336 px (the hull 1.6 tiles) | The hull with its lights on, its hold empty, the screws' blades left out. |
| `barge-some@…`, `barge-full@…`, `barge-kit@…` | same | Only what lies in the hold, laid over the hull: the forward half full (up to 4 goods), all of it under its net, a folded Drop Outpost under straps. |
| `barge-still@…`, `barge-off-some`, `-full`, `-kit` | same | Engines and lamps off, and what lies in the hold by no light (for both teams). |
| `barge-screws@…` | a sheet of 4 | The blades of both screws, each picture a quarter of the way to the next blade. |
| `sledge@<team>` | 2.1 tiles across at 400 px (the hull 1.62 tiles) | The hull with its lights on and its berths empty, without its ramp and its four thrusters. |
| `sledge-stern@…` | a sheet of 13 | The ramp from closed to down, its angle in even steps, with the hull behind it. |
| `sledge-port@…`, `sledge-star@…` | sheets of 21 | The two thrusters of each side, level to tipped straight up, in the same 13 steps; then their turning blades, 4 level and 4 tipped up. |
| `sledge-crew@…`, `sledge-off-crew` | same as the hull | Six Dry Suit Warbots in the berths, lit and by no light; the game takes out the berths it needs. |
| `sledge-still@…` | same | Engines and lamps off, whole. |
| `barge-shade`, `sledge-shade` | | Their soft shadows. |
| `icon-pike@…`, `icon-barge@…`, `icon-sledge@…` | 144 px wide | Small pictures for the Army panel, the Sub Pen's lists and a submarine's own panel. |

The sheets are made at 0.8 of the hull's size, each picture a multiple of 4 pixels across: the game draws small ones from half and
quarter size copies (`seaMip`), and so no picture bleeds into its neighbor. A sheet's entry in `sea-art.js` ends with its columns and its number of pictures. The ramp and the thrusters never jump from one
picture to the next: the game dissolves between the two it is at (`seaSheet`), and the turning blades the same way
(`seaBlades`). The Sledge turns as it sets down until its stern faces the tile the game lets its robots out on (`subHeading`);
its open ramp is drawn on the floor, under the robots (`drawSubFloor`). Its berths show who is really aboard: a Warbot from
`sledge-crew`, any other robot in its own picture, made small; the next one out rolls down the ramp to where the game sets it.
In a Sub Pen's berth they are drawn a little smaller (`FREIGHT.dock`). A submarine that is lost, of any kind, sinks as a
darkened, torn `-still` picture, made in code (`sunkPicture`), and lies on the floor for half a minute. To make the pictures again:
`renderer/tools/render_subs.sh ../art/sea` (about forty minutes).

**Their lamps on the floor.** A submarine's lamp, the soft glow of its team's lights (`subLampLight`) and a Torpedo Turret's beam
(`drawPenFloor`) go into the sea bed's one light like every other lamp there (`seaShine`, `js/ocean-bed-ui.js`), so they show the ground
instead of lying over it; over a trench there is nothing for them to fall on.

### The Gray Sound: the Slipway and the Twin Tube (art in, Dec 24 2026)

The owner's picks on the ocean floor's design page: the Sub Pen **A, Slipway** (model `renderer/b/subpen.js`) and the Torpedo
Turret **A, Twin Tube** (model `renderer/b/torpturret.js`; each model still holds the two looks not picked). Both are seen from the
buildings' camera, 57 degrees down, and drawn by `js/ocean-pen-ui.js`. `@0` and `@1` are the two teams (`#38d4ff`, `#ff5a6e`),
`-off` the same with every lamp out, for both teams (but for `pen-under-off@…`, `torp-base-off@…` and
`torp-head-off@…`, whose paint is their team's).

| File (`art/sea/`) | Size | What |
|---|---|---|
| `pen-silt…` | 2.6 tiles across at 295 px | The sea bed heaped around the pen and its shadow, on the ground under everything else, in the teal of the map's own bed. |
| `pen-under…` | 2.5 tiles across at 375 px | All of the pen that lies under the submarines in its berths, with its team's paint. |
| `pen-over…` | 1.3 tiles across | What stands over them: the control bell and the two service arms. |
| `pen-hull…` | a sheet of 4, one under the other | The hull it is building, in the top berth: ribs; stringers, bulkheads and keel; tail and half the plates; plated. |
| `pen-flash` | | What the welder's arc lights up around it, to be added. |
| `torp-silt…`, `torp-base…` | 1.27 and 1.06 tiles across | The silt around the emplacement; the emplacement, its turntable empty. |
| `torp-head…` | a sheet of 16, 148 by 128 px each | The head at sixteen headings (0 points right, then clockwise from above), both tubes empty. |
| `torp-nose` | a sheet of 96, 36 px each | A torpedo's nose in its tube, about the tube's mouth: a row a heading, tube 0 deep in it, coming up, loaded, then tube 1. |
| `torp-shade` | a sheet of 16 | The head's shadow, on the emplacement and the ground. |
| `icon-pen@…`, `icon-torp@…` | 192 px square | The Build menu's cards and the panels. (The Pressure Dome's is made in the game from `dome-whole` and `glass-whole`: `penIcon`; `tools/sea-icons-e2e.js` checks them.) |

**The Sub Pen, bottom to top:** silt (with the ground), `pen-under`, the hull being built or the submarines, `pen-over`; then the
game's own bars and signs. A submarine lies on the middle line of its berth, .42 of a tile above or below the pen's middle
(`subPlace`), the Barge at .8 and the Sledge at .68 of their size out at sea. On its way out or in `penOver` lays `pen-over` over it
once more, fading as it climbs, so nothing jumps. The hull shows the yard's work (`penHull`): each step is uncovered from
stern to bow over the one before, and the welder flickers, in bursts, only while parts go in.

**Whose pen it is** shows from far off by its paint, a worn coat of the team's color: the deck at its head, a band along each
outer deck, the copings along its berths and the caps of its buttresses (`M.side` in the model, on with `?set=1`; `?paint=0`
leaves it off, as on the design page). It stays when the lamps go out. Everything else keeps its own steel, concrete and gold.
The Torpedo Turret wears the same coat: a wide collar and a band on each tube, the plates at its base's corners, a curb around its deck.

**The Torpedo Turret:** its model tips its tubes up 9 degrees and the camera looks at a slant, so `torpHead` turns it a little
further than its aim and the tubes, the lamp's beam and the torpedo's way are one line on the map. The heading nearest is turned
the rest of the way, and where the next one takes over the two are dissolved for a seventh of a second. Its tubes fire in turn (`torpMouth` is
where each one's mouth is): the one that fired stands empty for 2 s, then its next torpedo comes up it. With nothing to do it
swings slowly from side to side.

**States, for both:** switched off, no lamps (they fade, `penPic`); under half its strength, lamps that falter and air bubbling
out of it; a turret without Ammo, dark, its lamp blinking amber; a pen without Fuel whose submarines are home, amber entry
lamps. Building sites, the one you are placing and one that falls use the same pictures, lit. The light on the ground around them
is paler than other buildings' (`penPool`). Until the pictures are in there is a soft shade where they go (`seaSoon`);
the shapes drawn in code (`seaDrawBuilding`) are for a picture that can't be had (`seaPicLost`).
To make them again: `renderer/tools/render_pen.sh ../art/sea` (about ten minutes) and `renderer/tools/render_torpturret.sh ../art/sea`
(about eight).

### The Gray Sound: the Pressure Dome (installed, Dec 24 2026)

The owner's pick on the ocean floor's design page: **A, Geodesic** (model `renderer/b/pdome.js`). The starting dome and a built
Pressure Dome use the same pictures at their own sizes (radius 4 and 3.2 tiles).

| File (`art/sea/`) | Size | What |
|---|---|---|
| `dome-whole@0` and `@1`, `dome-crack@…`, `dome-flood@…` | 1004×1004, alpha | The ring of buttresses in the team's color (its lamps amber and red once cracked, mostly out once flooded), the tiled floor inside, and the light it throws on the sea bed. Drawn on the ground; the roads across it are laid back over it, with a doorway as wide as the road where one runs or turns through the ring (`seaFloor`). |
| `glass-whole`, `glass-crack`, `glass-worse`, `glass-flood` | 707×835, alpha | The glass and its steel lattice: whole, a first star of cracks at half strength, many below a quarter, and bent struts with the panes gone. Drawn over what stands inside; thinner while your cursor is over it (`seaThin`). |
| `gate-<e, s, w, n>@0` and `@1`, `gateoff-…` | about 180×200, alpha | The four locks, lit and dark. Each is left out where something is built in its place (`seaGateFree`). Its floor and ramp are drawn under a robot going through, its roof and the frame of its mouth over it (`SEA_GATE`), and it lights up as one does. |
| `sea-art.js` | | `window.SEA_ART`: each picture's place, in the model's units from the middle of the floor (the glass stands on 32.2). |

What stands under whole glass uses its day picture, warmed (`TOD_TIMES.dome`); a flooded factory is drawn dark and blue
(`TOD_TIMES.drowned`), both in `seaLight`. The breaking (falling shards, then a wall of foam closing in) is drawn in code
(`seaBreakFx`). Loaded only for this map (`ensureSeaArt`), what a game starts with first (`SEA_FIRST`), and all of it ahead of the rest of the game's pictures (`tools/sea-first-e2e.js`); in the one-file build `dist/sea-art.js`. To make them again:
`renderer/tools/render_pdome.sh` (about three minutes).

### The Gray Sound: the sea bed and its light (installed, Dec 24 2026)

The map's own ground, plants and deposits, in the look of the sea floor under the owner's picks on the design page (the dome
**A, Geodesic**, the robots **B, Dry Suit**, the submarine **B, Pike**; their sea bed is `renderer/post/ocean/sea.py`). A biome
like any other (`seafloor`: `seafloorSet` in `art/art-manifest.js`, `BIOME_LOOK.seafloor` in `js/render.js`), loaded only for
this map. The pictures are in plain daylight; the game lays the sea's light over them.

| File (`art/biomes/seafloor/`) | Size | What |
|---|---|---|
| `ground` | 512 px over 4 × 4 tiles | Fine dark gray silt, nothing in it large enough to be seen coming around again. |
| `drifts` | 1024 px over 16 × 16 tiles, gray | Long soft banks and fields of ripples, laid over the ground in "overlay" (mid gray changes nothing). |
| `rock`, `cliff` | 512 px; 128 × 48 px | Dark sea rock with crusts, sponges and silt on its ledges. The crags' outline is worn uneven in code (`seaCragPath`), with its shade on the silt. |
| `fertile` | 512 px | Fertile soil is dark, rich ooze with young eelgrass, thinning out into the silt at its edge (`FERT_EDGE` of `SEA_BED`). |
| `bits` | 512 × 256 px, 8 × 4 cells | Stones (two rows), shells and sea stars, small growths and worm casts, scattered by `seaBits`. |
| `plant-1`…`6`, each with `-glow` | 256 px; 192 px, alpha | Tube worms, sponges, sea fans, anemones, sea pens, dead coral. |
| `boulder-1`…`3`, `ore-1`…`3`, `crystal-1`…`3`, each with `-glow` | 128 px; 224 px, alpha | The deposits: pale stone, orange ore in dark rock, violet crystals. Three of each (`seaDeposit`), so no two side by side are the same, plain to tell apart at zoom 24. |

The deposits and plants are rendered twice (`renderer/b/sea_deposits.js`, `renderer/b/seabed.js`, `light=day` and `light=deep`). The
first goes into the ground, where the sea's light darkens it and a lamp lights it up; the `-glow` is what is missing to the second,
laid over it (`renderer/post/ocean/sea_deposits.py`; its `SEA` is `SEA_BED.amb`: change both together). So in the dark they look exactly
as rendered, with the shape and the light of a real thing, and not like a flat dark cut-out.

Oil seeps are the land's puddles in the sea's own look: a dark skin with slow bands of color, a pale crusted rim and drops that let go and rise (`js/ocean-bed-ui.js`). There is no water picture (the map has none) and no Uranium. Mixed-in textures the map doesn't have fall back to the Rust's.

**The light** (`js/ocean-bed-ui.js`): open ground is multiplied by a small picture of the light: a dark teal (`SEA_BED.amb`),
broad slow patches a little brighter or darker, and every lamp in it (`seaBedLamps`: domes, buildings, searchlights,
streetlamps, Crystal), warm close by and green at its edge as the water takes the red; the robots' headlamps (`suitBeams`,
pale teal) go into the same picture. A little of it is added again, as the silt in the water throws it back, in one go with the
beams' haze and the silt robots raise (`suitHaze`). **Nothing else lays light on the ground of this map**, so nothing is lit
twice and a big fight never washes out: something drawn that shines on it calls `seaShine` (kept till it's drawn again: a
Pike's lamp) or `seaFlare` (one frame: a shot, a blast, a fire, the kelp's lanterns), and what stands there keeps its own colors. Buildings and robots in the open show their night picture where their own
lamps shine and the sea's teal elsewhere (`seaVariant`, `TOD_TIMES.sea`); under glass and in a flooded dome `seaLight` decides.
The walls' and gates' own pictures have a hard sun shadow painted in, which this map takes off (`seaBareWall`); they stand in one soft shade instead (`seaWallShade`).
Pale specks sink through the water (`drawSeaSnow`; not on Saver, nor with reduced motion). On Saver the ground has one flat
teal and no lamps. War's scars are the usual ones in gray. For other art on this map: paint it in plain gray daylight,
keep glows cool, and add its lamps to `seaBedLamps`.

To make them again: `renderer/tools/render_seabed.sh` (about four minutes; the textures need SciPy), then
`python3 renderer/tools/install_seabed.py`.

### The Gray Sound: trenches, sea caves, hot vents, currents and bubbles (installed, Dec 24 2026)

| File (`art/sea/`) | Size | What |
|---|---|---|
| `deep-wall` | 1536 × 372 px over 16 × 3.9 tiles, alpha | A trench's wall: sheer dark rock, going out into the black at its foot. It joins up with itself left to right. |
| `deep-face` | 1536 × 136 px over 16 × 1.4 tiles | A sea cave's rock face, the same way, dry and pale. The outside of the rock is the same picture, darkened (`seaShaded`). |
| `deep-top` | 512 px over 8 × 8 tiles, seamless | Bare rock from above: the caves' roofs and the broken rim of the trenches. |
| `cave-floor` | 512 px over 4 × 4 tiles, seamless | A cave's dry floor: worn tan flagstone. |
| `bridge-5`, `bridge-3` | 576 and 384 × 768 px (8 tiles long, joins up top to bottom), alpha | The natural bridges, five and three tiles wide, half a tile more on each side for their broken flanks. |
| `vent`, `vent-glow` | 272 × 288; 136 × 144 px, alpha | A hot vent's black chimneys, 2.25 tiles wide, and the light of their cracks alone, which beats. |
| `cave-lamp` | 160 × 160 px, alpha | The work lamp of the caves and the bridges' corners, 0.85 tile wide (`SEA_DEEP.lamp`): one caged jar of warm light on an orange post, on a square steel weight. One light, never a pair: two side by side looked like a moth's wings. |
| `cave-drip-1`…`3` | 160 × 112 px, alpha | Stalagmites. |

The rock, floor and bridges are in plain light: the sea's light, or a cave's, is laid over them in the game. The vent and the
lamp are in the deep's own light and are never lit again.

**How they are drawn** (`js/ocean-deep-ui.js`). The rules know tiles; what you see is an outline laid through them, smooth and
a little ragged (`seaOutline`), and rock faces are the long strips above bent along it (`seaFace`): a trench's hangs from its
far rim, a cave's stands `SEA_DEEP.roof` tiles up to its roof. They are painted into the map with the ground, a block of
8 × 8 tiles at a time. Over the lit ground come the trench's water (drifting teal haze that moves less than the ground as you
pan, far-off lights, silt running over the lip), the vents and the lamps. Where a vent's smoke comes out is `SEA_DEEP.vent.mouths`,
fractions of its picture: set them again if the picture changes. A cave's mouths are found from its tiles, any width
up to three: an arch in the rock's face, roofed over, with a skin of water that keeps the sea out, a net of light playing over it and a bright line along its foot (`seaSkin`), so the way in is seen from far off; the roof is laid
again over robots passing under it (`seaRoofsKeep`). Inside, lamps along the wall make it warm (`seaCaveLit`), so it reads as
the dry place where factories run. Without the pictures the same shapes are drawn in plain colors.

**What moves in the water** (`js/ocean-fx-ui.js`), all in code. Chimney smoke and steam are bubbles, exhaust a few of them,
wheels raise silt that hangs and settles, a fire is bubbles and dark smoke like ink, and what a blast leaves hanging is ink too
(`seaInk`). Shots and the blasts themselves are the suits' (`suitFx`, below), asked first; `seaFx` has the rest. Under whole glass and
in the dry caves all is as on land (`seaDryAt`). A new effect that burns or smokes needs its case in `seaFx`. The currents (`drawSeaCurrents`) are streaks, wisps of silt and small stuff running with the water.

To make the art again: `sh renderer/tools/render_deep.sh` (about three minutes; needs SciPy). It also installs it.

### Under the Ice: Blue Glacier (installed, Dec 26 2026)

The owner's pick of three looks: **a, Blue Glacier**, old blue ice, clear at the edges, lit from inside. The rest of the map is The Gray Sound's art.

| Picture (`art/sea/`) | Size | What it is |
|---|---|---|
| `ice-heap-1`…`6` | 480 px over 5 × 5 tiles, alpha | A heap of ice blocks. The ice walls and the loose heaps are these, laid over one another along the wall's tiles. |
| `ice-slab-1`…`3` | 672 × 576 px over 7 × 6 tiles, alpha | A plate that has come down, broken in pieces. It melts away in 90 seconds. |
| `ice-bits-1`…`4` | 192 px over 2 × 2 tiles, alpha | Small pieces: the lumps that sink first, and what an opened wall leaves. |
| …`-core` of each | the same | The light inside the ice, added after the sea's own light, so the ice glows a little in the dark. |

**How it is drawn** (`js/ocean-ice-ui.js`, `ICE_UI`). The camera looks down through the ceiling, so the ceiling itself is never drawn: you see it by the light
it lets through. Each plate's light on the sea bed, its cracks (lines of light, more of them the nearer it is to falling) and the pool of daylight under a
hole are laid into the sea's light (`iceSky`), made again only when a plate changes. Shafts of daylight slant down over what stands in a hole (`iceShafts`).
An orange ring marks a plate about to fall.

To make the art again: `sh renderer/tools/render_ice.sh ../art/sea` (about 15 minutes; the model is `renderer/b/seaice.js`, all three looks of it). It also installs it.

### Under the Ice: the animals (Dec 26 2026)

The owner's picks, one of three looks for each: the **Ringed Seal** (`renderer/b/sea_seal.js`, look A) and the **Moon Lantern** (`renderer/b/sea_jelly.js`, look A), a
jellyfish that glows.

| Picture (`art/sea/`) | Size | What it is |
|---|---|---|
| `life-seal` | 4 × 4 pictures of 320 × 160, alpha | One stroke of its hind flippers, seen from above, heading right. `life-seal-back` in `sea-art.js` is the curve of its back, as for the sharks. |
| `life-jelly` | 4 × 4 pictures of 288 × 192, alpha | One beat of its bell. The picture is see-through where the animal is. |
| `life-jelly-light` | the same | Only the light it gives off, added on top. |

**How they are drawn** (`js/ocean-ice-life-ui.js`, `ICE_LIFE`). A seal bends along its back as it turns, with the sharks' code (`lifeBody`). It is dim and blue under the ice and at
full brightness in daylight; when it comes up it is a little larger, its shadow moves away from it, and soft rings go out around it. A jellyfish is two pictures of its beat
blended, then its light; it also lights the sea bed under it (`seaShine`), which is what shows it from far out.

To make the art again: `renderer/tools/render_ice_life.sh ../art/sea` (about 10 minutes). It also installs it.

### The Sunlit Reef: Coral Garden (installed, Dec 30 2026)

The owner's pick of three looks: **A, Coral Garden**, crowded coral in every color on pale sand, under clear water. The domes, submarines and suits are The Gray Sound's art, in daylight.

| Picture (`art/sea/`) | Size | What it is |
|---|---|---|
| `reef-sand` | 1056 px over 12 × 12 tiles | The sand. It joins up with itself. |
| `reef-light` | 6 × 4 pictures of 320 px, 8 × 8 tiles each | The net of light through the waves: 24 pictures of it moving, the last running into the first. |
| `reef-foam` | 512 px, alpha | The foam where the water breaks on the coral at low tide. |
| `reef-heap-1`…`12` | about 4 tiles across, alpha | Heaps of coral on their rock; 9 to 12 are the small ones. |
| `reef-rock-1`…`8` | about 3 tiles, alpha | Bare rock, laid under the coral. |
| `reef-bit-1`…`16` | about 1 tile, alpha | Single corals, stones, starfish, and broken coral. |
| `reef-grass-1`…`4` | about 1½ tiles, alpha | Seagrass, which sways and thins out over your own robots. |

Its Stone, Ore and Crystal are the Tropical biome's (`CORAL.land`, `landDepAt`), its Oil the land's pools (`landSeepReef`), its fertile ground the sea bed's, brightened (`coralSoil`). The Gray Sound's own deposits are dark on purpose, for a light laid over them that the reef doesn't have: don't use them in daylight.

**How it is drawn** (`js/ocean-reef-ui.js`, `CORAL`). A reef is laid out once from its tiles (`coralGeo`): rock first, then the large heaps, smaller ones around them, then single corals. Squares of it are
painted once at four sizes and kept (`coralSquare`); coral breaking or growing back repaints only the squares it touches. At high tide a veil of water lies over the reefs; at low tide they stand clear with
foam at their feet. The light and the water move slowly on purpose: fast water made the owner dizzy on Stormhold.

### The Sunlit Reef: the sea life (Dec 30 2026)

| Picture (`art/sea/`) | What it is |
|---|---|
| `life-clown`, `-bluetang`, `-yellowtang`, `-parrot`, `-angel`, `-anthias`, `-crab`, `-clam` | 4 × 4 pictures of one beat. Clownfish keep to their anemones, crabs come out at low tide, clams shut when someone is near. |
| `life-turtle`, `-manta`, `-dolphin`, `-octopus`, `-jelly2` | 8 × 4 pictures of one beat, two at a time blended. |
| `life-reefshark`, `life-whale` | 4 × 4 pictures, bent along the back as they turn (`lifeBody`), with `-back` in `sea-art.js` the curve of the back. |

**How they move** (`js/ocean-reef-life-ui.js`, `REEF_LIFE`). The whale shark crosses once each high tide, and manta rays come then too. Dolphins keep beside your submarines. Blacktip sharks patrol the gaps at
low tide. Turtles graze in the seagrass, an octopus changes color when a robot passes. An explosion sends them all off. Fish seen from above roll over when they turn left, so the light stays on their backs.
They read the game and never write to it. None on Saver.

To make the art again (Blender's Python module, `renderer/blend`): `reef/pieces.py plan`, `reef/reef.py` on each scene it writes, `reef/pieces.py flat` and `cut`; for the animals `reef/life.py`, then
`reef/life_game.py`. About an hour.

### The Giant Forest: the Great Redwood (installed, Dec 26 2026)

The owner's pick of three looks: **B, the Great Redwood**, a star of dark green boughs on a red trunk. Loaded for this map alone (`ensureForestArt`).

| Picture (`art/forest/`) | Size | What it is |
|---|---|---|
| `crown-1`…`5` | 1000 px over 10.4 × 10.4 tiles, alpha | A treetop from above. |
| `bare-1`, `2` | 800 px over the same | A tree after a fire: black boughs, no green. |
| `fall` | 4 × 2 pictures of 500 px, alpha | A crown in eight layers, the lowest boughs first. Slid apart along the way it falls, they show it tipping over. |
| `base`, `stump`, `log` and `…-burnt` | 528 × 616, 1232 × 616 for the log | The trunk where it meets the ground, what is left of it, and the trunk lying down. |
| `cap-1`…`3` and `…-light` | 312 px | Glowing mushrooms; the light they give, added on top. |
| `fern-1`, `2` | 312 px | Undergrowth. |

**How it is drawn** (`js/forest-ui.js`, `WOOD_UI`). The treetops go on after everything on the ground. They thin out over your own robots and buildings and round the
pointer. The ground under them is darker (`woodShadeDraw` and the light map), with the mushrooms' light added. Moths circle the lit ones.
The ground itself is Greenreach's natural land like any other map's; the ravine and the trunks are laid over it.

To make the art again: `renderer/tools/render_forest.sh ../art/forest` (about four minutes; `renderer/b/bigtree.js`, `bigtrunk.js` and `glowcap.js`). It also installs it.

### The Geode: Amethyst (installed, Dec 26 2026)

The owner's pick of three looks: **A, Amethyst**, violet points with white feet on gray-violet stone, orange heaps against them. Loaded for this map alone (`ensureGeodeArt`).

| Picture (`art/geode/`) | Size | What it is |
|---|---|---|
| `floor`, `druse`, `rock` | 1024 px over 8 × 8 tiles, seamless | Stone dust, a carpet of tiny points where the light falls, and the rind around the hollow. |
| `ridge-1`…`6`, `bits-1`…`4` | over 5 × 6 and 2 × 2 tiles, alpha | A wall of points, and small ones on the floor, their shadows in them. |
| `facet-0`…`7`, `burst-1`…`3`, `left-1`…`3` | over 4 × 4 tiles, alpha | A crystal set in the rock (eight ways), an orange heap, and what is left of one. |
| `turn-0`…`7` | 640 px over 5 × 5 tiles, alpha | The big crystal that turns, eight ways. |
| `heart-0`…`8` | over 8 × 8 tiles, alpha | The Heart, eight ways and (`8`) at the roof. |
| `<any>-light`, `<any>-shade` | half and a quarter as large | What it gives off with a beam in it, added on top, and its shadow. |
| `swing`, `hswing`, `hrise`, `grow` | sheets | A crystal turning (5° a picture), the Heart turning (7.5°) and rising to stand, and a crystal growing back. |
| `shard` | 6 × 2 pictures | Splinters of a crystal, and of a heap. |

**How it is drawn** (`js/geode-ui.js`). The floor and the rind are baked into the ground, the walls stand up tile by tile, and the big crystals are drawn over it. The light goes
on last: a soft pool on the ground, a beam with a thin bright core, and orange where two meet. Dust and glints drift in it. War scars are in the stone's own colors.

To make the art again: `renderer/tools/render_geode.sh ../art/geode` (about twenty minutes; `renderer/b/crystal.js`, `renderer/terrain/terrain_geode.py`). It also installs it.

### The Geode: the animals (Dec 26 2026)

The owner's picks, one of three looks for each: the **Silk Moth** (`renderer/b/geode_moth.js`, look A) and the **Glass Crab** (`renderer/b/geode_crab.js`, look A), whose
shell is clear, with its gills, its heart and the violet dust it has eaten inside.

| Picture (`art/geode/`) | Size | What it is |
|---|---|---|
| `life-moth` | 4 × 4 pictures of 192 × 192, alpha | One beat of its wings, seen from above, heading right. |
| `life-walk` | the same | The crab's step, to the side (up the picture): its legs on one side reach while the other side's push, every second one off the ground. |
| `life-eat` | the same | The crab standing, one claw at the floor and the other at its mouth, turn about. |
| `<any>-shade` | 4 × 4 pictures of 96 × 96 | Its shadow, soft. |

**How they are drawn** (`js/geode-life-ui.js`, `GEM_LIFE`). The crabs and all the shadows go under the map's light, with a little light of their own around each crab so its glass
shows on the dark floor; the moths go over it, dim and violet away from the beams and warm in them (`gemMothPic`), their shadows further off the higher they fly. The crab's legs
keep step with how far it goes.

To make the art again: `renderer/tools/render_geode_life.sh ../art/geode` (about five minutes). It also installs it.

### The Salt Mirror: Sky Mirror (installed, Dec 26 2026)

The owner's pick of three looks: **A, Sky Mirror**, white salt in wide plates under an inch of water that shows the sky. Loaded for this map alone (`ensureSaltArt`).

| Picture (`art/salt/`) | Size | What it is |
|---|---|---|
| `soil`, `white` | 1024 and 512 px, seamless | The firm ground of the islands and the ridge, and the rim of salt around it. |
| `dry-1`…`4`, `wet-1`…`4` | 1152 px over 12 × 12 tiles, alpha | The crust and the lines between its plates, dry and under water. |
| `sky`, `cloud` | 512 and 2048 px over 48 × 48 tiles, seamless | What the water shows by day: the blue, and the clouds that drift through it. |
| `ring` | 2560 × 400, alpha | The Ring in the water. |
| `brine-1`…`3` | 320 px over 4 × 4 tiles, alpha, for a hole 2 tiles wide | The water in a hole. (The deep brine is worked out in code, with the shore.) |
| `trail-1`…`3` | 384 px long, 96 to 230 wide, alpha | What one robot leaves, a few, and an army. Up close the two ends of each stretch are faded in code. |
| `crack-1`…`4` | 288 px, alpha | The crust once it has cracked. |
| `break` | 10 × 3 pictures of 288 px, over 3.6 × 3.6 tiles for a hole 2 wide | The crust breaking, ten steps of it, in three kinds; the last is how it stays. |
| `rock-1`…`4`, `cactus-1`…`4` | over 4 × 4.2 and 5 × 4.8 tiles, alpha | What stands on the firm ground, its shadow in it. |
| `<rock or cactus>-far` | over 4 × 8 and 3 × 8 tiles, alpha | What the water shows of it. |

**How it is drawn** (`js/salt-ui.js`). The firm ground, its rim and the plates are baked into the ground. The sky in the water, the clouds, the trails, the cracks
and the reflections of robots and buildings go over it. The map has an evening of its own, rose and violet (`salt` in `DUSK_BIOMES`, js/sunset.js), and at night the
water shows the stars and the Ring.

To make the art again: `renderer/tools/render_salt.sh ../art/salt` (about ten minutes; `renderer/b/salt.js`, `renderer/terrain/terrain_salt.py`). It also installs it.

### Blackrock: White Vein (installed, Dec 31 2026)

Coal-black rock with white quartz veins over a pale gray grit floor, the owner's pick of three looks. `art/caves/vein-*` is the rock, its foot and the floor
(`renderer/terrain/terrain_blackrock.py`); rubble there is black and gray with a few white stones (`ugRubble`). `art/blackrock` holds the Listening Post, the Blast Door
(two ways it can face, four steps of opening), four Glowcap groves (`renderer/blend/blackrock.py`) and the Warhead Hauler, design A, Canisters (`renderer/blend/bombtruck.py`).
`light-<color>@<team>` is the Work Light, look B of three (the owner, Jan 1 2027; `renderer/blend/minelamp.py b-game-<color>[-t1]`, which keeps the other two), once in each color of `LAMP_COLORS`;
`garage@<team>-f<0|1|2>` is the building that makes it, look A, Bunker, of three (the owner, Jan 1 2027; `renderer/blend/garage.py`, which keeps the other two): shutter down, half up, and up with the
truck in the door. 384 px for 1.6 tiles (`BROCK_ART.nukesilo`).
`charge@<team>` is the Seismic Charge (`renderer/blend/seismine.py <out> game game-t1`, then `<out> install`): 1.3 tiles wide (`BROCK_ART.seismic`).
Glowcaps give a soft light of their own.

### Stormhold: Slate Storm (installed, Dec 29 2026)

The owner's pick of three looks: **A, Slate Storm**, wet gray steel decks and warm lamps on a slate gray sea. Modeled and rendered in Blender (`renderer/blend/storm.py`,
`renderer/blend/storm_game.py`). Loaded for this map alone (`ensureStormArt`).

| Picture (`art/storm/`) | What it is |
|---|---|
| `low-1`…`3`, `raised-1`…`3`, `home`, `old` | A deck or platform whole: its top on the game's grid, its legs down to the water. |
| `up-low-1`…`3`, `up-raised-1`…`3` | A deck being built: legs, frame, plates. |
| `fall-low-0`…`13`, `fall-raised-0`…`13` | A deck tipping over and sinking, fourteen steps. |
| `wall-n`, `e`, `s`, `w` | A sea wall on each side. |
| `tray` | The tray of soil under a grove or a crop. |
| `buoy-ore`, `crystal`, `stone`, `oil` | What marks a field on the seabed. |
| `rod`, `rod-team` | The Lightning Rod, and the rings its owner's color goes on. |
| `sea-0`…`23` | The sea, 16 tiles across, repeating across, down and in time (8 s, `STORM_UI.loop`; no ripple goes by more than twice in it, and `sholdSea` blends three at a time, so the water moves slowly and doesn't pulse). |
| `wave-n`, `e`, `s`, `w` | A stretch of the giant wave, from each side. |
| `lace`, `froth` | The foam a wave leaves on a deck, and where water breaks. |

**How it is drawn** (`js/stormhold-ui.js`). The sea, buoys and decks lie under the game's own robots and buildings; the wave, rain, lightning and a falling deck go over them. Day, evening
and night have a grade of their own (`stormGrade`).

To make the art again: `python renderer/blend/storm_game.py jobs` lists the pictures, `render <work> <job…>` makes them (about an hour, four at once), `install <work>` puts them in the game.

### The Salt Mirror: the flamingos and the shrimp (installed, Dec 26 2026)

The owner's picks, one of three looks for each: the **Salt Flamingo** (`renderer/b/salt_bird.js`, look A) and the **Salt Shrimp** (`renderer/b/salt_shrimp.js`, look C).

| Picture (`art/salt/`) | Size | What it is |
|---|---|---|
| `life-stand` | 58 pictures of 224 × 224, ten across, alpha; 8 units wide (1.36 tiles) | The bird on the water, facing right: `look` 7 (its head from one side to the other), `down` 8 (to feed), `feed` 8, `walk` 12, `wade` 12, `rest` 7 (to sleep on one leg), `turn` 4 (to face us, then mirrored). |
| `life-go` | 28 of 256 × 256, seven across, alpha; 10.8 units | Running up into the air (16), then coming down (12). |
| `life-fly` | 8 × 9 of 224 × 224, alpha; 10.8 units | One beat of its wings across, nine ways to fly down the sheet: from up the screen, by the right, to down it. The left ones are mirrored. |
| `life-stand-far`, `life-go-far` | the same pictures at half the size | What the water shows of the first two, from below, bluer. A flying bird's is `life-fly` upside down, going the other way. |
| `life-shade` | 4 × 2 of 96 × 96, alpha | Its shadow, straight down. |
| `life-shrimp`, `life-shrimp-shade` | 4 × 4 of 192 × 192 and 96 × 96, alpha | One beat of the shrimp's legs, seen from above, heading right, and its shadow. |

**How it is drawn** (`js/salt-life-ui.js`). A bird on the water is part of the ground, so night darkens it with everything else, and its reflection lies under the
plates with those of the rocks. In the air it goes over the robots and the shimmer, in night colors made in code (`saltLifeNight`). Its steps match how far it
goes, so its feet stay where they stand. To make them again: `renderer/tools/render_salt_life.sh ../art/salt` (about twenty minutes). It also installs them.

### The Gray Sound: the robots in their Dry Suits (all of them in, Dec 24 2026)

The owner's pick on the ocean floor's design page: **B, Dry Suit**: the plain robot dressed for the sea. The parts of the suit are a kit,
`renderer/b/drykit.js` (pleated rubber skirts, bellows around every joint, orange sealing bands, strapped-on air bottles, clip-on lamps,
hoses, buckles), so every robot's matches; the robots themselves are in `b/dry_army.js` and `b/dry_work.js`, each keeping its own shape,
weapon and size so it's told apart at a glance far out. The big ones wear a heavier suit (a pressure hull's ribs and rivets, big bellows at the
joints, rows of bottles, work lamps): `b/dry_big.js` (Road Train, Carrier), `b/dry_crawler.js`, `b/dry_train.js` (the Freight Train's cars and
the Streamliner). One scene draws them all: `b/rob_dry.js` (`?r=<kind>&f=0..3&part=brake&at=sea|dome&wreck=1..3`).

| File (`art/sea/`) | Size | What |
|---|---|---|
| `suit-<kind>@<0, 1>-f<0..3>` | 256×256, alpha, facing right | A robot in both teams' colors, four driving frames, its lamps lit, in the light of the deep. Kinds: warbot, bulwark, torch, skirmisher, arccaster, railgunner; worker, agribot, paver, hauler, truck, tanker; roadtrain (its tractor), trailer (one frame), carrier, carrieropen. Green and purple are recolored from these. |
| `suit-crawler@<0, 1>-f<0..7>`, `-d<1..9>` | same | The Crawler: eight driving frames, then nine as it settles into a base (d9: the settled base). `suit-dish`: its sonar alone, turning about its mast (`mast` in `SUIT_KINDS`). |
| `suit-<car>@<0, 1>-f0` | same | The Freight Train, one car a picture: loco, flat, hopper, tankcar, troopcar, layercar; bullet and bulletcar (the Streamliner's); the Track Layer's sleepers (three stacks, shown by how much Cement is left), rails and gantry (turns about `pivot`) are laid over the layercar. |
| `suit-<kind>-brake` | same | Its brake lights alone, added on top. |
| `sea-wreck-<bits, hull, wreck, rubble>-<1, 2>@<0, 1>` | 192×192, alpha | What's left of a suited robot on the floor (`b/dry_wreck.js`: the robot's own model cut up, dented and laid down, its lights dead). A building's rubble is made the same way from the Crawler's and the Carrier's hulls. |
| `sea-pod-fall`, `sea-pod-down` | 256×256, alpha | The Carrier's drop pod sinking under its lift bags, and standing on the floor (`b/sea_pod.js`). |
| `suit-tools` | 512×512, 4 by 4 cells | A working robot's arm and what it holds, all pointing right: upper arm (a rubber concertina, two cells), forearm (two), blade, drill, hammer, gripper, torch, wrench, screed, joint, a gripper's finger (`b/dry_tools.js`; which cell is which: `SUIT.tools`). |
| `suit-silt` | 512×128 | Four puffs of the silt a robot stirs up (`renderer/post/ocean/suit_silt.py`). |
| `sea-burst` | 640×640, 4 by 4 | A blast under water: a ball of torn froth swelling fast, opening from the middle, then wisps, 16 frames (`renderer/post/ocean/sea_burst.py`, needs SciPy). `suitBlast` turns it at random and adds the hot heart, the light on the silt and the bubbles; the wall of foam of breaking glass is made of the same frames (`seaBreakFx`). |
| `sea-jet` | 256×640, 8 frames one under another | A Torch's flame under water (`renderer/post/ocean/sea_jet.py`; `suitJet`). |

`js/ocean-robots-ui.js` draws them, and `sea-art.js` holds where each robot's lamps, seals and nozzle are (fractions of the picture from its
middle). They are painted once, for the deep; inside a dome the same pictures are shown a little brighter and warmer (`suitWarm`, matched to
one rendered in that light), changing over the thickness of the wall. The headlamps of every robot, suited or not, are part
of the sea bed's light (`suitBeams`, `suitShine`; see The light, above); a robot hidden in the kelp puts them out. Bubbles, an Arc Caster's
bolt, a Railgunner's shot and muzzle flashes are drawn in code, blasts and a Torch's jet from their pictures (`suitFx`), only out in the water: under whole glass and in a dry cave
they look as on land. Their glows are shared out by the tile (`seaShare`), so many on one spot don't turn it white. To make them again: `renderer/tools/render_drysuit.sh ../art/sea` (about a minute and a half a robot; name kinds to
do only those); the wrecks and the pod: `renderer/tools/render_seafloor.sh ../art/sea` (about three minutes). **To add a robot:** its suit in one of the `b/dry_*.js` files, its name in `KINDS` (`render_drysuit.sh`), and one line
in `SUIT_KINDS` (`js/ocean-robots-ui.js`; `shots` when it hasn't the usual four frames, `own` when a function of its own draws it).
What the workers do under water (all in `js/ocean-robots-ui.js`): the arm is put together from `suit-tools` (`suitArm` stretches the
concertina from shoulder to elbow, `suitTool` puts the tool on its end), in the same poses as on land. A Hauler's and a Truck's load is the
same picture as on land (`load-<good>`, or boxes), on the suit's own bed (`bed` in `SUIT_KINDS`; keep that part of the picture clear). A
Tanker's shows in the long glass gauge down its back, which fills from the tail in the color of what it carries (`suitLoad`, marks `gauge0`
and `gauge1`). A weld, a drill and hot asphalt boil off bubbles (`suitWorkOver`), and what would be dust or smoke is silt (`suitPuff`); under
whole glass they look as on land.
The big ones: `suitRoadTrain`, `suitCarrier` (a lit porthole for each robot aboard, marks `port0`..), `suitCrawler` (driving, settling, settled) and
`suitTrain` (a Tank Car's gauge fills as a Tanker's; a Troop Car's portholes light as its seats fill). Scrap lies on the floor as `seaScrap` draws it: into the
ground before that's graded, so the headlamps light it, and once more over it for the dark. The Carrier's pod comes down through the water (`seaPod`:
bubbles, silt, no fire). Without their pictures all of these are drawn as on land.
Still the land's: loot crates, a stripped frame, an armored train's plates and guns (lit by the train's lamps).

### Space: the shared look (Dec 26 2026)

**How it works.** The ground is painted pale and seamless; one small light picture (`spaceBedLight`, `js/space-look.js`) makes it
dark and lights it again with lamps, as The Gray Sound does. Behind it the sky is darker, softer and grayer than what stands
in front. `SPACE_NEW` holds the numbers and a switch for each part, to see what each does. The night light of everything
that is neither a building nor a robot (trade posts, bridge boxes, masts, uplinks, the Arbiter, the Murmur) and the turrets'
searchlights are laid on after it (`spaceLit`, `js/render.js`). Buildings that stand close together each throw less (`crowd`), and a
road takes less of the light in the dark (`road`): it is far paler than the plates, and a busy base would glare.

**The light is kept, not enlarged anew** (`spLightKept`, `js/space-look.js`). Enlarging that small picture to the size of the screen was most of what a
frame at night cost here, so it is enlarged once, a margin wider than the view, and laid on px for px. It is made again when the zoom, the
hour, a building, a deposit, a road or a lamp changes; for a robot that drives only the blocks its lamps reach are painted again. So
whatever is added to the light and can change must be told of: in the list of what it is made for (`id`), among what stands in it (`mark`), or,
if it moves, with the robots. Anything else goes stale in the picture. `SP_KEPT.on = false` draws the old way, to compare: the two may differ by at most
0.3 of 255 on average.

**What the light follows is a shape, never a tile's square.** A road is dimmed by its own picture's outline (`spLightRoads`, `spRoads`), a
track keeps part of its own colors by its outline (`spLightTracks`, `SPACE_NEW.track`), and the ground's edge is known from the first rough
picture of a block on (`landEdge`, kept in `G.edge` when the block is let go), so no square shows against the sky while the ground sharpens.
A drop shadow in a building's picture holds the shadow's own dark in its half-clear pixels (`fill_out` with `least`, `renderer/terrain/space_lit.py`),
never the nearest edge's color, or pale streaks run out of the walls. **After a graphics reset** every kept canvas is let go (`gpuReset` calls
`spForget` and `landForget`): a new kept picture must be let go there too.

**The pictures.** Everything seen from straight above is a height map (`renderer/terrain/space_hf.py`), lit from the upper left:
`space_deck.py` the plates (`orb-plate`, 16 x 16 tiles in four blocks laid in any order) and their wear (`orb-wear`, gray, laid in
`overlay` over 24 tiles, so it never comes around with the plates); `space_hull.py` the coaming (`orb-rim`: four strips of 16
tiles, north, south, west, east), its corner block (`orb-cap`), the hull below (`hull-orb-face`, 16 x 2 tiles, ending in its own
outline) and its lamps (`hull-orb-lamps`); `space_rock.py` a rock at 16 turns (`rock-*-turn`: two neighbors cross-faded, so the
light stays put as it turns), the solar array and rubble (`orb-rubble`). `space_wreck.py` The Graveyard's: the dead ships' plates
(`grave-hulk`) and the Arbiter's (`grave-arbdeck`), a hulk's torn edge (`grave-rim`: four strips of lip, then four of what is gone, cut out
of the deck), what hangs from it (`grave-skirt`) and its flank (`hull-grave-face`). The rocks and the heaps are models now ("Space: the loose pieces"). `space_bridge.py` the
drawbridges (`orb-ramp`, 9 x 3 tiles twice: a sheet turned a quarter needs its light turned back, so it's painted once for each way a bridge
lies; `orb-barrel`; `orb-truss`, the girders below). `space_soil.py` fertile soil and the trays it lies in on a deck. `space_box.py` the control
boxes. Run each with a folder, look, then copy into `art/space/`
under the names in `art/art-manifest.js`. A new key also goes into `SPACE_ART` (`js/space.js`) and `spaceArtKey`
(`tools/build-single.js`), and into `SPACE_BAKED` if the map is baked from it: a start then waits for it, as it has no small copy (`landDecked`, `js/land-ready.js`). The planet: Batches 39 and 40,
"Ithaca I's finer ground" and "Is it the true planet?" below.

**The light's numbers** (`SPACE_NEW`): `amb` is what the pale ground is multiplied by at each hour (`high`: the same for the three maps
out among the Ring's rocks, where no air reddens the low sun), `lamps` how strong the lamps are, `own` the white pool that keeps a
deposit's colors (`spOwn`: full over the deposit, gone 0.8 tiles from its middle; by day it must be 1, or Ore goes dull; oil gets none after dark, or the haze turns it gray). `hullLow` and `hullHigh` light what hangs below the ground (on Orbital platforms, and on the other three maps): keep
them close to `amb` and `high`, or the undersides look like another map's. Everything that shines on the ground is drawn into the same quarter-size picture with `screen`. The patches that
lighten the ground follow the hour (`lit`), or at night they'd be gray daylight on a blue deck. In the dark every robot and building
throws a pool of its own side's color and its warm lamp is turned down for it (the two together are white): friend and foe
must be told apart at a glance. A robot's pool is `side`, once in the light and once more added on top (`lighter`), since the plates alone are too dark to show it; by day it stands on slightly paler ground. A building's is `sides`, from dusk to morning: full at its own edge and gone 1.3 tiles
beyond (`spSpill`), with a last pass in `color-dodge` (`past`: the second number is for The Graveyard's pale hull) that lifts the plates past their own paint. A robot inside a building or riding another
throws no light. At dusk and dawn
the line between day and night sweeps over the land from east to west: `duskLineLight` (`js/sunset.js`) draws the night behind it
into that picture before the lamps, so a lamp still opens the dark; what stands there gets a little of the same shade
(`duskSky`). The sunset's other passes are not drawn on these maps.

**Behind the ground** everything is darker, softer and grayer than in front: open space at most about 45 of 255 by day and 22 at night,
never brighter than the deck beside it. The planet's day side may be brighter (see Batches 39 and 40): it is far from the land and the picture's one bright thing. What moves there is small and slow: wisps, lightning, rocks, a streak of ringfall; with
reduced motion it all stands still.

**What hangs in space.** Hulls, girders, torn strips and the asteroids' undersides are drawn each frame before the map, since the map's light
doesn't reach them: `spaceHull` with `spTinted` (a picture in the hour's color, kept till the hour moves on). An asteroid's underside is no
picture: `spKeel` lets its own outline down step by step in the land's rock, a few milliseconds a frame while the game starts, so a new map
shape gets its own; it fades in, and takes the rock's own picture if it was made of the small copy (`spKeelsNew`). Its sides go in and out from the rim down (`rag`), and only the rows of tiles that show are drawn (`k.runs`). Its sunlit
shoulder is in the baked land (`landAdrift`, `js/land-look.js`). Right after it `spTop` works out the rock's top: broad swells, a few large
craters, a ridge, dust in the hollows, lit from the upper left and added up over 8 steps into `SPL.tops`, which `spTops` lays into the ground's light. To make the tops
stronger or calmer, change the two alphas at the end of `spTop`; craters keep clear of what is built at the start. `SPACE_NEW.tops` turns it off.

**Floor must look like floor.** On The Graveyard every hole you see is a real one: `space_wreck.py` and `space_deck.py` paint fine gratings (`mesh`)
where a deck is open, at least 70% as bright as the plates and two tiles long at most, with no torn lip. The bright bent lip (`rim`) belongs to the
true edge alone. Scorching and the plates' own brightness stay soft, so that robots stand out. The Arbiter's paint is warm white with
shallow, light channels and vents, and by day it keeps some light of its own (`spTops`): robots are dark, so its deck must be the palest ground there. What hangs in space (`space_hull.py`, `plated`)
gets seams, a hatch and rust, and goes dark toward the bottom. A picture with half-clear edges is tinted through `spTinted`, which first lays it
over itself until its edge is firm; a plain multiply leaves a pale line there.

**From far off.** A sheet drawn at 24 px a tile shows its seams as a net. `spCalm` gives the ground's own sharpness a copy whose dark lines let up
toward the plates beside them; close up the seams are as painted.

### Ithaca I's finer ground (Dec 27 2026)

The globe's picture (`art/globe/ithaca-4096.webp`) has 11.4 px to a degree: enough for Contingency, too few for a planet that hangs behind
a space map on a sharp screen, or lies right below Orbital platforms. `tools/atlas/finer.py` makes the same planet with more detail where the
space maps look at it. It is not a new planet and nothing is blown up: the coasts, the ice and the regions come from the same shape asked at
more points, the rivers go on wearing the mountains `make.py land` left, with smaller valleys and brooks, and `paint.py` paints it as it paints the globe.
At the end each layer is corrected by whatever it differs from the globe once shrunk to it, so the two show the same coast in the same pixel.

```
nice -n 15 python3 tools/atlas/make.py land      # once: 8 minutes, 1.2 GB (tools/atlas/out/, not in git)
nice -n 15 python3 tools/atlas/finer.py OUT      # the layers: 20 to 60 minutes, under 2.5 GB (OUT anywhere outside the repository, about 400 MB)
python3 tools/atlas/finer.py OUT night           # only the towns' lights again (a minute)
python3 tools/atlas/finer.py OUT check           # how well each lines up with the globe
```

| Layer | Longitude, latitude | Finer than the globe | What for |
|---|---|---|---|
| `disc` | -176 to -16, 90 to -52 | 2 times, 22.8 px a degree | the side of the planet The Ring, The Graveyard and The Void Fleet show |
| `orbit` | -118 to -38, 42 to -20 | 4 times, 45.5 px a degree | everything seen from Orbital platforms |
| `near` | -111 to -50, 13 to -18 | 8 times, 91 px a degree | the ground closest below the decks |

Each layer has a color (the globe's own soft light from the upper left in it), land and sea, the height, and the towns' lights: the towns of
`ithaca-night.webp`, drawn with a finer pen. **Read them with `tools/atlas/view.py`**, which also says how the planet lies in a picture
(`Disc` from far off, `Orbit` from close above: spot to longitude and latitude, and back):

```
import view as V
G = V.Ground(OUT)                                        # or V.Ground(): the globe's own pictures only
lon, lat, facing = V.Disc(-90, 26, 7.9).ground(x, y)     # x, y in the planet's radii from its middle; nan off the disc
rgb = G.read('color', lon, lat, need)                    # also 'land', 'height', 'night'; need: samples you take per degree
```

`need` keeps a layer much finer than your picture out of it (it would sparkle). Beyond the layers the globe answers, and the
layers join without a seam. Another view needs another box in `LAYERS`.

### Is it the true planet? (Dec 27 2026)

`python3 tools/planet-check.py` lays the atlas over the finished pictures of the space maps' planet and says what a player can make out
there. It ends in PASS or FAIL. `python3 tools/planet-check.py day orbit-day` looks at those only, `--ring DIR` and `--orbital DIR` at drafts
somewhere else (with their `ring-art.js` and `orbital-art.js`), `--js FILE` at a draft of `js/orbital.js` (it reads how large the picture is drawn and whether one is mirrored), `--map FILE.png` also draws the regions' borders over each picture, to look at.

- **By day:** every region that is well in view has its own hue (within 28 degrees of the globe's, with the light taken out), the Rust and Greenreach
  can be told apart, the ice cap is white and there, snow ranges are brighter than the ground beside them, the sea is blue and its shallows turquoise and brighter than the deep.
- **Always:** the coasts and ranges lie where the globe has them (1.5 px at most), the north pole is on this side, the Ring swings
  28 degrees from the equator as the ringfall belt says and is coral cream, by night the towns stand out, no picture is brighter or darker than the decks before it bear.
- **Sharp:** drawn at most 1.1 times its painted size at 1440 × 900 on a 2x screen, 1920 × 1080 and 2560 × 1440, and with real detail in its finest pixels; from Orbital
  platforms also where the ground is nearest (the Rust as rich there as Greenreach and the Shoals).

It finds the views in the art lists, so write them there when you paint: `view` in `ring-art.js` is `{lon, lat, roll, tilt, open, light: {day: [x, y, z], ...}}`, in
`orbital-art.js` `{lon, lat, heading, h, pitch, fov, sun: {day: [azimuth, elevation], dusk: ..., night: ..., morning: ...}, ring: [lon, lat]}` (`ring` is the axis of the Ring).
The limits are one table, `LIMITS`, at the top of the file. It can't see whether a picture is beautiful, or whether decks and robots stand out from it: look at it in the game.

### Space: what floats and flies (Dec 26 2026)

Ships, spacecraft, modules, wreckage and the relay turn, and the sun doesn't. So their pictures carry **no light**: two for each
(`art/space/<key>-paint.webp`, its worn plates and paint with only its creases darker; `<key>-form.webp`, five gray pictures one
under the other: which way each px faces across and down, how high it stands, how strongly its team's lamps light it, how strongly
its other lamps do). What never turns (the relay: `still=True` in `space_things.py`) has a sixth, how much of the sun gets past its own
masts and struts, taken from the model: a height for each px can't tell a thin strut from a solid wall, and draws a black wedge under it.
`js/space-lit.js` puts Corvane's light, the thing's own shadows, the hour and the owner's color on them at 24
headings, about 4 ms of work a frame at most, and keeps the results. Draw one with `drawLit(ctx, key, owner, x, y, size, angle)`; owner
-1 is no one's, its team lamps dark. `spaceCast` lays its shadow on the plates and rock under it and on nothing over open space,
`spaceFlame` is an engine's flame, `spPool` a small glow.

**To make or change one:** model it straight down, nose east, in `renderer/b/` as before; `renderer/tools/render_space_things.sh
<folder> [names]` renders what the camera sees as numbers (`?gbuf=1`, `renderer/gbuf.js`); `renderer/terrain/space_things.py <folder>
--look [names]` makes `look-<name>.jpg` (three headings by day, dusk, night), and without `--look` writes the pictures. Sizes, paint
colors, scorch and wear are one line for each thing in its table. Paint colors pale: the light in the game darkens them. Names go
into `art/art-manifest.js`; the endings `-paint` and `-form` are already known to `SPACE_ART` and `spaceArtKey`. The light's numbers are in
two places that must agree: `SPACE_LIT.hour` and `HOUR` in `renderer/terrain/space_lit.py`.

**What to watch for:** dusk has no air to redden it here, so the low sun is only a little warm (`SPACE_LIT.hour`), and rocks, ships and
wreckage take the same light. White paint above about 0.6 reads as chrome in this sun: the relay is 0.56, stained, its dish in riveted
petals. Loose wreckage is dark (0.2 to 0.4), in a few large torn pieces: small pale ones look like scraps of paper.

**The old names stay:** `<key>@0`, `<key>@1` and the plain `<key>` are the same thing lit by day, nose east, for the menus and for a page
that may not read its own pictures (one opened straight from a disk). They have no evening or night copies.
**The Launch Pad and Point-Defense Turret** never turn, so they are finished pictures at four hours, from the same two scripts: a slab of
deck plate clamped and bolted down, in place of the beige concrete. The slab is nearly the deck's own color, so a worn pale edge (`edge`)
and a lamp in the owner's color at each corner keep its foot plain after dark, when the lamps' light on the plates grows (`photo`, `dark`);
shadows that lie flat on it are soft-edged and never under a third of the sun. **Drifting rocks** are tinted once per change of light from their
sheet of 16 turns (`spRockSheet`); Ore and Crystal keep more of their own color at night. A towed one is the same rock with the
harness made for its shape (`rock-tow-1..3`) around it.

### Space: the loose pieces (Dec 27 2026)

The owner's picks from three looks each: stations **B "Work Yard"** (dark steel, yellow girders and tanks, a cargo hauler broken in two),
asteroids **B "Shard"** (sharp layered rock like the floating islands' cliffs, three shapes each of plain, Ore and Crystal), and The Graveyard's
**B "Warship"** (the Arbiter, two kinds of salvage: an engine block and a gun turret; drifting junk; heaps of girders and crushed containers).
The decks, hull sides, bridges and control boxes stay as "Space: the shared look" has them. The other looks are still in the models.

They are 3D models in Blender's Python (`renderer/blend/space.py`, with `spacekit.py` and `kit.py`). `space_game.py <work> <name> ...` makes what
the game needs and `space_game.py <work> install` writes `art/space/` and their heights in `SPACE_LIT.tall`:

| Name | What | How it is seen |
|---|---|---|
| `mod-solar`, `mod-dock`, `mod-hulk`, `grave-arb`, each also `-held` | paint and form, lit by `js/space-lit.js`. Derelict: torn, rusty, dead lamps. `-held`: repaired, its lamps in its holder's color | at the buildings' lean, so **never turned** (`drawSpaceMod`, `drawArb`); the sixth picture of the form is how much sun reaches each px |
| `grave-salvage-0`, `-1`, each also `-tow`; `grave-junk`; `rock-tow-1..3` | paint and form | straight down; turned as it drifts. In tow: two yellow straps and a bridle to an eye ahead (`SPACE_LOOK.towAt`, `GRAVE_LOOK.towAt`: where the Shuttle's cable takes hold) |
| `rock-<plain, ore, crystal>-turn`, `-2-turn`, `-3-turn` | 4 x 4 turns, the light always from the upper left | straight down; the shape is `r.id % 3`, a look only |
| `grave-heap` | six heaps, 3 x 2, each 2.5 tiles across, with its shadow | baked into the deck at the lean |

The `paint` is the model under an even white light (its own paint, darker in its creases), so the game's sun is the only sun on it.

### Ithaca I, the Global War's map: art still wanted (Dec 22 2026)

The first version draws the whole planet (js/worldmap.js, js/worldview.js) with the ten biomes' own art as it is: ground, crags, water, plants,
animals. The 13 landmarks of the surface atlas all have their `lm-*` art (Batch 32) and stand in their territories. Wanted once the owner has
tried it and picked the planet's new shape (the look of the zoomed-out planet comes with that):
- **Borders between regions**: the two grounds are mixed over three tiles by fading one over the other. A few edge pieces a pair (sand
  running into grass, ash into snow, moss creeping over limestone) would make it a place and not a blend. Most used: Rust to
  Greenreach, Greenreach to Emberwood, the Long Grass to Blackwater, the Cinderlands to Steamwells, to the Bloom and to the ice.
- **The open sea**: one deep-water texture of its own, with a darker middle and a swell; it borrows the Rust's lakes. The ice floes repeat plainly when zoomed out.
- **Coasts**: beaches for the green and temperate regions, cliffs for the Rust and the Cinderlands (the shore is a white line of foam everywhere).
- **Relay masts** of their own (they are the Uplink's art, smaller).
- **Landmarks for the territories without one**: Ironbluff, Dustgate, Stillwater, Foxford, Herdway, Windsweep, Heron Reach, Southcap,
  Cinder Rift, Palm Keys, Lantern Reef, Bloom Edge.
- **The planet zoomed right out**: a painted map (relief, sea depth, cloud) instead of the tiles made small.

### Medals beside player names

`art/medals/<id>.webp`, 128 × 128, round, on nothing: struck gold or silver with colored enamel behind the emblem, lit from
the upper left (the owner's pick of three looks, Dec 28 2026). They show at 25 to 42 pixels, so an emblem is one bold shape. The creator's,
**Supreme Commander** (id `creator`, 160 px, shown larger), is the owner's pick of Dec 29 2026: a red enamel star edged in gold, a steel longsword down
its front, eight gold missiles with red noses behind (`node supreme-masks.js`, then `python3 supreme.py`, in an empty folder). To make one: draw its emblem in `tools/medals/masks.js` (white is
high, black is the field), add it to `K`, `MA` and `EN` in `tools/medals/medal.py`, run `node masks.js` and then `python3 medal.py` in an empty folder,
and scale `B-<id>.png` to 128. The first 22 earned ones (the owner's yes, Dec 29 2026) have a frame that says how they were won: a gold laurel wreath for
missions, a gold star for achievements, crossed swords for multiplayer (`node earned-masks.js`, then `python3 earned.py`, with `medal.py` beside it;
scale `e-<id>.png` to 128). The eleven about the Murmur are struck from the real 3D models
(the owner, Dec 30 2026: the flat skulls looked comical): the seven kinds you can kill in a ring of pewter claws, The Murmur, First Contact, Maw
destroyed and Exterminator in their own frames. `tools/medals/relief.py` says which renders it needs (`renderer/b/murmur_dark.js` with `hero=3`: a head or a hand
alone, close up; `all=1` the whole body); then `node murmur-masks.js`, `node earned-masks.js`, `node war-masks.js` and `python3 relief.py` in one folder write
`v-<id>.png` at 500, cropped square and brought to 128 and 320. What makes them menacing: empty eye sockets with no light in them, real teeth, and parts that hang over the rim. The ten Horde ones (Dec 30 2026) have a round fortress wall, and more Murmur over
it at each harder level; the guns and warbots on them are the game's own models (`renderer/b/medal_unit.js`): `tools/medals/horde.py`, beside `relief.py` and its renders. No two round lights
side by side facing the viewer: they read as eyes. And the eight free unit ones show the unit from above, nose up (`unit-masks.js`, `units.py`). The 16 war medals are free shapes built up from parts (guns, skulls, helmets, missiles): `node war-masks.js`, then `python3 war.py`, with `medal.py` beside it, writes `w-<id>.png` at 500, cropped and brought to 128. Seven of them, Doomsday, Kingbreaker, General, Warmaster, Iron Legion, One Colony Left and Godslayer
(redrawn Dec 30 2026: the owner found the old skulls alien and comical), come from 3D models instead: `renderer/b/medal_war.js` (crown, helmet, saber, cloud), `renderer/b/medal_war2.js` (war helmet, shells, banner, eagle, flags, gold mask) and `renderer/b/skullkit.js` (a human skull from real measurements), struck by
`tools/medals/war3.py`. A skull on a medal has a real one's proportions and empty black sockets: no lit eyes, nothing in the sockets that could read as a pupil. Then name it in `js/medals.js` and `relay/src/medals.js`.

**The player card** (`art/card/`): `<id>.webp` is the same medal at 320, cropped as the 128 one is (the card shows it at 160, so sharp on fine screens); a
medal with no picture here shows none on the card. `banner.webp`, 800 × 380, is the battle across the top, cut from a screenshot of the game's
siege menu scene; the page fades its lower half into the card.

### The Earthshaker (installed)

`art/bots/earthshaker-*.webp` and `art/buildings/coreworks*.webp`, with a set for the morning, evening and night. Rendered from a 3D model (`renderer/blend/earthshaker.py`), look C of three, the Hammer (the owner's pick,
Dec 31 2026): dark steel, huge shoulders and fists, walking on its knuckles, the Harrow's violet core (`#8426ff`) as a reactor in its back. It must read as a machine, never as Murmur. `python3 renderer/blend/earthshaker_game.py jobs` lists
the 112 pictures, `render <out> <job…>` makes them and `install <out> art` puts them in place.

- `earthshaker-walk@T-f0..7`: one full step, from above, facing right, 640 px for 4.8 tiles; the picture's middle is 0.12 tiles ahead of the machine's.
- `earthshaker-slam@T-f0..2`: fists half up, up, and down on the ground (the last one for every blow too).
- `earthshaker-wreck`: fallen, its lights out. `earthshaker-core`: the core on the ground, 192 px for 1.7 tiles; smaller on a truck.
- `coreworks@T`, `coreworks-lit@T`: the yard of the Core Works, empty and with a core in its cradle, 512 px for 2.6 tiles, on 2 by 2.

`js/shaker-ui.js` draws them, with the shadow, the core's glow and the cracks of a slam in code. They load with Titanium's art (`ADV_ART`), or once a way down to the Underway is open.

### The Ironback (installed)

`art/bots/juggernaut-*.webp`, with a set for the morning, evening and night. Rendered from a 3D model: `tank()` in `renderer/blend/stevedore.py`, look B of three (the
owner's pick, Dec 30 2026: dark, squared off, a tank's hull on six short legs). `python3 renderer/blend/juggernaut_game.py jobs` lists the
140 pictures, `render <out> <job…>` makes them (about 27 s each) and `install <out> art` crops, scales and names them. From above, nose to the right:

- `hull@T-f0..7`: the hull and legs walking, 512 px for 2.88 tiles. T is 0 or 1, the team's color.
- `turret@T`: the turret alone, 432 px for 2.4 tiles, turned by the game around a point a little behind its middle.
- `up@T-f0..3`, `down@T-f0..3`: climbing a cliff up and down.
- `wreck`: what is left of one, for 45 seconds.

`js/juggernaut-ui.js` puts them together, with its shadow and bars. Loaded only in a game with Titanium on (`ADV_ART`).

### Emerald Caldera: the jungle island (installed, Dec 31 2026)

The owner's pick from five sample pictures: deep emerald jungle, black sand, steep green ridges after the Na Pali coast, lava, mist and waterfalls.

- **Pictures**: `art/biomes/emerald` (ground, rock, sand, the steam vent, giant trees, tree ferns, bamboo, the red-flowering ohia, palms and broad-leaf thicket), made by
  `renderer/terrain/emerald_plants.py` and, for the greens, `renderer/terrain/emerald_recolor.py`. Loaded for this map alone. After a change run `python3 tools/land-small.py`.
- **Drawn by js/caldera-ui.js**: the mountain and the roofs over the tubes (`caldMountain`, `caldRoofs`: height lines lit from the northwest and covered with the jungle ground, so
  they match it), the lava (`caldLavaPic`, from the same lava picture as the Cinderlands), its cooling cracks (only the brightest lines, added to black rock, so nobody takes it for
  lava), waterfalls, steam, mist and the rainbow. At night lava keeps its own brightness, with a soft glow around it.
- **The map's card**: `node tools/map-cards.js emerald-caldera`.

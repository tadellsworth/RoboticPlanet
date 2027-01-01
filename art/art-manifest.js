'use strict';
/*
 * Terrafall — custom art manifest.
 *
 * Every building, bot and resource has placeholder art drawn in code. To replace one with
 * your own image, put the file in this folder and add a line below. Anything not listed keeps
 * using the built-in placeholder, so art can be swapped in one piece at a time.
 *
 *   key: 'path/inside/art/folder.png'
 *   key: { src: 'path.png', scale: 1.4 }      // scale = size in tiles (default 1, Lander 1.6)
 *   key: { src: 'path.png', scale: 1.4, anchor: 'bottom' }
 *        // for buildings drawn in a 3/4 view that rise above their tile: the image's bottom edge
 *        // sits on the bottom of the tile, and the building grows upward
 *   key: { src: 'path.png', scale: 1.4, anchor: [0.5, 0.615] }
 *        // or the exact point in the image (fractions of its width and height) that sits on the
 *        // tile's centre: for the 3D set, the centre of the pad's top surface
 *
 * Team-specific versions: add '@0' (you, cyan) or '@1' (rival, red) to the key, e.g.
 *   'outpost@0': 'buildings/outpost-blue.png',
 *   'outpost@1': 'buildings/outpost-red.png',
 * Otherwise one image is used for both teams and a small team-coloured marker is drawn under it.
 *
 * Keys
 *   Buildings: lander harvester quarry mine tap grower smelter fab foundry outpost turret depot
 *              charger munitions silo farm pump refinery kiln tarworks roadworks armory repair
 *              reactor nukesilo mast  site (a construction site)
 *   Bots:      worker warbot hauler agribot paver truck  (drawn facing right; the game rotates them;
 *              any bot can have driving frames '<type>@<team>-f0' … '-f3' and overlays '<type>-brake' and
 *              '<type>-boost'; give a bot without a baked-in shadow `shadow: true`;
 *              without their own art, specialists use the worker's art with a small badge)
 *   Resources: boulder ore crystal crop uranium   (crop is drawn smaller while it ripens; crop-glow is its
 *              light at night; uranium is uranium-1 … uranium-4, by how much is left, each with a -glow. Fiber's Stalks have no
 *              art: each is a clump of Lantern Cane drawn in code for its stage, js/reedcane.js; nor has an oil
 *              seep: it is a puddle of crude made in code from its tiles, js/seep.js)
 *   Ground:    ground water rock fertile  (square seamless tiles; one image spans 4×4 map tiles;
 *              512x512 keeps them sharp when zoomed in; fertile soil's edges are softened in code)
 *   Biomes:    ground-jungle water-jungle rock-jungle cliff-jungle fertile-jungle, and the same with -polar
 *              (the Red desert uses ground, water, rock, cliff and fertile; without these the desert ones are recoloured,
 *              and a biome without its fertile-<b> uses the desert's fertile)
 *   Plants:    plant-desert-1 … plant-desert-6, plant-jungle-1 …, plant-polar-1 …  (decorative scenery,
 *              256x256, transparent; any number from 1 works)
 *   Terrain:   slope  (a ramp tile, drawn with uphill at the top; the game rotates it); ford and flat (a River delta's
 *              fords and the Tidal flats: seamless like the ground, one image for every biome, their edges softened in
 *              code); vent and vent-glow (a lava bank's fumarole, one tile, and its throat's light)
 *              cliff  (the rock face below a higher level: a wide strip, about 128×48)
 *   Building:  ramp   (the Ramp's construction icon and site)
 *   Goods:     icon-fiber icon-stone icon-ore icon-crystal icon-alloy icon-chip icon-crude icon-fuel
 *              icon-cement icon-asphalt icon-ammo icon-warhead icon-titanium icon-plate icon-mparts
 *              (small icons in the top bar and menus, 64x64)
 *   Turrets:   turret@0/@1 can be flat art (drawn gun-right; the game rotates it) or, with an
 *              anchor ('bottom' or [x, y]), a 3/4-view base only, plus head images turret-head-0@0 … turret-head-7@0
 *              (and @1): the gun head alone on the same canvas, facing right (0), then each 45° step
 *              clockwise on screen (1 down-right … 6 up/away, 7 up-right). 16 heads (0-15) also work.
 *   Markers:   missile@T (in flight, facing right; 128x128, with missile-flame-glow), bomb@T, bomb-napalm, shell@T (ART_GUIDE
 *              Batch 65)  rally (your rally flag; 128x128)
 *              oneway (arrow painted on a one-way path, pointing right; 64x64)
 *   Wildlife:  fauna-<kind>-<pose> strips (frames, scale = frame width in the kind's size, anchor), with -shadow and -glow
 *              strips and a biome suffix for a species of one biome; fauna-whale-blow (ART_GUIDE Batch 60)
 *   Batch 65:  maw-mound (+ -pulse), murmur-dead-<swarmer|brute>, tunnel-road-<piece|portal-side> and tunnel-rail-<vent|portal-side>
 *              (+ -glow), runway-<end|aim|mid>, loot-crate (+ -team), load-<good>, feed-belt-f<0-3>, feed-pipe,
 *              <bridge|skybridge|railbridge>-j-<arms>, armor-<loco|wagon|gun-base|gun-pulse>@T, armor-gun-flak
 *   Batch 66:  rail-<straight|curve|tee|cross|end|level-crossing|diag>-<q> (+ -strip masks), rail-end-<q>-glow: the track
 *   Batch 67:  road-<shape>-<q> (+ -strip, -verge masks), asphalt-<shape>-<q>[-1w], xl-<piece>-<q> (+ -verge, -strip, -glow),
 *              gantry-<ew|ns>-<a|b> (+ -shadow, -lit): the roads, the Express lanes and their sign gantries
 *   Leftovers: scrap-<bits|hull|wreck>-<n> (+ -team masks), scrap-rubble-<n>, scrap-cut-<n>, bones-<k>-<n>, heal-order, and per
 *              biome heal-<b>, heal-flowers-<b>, stump-<1|2|3|log>-<stage>-<b> (the war's leftovers: ART_GUIDE Batch 62)
 *   Effects:   nuke-blast (a 6×4 sprite sheet, 24 frames)  nuke-scorch (the scorched crater)
 *              Weapon effects (ART_GUIDE Batch 15), sprite sheets given with frames and cols, e.g.
 *              'fx-explosion': { src: 'effects/fx-explosion.webp', frames: 16, cols: 4 }:
 *              fx-muzzle fx-tracer fx-impact fx-spark fx-smoke fx-explosion fx-debris fx-arc fx-dustcloud,
 *              and ground marks (each frame a variant) decal-pock decal-burn decal-scorch decal-rubble
 *
 * Images should be square PNGs with transparent backgrounds, viewed from above.
 * 256x256 is plenty.
 */
/**
 * The 3D building set (512x512, 57° three-quarter view): each building stands on its own pad, and
 * the centre of the pad's top surface sits on the tile centre. Tune the size for all of them here.
 */
const MD_FRAME = { scale: 2.4789, anchor: [0.5, 0.57] }; // (the Mass Driver's wide frame: see tools/install_massdriver.py)
const LANCE_FRAME = { scale: 5.071, anchor: [0.5, 0.56] }, DOME_FRAME = { scale: 2.9904, anchor: [0.5, 0.6] }; // (the megastructures' wide frames: see tools/install_lance.py)
const CITY_FRAME = { scale: 6.5789, anchor: [0.5, 0.6] }; // (Arrival City's wide frame: see tools/install_city.py)
const LIFT_FRAME = { scale: 5.071, anchor: [0.5, 0.56] }; // (the Orbital Lift's wide frame, as the Lance's: see tools/install_lift.py)
const GUP_FRAME = { scale: 5.071, anchor: [0.5, 0.6] };
const MANDATE_FRAME = { scale: 5.071, anchor: [0.5, 0.68] }; // (the Mandate Array's wide frame, as the Uplink's, its anchor lower for the taller looks: see tools/install_mandate.py)
const DEEP_FRAME = { scale: 5.071, anchor: [0.5, 0.6] }; // (the Deep Core's wide frame, as the Uplink's: see tools/install_deepcore.py) // (the Great Uplink's wide frame, as the Lift's: see tools/install_gup.py)
const SUNDER_FRAME = { scale: 5.071, anchor: [0.5, 0.56] }; // (the Sundering Ray's wide frame, as the Lance's: see tools/install_sunder.py)
const T5_FRAME = { scale: 5.071, anchor: [0.5, 0.6] }; // (Terraforming stage 5's Reservoir and Leveller, framed as the Deep Core: see tools/install_t5.py)
const ATMOS_FRAME = { scale: 6.7843, anchor: [0.5, 0.66] }; // (the Atmosphere Engine's wide frame, as Arrival City's: see tools/install_atmos.py)
/** The factories' working loops: how many frames, and the square cut out of the 512 px picture (its corner's x and y, its side); renderer/tools/install_works.py says them. */
const WORK_LOOPS = {
  foundry: [16, 191, 90, 320], fab: [8, 125, 127, 224], armory: [16, 111, 231, 248], munitions: [24, 114, 274, 208], kiln: [8, 66, 184, 328],
  mine: [24, 169, 186, 264], quarry: [16, 123, 134, 264], tap: [16, 88, 91, 352], harvester: [8, 227, 263, 200],
};
function B3D(src, scale) { return { src, scale: scale || 1.4, anchor: [0.5, 0.615] }; }

// Biomes whose ground, water or plants glow at night: which pieces have glow art (see bakeGlow).
const BIOME_GLOWS = { volcanic: { plants: [1, 2, 3], ground: true, water: true }, alien: { plants: [1, 2, 3, 4, 5, 6], ground: true, water: true },
  hollow: { plants: [1, 2, 3, 4, 5, 6], ground: true, water: true }, seafloor: { plants: [1, 2, 3, 4, 5, 6] } };

/** A biome's six decorative plants (shadows baked in, centred) and, except the desert, its ground, water, rock, cliff and fertile soil, plus any glow art. */
function biomeSet(b) {
  const out = {}, g = BIOME_GLOWS[b];
  for (let k = 1; k <= 6; k++) out[`plant-${b}-${k}`] = `biomes/${b}/plant-${k}.webp`;
  if (b !== 'desert') for (const kind of ['ground', 'water', 'rock', 'cliff', 'fertile']) out[`${kind}-${b}`] = `biomes/${b}/${kind}.webp`;
  if (g) {
    for (const k of g.plants) out[`plant-${b}-${k}-glow`] = `biomes/${b}/plant-${k}-glow.webp`;
    if (g.ground) out[`ground-glow-${b}`] = `biomes/${b}/ground-glow.webp`;
    if (g.water) out[`water-glow-${b}`] = `biomes/${b}/water-glow.webp`;
  }
  return out;
}

/**
 * A biome's war leftovers (ART_GUIDE Batch 62): its healing ground's carpet (512 px seamless, one per 4 x 4 tiles) and
 * flowers (three layers side by side; none on the Polar caps or Volcanic ground), and its charcoal stumps (1-3 and a
 * fallen log) at each stage of regrowth (1 bare, 2 sprouting, 3 leafing out). Keys end -<biome> (LAZY_BIOMES).
 */
function leftoverSet(b) {
  const out = { [`heal-${b}`]: `biomes/${b}/heal.webp` };
  if (b !== 'polar' && b !== 'volcanic') out[`heal-flowers-${b}`] = `biomes/${b}/heal-flowers.webp`;
  for (const v of ['1', '2', '3', 'log']) for (let g = 1; g <= 3; g++) out[`stump-${v}-${g}-${b}`] = `biomes/${b}/stump-${v}-${g}.webp`;
  return out;
}

/**
 * A biome's Boulder, Ore vein and Crystal cluster (ART_GUIDE Batch 64; renderer/b/deposits.js): the same shape in every
 * biome, dressed for it (its rock, what settles on it, what grows at its foot), 256 px a tile like the rest of
 * resources/. Keys end -<biome> (LAZY_BIOMES), so each set loads with its biome. Ore and Crystal (and the Alien and
 * Hollow Boulders) have their light at night in -glow images. The Desert's set is resources/<key>.webp: also what a
 * biome without its own version (or before it has loaded) draws. Uranium (Batch 70) has a picture for 4, 3, 2 and 1 left;
 * its light (uranium-<left>-glow) is the same everywhere but on the Bloom and in the Hollow, whose caps are lit too.
 * Titanium (Batch 76) has one for each quarter left, titanium-<4..1>, and its own -glow in every biome (the bare metal in
 * the moonlight); these load only in a game with Titanium on (ensureTiArt in js/render.js).
 */
const RES_GLOWS = { alien: ['boulder', 'ore', 'crystal'], hollow: ['boulder', 'ore', 'crystal'], seafloor: ['boulder', 'ore', 'crystal'] };
function depositSet(b) {
  const out = {};
  for (const k of ['boulder', 'ore', 'crystal']) out[`${k}-${b}`] = `biomes/${b}/${k}.webp`;
  for (const k of RES_GLOWS[b] || ['ore', 'crystal']) out[`${k}-glow-${b}`] = `biomes/${b}/${k}-glow.webp`;
  for (let n = 1; n <= 4; n++) {
    out[`uranium-${n}-${b}`] = `biomes/${b}/uranium-${n}.webp`;
    if (RES_GLOWS[b]) out[`uranium-${n}-glow-${b}`] = `biomes/${b}/uranium-${n}-glow.webp`;
  }
  return { ...out, ...titaniumSet(b) };
}
/** Titanium's pictures on biome b ('' for the Desert's, every other's until its own are in). */
function titaniumSet(b) {
  const out = {}, dir = b ? `biomes/${b}` : 'resources', end = b ? '-' + b : '';
  for (let n = 1; n <= 4; n++) for (const g of ['', '-glow']) out[`titanium-${n}${g}${end}`] = `${dir}/titanium-${n}${g}.webp`;
  return out;
}

/**
 * The realistic Stone, Ore and Crystal (js/landres.js; renderer/b/land_deposits.js): three of each on every biome on land, beside
 * the old ones: <key>-<v>-<biome>, its light at night, <key>-<v>-glow-<biome> (the Stone's: the moonlight on it), and the
 * glints of a rich Ore or Crystal, <key>-<v>-rich-<biome>. Behind the switch window.NEWLAND (js/land-on.js,
 * the script before this one: on unless turned off): without it none of them is listed, so none is loaded and all is as it was.
 */
const LAND_RES = ['desert', 'jungle', 'polar', 'autumn', 'savanna', 'tropical', 'springs', 'swamp', 'volcanic', 'lunar', 'alien', 'hollow', 'emerald'];
function landResSet() {
  const out = {};
  if (typeof window === 'undefined' || !window.NEWLAND) return out;
  for (const b of LAND_RES) for (const v of [1, 2, 3]) for (const k of ['boulder', 'ore', 'crystal']) {
    const f = `${b === 'desert' ? 'resources' : 'biomes/' + b}/${k}-${v}`;
    out[`${k}-${v}-${b}`] = f + '.webp';
    if (k !== 'boulder') out[`${k}-${v}-rich-${b}`] = f + '-rich.webp';
    out[`${k}-${v}-glow-${b}`] = f + '-glow.webp';
  }
  return out;
}

/**
 * The realistic Uranium and Titanium (js/landmetal.js; renderer/b/land_metals.js) on the biomes that have them, behind the same switch:
 * <resource>-<quarters left>-<which>-<biome> and its light at night, <resource>-<left>-<which>-glow-<biome>: three shapes, each whole and
 * dug down to three, two and one quarter. A list of its own, not part of ART_MANIFEST: a biome's Uranium loads only on a map that has it, its Titanium only in a
 * game with Titanium on (loadLandMetal).
 */
const LAND_METALS = ['desert', 'jungle', 'polar', 'autumn', 'savanna', 'tropical', 'springs', 'swamp', 'volcanic', 'lunar', 'alien', 'hollow', 'emerald'];
const LAND_METAL_ART = (() => {
  const out = {};
  if (typeof window === 'undefined' || !window.NEWLAND) return out;
  for (const b of LAND_METALS) for (const k of ['uranium', 'titanium']) for (const n of [4, 3, 2, 1]) for (const v of [1, 2, 3]) {
    out[`${k}-${n}-${v}-${b}`] = `biomes/${b}/${k}-${n}-${v}.webp`;
    out[`${k}-${n}-${v}-glow-${b}`] = `biomes/${b}/${k}-${n}-${v}-glow.webp`;
  }
  return out;
})();

/**
 * The Gray Sound's sea bed (renderer/tools/render_seabed.sh; ART_GUIDE, The Gray Sound): a biome's terrain, plants and
 * deposits as above, with the drifts that make the silt lie differently from place to place and the stones, shells and
 * sea creatures scattered on it (js/ocean-bed-ui.js). There is no Uranium or Titanium down there and no other water, so none of these.
 */
function seafloorSet() {
  const out = { ...biomeSet('seafloor'), ...depositSet('seafloor'), 'drifts-seafloor': 'biomes/seafloor/drifts.webp', 'bits-seafloor': 'biomes/seafloor/bits.webp' };
  for (const k of Object.keys(out)) if (/^(water|uranium|titanium)-/.test(k)) delete out[k];
  // (three of each deposit: the first under the plain name, the others numbered)
  for (const k of RES_GLOWS.seafloor) for (const v of [1, 2, 3]) for (const g of ['', '-glow']) out[`${k}${v > 1 ? '-' + v : ''}${g}-seafloor`] = `biomes/seafloor/${k}-${v}${g}.webp`;
  return out;
}

/** A robot's driving frames for both teams plus its brake and boost overlays (WebP). */
function driveSet(type) {
  const out = {};
  for (const team of [0, 1]) for (let f = 0; f < 4; f++) out[`${type}@${team}-f${f}`] = { src: `bots/${type}@${team}-f${f}.webp`, shadow: true };
  out[`${type}-brake`] = `bots/${type}-brake.webp`;
  out[`${type}-boost`] = `bots/${type}-boost.webp`;
  return out;
}

/** Team frames '<type>@<team>-f0' … for an animated vehicle (WebP, in bots/). */
function frames(type, n) {
  const out = {};
  for (const team of [0, 1]) for (let f = 0; f < n; f++) out[`${type}@${team}-f${f}`] = `bots/${type}@${team}-f${f}.webp`;
  return out;
}

/** Several images in one folder, keyed by their names. */
/** The Walls and Gates set: every piece for both teams, and its six spark frames. */
const WALL_PIECES = ['wall-post', 'wall-n', 'wall-e', 'wall-s', 'wall-w', 'wall-hub-ew', 'wall-hub-ns', 'gate-ew-closed', 'gate-ew-open', 'gate-ns-closed', 'gate-ns-open'];
const WALL_ART = (() => {
  const o = {};
  for (const p of WALL_PIECES) for (const t of [0, 1]) {
    o[`${p}@${t}`] = B3D(`buildings/walls/${p}@${t}.webp`);
    for (let f = 0; f < 6; f++) o[`${p}@${t}-spark-f${f}`] = B3D(`buildings/walls/${p}@${t}-spark-f${f}.webp`);
  }
  return o;
})();

function files(dir, keys) {
  const out = {};
  for (const k of keys) out[k] = `${dir}/${k}.webp`;
  return out;
}

const ART_MANIFEST = {
  // Priority 1: what you see constantly
  // The Command Base (internal key "lander"): a 3D fortified base on the shared pad, drawn bigger than the rest.
  'lander@0': { src: 'buildings/lander@0.webp', scale: 2.4, anchor: [0.5, 0.615] },
  'lander@1': { src: 'buildings/lander@1.webp', scale: 2.4, anchor: [0.5, 0.615] },
  // Robots: four driving frames per team (bots/<robot>@<team>-f0 … f3, played by distance driven)
  // and brake / boost overlays; no shadow in the images, so `shadow` has the game draw it.
  // (The older single images, bots/<robot>@<team>.png, are no longer used.)
  ...driveSet('worker'), ...driveSet('warbot'), ...driveSet('hauler'), ...driveSet('agribot'), ...driveSet('paver'),
  ...driveSet('bulwark'), ...driveSet('torch'), ...driveSet('skirmisher'), ...driveSet('arccaster'), ...driveSet('railgunner'),
  // The Grader (ART_GUIDE Batch 35, the owner's concept A "Dozer"): driving with the blade raised (its driveSet), at
  // work with it down (grader-work), the heap of earth ahead of the blade at three sizes (team-neutral, drawn under the
  // sprite), and the terraforming effect sheets: clods and dust off the blade (a loop, facing right), earth splashing
  // into water, silt plumes (variants). Drawn by js/terraform.js.
  ...driveSet('grader'),
  // The Tunneler (ART_GUIDE, the Tunneler; the owner's pick A "Auger"): four frames of its cutter head turning, 26 world
  // units across (2.17 tiles), facing east; the tunnel portal facing each way (the anchor: the mouth's tile, its own),
  // open for each team and sealed; the spoil heap fresh and grown. Drawn by js/tunnel.js.
  ...(() => {
    const o = {}, A = { s: [0.5, 0.74], n: [0.5, 0.4], e: [0.69, 0.6], w: [0.305, 0.6] };
    for (const t of [0, 1]) for (let f = 0; f < 4; f++) o[`tunneler@${t}-f${f}`] = { src: `bots/tunneler@${t}-f${f}.webp`, scale: 2.17 };
    for (const d of ['s', 'n', 'e', 'w']) {
      for (const t of [0, 1]) o[`portal-${d}@${t}`] = { src: `buildings/portal-${d}@${t}.webp`, scale: 2.45, anchor: A[d] };
      o[`portal-${d}-sealed`] = { src: `buildings/portal-${d}-sealed.webp`, scale: 2.45, anchor: A[d] };
    }
    o['spoil-1'] = { src: 'buildings/spoil-1.webp', scale: 1.5 }; o['spoil-2'] = { src: 'buildings/spoil-2.webp', scale: 1.5 };
    return o;
  })(),
  ...(() => { const o = {}; for (const t of [0, 1]) for (let f = 0; f < 4; f++) o[`grader-work@${t}-f${f}`] = { src: `bots/grader-work@${t}-f${f}.webp`, shadow: true }; return o; })(),
  'grader-load-1': 'bots/grader-load-1.webp', 'grader-load-2': 'bots/grader-load-2.webp', 'grader-load-3': 'bots/grader-load-3.webp',
  'fx-grader-clods': { src: 'effects/fx-grader-clods.webp', frames: 8, cols: 4, slice: true },
  'fx-grader-splash': { src: 'effects/fx-grader-splash.webp', frames: 8, cols: 4, slice: true },
  'fx-mud-plume': { src: 'effects/fx-mud-plume.webp', frames: 3, cols: 3 },
  // The Troop Carrier (ART_GUIDE, The Troop Carrier: the owner's pick B "Drover"): driving with riders aboard, the cover
  // shut (its driveSet, with the brake and boost overlays), and empty with the cover rolled up (carrier-open, also its
  // Barracks' bay). The rider lamps are lit in code, one a rider (drawCarrierLamps in js/render.js).
  ...driveSet('carrier'),
  ...(() => { const o = {}; for (const t of [0, 1]) for (let f = 0; f < 4; f++) o[`carrier-open@${t}-f${f}`] = { src: `bots/carrier-open@${t}-f${f}.webp`, shadow: true }; return o; })(),
  // The callsigns' special units (ART_GUIDE, the special units: Contingency battles): a driveSet each. Drawn by
  // js/contingency-units-ui.js.
  ...driveSet('quartermaster'), ...driveSet('crucible'), ...driveSet('rainmaker'), ...driveSet('landbeacon'),
  ground: 'tiles/ground.webp',
  // The map art the owner picked (ART_GUIDE, Batch 57): the ramp (one see-through overlay for every biome: the tile's own
  // ground shows through), the Red desert's small cliff faces and fertile soil (each other biome has its own fertile-<b>,
  // biomeSet), the energy crop, with its light at night (-glow, added in the night glow map).
  slope: 'tiles/slope.webp', cliff: 'tiles/cliff.webp', fertile: 'tiles/fertile.webp',
  crop: 'resources/crop.webp', 'crop-glow': 'resources/crop-glow.webp',
  // Batch 58: a River delta's fords (see-through: the river shows through), the Tidal flats (also drawn, faint, under the
  // water at high tide) and the lava banks' fumaroles with the light of their throats (drawn each frame, js/fx.js).
  ford: 'tiles/ford.webp', flat: 'tiles/flat.webp',
  // Batch 59: The Hard Crossing's river ice (frozen over in winter; its warnings, cracks and the change drawn in code, js/planetev.js).
  ice: 'tiles/ice.webp',
  vent: 'resources/vent.webp', 'vent-glow': 'resources/vent-glow.webp',
  // (Fiber's Stalks have no art: each is a clump of Lantern Cane drawn in code for its stage, js/reedcane.js; and Oil
  // none either: a seep is a puddle of crude made in code from its tiles, js/seep.js.)
  // The Desert's Boulder, Ore vein and Crystal cluster (Batch 64), and the fallback for every other biome's (depositSet)
  boulder: 'resources/boulder.webp',
  ore: 'resources/ore.webp', 'ore-glow': 'resources/ore-glow.webp',
  crystal: 'resources/crystal.webp', 'crystal-glow': 'resources/crystal-glow.webp',
  // Uranium (Batch 70), by how much is left: the drawing in code's low dark rock and fan of lime shards, in the others' finish
  ...Object.assign({}, ...[1, 2, 3, 4].map((n) => ({ [`uranium-${n}`]: `resources/uranium-${n}.webp`, [`uranium-${n}-glow`]: `resources/uranium-${n}-glow.webp` }))),
  ...titaniumSet(''), ...titaniumSet('lunar'), // (lunar: a silver-veined chunk, for Argos and the maps out in space; the ten other biomes' are in depositSet)
  // (Argos's own set, biomes/lunar/{boulder,ore,crystal}, stays on file but isn't used: grey on its grey ground, so Argos and
  // the space maps draw the Desert's, in their normal colours. See resArt in js/render.js.)
  ...Object.assign({}, ...['jungle', 'polar', 'autumn', 'savanna', 'swamp', 'volcanic', 'alien', 'springs', 'tropical', 'hollow', 'emerald'].map(depositSet)),
  ...landResSet(), // (the realistic ones, unless js/land-on.js says no)

  // Priority 2: production buildings
  'harvester@0': B3D('buildings/harvester@0.webp'), 'harvester@1': B3D('buildings/harvester@1.webp'),
  'quarry@0': B3D('buildings/quarry@0.webp'), 'quarry@1': B3D('buildings/quarry@1.webp'),
  'mine@0': B3D('buildings/mine@0.webp'), 'mine@1': B3D('buildings/mine@1.webp'),
  'tap@0': B3D('buildings/tap@0.webp'), 'tap@1': B3D('buildings/tap@1.webp'),
  'smelter@0': B3D('buildings/smelter@0.webp'), 'smelter@1': B3D('buildings/smelter@1.webp'),
  'fab@0': B3D('buildings/fab@0.webp'), 'fab@1': B3D('buildings/fab@1.webp'),
  'foundry@0': B3D('buildings/foundry@0.webp'), 'foundry@1': B3D('buildings/foundry@1.webp'),

  // Priority 3: the rest
  'outpost@0': B3D('buildings/outpost@0.webp'),
  'outpost@1': B3D('buildings/outpost@1.webp'),
  // The Pulse Turret in 3D: a fixed base and the gun head in 16 directions (0 = right, then clockwise on
  // screen), each team's own, on the base's canvas.
  'turret@0': B3D('buildings/turret@0.webp'), 'turret@1': B3D('buildings/turret@1.webp'),
  ...(() => { const o = {}; for (const t of [0, 1]) for (let k = 0; k < 16; k++) o[`turret-head-${k}@${t}`] = B3D(`buildings/turret-head-${k}@${t}.webp`); return o; })(),
  'depot@0': B3D('buildings/depot@0.webp'), 'depot@1': B3D('buildings/depot@1.webp'),
  'grower@0': B3D('buildings/grower@0.webp'), 'grower@1': B3D('buildings/grower@1.webp'),
  'site@0': B3D('buildings/site@0.webp'), 'site@1': B3D('buildings/site@1.webp'),
  // (a site's parts while a building goes up: js/buildsite-ui.js, renderer/tools/install_site.py)
  ...Object.fromEntries(['site-base@0', 'site-base@1', ...[0, 1].flatMap((l) => [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => `crane-${l}-f${k}`)), 'scaf-1', 'scaf-2', 'scaf-3'].map((k) => [k, B3D(`buildings/${k}.webp`)])),
  water: 'tiles/water.webp',
  rock: 'tiles/rock.webp',

  // The second 3D set: the rest of the economy buildings, plus the Ramp (build menu and preview).
  'charger@0': B3D('buildings/charger@0.webp'), 'charger@1': B3D('buildings/charger@1.webp'),
  'farm@0': B3D('buildings/farm@0.webp'), 'farm@1': B3D('buildings/farm@1.webp'),
  'pump@0': B3D('buildings/pump@0.webp'), 'pump@1': B3D('buildings/pump@1.webp'),
  'refinery@0': B3D('buildings/refinery@0.webp'), 'refinery@1': B3D('buildings/refinery@1.webp'),
  'fueltank@0': B3D('buildings/fueltank@0.webp'), 'fueltank@1': B3D('buildings/fueltank@1.webp'),
  // Burning oil's ruins (renderer/b/oilruin.js; tools/render_oilruin.sh, tools/install_oilruin.py): an Oil Pump, a Refinery
  // or a Fuel Tank destroyed by force, wrecked and charred, team-neutral, framed like the building (js/warfx.js WARFX.oil).
  'oilwell-ruin': B3D('buildings/oilwell-ruin.webp'), 'refinery-ruin': B3D('buildings/refinery-ruin.webp'), 'fueltank-ruin': B3D('buildings/fueltank-ruin.webp'),
  // Building ruins (renderer/b/ruin.js; tools/render_ruins.sh, tools/install_ruins.py): what a building destroyed by
  // force leaves (js/ruins.js), team-neutral, by family, and the Command Base's, the Keep's and the Bot Foundry's own.
  // Framed like the buildings (B3D), drawn at the size of the building they were; the megastructure's framed for a 3 x 3 square.
  ...Object.fromEntries(['industry', 'plant', 'fort', 'tower', 'depot', 'lander', 'keep', 'foundry'].map((k) => [`ruin-${k}`, B3D(`buildings/ruins/ruin-${k}.webp`)])),
  'ruin-mega': { src: 'buildings/ruins/ruin-mega.webp', scale: 4.1911, anchor: [0.5, 0.6] },
  // Container yards (renderer/b/yard.js; tools/render_yard.sh, tools/install_yard.py; ART_GUIDE Batch 48): overlays drawn
  // over a Depot, Rail Station or Command Base with a yard, in the buildings' frame, each cropped round what it shows (so its
  // own scale and anchor); team-neutral. The crane's trolley and spreader are moved, and the boxes (white) stacked and
  // coloured by their goods, in code (drawYardArt, YARD_ART in js/render.js); yard-box-top is a box from above for the
  // vehicles' decks (drawBoxes).
  'yard-pad': { src: 'buildings/yard-pad.webp', scale: 1.173, anchor: [0.5035, 0.2276] },
  'yard-crane': { src: 'buildings/yard-crane.webp', scale: 1.0227, anchor: [0.5882, 0.3225] },
  'yard-trolley': { src: 'buildings/yard-trolley.webp', scale: 0.3227, anchor: [1.3898, 0.1663] },
  'yard-spreader': { src: 'buildings/yard-spreader.webp', scale: 0.2434, anchor: [1.6517, -0.0604] },
  'yard-box': { src: 'buildings/yard-box.webp', scale: 0.3008, anchor: [1.7364, -0.2489] },
  'yard-box-top': 'buildings/yard-box-top.webp',
  'kiln@0': B3D('buildings/kiln@0.webp'), 'kiln@1': B3D('buildings/kiln@1.webp'),
  'tarworks@0': B3D('buildings/tarworks@0.webp'), 'tarworks@1': B3D('buildings/tarworks@1.webp'),
  'roadworks@0': B3D('buildings/roadworks@0.webp'), 'roadworks@1': B3D('buildings/roadworks@1.webp'),
  'ramp@0': B3D('buildings/ramp@0.webp'), 'ramp@1': B3D('buildings/ramp@1.webp'),
  'repair@0': B3D('buildings/repair-bay@0.webp'), 'repair@1': B3D('buildings/repair-bay@1.webp'),
  // The Refit Works (ART_GUIDE Batch 52, renderer/b/works.js): a refit hall with the gold Mk chevrons on its roof, a
  // hazard-striped gantry crane over a warbot hull on a cradle; the game adds the welding sparks (drawWorksMark).
  'works@0': B3D('buildings/refit-works@0.webp'), 'works@1': B3D('buildings/refit-works@1.webp'),
  // Titanium's three goods in the top bar and on panels (the owner's looks B: three pale bars, a blue riveted plate, a cog and
  // a spring). With the rest of Titanium's art these load only in a game with Titanium on (ADV_ART in js/render.js).
  'icon-titanium': 'icons/titanium.svg', 'icon-plate': 'icons/plate.svg', 'icon-mparts': 'icons/mparts.svg',
  // The Command Base on the move (the Moveable Command Base; ART_GUIDE Batch 79, renderer/b/mcb.js and mcbpack.js, look A, the
  // Hauler): four driving frames, twelve of it packing up in the base's own framing, and the empty pad (drawBaseTruck).
  ...Object.fromEntries([['pad', 'pad'], ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((k) => ['p' + k, 'p' + k])].map(([k, f]) => [`basetruck-${k}@0`, { src: `buildings/base-truck-${f}@0.webp`, scale: 2.4, anchor: [0.5, 0.615] }])),
  // (the carts of the gatherers that run on Machine Parts, in layers: js/parts.js, renderer/tools/install_drillcart.py)
  ...Object.fromEntries([...[0, 1].map((t) => '@' + t), '-drill', '-drum', '-reaper', '-laser'].flatMap((k) => [0, 1, 2, 3].map((f) => `digcart${k}-f${f}`)).concat(['ore', 'stone', 'uranium', 'titanium', 'fiber', 'crystal'].map((l) => 'digcart-load-' + l)).map((k) => [k, `bots/${k}.webp`])),
  ...Object.fromEntries([0, 1, 2, 3].map((k) => [`basetruck-f${k}@0`, `bots/base-truck@0-f${k}.webp`])),
  // The Machine Shop (Titanium; ART_GUIDE Batch 74, renderer/b/machshop.js): whole, without its arm, and the arm alone on its way
  // from the table to the belt (one set for every team, cropped to one square; drawMshopArm in js/render.js).
  ...Object.fromEntries([0, 1].flatMap((t) => [[`machineshop@${t}`, B3D(`buildings/machine-shop@${t}.webp`)], [`machineshop-base@${t}`, B3D(`buildings/machine-shop-base@${t}.webp`)]])),
  ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((k) => [`machineshop-work-${k}`, { src: `buildings/machine-shop-work-${k}.webp`, scale: 1.0664, anchor: [0.5, 0.5272] }])),
  // The Ironback (Titanium; ART_GUIDE, The Ironback; renderer/blend/juggernaut_game.py): drawn by js/juggernaut-ui.js.
  ...(() => { const o = {}, add = (k) => { o['juggernaut-' + k] = `bots/juggernaut-${k}.webp`; }; for (const t of [0, 1]) { for (let f = 0; f < 8; f++) add(`hull@${t}-f${f}`); add('turret@' + t); for (let f = 0; f < 4; f++) { add(`up@${t}-f${f}`); add(`down@${t}-f${f}`); } } add('wreck'); return o; })(),
  // The Earthshaker and its Core Works (ART_GUIDE, The Earthshaker; renderer/blend/earthshaker_game.py): drawn by js/shaker-ui.js.
  ...(() => { const o = { 'earthshaker-wreck': 'bots/earthshaker-wreck.webp', 'earthshaker-core': 'bots/earthshaker-core.webp' }; for (const t of [0, 1]) { for (let f = 0; f < 8; f++) o[`earthshaker-walk@${t}-f${f}`] = `bots/earthshaker-walk@${t}-f${f}.webp`; for (let f = 0; f < 3; f++) o[`earthshaker-slam@${t}-f${f}`] = `bots/earthshaker-slam@${t}-f${f}.webp`; for (const k of ['', '-lit']) o[`coreworks${k}@${t}`] = { src: `buildings/coreworks${k}@${t}.webp`, scale: 2.6, anchor: [0.5, 0.6154] }; } return o; })(),
  // The Plate Mill (Titanium; ART_GUIDE Batch 75, renderer/b/platemill.js): the big press over its pit; while it works, the
  // empty pit goes over it and the table and the ram move in it (millDraw in js/plate.js), each cropped to a square of its own.
  'platemill@0': B3D('buildings/plate-mill@0.webp'), 'platemill@1': B3D('buildings/plate-mill@1.webp'),
  'platemill-bed@0': { src: 'buildings/plate-mill-bed@0.webp', scale: 0.5687, anchor: [0.4952, 0.2398] }, 'platemill-bed@1': { src: 'buildings/plate-mill-bed@1.webp', scale: 0.5687, anchor: [0.4952, 0.2398] },
  'platemill-die': { src: 'buildings/plate-mill-die.webp', scale: 0.443, anchor: [0.5, 0.1165] }, 'platemill-ram': { src: 'buildings/plate-mill-ram.webp', scale: 0.3828, anchor: [0.5, 0.7134] },

  // Nuclear race: the Reactor and Nuclear Silo (team versions), the nuclear missile in flight (nose
  // right), the detonation (a 6×4 sheet of 24 frames, played once at 12 fps, ground zero at [0.5, 0.7])
  // and the scorched crater it leaves.
  'reactor@0': B3D('buildings/nuclear-reactor@0.webp'), 'reactor@1': B3D('buildings/nuclear-reactor@1.webp'),
  'nukesilo@0': B3D('buildings/nuclear-silo@0.webp'),
  'nukesilo@1': B3D('buildings/nuclear-silo@1.webp'),
  // The same Silos with no missile in them: drawn until one is armed and ready to fire.
  'nukesilo-empty@0': B3D('buildings/nuclear-silo-empty@0.webp'),
  'nukesilo-empty@1': B3D('buildings/nuclear-silo-empty@1.webp'),
  'nuke-blast': 'effects/nuke-blast-sheet.webp',
  'nuke-scorch': 'effects/nuke-scorch.webp',

  // Freight Truck: the same pattern, drawn bigger. The Tanker is its twin with a fuel tank on the chassis.
  ...driveSet('truck'),
  ...driveSet('tanker'),
  // Naval maps: the Port (team versions, like the Rail Station) and the ships, top-down facing right
  // (Container Ship, Tanker Ship, Ferry; 20 world units across the image, drawn about two tiles wide).
  'port@0': B3D('buildings/port@0.webp', 1.6),
  'port@1': B3D('buildings/port@1.webp', 1.6),
  ...Object.fromEntries(['cargoship', 'tankship', 'ferry'].flatMap((k) => [0, 1].map((t) => [`${k}@${t}`, `bots/${k}@${t}.webp`]))),
  // The naval war (Batch 69, the owner's picks of Dec 21 2026; renderer/b/destroyer.js, coastal.js): the Destroyer A "Shard"
  // (its hull top-down bow east, 2.4 tiles across and turned to its heading; its gun house and laser mount by aim, 16 ways,
  // unturned; the muzzle flash; the hull's soft shadow: drawDestroyer) and the Coastal Battery C "Rampart" (its base, the
  // base battered below 40% armor, its twin-barrel head and muzzle flash by aim, 16 ways).
  'destroyer@0': 'bots/destroyer@0.webp', 'destroyer@1': 'bots/destroyer@1.webp', 'destroyer-flash': 'bots/destroyer-flash.webp', 'destroyer-shadow': 'bots/destroyer-shadow.webp',
  ...(() => { const o = {}; for (let k = 0; k < 16; k++) { o[`destroyer-gun-${k}`] = `bots/destroyer-gun-${k}.webp`; o[`destroyer-aa-${k}`] = `bots/destroyer-aa-${k}.webp`; } return o; })(),
  ...(() => { const o = {}; for (const t of [0, 1]) { o[`coastal@${t}`] = B3D(`buildings/coastal@${t}.webp`, 1.45); o[`coastal-dmg@${t}`] = B3D(`buildings/coastal-dmg@${t}.webp`, 1.45); } for (let k = 0; k < 16; k++) { o[`coastal-head-${k}`] = B3D(`buildings/coastal-head-${k}.webp`, 1.45); o[`coastal-flash-${k}`] = B3D(`buildings/coastal-flash-${k}.webp`, 1.45); } return o; })(),
  // Air: the Airfield's hangar end (its runway is drawn in code), the Drop Outpost, the Cargo Plane (top-down, facing +x).
  'airfield@0': B3D('buildings/airfield@0.webp', 1.6),
  'airfield@1': B3D('buildings/airfield@1.webp', 1.6),
  'dropost@0': B3D('buildings/dropost@0.webp', 2.3),
  'dropost@1': B3D('buildings/dropost@1.webp', 2.3),
  'flak@0': B3D('buildings/flak@0.webp', 1.3), 'flak@1': B3D('buildings/flak@1.webp', 1.3),
  'minigun@0': B3D('buildings/minigun@0.webp', 1.3), 'minigun@1': B3D('buildings/minigun@1.webp', 1.3),
  // The Keep: the concrete base (per team), its roof cannon in 16 directions and six frames of live wire (renderer/b/keep.js).
  'keep@0': B3D('buildings/keep@0.webp', 1.65), 'keep@1': B3D('buildings/keep@1.webp', 1.65),
  tradepost: B3D('buildings/tradepost.webp', 2.0), // the neutral Trade Post (no team)
  uplink: B3D('buildings/uplink.webp', 1.9), // a neutral Uplink (the Uplinks victory; no team: the game lights its ring and beacon)
  'terminal@0': B3D('buildings/terminal@0.webp', 1.6), 'terminal@1': B3D('buildings/terminal@1.webp', 1.6),
  ...(() => { const o = {}; for (let k = 0; k < 16; k++) o[`keep-head-${k}`] = B3D(`buildings/keep-head-${k}.webp`, 1.65); for (let f = 0; f < 6; f++) o[`keep-spark-${f}`] = B3D(`buildings/keep-spark-${f}.webp`, 1.65); return o; })(),
  ...(() => { const o = {}; for (let k = 0; k < 16; k++) o[`flak-head-${k}`] = B3D(`buildings/flak-head-${k}.webp`, 1.3); return o; })(),
  ...(() => { const o = {}; for (let k = 0; k < 16; k++) o[`minigun-head-${k}`] = B3D(`buildings/minigun-head-${k}.webp`, 1.3); return o; })(),
  // Air drops (renderer/b/airdrop.js): a crate under its parachute, a canopy, a landed crate, a spent parachute.
  ...Object.fromEntries(['chute-fall', 'chute', 'crate-drop', 'chute-flat'].flatMap((k) => [0, 1].map((t) => [`${k}@${t}`, `bots/${k}@${t}.webp`]))),
  'cargoplane@0': 'bots/cargoplane@0.webp',
  'cargoplane@1': 'bots/cargoplane@1.webp',
  // The Airship (renderer/b/airship.js v=c, the armoured blimp: top-down, facing +x, 30 world units across, drawn about 3
  // tiles wide; drawAirship spins its lift fans in code) and its ground shadow (its silhouette, softened); the Mooring
  // Mast (renderer/b/mast.js v=c, the armoured pylon: one tile, its mooring cup at [0.5, 0.08]).
  'airship@0': 'bots/airship@0.webp', 'airship@1': 'bots/airship@1.webp', 'airship-shadow': 'bots/airship-shadow.webp',
  'mast@0': B3D('buildings/mast@0.webp'), 'mast@1': B3D('buildings/mast@1.webp'),
  // Space (renderer/b/ships.js, launchpad.js, pdturret.js, drift.js, module.js; tools/render_space.sh, tools/install_space.py):
  // the Shuttle (Frame Tug), Dropship (Clamshell, its ramp in two frames) and Gunship (Lancet), straight down, nose east,
  // flying and parked; the Launch Pad (Cradle Ring, over its 2 by 2 tiles) and the Point-Defence Turret (Twin Rotary, its
  // guns at 8 headings: pdturret-K, K x 45 degrees clockwise from east; pdturret@T is heading 7 for the menus); the drifting
  // asteroids (and two in a tow harness) and the derelict modules (no team derelict, a team's captured). js/space.js draws them.
  ...Object.fromEntries(['shuttle', 'shuttle-park', 'dropship', 'dropship-park', 'dropship-ramp1', 'dropship-ramp2', 'gunship', 'gunship-park'].flatMap((k) => [0, 1].map((t) => [`${k}@${t}`, `bots/${k}@${t}.webp`]))),
  'launchpad@0': B3D('buildings/launchpad@0.webp'), 'launchpad@1': B3D('buildings/launchpad@1.webp'),
  ...Object.fromEntries([0, 1].flatMap((t) => [[`pdturret@${t}`, B3D(`buildings/pdturret-7@${t}.webp`, 1.3)], ...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => [`pdturret-${k}@${t}`, B3D(`buildings/pdturret-${k}@${t}.webp`, 1.3)])])),
  ...Object.fromEntries(['rock-plain', 'rock-ore', 'rock-crystal', 'rock-ore-tow', 'rock-crystal-tow', 'mod-solar', 'mod-dock', 'mod-hulk'].map((k) => [k, `space/${k}.webp`])),
  ...Object.fromEntries(['solar', 'dock', 'hulk'].flatMap((c) => [0, 1].map((t) => [`mod-${c}@${t}`, `space/mod-${c}@${t}.webp`]))),
  // The Graveyard (renderer/b/grave.js; tools/render_grave.sh, tools/install_grave.py): the towable salvage, a debris lane's
  // shards and the Arbiter's relay (derelict, and a team's captured). js/grave.js draws them.
  'grave-salvage-0': 'space/grave-salvage-0.webp', 'grave-salvage-1': 'space/grave-salvage-1.webp', 'grave-salvage-0-tow': 'space/grave-salvage-0-tow.webp', 'grave-salvage-1-tow': 'space/grave-salvage-1-tow.webp', 'grave-junk': 'space/grave-junk.webp',
  'grave-arb': 'space/grave-arb.webp', 'grave-arb@0': 'space/grave-arb@0.webp', 'grave-arb@1': 'space/grave-arb@1.webp',
  // The space maps' last code-drawn parts (ART_GUIDE Batch 68; renderer/b/spaceparts.js, renderer/tools/render_spaceparts.sh,
  // install_spaceparts.py), loaded with the space art: baked with the ground,
  // the drawbridge deck (orb-ramp, 9 by 3 tiles for each way it lies: renderer/terrain/space_bridge.py); every frame, the drawbridge's hinge (orb-barrel) and
  // girders (orb-truss), the Flagship's battery turret and the bridge control boxes (57 degree view, lever down or up: renderer/terrain/space_box.py).
  'orb-ramp': 'space/orb-ramp.webp', 'orb-barrel': 'space/orb-barrel.webp', 'orb-truss': 'space/orb-truss.webp',
  // The space maps' shared look (js/space-look.js; renderer/terrain/space_deck.py, space_hull.py, space_rock.py): worn plates (16 by 16
  // tiles) and their wear (grey, over 24), the coaming and its corner block, the hull below (16 by 2) and its lamps, rubble, a rock at 16 turns.
  'orb-plate': 'space/orb-plate.webp', 'orb-wear': 'space/orb-wear.webp', 'orb-rim': 'space/orb-rim.webp', 'orb-cap': 'space/orb-cap.webp', 'orb-rubble': 'space/orb-rubble.webp', 'orb-soil': 'space/orb-soil.webp', 'orb-tray': 'space/orb-tray.webp',
  'grave-hulk': 'space/grave-hulk.webp', 'grave-arbdeck': 'space/grave-arbdeck.webp', 'grave-rim': 'space/grave-rim.webp', 'grave-skirt': 'space/grave-skirt.webp', 'grave-heap': 'space/grave-heap.webp', 'hull-grave-face': 'space/hull-grave-face.webp', 'hull-grave-lamps': 'space/hull-grave-lamps.webp',
  'hull-orb-face': 'space/hull-orb-face.webp', 'hull-orb-lamps': 'space/hull-orb-lamps.webp',
  ...Object.fromEntries(['plain', 'ore', 'crystal'].flatMap((k) => ['', '-2', '-3'].map((v) => [`rock-${k}${v}-turn`, `space/rock-${k}${v}-turn.webp`]))), // (three shapes of each)
  // What floats and flies there, lit as it turns (js/space-lit.js; renderer/terrain/space_things.py): each one's paint, and its form.
  ...Object.fromEntries(['flagship', 'flagship-launch', 'line', 'line-fireL', 'line-fireR', 'flagship-gun', 'shuttle', 'shuttle-park', 'dropship', 'dropship-park', 'dropship-ramp1', 'dropship-ramp2', 'gunship', 'gunship-park',
    'mod-solar', 'mod-solar-held', 'mod-dock', 'mod-dock-held', 'mod-hulk', 'mod-hulk-held', 'grave-salvage-0', 'grave-salvage-1', 'grave-salvage-0-tow', 'grave-salvage-1-tow', 'grave-junk', 'grave-arb', 'grave-arb-held', 'rock-tow-1', 'rock-tow-2', 'rock-tow-3'].flatMap((k) => ['paint', 'form'].map((p) => [`${k}-${p}`, `space/${k}-${p}.webp`]))),
  'flagship-gun@0': 'space/flagship-gun@0.webp', 'flagship-gun@1': 'space/flagship-gun@1.webp',
  ...Object.fromEntries(['obox', 'obox-up'].flatMap((k) => ['', '@0', '@1'].map((t) => [k + t, { src: `space/${k}${t}.webp`, anchor: [0.5, 0.6145] }]))),
  // The Void Fleet's capital ships (renderer/b/capital.js; tools/render_capital.sh, tools/install_capital.py), straight down,
  // nose east: the Flagship (the canvas's "Tender"; -launch its rails lit, a Gunship going up) and the Line Ship (the canvas's
  // "Line"; -fireL, -fireR its turrets trained to port or starboard, firing). js/fleet.js draws them, with the space art.
  ...Object.fromEntries(['flagship', 'flagship-launch', 'line', 'line-fireL', 'line-fireR'].flatMap((k) => [0, 1].map((t) => [`${k}@${t}`, `bots/${k}@${t}.webp`]))),
  // The Maglev line (renderer/b/maglev.js v=a, Accord Phase 2, installed by tools/install_maglev.py): the Terminal (as big
  // as the Rail Station, its dock MAGLEV.head tiles up the screen), the pylon (no pad, its head MAGLEV.deck tiles up) and
  // the pylon shot down, the pod loaded and empty (top-down, facing +x, one tile) and one tile of guideway running east,
  // which drawMaglevs repeats along a line.
  'magterm@0': B3D('buildings/magterm@0.webp', 1.6), 'magterm@1': B3D('buildings/magterm@1.webp', 1.6),
  'magpylon@0': B3D('buildings/magpylon@0.webp'), 'magpylon@1': B3D('buildings/magpylon@1.webp'),
  'magpylon-cut@0': B3D('buildings/magpylon-cut@0.webp'), 'magpylon-cut@1': B3D('buildings/magpylon-cut@1.webp'),
  'magpod@0': 'bots/magpod@0.webp', 'magpod@1': 'bots/magpod@1.webp', 'magpod-empty@0': 'bots/magpod-empty@0.webp', 'magpod-empty@1': 'bots/magpod-empty@1.webp',
  'magdeck@0': 'tiles/magdeck@0.webp', 'magdeck@1': 'tiles/magdeck@1.webp',
  // The Mass Driver (renderer/b/massdriver.js, look A "Coil Ramp", two tiles long, installed by
  // tools/install_massdriver.py): its ramp pointing each of four ways (e or w lying east-west, n or s north-south:
  // drawBuilding shows the end facing its Catcher; 'mdriver' alone, for the menu, points east), framed wide (MD_FRAME:
  // its scale in tiles and the anchor, the middle of its two tiles, as the install prints them), and the Catcher with its
  // arms open and swung in (as a canister lands).
  ...Object.fromEntries([0, 1].flatMap((t) => [[`mdriver@${t}`, { src: `buildings/mdriver-e@${t}.webp`, ...MD_FRAME }],
    ...['e', 'w', 'n', 's'].map((d) => [`mdriver-${d}@${t}`, { src: `buildings/mdriver-${d}@${t}.webp`, ...MD_FRAME }]),
    [`catcher@${t}`, B3D(`buildings/catcher@${t}.webp`)], [`catcher-closed@${t}`, B3D(`buildings/catcher-closed@${t}.webp`)]])),
  // The megastructures (renderer/b/lance.js and b/dome.js, the owner's look A for both, installed by tools/install_lance.py):
  // the Lance of Corvane's 3 x 3 gun pit, its gun on the turntable turned each of 16 ways (no team colour: one set for
  // every team; drawBuilding lays it over the pit by the Lance's aim), and the Shield Dome's 2 x 2 emitter, framed wide
  // (LANCE_FRAME, DOME_FRAME: the scale in tiles and the anchor, the middle of the square). The dome itself, the beam,
  // the charge rings' glow and the cut are drawn in code (js/render.js, the megastructures).
  ...Object.fromEntries([0, 1].flatMap((t) => [[`lance@${t}`, { src: `buildings/lance@${t}.webp`, ...LANCE_FRAME }], [`dome@${t}`, { src: `buildings/dome@${t}.webp`, ...DOME_FRAME }]])),
  ...Object.fromEntries(Array.from({ length: 16 }, (_, k) => [`lance-head-${k}`, { src: `buildings/lance-head-${k}.webp`, ...LANCE_FRAME }])),
  // Arrival City (renderer/b/city.js, the owner's look A, Four Blocks round a Square, installed by tools/install_city.py):
  // the 4 x 4 City and the City knocked down (battle-damaged, dark), framed wide (CITY_FRAME); its four tiers of lights
  // (light to add, one set for every team and time of day: drawCity lights them tier by tier at dusk, on a timer), the
  // LED strips round its roofs in white (tinted in the owner's colour in code), and what still burns on the wreck.
  ...Object.fromEntries([0, 1].flatMap((t) => [[`city@${t}`, { src: `buildings/city@${t}.webp`, ...CITY_FRAME }], [`city-down@${t}`, { src: `buildings/city-down@${t}.webp`, ...CITY_FRAME }]])),
  ...Object.fromEntries(['0', '1', '2', '3', 'down'].map((k) => [`city-lit-${k}`, { src: `buildings/city-lit-${k}.webp`, ...CITY_FRAME }])),
  'city-led': { src: 'buildings/city-led.webp', ...CITY_FRAME },
  // The Orbital Lift (renderer/b/lift.js, the owner's look A, the Beacon Cable, installed by tools/install_lift.py): the
  // 3 x 3 anchor pad, and the pad below 30% of its armor (battle-damaged), framed wide (LIFT_FRAME). The cable above its
  // foot, its climbers and lights, its shadow and its fall are drawn in code (js/render.js, the Orbital Lift).
  ...Object.fromEntries([0, 1].flatMap((t) => [[`lift@${t}`, { src: `buildings/lift@${t}.webp`, ...LIFT_FRAME }], [`lift-down@${t}`, { src: `buildings/lift-down@${t}.webp`, ...LIFT_FRAME }]])),
  // The Great Uplink (renderer/b/gup.js, the owner's look A, the Dish Array, installed by tools/install_gup.py): the
  // dish array, whole and below 30% of its armor; its transmission is drawn in code (drawGupSignals).
  ...Object.fromEntries([0, 1].flatMap((t) => [[`gup@${t}`, { src: `buildings/gup@${t}.webp`, ...GUP_FRAME }], [`gup-down@${t}`, { src: `buildings/gup-down@${t}.webp`, ...GUP_FRAME }]])),
  // The Mandate Array (renderer/b/mandate.js, the owner's look A, the Crown Dish, installed by tools/install_mandate.py):
  // the tower on its pad without its head, and its two build stages; its head (the turned mount and the dish) turned
  // each of 16 ways (0 east, then clockwise), on the same frame, turned to its target as a turret's (drawMandate); the
  // lock's beam and the held colony's rings are drawn in code (drawMandateBeams).
  ...Object.fromEntries([0, 1].flatMap((t) => ['mandate', 'mandate-site1', 'mandate-site2'].map((k) => [`${k}@${t}`, { src: `buildings/${k}@${t}.webp`, ...MANDATE_FRAME }]))),
  ...Object.fromEntries([0, 1].flatMap((t) => Array.from({ length: 16 }, (_, k) => [`mandate-head-${k}@${t}`, { src: `buildings/mandate-head-${k}@${t}.webp`, ...MANDATE_FRAME }]))),
  // The Sundering Ray (renderer/b/sunder.js, the owner's look B, the Piston Battery, installed by tools/install_sunder.py):
  // the pad and block with its bore tower, and its two construction stages, framed wide (SUNDER_FRAME); its moving parts
  // each their own layer on the same frame, no team colour: the two great rams at three heights and the six ram plates
  // seated or raised (drawSunder pumps them in code, and draws the glow, the smoke, the ripple and the cracks).
  ...Object.fromEntries([0, 1].flatMap((t) => ['sunder', 'sunder-site1', 'sunder-site2'].map((k) => [`${k}@${t}`, { src: `buildings/${k}@${t}.webp`, ...SUNDER_FRAME }]))),
  ...Object.fromEntries(['w', 'e'].flatMap((w) => [0, 1, 2].map((e) => [`sunder-ram-${w}-${e}`, { src: `buildings/sunder-ram-${w}-${e}.webp`, ...SUNDER_FRAME }]))),
  ...Object.fromEntries([0, 1, 2, 3, 4, 5].flatMap((k) => [0, 1].map((e) => [`sunder-plate-${k}-${e}`, { src: `buildings/sunder-plate-${k}-${e}.webp`, ...SUNDER_FRAME }]))),
  // The Deep Core (renderer/b/deepcore.js, the owner's look A, the Headframe, installed by tools/install_deepcore.py): the
  // tower and its yard without the wheels (deepcore@T, every time of day), and the two wheels turning, 8 frames through
  // 60 degrees (deepcore-work-K, one set for every team), drawn over it by drawDeep; the shaft's glow and the gauge in code.
  ...Object.fromEntries([0, 1].map((t) => [`deepcore@${t}`, { src: `buildings/deepcore@${t}.webp`, ...DEEP_FRAME }])),
  ...Object.fromEntries(Array.from({ length: 8 }, (_, k) => [`deepcore-work-${k}`, { src: `buildings/deepcore-work-${k}.webp`, ...DEEP_FRAME }])),
  // Terraforming stage 5 (renderer/b/reservoir.js, Dew Towers, and leveller.js, Bucket Wheel; installed by tools/install_t5.py):
  // each without its moving parts (<k>@T, every time of day), the moving parts alone in 4 frames (<k>-work-F, one set for
  // every team, drawn over it by t5DrawBuilding), and its two build stages (<k>-site1@T, <k>-site2@T).
  ...Object.fromEntries(['reservoir', 'leveller'].flatMap((k) => [0, 1].flatMap((t) => [k, `${k}-site1`, `${k}-site2`].map((n) => [`${n}@${t}`, { src: `buildings/${n}@${t}.webp`, ...T5_FRAME }])))),
  ...Object.fromEntries(['reservoir', 'leveller'].flatMap((k) => [0, 1, 2, 3].map((f) => [`${k}-work-${f}`, { src: `buildings/${k}-work-${f}.webp`, ...T5_FRAME }]))),
  // The Leveller with its boom slewed to the other three quarters (leveller-hH@T, H 1..3, every time of day, and its moving
  // parts leveller-hH-work-F; renderer/tools/render_t5_slew.sh, install_t5_slew.py): t5Heading turns it toward its work.
  ...Object.fromEntries([1, 2, 3].flatMap((h) => [...[0, 1].map((t) => [`leveller-h${h}@${t}`, { src: `buildings/leveller-h${h}@${t}.webp`, ...T5_FRAME }]),
    ...[0, 1, 2, 3].map((f) => [`leveller-h${h}-work-${f}`, { src: `buildings/leveller-h${h}-work-${f}.webp`, ...T5_FRAME }])])),
  // The Atmosphere Engine (renderer/b/atmos.js, the owner's look A, the Rain Tower, installed by tools/install_atmos.py): the
  // cooling-tower shell, its fans and control house (atmos@T, every time of day); the plume, its night light and the rain in code.
  ...Object.fromEntries([0, 1].map((t) => [`atmos@${t}`, { src: `buildings/atmos@${t}.webp`, ...ATMOS_FRAME }])),
  'bomber@0': 'bots/bomber@0.webp',
  'bomber@1': 'bots/bomber@1.webp',
  // Generator (one version for both teams, like the factories), and its working loop: fans and power bus.
  'generator@0': B3D('buildings/generator@0.webp'), 'generator@1': B3D('buildings/generator@1.webp'),
  ...Object.fromEntries([0, 1, 2, 3, 4, 5, 6, 7].map((k) => [`generator-work-${k}`, B3D(`buildings/generator-work-${k}.webp`)])),
  // Working loops (8 frames, played while the building works): the Smelter's furnace glow and embers and
  // the Refinery's blinking column lights (both light), and the Oil Pump's walking beam nodding through
  // a stroke, drawn over the pump without its beam ('pump-base') while it pumps.
  ...Object.fromEntries(['smelter', 'refinery', 'pump'].flatMap((b) => [0, 1, 2, 3, 4, 5, 6, 7].map((k) => [`${b}-work-${k}`, B3D(`buildings/${b}-work-${k}.webp`)]))),
  'pump-base@0': B3D('buildings/pump-base@0.webp'), 'pump-base@1': B3D('buildings/pump-base@1.webp'),
  // The factories at work (ART_GUIDE Batch 84): each one's moving parts, cropped to a square (WORK_LOOPS), over its picture, or over the
  // building without them ('<b>-base') where they leave the place they stand in when idle; at every time of day.
  ...Object.fromEntries(Object.entries(WORK_LOOPS).flatMap(([b, [n, x, y, s]]) => Array.from({ length: n }, (_, k) => [`${b}-work-${k}`, { src: `buildings/${b}-work-${k}.webp`, scale: +((1.4 * s) / 512).toFixed(4), anchor: [+((256 - x) / s).toFixed(4), +((314.88 - y) / s).toFixed(4)] }]))),
  ...Object.fromEntries(['foundry', 'armory', 'munitions', 'mine', 'quarry'].flatMap((b) => [0, 1].map((t) => [`${b}-base@${t}`, B3D(`buildings/${b}-base@${t}.webp`)]))),
  // Terraforming, stage 2 (ART_GUIDE Batch 36: renderer/b/composter.js, nursery.js, wpump.js, installed by
  // tools/install_t2.py): the Composter (concept A "Drum"), the Tree Nursery (concept C "Pivot") and the Water Pump
  // (concept B "Screw Lift"; its key is wpump, as the Oil Pump's is pump), each with its working loop (the drum, the
  // boom over the Nursery without it, 'nursery-base', and the screw), at every time of day.
  ...Object.fromEntries(['composter', 'nursery', 'wpump'].flatMap((b) => [0, 1].map((t) => [`${b}@${t}`, B3D(`buildings/${b}@${t}.webp`)]))),
  'nursery-base@0': B3D('buildings/nursery-base@0.webp'), 'nursery-base@1': B3D('buildings/nursery-base@1.webp'),
  ...Object.fromEntries(['composter', 'nursery', 'wpump'].flatMap((b) => [0, 1, 2, 3, 4, 5, 6, 7].map((k) => [`${b}-work-${k}`, B3D(`buildings/${b}-work-${k}.webp`)]))),
  // The groves a Tree Nursery plants, one tile each, at their three stages (1 saplings, 2 young, 3 mature) in four
  // variants (renderer/b/grove.js), and a sprinkler head at a watered pipe's end (b/sprinkler.js): drawn with the
  // ground and graded with it (js/terraform2.js).
  ...Object.fromEntries([1, 2, 3].flatMap((g) => [1, 2, 3, 4].map((v) => [`grove-${g}-${v}`, `resources/grove-${g}-${v}.webp`]))),
  sprinkler: 'resources/sprinkler.webp',
  // Terraforming, stage 3 (ART_GUIDE Batch 37: renderer/b/seamdrill.js, seedmast.js, thermal.js, seedbed.js, installed by
  // tools/install_t3.py): the Seam Drill (concept A "Derrick"), the Seed Mast (concept B "Charge Mast") and the Thermal
  // Plant (concept A "Cooling Tower"), each with its working loop (the top drive over the drill without it,
  // 'seamdrill-base'; the mast's rings; the turbine hall's windows), at every time of day; the Crystal Seedbed's tile for
  // its five looks in three variants (drawn with the ground, js/terraform3.js) and its night glow.
  ...Object.fromEntries(['seamdrill', 'seedmast', 'thermal'].flatMap((b) => [0, 1].map((t) => [`${b}@${t}`, B3D(`buildings/${b}@${t}.webp`)]))),
  'seamdrill-base@0': B3D('buildings/seamdrill-base@0.webp'), 'seamdrill-base@1': B3D('buildings/seamdrill-base@1.webp'),
  ...Object.fromEntries(['seamdrill', 'seedmast', 'thermal'].flatMap((b) => [0, 1, 2, 3, 4, 5, 6, 7].map((k) => [`${b}-work-${k}`, B3D(`buildings/${b}-work-${k}.webp`)]))),
  ...Object.fromEntries([0, 1, 2, 3, 4].flatMap((g) => [1, 2, 3].map((v) => [`seedbed-${g}-${v}`, `resources/seedbed-${g}-${v}.webp`]))),
  ...Object.fromEntries([0, 1, 2, 3].map((g) => [`seedbed-${g}-glow`, `resources/seedbed-${g}-glow.webp`])),
  // Grow lamps (ART_GUIDE Batch 81: renderer/b/growlight.js, installed by tools/install_lamps.py): the Grove Lamp and the
  // Farm Lamp, for the caves (js/lamps.js), at every time of day.
  ...Object.fromEntries(['grovelamp', 'farmlamp'].flatMap((b) => [0, 1].map((t) => [`${b}@${t}`, B3D(`buildings/${b}@${t}.webp`)]))),
  // Terraforming, stage 4 (ART_GUIDE Batch 38: renderer/walls/b/earthwork.js, renderer/b/sluice.js and tunnel.js,
  // installed by tools/install_t4.py): the earthworks' per-tile pieces on the walls' camera (an arm toward each joined
  // side, then the post with the team's stake, lamp or cat's-eye), at three looks, baked with the ground (js/terraform4.js),
  // and the posts' night lights; the Sluice for each side its water can be on, shut and open (the Mass Driver's frame);
  // the Sap Head with its four-frame work loop; the Sap Exit.
  ...Object.fromEntries(['bank', 'trench', 'teeth'].flatMap((k) => [0, 1, 2].flatMap((d) => [
    ...['n', 'e', 's', 'w'].map((p) => [`ew-${k}-${p}-${d}`, B3D(`resources/ew/ew-${k}-${p}-${d}.webp`)]),
    ...[0, 1].map((t) => [`ew-${k}-post-${d}@${t}`, B3D(`resources/ew/ew-${k}-post-${d}@${t}.webp`)]),
    ...(k === 'bank' ? [0, 1].flatMap((t) => ['ew', 'ns'].map((a) => [`ew-${k}-hub-${a}-${d}@${t}`, B3D(`resources/ew/ew-${k}-hub-${a}-${d}@${t}.webp`)])) : []),
    ...(d < 2 ? [0, 1].map((t) => [`ew-${k}-glow-${d}@${t}`, B3D(`resources/ew/ew-${k}-glow-${d}@${t}.webp`)]) : []),
  ]))),
  ...Object.fromEntries([0, 1].flatMap((t) => ['n', 's', 'e', 'w'].flatMap((d) => ['', '-open'].map((o) => [`sluice-${d}${o}@${t}`, { src: `buildings/sluice-${d}${o}@${t}.webp`, ...MD_FRAME }])))),
  ...Object.fromEntries([0, 1].flatMap((t) => [0, 1, 2, 3].map((f) => [`saphead-f${f}@${t}`, B3D(`buildings/saphead-f${f}@${t}.webp`)]))),
  'sapexit@0': B3D('buildings/sapexit@0.webp'), 'sapexit@1': B3D('buildings/sapexit@1.webp'),
  // Diesel smoke: 12 frames of 64 x 64 (4 x 3), one puff each, seen from above. Not fx- names: they're
  // graded with the light at dusk and night like other smoke.
  'smoke-exhaust': { src: 'effects/fx-exhaust.webp', frames: 12, cols: 4 },
  // A fuel blast (a Tanker or Refinery going up): 16 frames of 256 x 256 (4 x 4), ground zero 2/3 down. Made with
  // renderer/fx/fuelblast.py.
  'fx-fuel-blast': { src: 'effects/fx-fuel-blast.webp', frames: 16, cols: 4 },
  // The battle effects (ART_GUIDE Batch 15, redrawn Nov 2026): painted sheets made with renderer/fx/battle.py, in the
  // fuel blast's look. The fireball, the muzzle flash and the tracers keep their light on the ground drawn in code.
  'fx-explosion': { src: 'effects/fx-explosion.webp', frames: 16, cols: 4, slice: true },
  'fx-muzzle': { src: 'effects/fx-muzzle.webp', frames: 4, cols: 4, slice: true },
  'fx-impact': { src: 'effects/fx-impact.webp', frames: 8, cols: 4, slice: true },
  'fx-spark': { src: 'effects/fx-spark.webp', frames: 6, cols: 6, slice: true },
  'fx-smoke': { src: 'effects/fx-smoke.webp', frames: 16, cols: 4, slice: true },
  'fx-debris': { src: 'effects/fx-debris.webp', frames: 12, cols: 4, slice: true },
  'fx-dustcloud': { src: 'effects/fx-dustcloud.webp', frames: 16, cols: 4, slice: true },
  'decal-scorch': { src: 'effects/decal-scorch.webp', frames: 4, cols: 4, slice: true },
  'decal-pock': { src: 'effects/decal-pock.webp', frames: 4, cols: 4, slice: true },
  'decal-burn': { src: 'effects/decal-burn.webp', frames: 4, cols: 4, slice: true },
  // War scars' holes, lit heightfields baked into the ground (renderer/fx/scars.py): each frame a variant.
  'scar-crater': { src: 'effects/scar-crater.webp', frames: 4, cols: 4 },
  'scar-hole': { src: 'effects/scar-hole.webp', frames: 8, cols: 8 },
  // War's leftovers (ART_GUIDE Batch 62), baked into the ground with the scars, 256 px, the ground point in the middle,
  // lit from the upper left (drawn unrotated): the fallen robots (renderer/b/leftovers.js) with their colony's paint as a
  // -team mask (tinted with the owner's colour), a building's rubble, stripped frames, the skeletons; and the healing
  // ground's growth order (renderer/terrain/heal_carpet.py). Each biome's carpet and stumps: leftoverSet.
  ...files('scars', ['scrap-bits-1', 'scrap-bits-2', 'scrap-bits-3', 'scrap-hull-1', 'scrap-hull-2', 'scrap-hull-3', 'scrap-wreck-1', 'scrap-wreck-2']
    .flatMap((k) => [k, k + '-team'])),
  ...files('scars', ['scrap-rubble-1', 'scrap-rubble-2', 'scrap-cut-1', 'scrap-cut-2', 'bones-0-1', 'bones-0-2', 'bones-1-1', 'bones-1-2', 'bones-2-1', 'bones-2-2', 'heal-order']),
  // Pipeline tiles (ART_GUIDE Batch 78, renderer/blend/works_game.py), 256 px a tile, each turn its own picture; the raised ones a quarter tile taller.
  ...files('pipes', [['straight', 2], ['corner', 4], ['tee', 4], ['cross', 1], ['end', 4], ['raised', 2], ['raised-m', 2], ['raised-a', 4]].flatMap(([p, n]) => Array.from({ length: n }, (_, q) => `pipe-${p}-${q}`))),
  'smoke-exhaust-heavy': { src: 'effects/fx-exhaust-heavy.webp', frames: 12, cols: 4 },
  // The last crude code drawings rendered (ART_GUIDE Batch 65, the owner's picks; renderer/b/crude.js, made by
  // renderer/tools/render_crude.sh and install_crude.py). The code drawing stays the fallback for each.
  // Road and rail tunnels through rock (pick A "Cut-and-cover lid"), baked with the ground like the track: the road's bore
  // piece for its arms (e, ew, es, esw, x: turned clockwise to fit, drawCrossing) and a portal for each side that opens
  // onto open ground (not turned); the rail tunnel's vent cap and portals (drawRailTunnel). 128 px; each with a -glow
  // layer (64 px) for the night glow map (roadTunnelGlow, railTunnelGlow).
  ...files('roads', ['tunnel-road-e', 'tunnel-road-ew', 'tunnel-road-es', 'tunnel-road-esw', 'tunnel-road-x', 'tunnel-road-portal-n', 'tunnel-road-portal-e', 'tunnel-road-portal-s', 'tunnel-road-portal-w'].flatMap((k) => [k, k + '-glow'])),
  // The roads (ART_GUIDE Batch 67, the owner's pick A "Kerb & blacktop": renderer/b/roadset.js v=a, made by
  // renderer/tools/render_roads.sh and install_roads.py), baked with the ground (roadArtKey; drawRoad, drawExpress), each
  // turn its own render (drawn unrotated, so the light stays top-left). Road (concrete) and Asphalt: road|asphalt-<shape>-<q>
  // (straight, curve, tee, cross, end with its turning bulb, dot, diag for a staircase, and diag-a and diag-b for its ends, narrowed to meet the straight); one-way Asphalt's -1w pieces
  // carry no centre line. Road's -strip (the kerb's top, lit at night in the owner's colour: roadGlowTile) and -verge (the
  // packed dust either side, tinted per biome) masks serve Asphalt too: the same kerb. The Express lane xl-<piece>-<q> (pair:
  // q the median's side; ramp, end, bend, stop for a lane with nothing beyond it, tee and junction where lanes meet) with
  // its -verge, a pair's barrier crest as -strip and its cat's-eyes and studs as -glow (64 px, the night glow map). The sign
  // gantry gantry-<ew|ns>-<a|b> with its -shadow mask and its boards' -lit wash (drawGantry).
  ...(() => {
    const q = (n) => [0, 1, 2, 3].slice(0, n), k = [];
    for (const [s, n] of [['straight', 2], ['curve', 4], ['tee', 4], ['cross', 1], ['end', 4], ['dot', 1], ['diag', 4], ['diag-a', 4], ['diag-b', 4]]) for (const i of q(n)) {
      k.push(`road-${s}-${i}`, `road-${s}-${i}-strip`, `road-${s}-${i}-verge`, `asphalt-${s}-${i}`);
      if (s !== 'cross' && s !== 'dot') k.push(`asphalt-${s}-1w-${i}`);
    }
    // [piece, turns, with a -verge, a -strip (a pair's barrier), a -glow (cat's-eyes)]
    for (const [p, n, v, st, g] of [['pair', 4, 1, 1, 1], ['lone', 2, 1, 0, 1], ['lone-cross', 2, 1, 0, 1], ['junction', 1, 0, 0, 0],
      ['pair-ramp', 4, 1, 1, 1], ['lone-ramp', 4, 1, 0, 1], ['lone-end', 4, 1, 0, 1], ['pair-end', 4, 1, 1, 1], ['pair-endm', 4, 1, 1, 1],
      ['bend', 4, 1, 0, 1], ['bend-out', 4, 1, 1, 1], ['bend-in', 4, 1, 1, 1], ['lone-stop', 4, 1, 0, 1], ['pair-stop', 4, 1, 1, 1],
      ['pair-stopm', 4, 1, 1, 1], ['lone-tee', 4, 1, 0, 1], ['pair-tee', 4, 0, 1, 1]]) for (const i of q(n)) {
      const b = `xl-${p}-${i}`;
      k.push(b); if (v) k.push(b + '-verge'); if (st) k.push(b + '-strip'); if (g) k.push(b + '-glow');
    }
    for (const d of ['ew', 'ns']) for (const sd of ['a', 'b']) k.push(`gantry-${d}-${sd}`, `gantry-${d}-${sd}-shadow`, `gantry-${d}-${sd}-lit`);
    return files('roads', k);
  })(),
  ...files('rail', ['tunnel-rail-vent', 'tunnel-rail-portal-n', 'tunnel-rail-portal-e', 'tunnel-rail-portal-s', 'tunnel-rail-portal-w'].flatMap((k) => [k, k + '-glow'])),
  // The Airfield's runway (pick A "Asphalt airstrip"): a tile each along +x (end, aiming point, plain middle; the far half
  // turned round), the strip 0.84 of the tile wide, the edge lights' fittings every half tile where drawRunway lights them.
  ...files('buildings', ['runway-end', 'runway-aim', 'runway-mid']),
  // Missiles, bombs and shells in flight (pick A "Strike missile / iron bomb"), nose along +x, 128 px: team versions, the
  // missile's flame (added, flickering), the napalm canister.
  ...files('effects', ['missile@0', 'missile@1', 'missile-flame-glow', 'bomb@0', 'bomb@1', 'bomb-napalm', 'shell@0', 'shell@1']),
  // A loot crate (pick A "Salvage crate"), seen from 70 degrees, with its lid's mask (-team: tinted the good's colour).
  ...files('effects', ['loot-crate', 'loot-crate-team']),
  // Loose cargo on trucks and trains (pick A "Loose bulk"), one sprite per good laid in each of the bed's cells.
  ...files('bots', ['fiber', 'stone', 'ore', 'crystal', 'alloy', 'chip', 'crude', 'fuel', 'cement', 'asphalt', 'ammo', 'warhead', 'uranium', 'fissile'].map((g) => 'load-' + g)),
  // Feed conveyors (pick A "Troughed belt"): 4 frames of the belt running toward +x (the building fed), and the pipe for
  // Crude and Fuel; 2:1, tiled along the link (drawFeedLink).
  ...files('buildings', ['feed-belt-f0', 'feed-belt-f1', 'feed-belt-f2', 'feed-belt-f3', 'feed-pipe']),
  // Armoured trains (pick A "Riveted skirts"): plate overlays in the freight cars' frame, the gun ring, the pulse cannon's
  // head (and its emitter's light) and the twin flak head, turned in code (drawTrainArmor).
  ...files('bots', ['armor-loco@0', 'armor-loco@1', 'armor-wagon@0', 'armor-wagon@1', 'armor-gun-base@0', 'armor-gun-base@1', 'armor-gun-pulse@0', 'armor-gun-pulse@1', 'armor-gun-pulse@0-glow', 'armor-gun-pulse@1-glow', 'armor-gun-flak']),

  // Military buildings (Versus), with team versions: @0 yours (cyan lights), @1 the rival's (red).
  'armory@0': B3D('buildings/armory@0.webp'),
  'armory@1': B3D('buildings/armory@1.webp'),
  'munitions@0': B3D('buildings/munitions@0.webp'),
  'munitions@1': B3D('buildings/munitions@1.webp'),
  'silo@0': B3D('buildings/silo@0.webp'),
  'silo@1': B3D('buildings/silo@1.webp'),
  'silo-empty@0': B3D('buildings/silo-empty@0.webp'),
  'silo-empty@1': B3D('buildings/silo-empty@1.webp'),

  // Biomes: plants for the Red desert, Jungle and Polar worlds, and the Jungle and Polar terrain
  // (512x512 seamless textures, one image per 4x4 tiles; cliffs 128x48). The desert tiles above are 512 too.
  ...Object.fromEntries(['chasm', 'chasm-wall', 'chasm-wall-2', 'chasm-lip-n', 'chasm-lip-w', 'chasm-lip-e']
    .map((k) => [k + '-springs', `biomes/springs/${k}-springs.webp`])),
  ...biomeSet('desert'), ...biomeSet('jungle'), ...biomeSet('polar'),
  ...biomeSet('autumn'), ...biomeSet('savanna'), ...biomeSet('swamp'), ...biomeSet('volcanic'), ...biomeSet('lunar'), ...biomeSet('alien'), ...biomeSet('springs'), ...biomeSet('tropical'), ...biomeSet('emerald'),
  // The Hollow (renderer/b/hollow.js, murmur_moles.js and terrain/*_hollow.py): its own terrain and plants above, and
  // its pieces. Every key ends -hollow, so it all loads only when the Hollow is played (LAZY_BIOMES). The standing
  // pieces (pillars, the Deep's mound) are night renders, drawn as they are; the rest are lit like the ground and
  // graded with it, their light in -glow images.
  ...biomeSet('hollow'),
  ...seafloorSet(),
  ...Object.assign({}, ...['desert', 'jungle', 'polar', 'autumn', 'savanna', 'swamp', 'volcanic', 'alien', 'springs', 'tropical', 'hollow', 'emerald'].map(leftoverSet)),
  'wall-hollow': 'biomes/hollow/wall.webp', // the cave wall's face over a floor tile under rock (128 x 64, four tiles across)
  // Hollowgate's cave mouths (js/mouths.js, renderer/b/cavemouth.js; ART_GUIDE Batch 41): a wall section's layers in the
  // terrain's projection, 64 px a tile, cropped (MOUTH_ART has where), for the surface south of the wall (-s) and north (-n).
  'mouth-floor-s-hollow': 'biomes/hollow/mouth-floor-s.webp',
  'mouth-rock-s-hollow': 'biomes/hollow/mouth-rock-s.webp',
  'mouth-lip-s-hollow': 'biomes/hollow/mouth-lip-s.webp',
  'mouth-key-s-hollow': 'biomes/hollow/mouth-key-s.webp',
  'mouth-glow-s-hollow': 'biomes/hollow/mouth-glow-s.webp',
  'mouth-keyglow-s-hollow': 'biomes/hollow/mouth-keyglow-s.webp',
  'mouth-floor-n-hollow': 'biomes/hollow/mouth-floor-n.webp',
  'mouth-rock-n-hollow': 'biomes/hollow/mouth-rock-n.webp',
  'mouth-lip-n-hollow': 'biomes/hollow/mouth-lip-n.webp',
  'mouth-key-n-hollow': 'biomes/hollow/mouth-key-n.webp',
  'mouth-glow-n-hollow': 'biomes/hollow/mouth-glow-n.webp',
  'mouth-keyglow-n-hollow': 'biomes/hollow/mouth-keyglow-n.webp',
  'vein-hollow': { src: 'biomes/hollow/vein.webp', scale: 1.4, anchor: [0.5, 0.6145] }, // a Bloom vein (the Hollow's Fiber)
  'vein-glow-hollow': { src: 'biomes/hollow/vein-glow.webp', scale: 1.4, anchor: [0.5, 0.6145] },
  'floater-hollow': { src: 'biomes/hollow/floater.webp', scale: 8.3, anchor: [0.5, 0.4] }, // a floating Crystal mass: over its platform and the chasm
  'floater-glow-hollow': { src: 'biomes/hollow/floater-glow.webp', scale: 8.3, anchor: [0.5, 0.4] },
  'chamber-hollow': { src: 'biomes/hollow/chamber.webp', scale: 3.35, anchor: [0.5, 0.52] }, // a side chamber's floor: robot parts in rows
  'chamber-glow-hollow': { src: 'biomes/hollow/chamber-glow.webp', scale: 3.35, anchor: [0.5, 0.52] },
  'pillar-1-hollow': { src: 'biomes/hollow/pillar-1.webp', scale: 3.3, anchor: [0.5, 0.8] }, // stone pillars rising into the dark
  'pillar-2-hollow': { src: 'biomes/hollow/pillar-2.webp', scale: 3.3, anchor: [0.5, 0.8] },
  'deep-mound-hollow': { src: 'biomes/hollow/deep-mound.webp', scale: 5.6, anchor: [0.5, 0.6145] }, // the Burrow's level 4
  'deep-mound-pulse-hollow': { src: 'biomes/hollow/deep-mound-pulse.webp', scale: 5.6, anchor: [0.5, 0.6145] }, // the light its veins add (deepPulse)
  'breach-light-hollow': 'biomes/hollow/breach-light.webp', // the pool of daylight under a breach (a mask)
  'breach-beam-hollow': 'biomes/hollow/breach-beam.webp', // the shaft of daylight itself, added over everything
  lava: 'biomes/volcanic/water.webp', // lava (Volcano maps, whatever the biome)
  // Caves under the map (js/caves-ui.js: UG_BIOMES says which look goes under which biome): each look's floor, rock, natural
  // opening from above and its foot inside, and what glows. Only the looks a map needs are loaded (ensureCaveArt).
  'cave-limestone-ground': 'caves/limestone-ground.webp', 'cave-limestone-rock': 'caves/limestone-rock.webp', 'cave-limestone-open': 'caves/limestone-open.webp', 'cave-limestone-foot': 'caves/limestone-foot.webp', 'cave-limestone-mouth': 'caves/limestone-mouth.webp', 'cave-limestone-mouth-shut': 'caves/limestone-mouth-shut.webp', 'cave-limestone-mouth-in': 'caves/limestone-mouth-in.webp', 'cave-limestone-mouth-in-shut': 'caves/limestone-mouth-in-shut.webp', 'cave-limestone-mouth-rock': 'caves/limestone-mouth-rock.webp', 'cave-limestone-mouth-glow': 'caves/limestone-mouth-glow.webp',
  'cave-sandstone-ground': 'caves/sandstone-ground.webp', 'cave-sandstone-rock': 'caves/sandstone-rock.webp', 'cave-sandstone-open': 'caves/sandstone-open.webp', 'cave-sandstone-foot': 'caves/sandstone-foot.webp', 'cave-sandstone-mouth': 'caves/sandstone-mouth.webp', 'cave-sandstone-mouth-shut': 'caves/sandstone-mouth-shut.webp', 'cave-sandstone-mouth-in': 'caves/sandstone-mouth-in.webp', 'cave-sandstone-mouth-in-shut': 'caves/sandstone-mouth-in-shut.webp', 'cave-sandstone-mouth-rock': 'caves/sandstone-mouth-rock.webp', 'cave-sandstone-mouth-glow': 'caves/sandstone-mouth-glow.webp',
  'cave-vein-ground': 'caves/vein-ground.webp', 'cave-vein-rock': 'caves/vein-rock.webp', 'cave-vein-open': 'caves/vein-open.webp', 'cave-vein-foot': 'caves/vein-foot.webp', // (Blackrock's: renderer/terrain/terrain_blackrock.py)
  'cave-geode-ground': 'caves/geode-ground.webp', 'cave-geode-rock': 'caves/geode-rock.webp', 'cave-geode-open': 'caves/geode-open.webp', 'cave-geode-foot': 'caves/geode-foot.webp', 'cave-geode-mouth': 'caves/geode-mouth.webp', 'cave-geode-mouth-shut': 'caves/geode-mouth-shut.webp', 'cave-geode-mouth-in': 'caves/geode-mouth-in.webp', 'cave-geode-mouth-in-shut': 'caves/geode-mouth-in-shut.webp', 'cave-geode-mouth-rock': 'caves/geode-mouth-rock.webp', 'cave-geode-mouth-glow': 'caves/geode-mouth-glow.webp', 'cave-geode-ground-glow': 'caves/geode-ground-glow.webp', 'cave-geode-rock-glow': 'caves/geode-rock-glow.webp',
  // The Underway, the one deep cavern under a map (js/deep-look.js; renderer/deep, renderer/terrain/terrain_deep.py): loaded once it has been heard
  'cave-deep-heap': 'deep/heap.webp', 'cave-deep-crystal-1': 'deep/crystal-1.webp', 'cave-deep-crystal-1-glow': 'deep/crystal-1-glow.webp', 'cave-deep-crystal-2': 'deep/crystal-2.webp', 'cave-deep-crystal-2-glow': 'deep/crystal-2-glow.webp', 'cave-deep-ground': 'deep/ground.webp', 'cave-deep-mat': 'deep/mat.webp', 'cave-deep-mound': 'deep/mound.webp', 'cave-deep-mound-foot': 'deep/mound-foot.webp', 'cave-deep-mound-foot-glow': 'deep/mound-foot-glow.webp', 'cave-deep-mound-glow': 'deep/mound-glow.webp', 'cave-deep-parts': 'deep/parts.webp', 'cave-deep-pillar-1': 'deep/pillar-1.webp', 'cave-deep-pillar-1-foot': 'deep/pillar-1-foot.webp', 'cave-deep-pillar-2': 'deep/pillar-2.webp', 'cave-deep-pillar-2-foot': 'deep/pillar-2-foot.webp', 'cave-deep-pillar-2-glow': 'deep/pillar-2-glow.webp', 'cave-deep-pillar-3': 'deep/pillar-3.webp', 'cave-deep-pillar-3-foot': 'deep/pillar-3-foot.webp', 'cave-deep-pillar-3-glow': 'deep/pillar-3-glow.webp', 'cave-deep-pillar-4': 'deep/pillar-4.webp', 'cave-deep-pillar-4-foot': 'deep/pillar-4-foot.webp', 'cave-deep-rock': 'deep/rock.webp', 'cave-deep-wall': 'deep/wall.webp',

  // Batches 11–13 (Claude Design): the Lab, creature nests, Ropeway and Rail Station, on the shared pad.
  'lab@0': B3D('buildings/lab@0.webp'), 'lab@1': B3D('buildings/lab@1.webp'),
  'nest-1': B3D('buildings/nest-1.webp'), 'nest-2': B3D('buildings/nest-2.webp'), 'nest-3': B3D('buildings/nest-3.webp'), 'nest-1-pulse': B3D('buildings/nest-1-pulse.webp'), 'nest-2-pulse': B3D('buildings/nest-2-pulse.webp'), 'nest-3-pulse': B3D('buildings/nest-3-pulse.webp'), // (-pulse: the light its veins add, deepPulse)
  // A Murmur tunnel exit, open (with morning, evening and night versions) and caved in (drawn with the ground).
  'tunnel-exit': { src: 'buildings/tunnel-exit.webp', scale: 1.05, anchor: [0.5, 0.6145] },
  'tunnel-exit-collapsed': { src: 'buildings/tunnel-exit-collapsed.webp', scale: 1.05, anchor: [0.5, 0.6145] },
  // The Ropeway's pad is ~1.1 tiles (scale 1.47); its bull wheel, where the cable leaves, is at (0.5, 0.10).
  'ropeway@0': { src: 'buildings/ropeway@0.webp', scale: 1.47, anchor: [0.5, 0.615] },
  'ropeway@1': { src: 'buildings/ropeway@1.webp', scale: 1.47, anchor: [0.5, 0.615] },
  // The Rail Station's pad is ~1.2 tiles (scale 1.6).
  'station@0': { src: 'buildings/station@0.webp', scale: 1.6, anchor: [0.5, 0.615] },
  'station@1': { src: 'buildings/station@1.webp', scale: 1.6, anchor: [0.5, 0.615] },
  // A gondola hangs from the cable by its grip at (0.5, 0.08); the trader ship hovers (the game draws its shadow).
  'gondola@0': 'bots/gondola@0.webp', 'gondola@1': 'bots/gondola@1.webp',
  'trader-ship': 'bots/trader-ship.webp',
  // Vehicles, straight down and facing right (no shadows in the art): see the draw* functions for how
  // each is put together. Road Train: tractor frames + trailers (kingpin hitching, bed x 53–184, y 92–164).
  ...frames('roadtrain', 4), 'roadtrain-brake': 'bots/roadtrain-brake.webp',
  'roadtrain-trailer@0': 'bots/roadtrain-trailer@0.webp', 'roadtrain-trailer@1': 'bots/roadtrain-trailer@1.webp',
  // Freight Train: locomotive frames and overlays, flat cars and hoppers (couplers at x 26 and 230 of 256).
  ...frames('freight-loco', 4),
  'freight-loco-lights': 'bots/freight-loco-lights.webp', 'freight-loco-brake': 'bots/freight-loco-brake.webp', 'freight-loco-exhaust': 'bots/freight-loco-exhaust.webp',
  'freight-wagon-flat@0': 'bots/freight-wagon-flat@0.webp', 'freight-wagon-flat@1': 'bots/freight-wagon-flat@1.webp',
  'freight-wagon-hopper@0': 'bots/freight-wagon-hopper@0.webp', 'freight-wagon-hopper@1': 'bots/freight-wagon-hopper@1.webp',
  // The Freight Train's Troop Car and Tank Car (ART_GUIDE Batch 49, renderer/tools/install_streamliner.py): each in a goods
  // wagon's frame; the troop windows' lit glass alone (shown one per two riders: drawTrainCarArt in js/render.js).
  'freight-car-troop@0': 'bots/freight-car-troop@0.webp', 'freight-car-troop@1': 'bots/freight-car-troop@1.webp',
  'freight-car-tank@0': 'bots/freight-car-tank@0.webp', 'freight-car-tank@1': 'bots/freight-car-tank@1.webp',
  'freight-car-troop-lights': 'bots/freight-car-troop-lights.webp',
  // The Streamliner (ART_GUIDE Batch 50: the owner's pick C, "Needle"): its locomotive (one frame), brake lights, goods car
  // (empty: the load is drawn in its well) and its own Troop Car and Tank Car. Drawn by drawStreamliner in js/render.js.
  'stream-loco@0': 'bots/stream-loco@0.webp', 'stream-loco@1': 'bots/stream-loco@1.webp', 'stream-loco-brake': 'bots/stream-loco-brake.webp',
  'stream-wagon@0': 'bots/stream-wagon@0.webp', 'stream-wagon@1': 'bots/stream-wagon@1.webp',
  'stream-car-troop@0': 'bots/stream-car-troop@0.webp', 'stream-car-troop@1': 'bots/stream-car-troop@1.webp', 'stream-car-troop-lights': 'bots/stream-car-troop-lights.webp',
  'stream-car-tank@0': 'bots/stream-car-tank@0.webp', 'stream-car-tank@1': 'bots/stream-car-tank@1.webp',
  // The Track Layer car (ART_GUIDE Batch 51, renderer/tools/install_layer.py), the Freight Train's and the Streamliner's: the
  // car with its sleepers full, half gone and all gone (by its hopper's Cement), its slewing gantry alone (swung while it
  // lays) and its two lengths of rail alone (shown while it has Alloy). Drawn by drawTrainCarArt in js/render.js.
  ...(() => { const o = {}; for (const s of ['freight', 'stream']) { for (const t of [0, 1]) for (const r of ['', '-half', '-empty', '-arm']) o[`${s}-car-layer${r}@${t}`] = `bots/${s}-car-layer${r}@${t}.webp`; o[`${s}-car-layer-rails`] = `bots/${s}-car-layer-rails.webp`; } return o; })(),
  // Crawler: 8 tread frames, the 10-frame deploy sequence, the deployed base, and its overlays (dish pivot (180, 256) of 512).
  ...frames('crawler', 8),
  ...(() => { const o = {}; for (const t of [0, 1]) { for (let d = 0; d < 10; d++) o[`crawler-deploy@${t}-d${d}`] = `bots/crawler-deploy@${t}-d${d}.webp`; o[`crawlerbase@${t}`] = `bots/crawlerbase@${t}.webp`; } return o; })(),
  'crawler-dish': 'bots/crawler-dish.webp', 'crawler-lights': 'bots/crawler-lights.webp', 'crawler-dust': 'bots/crawler-dust.webp',
  // The Murmur (renderer/b/murmur_moles.js; one version: wildlife has no team). Loaded only in a game with them, from
  // their own bundle in a single-file copy (ensureMurmurArt in js/render.js). Each: four walking frames, and its action
  // loops (MURMUR_POSES in js/render.js): the Leech feeding, the Spitter spitting, the Sapper digging in, under the
  // ground (the heave) and coming up. Every frame has a glow image (<key>-glow: its crystal's light alone, added over it
  // as bright as it's charged). 256x256, straight down, facing right; re-lit sets in tod/<time>/bots (MURMUR_TOD_KEYS).
  ...(() => {
    const o = {}, F = { scuttler: { '': 8, idle: 8, hit: 7, die: 5 },
      brute: { '': 8, idle: 8, hit: 8, die: 5 },
      leech: { '': 8, idle: 8, hit: 7, die: 5, feed: 8 },
      spitter: { '': 8, idle: 8, hit: 7, die: 5, spit: 7 },
      sapper: { '': 8, idle: 8, hit: 7, die: 5, dig: 8, under: 6, up: 10 },
      harrow: { '': 24, idle: 12, slam: 25, bite: 8, hurt: 4, die: 15, up: 23, fall: 1 },
      lantern: { '': 16, down: 6, feed: 12, fall: 8 } }; // (512x512, Horde's flier: renderer/b/murmur_bat.js)
    for (const c in F) for (const p in F[c]) for (let f = 0; f < F[c][p]; f++) { const k = `${c}-${p ? p + '-' : ''}f${f}`; o[k] = `bots/${k}.webp`; o[k + '-glow'] = `bots/${k}-glow.webp`; }
    // (the Harrow's, 512x512, drawn 4.8 tiles across, eight walking frames: renderer/b/murmur_behemoth.js; and the marks it leaves on the
    // ground, the cave-in crater where it came up and the slam's broken ground, both with their light)
    for (const k of ['harrow-crater', 'harrow-cracks']) { o[k] = `bots/${k}.webp`; o[k + '-glow'] = `bots/${k}-glow.webp`; }
    return o;
  })(),
  // The Spitter's shot (renderer/fx/spit_volley.py; drawSpits): the gob in flight (a loop, pointing right), the burst at its mouth,
  // the splash (came from the left) that ends as a stain, and the drops it sheds; each with its light.
  ...Object.fromEntries([['', 10], ['-mouth', 6], ['-hit', 12], ['-drop', 4]].flatMap(([k, n]) => ['', '-glow'].map((g) => [`fx-spit${k}${g}`, { src: `effects/fx-spit${k}${g}.webp`, frames: n, cols: n, slice: true }]))),
  // Horde's Maw (ART_GUIDE Batch 65, the owner's pick B "Geode cage": renderer/b/maw.js v=b): the level-3 Burrow, seven
  // great spires bowing in over its throat and the cracked, crystal-flecked ground round it, in one sprite drawn round the
  // Maw's tile (drawMaw: 8.42 tiles across, the mound's middle at [0.5, 0.56]); the light its veins add (-pulse,
  // sent outward in rings: deepPulse). Murmur art (loaded with them), re-lit in tod/<time>/buildings (MURMUR_TOD_KEYS).
  'maw-mound': { src: 'buildings/maw-mound.webp', scale: 8.418, anchor: [0.5, 0.56] },
  'maw-mound-pulse': { src: 'buildings/maw-mound-pulse.webp', scale: 8.418, anchor: [0.5, 0.56] },
  // The Murmur dead (Batch 65, pick A "Fallen": renderer/b/dead.js d=a): the game's own Scuttler and Brute rolled onto
  // their side, the crystal dark; 1.2 times the living one's frame (drawMurmurBody), re-lit in tod/<time>/bots.
  ...files('bots', ['murmur-dead-swarmer', 'murmur-dead-brute', 'murmur-dead-leech', 'murmur-dead-spitter', 'murmur-dead-sapper']),
  // Tiles (128x128, straight down): railway track pieces, the bridge kit (water, sky, rail; piers and
  // towers 128x256, the suspension cable 512x128) and the Sky islands canyon set.
  // The track (ART_GUIDE Batch 66, the owner's pick C "Colony guideway": renderer/b/railset.js v=c, made by
  // renderer/tools/render_rail.sh and install_rail.py): rail-<piece>-<q>, each turn its own render (not rotated, so the
  // light stays top-left; drawRail), diag the curve in a staircase (railStair); each with a -strip mask (white: the power
  // strip and the curbs' light lines, tinted the owner's colour in drawTrackPower and railGlowTile), the buffers' lamps
  // as rail-end-<q>-glow (64 px, the night glow map). The level crossing's barriers and lamps are their own.
  ...files('rail', [['straight', 2], ['curve', 4], ['tee', 4], ['cross', 1], ['end', 4], ['level-crossing', 2], ['diag', 4]]
    .flatMap(([p, n]) => Array.from({ length: n }, (_, q) => `rail-${p}-${q}`)).flatMap((k) => [k, k + '-strip'])
    .concat([0, 1, 2, 3].map((q) => `rail-end-${q}-glow`))),
  ...files('rail', ['rail-barrier-up', 'rail-barrier-down', 'rail-lights-on']),
  ...files('bridges', ['bridge', 'skybridge', 'railbridge'].flatMap((k) => ['ew', 'ns', 'end-w', 'end-e', 'end-n', 'end-s', 'ramp-w', 'ramp-e', 'ramp-n', 'ramp-s', 'pier'].map((p) => `${k}-${p}`)).concat(['railbridge-pier-high', 'skybridge-tower', 'skybridge-tower-lamp', 'skybridge-tower-ns', 'skybridge-tower-ns-lamp', 'skybridge-cable'])),
  // The foot of a deck's truss where its south side is open, half a tile, drawn over the tile below (drawBridgeRigging).
  ...files('bridges', ['bridge', 'skybridge', 'railbridge'].flatMap((k) => ['ew', 'end-w', 'end-e', 'ramp-w', 'ramp-e', 'j-ne', 'j-nw', 'j-new'].map((p) => `${k}-${p}-under`))),
  // Bridge bends and junctions (ART_GUIDE Batch 65, the owner's pick C "Curved deck": renderer/b/bridgej.js v=c), where a
  // bridge's arms run both ways (drawBridge): one piece per set of arms (n e s w in that order), on bridge.js's grid so
  // they meet the straight pieces at the tile edge; not turned (lit from the upper left).
  ...files('bridges', ['bridge', 'skybridge', 'railbridge'].flatMap((k) => ['ne', 'es', 'sw', 'nw', 'nes', 'esw', 'nsw', 'new', 'nesw'].map((a) => `${k}-j-${a}`))),
  // A Viaduct's abutment tile (renderer/b/bridge.js piece abut-*): viaduct-abut-e when its span leaves eastward.
  ...files('bridges', ['viaduct-abut-w', 'viaduct-abut-e', 'viaduct-abut-n', 'viaduct-abut-s']),
  ...files('canyon', ['', '-jungle', '-polar', '-autumn', '-savanna', '-swamp', '-volcanic', '-lunar', '-alien', '-hollow'].flatMap((b) => ['chasm', 'chasm-wall', 'chasm-wall-2', 'chasm-lip-n', 'chasm-lip-w', 'chasm-lip-e'].map((k) => k + b))),

  // Bunker, Disruptor Tower and Mortar Pit (ART_GUIDE Batch 14), drawn at their size classes (1.2,
  // 1.3 and 1.3 tiles). The overlays (flashed as they fire) and the Mortar's tube in 16 directions
  // share their building's canvas and anchor.
  'bunker@0': B3D('buildings/bunker@0.webp', 1.2), 'bunker@1': B3D('buildings/bunker@1.webp', 1.2),
  'bunker-fire@0': B3D('buildings/bunker-fire@0.webp', 1.2), 'bunker-fire@1': B3D('buildings/bunker-fire@1.webp', 1.2),
  // The Barracks (ART_GUIDE Batch 47): the Rack Yard, renderer/b/barracks.js v=c (tools/install_barracks.py)
  'barracks@0': B3D('buildings/barracks@0.webp'), 'barracks@1': B3D('buildings/barracks@1.webp'),
  'disruptor@0': B3D('buildings/disruptor@0.webp', 1.3), 'disruptor@1': B3D('buildings/disruptor@1.webp', 1.3),
  'disruptor-pulse': B3D('buildings/disruptor-pulse.webp', 1.3),
  'mortar@0': B3D('buildings/mortar@0.webp', 1.3), 'mortar@1': B3D('buildings/mortar@1.webp', 1.3),
  ...(() => { const o = {}; for (let k = 0; k < 16; k++) o[`mortar-head-${k}`] = B3D(`buildings/mortar-head-${k}.webp`, 1.3); return o; })(),
  // The Mortar Pit's muzzle flash, one per tube direction (mortar-flash-k sits on mortar-head-k's muzzle; renderer
  // post/defence_overlays.py mortar, from the head renders' muzzle marks). Day art at every time: it glows on its own.
  ...(() => { const o = {}; for (let k = 0; k < 16; k++) o[`mortar-flash-${k}`] = B3D(`buildings/mortar-flash-${k}.webp`, 1.3); return o; })(),
  // Streetlamps (256x256, foot at [0.5, 0.914], drawn 1 tile across; arm to the right): a sodium lamp
  // on concrete roads, a white highway lamp on asphalt; '-lit' is the glowing head alone, and '-pool'
  // the light it throws on the road.
  ...(() => { const o = {}; for (const k of ['streetlamp-road', 'streetlamp-road-lit', 'streetlamp-asphalt', 'streetlamp-asphalt-lit']) for (const t of [0, 1]) o[`${k}@${t}`] = { src: `roads/${k}@${t}.webp`, scale: 1, anchor: [0.5, 0.914] }; return o; })(), // each colony's lamps in its colour (green's made from red's)
  ...files('roads', ['streetlamp-road-pool', 'streetlamp-asphalt-pool']),
  // The Pulse Turret's twin violet laser (6 frames of 512x64, stacked; points right, stretched to the
  // target) and the burst where it hits (6 frames of 128x128 in a row).
  'fx-pulse-laser': { src: 'effects/fx-pulse-laser.webp', frames: 6, cols: 1 },
  'fx-pulse-hit': { src: 'effects/fx-pulse-hit.webp', frames: 6, cols: 6 },
  // Its charge-up: for each of the 16 head directions, 8 frames (4 x 2) of the coils and barrel tips
  // lighting violet, on the head's canvas and anchor (barrel tips in PULSE_MUZZLES, art/emitters.js).
  ...Object.fromEntries([...Array(16).keys()].map((k) => [`turret-charge-${k}`, { ...B3D(`effects/turret-charge/turret-charge-${k}.webp`), frames: 8, cols: 4 }])),

  // Walls and Gates (renderer/walls): an electrified wall, each tile built up from layers on one canvas
  // (1.4 tiles, anchor [0.5, 0.615], no pad): the arms toward each joined neighbour (n, w, e, then s,
  // drawn round) a post, or on every other tile of a straight run a hub; a Gate is one image, across an
  // east-west wall (gate-ew, the road running north-south) or a north-south one, its barrier down or up.
  // Each piece has six spark frames (light, flickered over it now and then).
  ...WALL_ART,

  // Crash sites (renderer/b/wreck.js): the broken, burnt airframe an aircraft shot down leaves on the ground, one for
  // every team, seen straight down, nose right (the game turns it the way it came in). `scale`: the frame's width in
  // tiles, at the aircraft's own size (drawn by ambWreckArt, js/ambient.js).
  'wreck-cargoplane': { src: 'bots/wreck-cargoplane.webp', scale: 2.08 },
  'wreck-bomber': { src: 'bots/wreck-bomber.webp', scale: 1.38 },
  'wreck-airship': { src: 'bots/wreck-airship.webp', scale: 3.4 },

  // The atlas landmarks in a Contingency battle (renderer/nature/landmarks.py, renderer/blend/made.py; ART_GUIDE
  // Batch 32): loaded only in a battle with one (ensureLandmarkArt in js/landmarks.js). Scale and anchor from the renders.
  // (The spire, pillars, falls, geyser, lake and crater: renderer/nature/landmarks.py.)
  'lm-hull': { src: 'landmarks/lm-hull.webp', scale: 7.9618, anchor: [0.5, 0.6] },
  'lm-spire': { src: 'landmarks/lm-spire-b.webp', scale: 5.5432, anchor: [0.46, 0.66] },
  'lm-pillar-1': { src: 'landmarks/lm-pillar-1b.webp', scale: 3.5716, anchor: [0.5, 0.58] },
  'lm-pillar-2': { src: 'landmarks/lm-pillar-2b.webp', scale: 3.5716, anchor: [0.5, 0.58] },
  'lm-pillar-3': { src: 'landmarks/lm-pillar-3b.webp', scale: 3.5716, anchor: [0.5, 0.58] },
  'lm-pillar-4': { src: 'landmarks/lm-pillar-4.webp', scale: 3.5716, anchor: [0.5, 0.58] },
  'lm-pillar-5': { src: 'landmarks/lm-pillar-5.webp', scale: 3.5716, anchor: [0.5, 0.58] },
  'lm-pillar-6': { src: 'landmarks/lm-pillar-6.webp', scale: 3.5716, anchor: [0.5, 0.58] },
  'lm-falls': { src: 'landmarks/lm-falls.webp', scale: 4.3141, anchor: [0.5, 0.62] },
  'lm-falls-flow': { src: 'landmarks/lm-falls-flow.webp', scale: 4.3141, anchor: [0.5, 0.62] }, // (a mask: where the water falls, for its moving threads)
  'lm-geyser': { src: 'landmarks/lm-geyser.webp', scale: 4.0193, anchor: [0.5, 0.58] },
  'lm-house-1': { src: 'landmarks/lm-house-1.webp', scale: 1.7241, anchor: [0.5, 0.68] },
  'lm-house-2': { src: 'landmarks/lm-house-2.webp', scale: 1.7241, anchor: [0.5, 0.68] },
  'lm-house-3': { src: 'landmarks/lm-house-3.webp', scale: 1.7241, anchor: [0.5, 0.68] },
  'lm-sign': { src: 'landmarks/lm-sign.webp', scale: 1.8182, anchor: [0.5, 0.68] },
  'lm-shaft': { src: 'landmarks/lm-shaft.webp', scale: 1.6129, anchor: [0.5, 0.55] },
  'lm-shaft-2': { src: 'landmarks/lm-shaft-2.webp', scale: 1.6129, anchor: [0.5, 0.55] },
  'lm-shaft-3': { src: 'landmarks/lm-shaft-3.webp', scale: 1.6129, anchor: [0.5, 0.55] },
  'lm-wreck-kestrel': { src: 'landmarks/lm-wreck-kestrel.webp', scale: 4.9407, anchor: [0.5, 0.58] },
  'lm-wreck-survey': { src: 'landmarks/lm-wreck-survey.webp', scale: 4.9407, anchor: [0.5, 0.58] },
  'lm-wreck-halvard': { src: 'landmarks/lm-wreck-halvard.webp', scale: 4.9407, anchor: [0.5, 0.58] },
  'lm-town': { src: 'landmarks/lm-town.webp', scale: 9, anchor: [0.5, 0.5] },
  'lm-town-s': { src: 'landmarks/lm-town-s.webp', scale: 9, anchor: [0.5, 0.5] },
  'lm-pt-welcome': { src: 'landmarks/lm-pt-welcome.webp', scale: 3.9432, anchor: [0.5, 0.72] },
  'lm-pt-home': { src: 'landmarks/lm-pt-home.webp', scale: 3.9432, anchor: [0.5, 0.78] },
  'lm-pt-flats': { src: 'landmarks/lm-pt-flats.webp', scale: 2.9533, anchor: [0.5, 0.62] },
  'lm-pt-school': { src: 'landmarks/lm-pt-school.webp', scale: 2.9533, anchor: [0.5, 0.62] },
  'lm-pt-stele': { src: 'landmarks/lm-pt-stele.webp', scale: 2, anchor: [0.5, 0.7] },
  'lm-pt-tram': { src: 'landmarks/lm-pt-tram.webp', scale: 2.5961, anchor: [0.5, 0.6] },
  'lm-pt-ground': { src: 'landmarks/lm-pt-ground.webp', scale: 11, anchor: [0.5, 0.5] },
  'lm-pt-ground-s': { src: 'landmarks/lm-pt-ground-s.webp', scale: 11, anchor: [0.5, 0.5] },
  'lm-pt-shade-n': { src: 'landmarks/lm-pt-shade-n.webp', scale: 13, anchor: [0.5, 0.5] },
  'lm-pt-shade-s': { src: 'landmarks/lm-pt-shade-s.webp', scale: 13, anchor: [0.5, 0.5] },
  'lm-lake': { src: 'landmarks/lm-lake.webp', scale: 12, anchor: [0.5, 0.5] },
  'lm-crater': { src: 'landmarks/lm-crater.webp', scale: 8.0, anchor: [0.5, 0.5] },
  'lm-spire-glow': { src: 'landmarks/lm-spire-glow-b.webp', scale: 5.5432, anchor: [0.46, 0.66] },
  'lm-sign-glow': { src: 'landmarks/lm-sign-glow.webp', scale: 1.8182, anchor: [0.5, 0.68] },
  'lm-dam-s': { src: 'landmarks/lm-dam-s.webp', scale: 7, anchor: [0.5, 0.4615] },
  'lm-dam-s-burst': { src: 'landmarks/lm-dam-s-burst.webp', scale: 7, anchor: [0.5, 0.4615] },
  'lm-dam-n': { src: 'landmarks/lm-dam-n.webp', scale: 7, anchor: [0.5, 0.5385] },
  'lm-dam-n-burst': { src: 'landmarks/lm-dam-n-burst.webp', scale: 7, anchor: [0.5, 0.5385] },
  'lm-dam-e': { src: 'landmarks/lm-dam-e.webp', scale: 3.75, anchor: [0.4, 0.5333] },
  'lm-dam-e-burst': { src: 'landmarks/lm-dam-e-burst.webp', scale: 3.75, anchor: [0.4, 0.5333] },
  'lm-dam-w': { src: 'landmarks/lm-dam-w.webp', scale: 3.75, anchor: [0.6, 0.5333] },
  'lm-dam-w-burst': { src: 'landmarks/lm-dam-w-burst.webp', scale: 3.75, anchor: [0.6, 0.5333] },
  'lm-dam-ne': { src: 'landmarks/lm-dam-ne.webp', scale: 6.5, anchor: [0.5, 0.4615] },
  'lm-dam-ne-burst': { src: 'landmarks/lm-dam-ne-burst.webp', scale: 6.5, anchor: [0.5, 0.4615] },
  'lm-dam-nw': { src: 'landmarks/lm-dam-nw.webp', scale: 6.5, anchor: [0.5, 0.4615] },
  'lm-dam-nw-burst': { src: 'landmarks/lm-dam-nw-burst.webp', scale: 6.5, anchor: [0.5, 0.4615] },
  'lm-dam-pool-s': { src: 'landmarks/lm-dam-pool-s.webp', scale: 3.3, anchor: [0.5, -0.24] },
  'lm-dam-pool-n': { src: 'landmarks/lm-dam-pool-n.webp', scale: 3.3, anchor: [0.5, 0.9231] },
  'lm-dam-pool-e': { src: 'landmarks/lm-dam-pool-e.webp', scale: 1.4, anchor: [-0.0714, 0.5] },
  'lm-dam-pool-w': { src: 'landmarks/lm-dam-pool-w.webp', scale: 1.4, anchor: [1.0714, 0.5] },
  'lm-dam-pool-ne': { src: 'landmarks/lm-dam-pool-ne.webp', scale: 2.6, anchor: [0.2308, 0.6271] },
  'lm-dam-pool-nw': { src: 'landmarks/lm-dam-pool-nw.webp', scale: 2.6, anchor: [0.7692, 0.6271] },
  // Wildlife (renderer/b/fauna.js and fx/whaleblow.py, renderer/tools/render_fauna.sh and install_fauna.py; ART_GUIDE Batch 60):
  // one strip of square frames per kind and pose, facing right; `scale` is the frame's width in the kind's size (K.size x
  // zoom), `anchor` the body's centre (the feet, perched). -shadow: the fliers' ground shadow; -glow: a seam's light. A
  // species of one biome has the biome on its key, so it loads with that biome (LAZY_BIOMES). Drawn by faunaArt, js/wildlife.js;
  // without them (or until they load) the animals are drawn in code.
  'fauna-songbird-fly': { src: 'fauna/songbird-fly.webp', frames: 6, scale: 2.4, anchor: [0.5, 0.5] },
  'fauna-songbird-fly-shadow': { src: 'fauna/songbird-fly-shadow.webp', frames: 6, scale: 2.4, anchor: [0.5, 0.5] },
  'fauna-songbird-perch': { src: 'fauna/songbird-perch.webp', frames: 3, scale: 1.6, anchor: [0.5, 0.64] },
  'fauna-snowbird-fly-polar': { src: 'fauna/snowbird-fly.webp', frames: 6, scale: 2.4, anchor: [0.5, 0.5] },
  'fauna-snowbird-fly-shadow-polar': { src: 'fauna/snowbird-fly-shadow.webp', frames: 6, scale: 2.4, anchor: [0.5, 0.5] },
  'fauna-snowbird-perch-polar': { src: 'fauna/snowbird-perch.webp', frames: 3, scale: 1.6, anchor: [0.5, 0.64] },
  'fauna-hawk-fly': { src: 'fauna/hawk-fly.webp', frames: 8, scale: 2.1, anchor: [0.5, 0.5] },
  'fauna-hawk-fly-shadow': { src: 'fauna/hawk-fly-shadow.webp', frames: 8, scale: 2.1, anchor: [0.5, 0.5] },
  'fauna-vulture-fly': { src: 'fauna/vulture-fly.webp', frames: 8, scale: 2.7, anchor: [0.5, 0.5] },
  'fauna-vulture-fly-shadow': { src: 'fauna/vulture-fly-shadow.webp', frames: 8, scale: 2.7, anchor: [0.5, 0.5] },
  'fauna-owl-fly-jungle': { src: 'fauna/owl-fly.webp', frames: 6, scale: 2.33, anchor: [0.5, 0.5] },
  'fauna-owl-fly-shadow-jungle': { src: 'fauna/owl-fly-shadow.webp', frames: 6, scale: 2.33, anchor: [0.5, 0.5] },
  'fauna-snowyowl-fly-polar': { src: 'fauna/snowyowl-fly.webp', frames: 6, scale: 2.42, anchor: [0.5, 0.5] },
  'fauna-snowyowl-fly-shadow-polar': { src: 'fauna/snowyowl-fly-shadow.webp', frames: 6, scale: 2.42, anchor: [0.5, 0.5] },
  'fauna-goose-fly-autumn': { src: 'fauna/goose-fly.webp', frames: 6, scale: 2.2, anchor: [0.5, 0.5] },
  'fauna-goose-fly-shadow-autumn': { src: 'fauna/goose-fly-shadow.webp', frames: 6, scale: 2.2, anchor: [0.5, 0.5] },
  'fauna-hinge-walk': { src: 'fauna/hinge-walk.webp', frames: 8, scale: 1.35, anchor: [0.5, 0.5] },
  'fauna-hinge-walk-glow': { src: 'fauna/hinge-walk-glow.webp', frames: 8, scale: 1.35, anchor: [0.5, 0.5] },
  'fauna-beetle-walk-volcanic': { src: 'fauna/beetle-walk.webp', frames: 8, scale: 1.4, anchor: [0.5, 0.5] },
  'fauna-beetle-walk-glow-volcanic': { src: 'fauna/beetle-walk-glow.webp', frames: 8, scale: 1.4, anchor: [0.5, 0.5] },
  // (Emerald Caldera: the boar and the junglefowl from renderer/herd, 28 and 16 frames; the scarlet junglebird; the crab is Coral Atoll's)
  'fauna-boar-side-emerald': { src: 'fauna/boar-side.webp', frames: 28, scale: 1.2, anchor: [0.4398, 0.686] },
  'fauna-junglefowl-side-emerald': { src: 'fauna/junglefowl-side.webp', frames: 16, scale: 1.467, anchor: [0.5897, 0.8395] },
  'fauna-junglehen-side-emerald': { src: 'fauna/junglehen-side.webp', frames: 16, scale: 1.467, anchor: [0.5897, 0.8395] },
  'fauna-junglebird-fly-emerald': { src: 'fauna/junglebird-fly.webp', frames: 6, scale: 2.4, anchor: [0.5, 0.5] },
  'fauna-junglebird-fly-shadow-emerald': { src: 'fauna/junglebird-fly-shadow.webp', frames: 6, scale: 2.4, anchor: [0.5, 0.5] },
  'fauna-junglebird-perch-emerald': { src: 'fauna/junglebird-perch.webp', frames: 3, scale: 1.6, anchor: [0.5, 0.64] },
  'fauna-crab-walk-emerald': { src: 'fauna/crab-walk.webp', frames: 7, scale: 1.15, anchor: [0.43, 0.5] },
  'fauna-whale-blow': { src: 'fauna/whale-blow.webp', frames: 8 },
  'fauna-alligator-walk-swamp': { src: 'fauna/alligator-walk.webp', frames: 15, scale: 1.941, anchor: [0.618, 0.5] },
  'fauna-alligator-swim-swamp': { src: 'fauna/alligator-swim.webp', frames: 15, scale: 1.941, anchor: [0.618, 0.5] }, // (in the water: Batch 72)
  'fauna-lizard-walk': { src: 'fauna/lizard-walk.webp', frames: 7, scale: 1.45, anchor: [0.631, 0.5] },
  'fauna-turtle-walk': { src: 'fauna/turtle-walk.webp', frames: 7, scale: 1.12, anchor: [0.473, 0.5] },
  'fauna-crab-walk-tropical': { src: 'fauna/crab-walk.webp', frames: 7, scale: 1.15, anchor: [0.43, 0.5] },
  'fauna-crawler-walk-hollow': { src: 'fauna/crawler-walk.webp', frames: 7, scale: 1.3, anchor: [0.392, 0.5] },
  'fauna-fox-side': { src: 'fauna/fox-side.webp', frames: 14, scale: 1.55, anchor: [0.564, 0.702] },
  'fauna-arcticfox-side-polar': { src: 'fauna/arcticfox-side.webp', frames: 14, scale: 1.55, anchor: [0.564, 0.702] },
  'fauna-hare-side': { src: 'fauna/hare-side.webp', frames: 7, scale: 1.5, anchor: [0.531, 0.732] },
  'fauna-snowhare-side-polar': { src: 'fauna/snowhare-side.webp', frames: 7, scale: 1.5, anchor: [0.531, 0.732] },
  'fauna-switchtail-side-alien': { src: 'fauna/switchtail-side.webp', frames: 7, scale: 1.35, anchor: [0.626, 0.784] },
  'fauna-goose-swim-autumn': { src: 'fauna/goose-swim.webp', frames: 1, scale: 1.1, anchor: [0.5, 0.716] },
  'fauna-owl-perch-jungle': { src: 'fauna/owl-perch.webp', frames: 3, scale: 0.9, anchor: [0.5, 0.865] },
  'fauna-snowyowl-perch-polar': { src: 'fauna/snowyowl-perch.webp', frames: 3, scale: 0.9, anchor: [0.5, 0.865] },
  'fauna-crow-perch-volcanic': { src: 'fauna/crow-perch.webp', frames: 3, scale: 1.9, anchor: [0.5, 0.65] },
  'fauna-crow-fly': { src: 'fauna/crow-fly.webp', frames: 8, scale: 2.0, anchor: [0.5, 0.5] },
  'fauna-crow-fly-shadow': { src: 'fauna/crow-fly-shadow.webp', frames: 8, scale: 2.0, anchor: [0.5, 0.5] },
  'fauna-raven-fly-polar': { src: 'fauna/raven-fly.webp', frames: 8, scale: 2.1, anchor: [0.5, 0.5] },
  'fauna-raven-fly-shadow-polar': { src: 'fauna/raven-fly-shadow.webp', frames: 8, scale: 2.1, anchor: [0.5, 0.5] },
  'fauna-bat-fly': { src: 'fauna/bat-fly.webp', frames: 18, scale: 1.75, anchor: [0.574, 0.5] },
  'fauna-bat-fly-shadow': { src: 'fauna/bat-fly-shadow.webp', frames: 18, scale: 1.75, anchor: [0.574, 0.5] },
  'fauna-moth-fly-volcanic': { src: 'fauna/moth-fly.webp', frames: 4, scale: 1.5, anchor: [0.52, 0.5] },
  'fauna-fish-leap': { src: 'fauna/fish-leap.webp', frames: 1, scale: 1.2, anchor: [0.583, 0.5] },
  'fauna-deer-side': { src: 'fauna/deer-side.webp', frames: 28, scale: 1.505, anchor: [0.4261, 0.8652] },
  'fauna-stag-side': { src: 'fauna/stag-side.webp', frames: 28, scale: 1.505, anchor: [0.4261, 0.8652] },
  'fauna-bison-side-springs': { src: 'fauna/bison-side.webp', frames: 28, scale: 1.287, anchor: [0.4756, 0.6871] },
  'fauna-gnu-side-savanna': { src: 'fauna/gnu-side.webp', frames: 28, scale: 1.461, anchor: [0.4442, 0.7123] },
  'fauna-gull-fly': { src: 'fauna/gull-fly.webp', frames: 7, scale: 2.6, anchor: [0.5, 0.5] },
  'fauna-gull-fly-shadow': { src: 'fauna/gull-fly-shadow.webp', frames: 7, scale: 2.6, anchor: [0.5, 0.5] },
  'fauna-gull-perch': { src: 'fauna/gull-perch.webp', frames: 1, scale: 2.1, anchor: [0.5, 0.65] },
  'fauna-dolphin-leap': { src: 'fauna/dolphin-leap.webp', frames: 3, scale: 1.75, anchor: [0.569, 0.5] },
  'fauna-sailwing-fly-alien': { src: 'fauna/sailwing-fly.webp', frames: 6, scale: 2.1, anchor: [0.548, 0.5] },
  'fauna-sailwing-fly-shadow-alien': { src: 'fauna/sailwing-fly-shadow.webp', frames: 6, scale: 2.1, anchor: [0.548, 0.5] },
  'fauna-cavewing-fly-hollow': { src: 'fauna/cavewing-fly.webp', frames: 6, scale: 2.1, anchor: [0.548, 0.5] },
  'fauna-cavewing-fly-shadow-hollow': { src: 'fauna/cavewing-fly-shadow.webp', frames: 6, scale: 2.1, anchor: [0.548, 0.5] },
  // (Batch 63) the heron: wading side on (step 0..5, standing 6, the strike 7..9, back up with a fish 10..11, wings up and
  // down taking off or landing 12..13), and top-down in flight, the neck folded and the legs trailing
  'fauna-heron-wade-swamp': { src: 'fauna/heron-wade.webp', frames: 14, scale: 2.1, anchor: [0.405, 0.761] },
  'fauna-heron-fly-swamp': { src: 'fauna/heron-fly.webp', frames: 6, scale: 2.4, anchor: [0.5, 0.5] },
  'fauna-heron-fly-shadow-swamp': { src: 'fauna/heron-fly-shadow.webp', frames: 6, scale: 2.4, anchor: [0.5, 0.5] },
  // Still to make (placeholders are drawn until these exist):
  //   resources: crop, uranium          ground: fertile, slope, cliff     markers: missile, rally, oneway
  //   goods:     icon-fiber … icon-warhead (12 HUD icons)
};

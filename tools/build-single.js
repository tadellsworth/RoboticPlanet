// Packs the game into one self-contained HTML file (dist/terrafall.html): CSS, scripts and any
// custom art listed in art/art-manifest.js are all inlined. Handy for sharing the game as a
// single file or hosting it anywhere. Usage: node tools/build-single.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
let html = read('index.html');

// Inline custom art as data URIs.
const manifestSrc = read('art/art-manifest.js');
const sandbox = { window: { NEWLAND: true } }; // (js/land-on.js: the natural land's pictures are listed too)
vm.runInNewContext(manifestSrc.replace('const ART_MANIFEST', 'this.ART_MANIFEST') + '\n;this.LAND = { WORK_LOOPS, LAND_RES, LAND_METALS, LAND_METAL_ART };', sandbox);
const manifest = sandbox.ART_MANIFEST || {};
const mime = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
// The newer biomes' art goes in a bundle of its own beside the page (dist/biome-<b>.js, loaded when that
// biome is wanted: see ensureBiomeArt), so the page stays small; its manifest entries stay, without the data.
const LAZY_BIOMES = ['jungle', 'polar', 'autumn', 'savanna', 'swamp', 'volcanic', 'lunar', 'alien', 'springs', 'tropical', 'hollow', 'seafloor', 'emerald']; // (as js/render.js: every biome but the Desert)
const lazyBiomeOf = (key) => (/^titanium-\d/.test(key) ? 'titanium' : null) || LAZY_BIOMES.find((b) => key.endsWith('-' + b) || key.startsWith('plant-' + b + '-')) || null;
// The Murmur's art goes in a bundle of its own too (dist/murmur.js: the day art and each time of day's re-lit set,
// loaded in a game with the Murmur: see ensureMurmurArt), its manifest entries likewise left without the data.
const murmurArtKey = (key) => /^(scuttler|brute|leech|spitter|sapper|harrow|lantern|murmur-dead)-|^fx-spit|^maw-mound/.test(key); // (as js/render.js: MURMUR_ART)
// The atlas landmarks' art likewise (dist/landmarks.js: loaded in a Contingency battle with a landmark: ensureLandmarkArt).
const lmArtKey = (key) => /^lm-/.test(key); // (as js/landmarks.js: LANDMARK_ART)
// The space art likewise (dist/space-art.js: the craft, the Launch Pad, Point-Defence, the drifting rocks and the derelict
// modules, and each time of day's re-lit set: loaded on a space map, ensureSpaceArt in js/space.js).
const spaceArtKey = (key) => /^(flagship|flagship-launch|line|line-fire[LR])@\d$|^(shuttle|dropship|gunship)(-park|-ramp[12])?@\d$|^launchpad@\d$|^pdturret(-\d)?@\d$|^rock-(plain|ore|crystal)(-tow)?$|^mod-(solar|dock|hulk)(@\d)?$|^grave-(salvage-\d(-tow)?|junk|arb)(@\d)?$|^flagship-gun@\d$|^(flagship|line|shuttle|dropship|gunship|mod|grave|rock)(-[a-zA-Z\d-]+)?-(paint|form)$|^obox(-up)?(@\d)?$|^orb-(seg|hinge|truss|soil|tray|plate|wear|rim|cap|rubble)$|^hull-orb-(face|lamps)$|^grave-(hulk|arbdeck|rim|skirt|heap)$|^hull-grave-(face|lamps)$|^rock-(plain|ore|crystal)(-[23])?-turn$/.test(key); // (as js/space.js: SPACE_ART)
// Titanium's art likewise (dist/titanium-art.js: the Plate Mill, the Machine Shop, the three goods' icons, and each time of
// day's re-lit set: loaded in a game with Titanium on, ensureAdvArt in js/render.js).
const advArtKey = (key) => /^(platemill|machineshop|basetruck|juggernaut|earthshaker|coreworks|digcart)(-|@)|^icon-(titanium|plate|mparts)$/.test(key); // (as js/render.js: ADV_ART)
// Caves under the map (dist/cave-<look>.js: ensureCaveArt in js/caves-ui.js, the looks a map needs).
const CAVE_LOOKS = ['limestone', 'sandstone', 'geode', 'vein', 'deep'], caveData = {};
const caveLookOf = (key) => CAVE_LOOKS.find((l) => key.startsWith('cave-' + l + '-')) || null;
// Every other image goes in one of four bundles beside the page too (dist/art-<group>.js: buildings, bots, effects, and
// the rest: tiles, resources, roads, rail, bridges, the canyon, pipes, markers and the Desert's biome art), all loaded as
// the page starts (see loadArt), so the page holds the code alone and can't fill up again as art is added.
const ART_GROUPS = ['buildings', 'bots', 'effects', 'other'];
const artGroupOf = (src) => { const d = src.split('/')[0]; return ART_GROUPS.includes(d) ? d : 'other'; };
// The natural land's pictures (js/land-look.js, js/land-water.js, js/landres.js) go in one bundle a biome, dist/land-<biome>.js: its ground,
// rock, cliffs, pebbles, water and light, art/biomes/<biome>/land-*.webp, and its Stone, Ore and Crystal, each under its path in art/
// (landFetch in js/land-ready.js). Its Uranium and its Titanium are four each, metal-<resource>-<biome>-<quarters left>.js, one for how
// far a deposit is dug down (4: whole), each loaded when the first deposit is that far (js/landmetal.js). The old pictures they all replace are in
// biome-<biome>-old.js, loaded only by a map that keeps the old ground (landOld).
const landDepOf = (key) => { const m = /^(?:boulder|ore|crystal)-[123](?:-glow|-rich)?-([a-z]+)$/.exec(key); return m && sandbox.LAND.LAND_RES.includes(m[1]) ? m[1] : null; }; // (as js/landres.js: LAND_DEP_KEY; The Gray Sound's are its own)
const landOldOf = (key) => { const m = /^(?:ground|water|rock|cliff|(?:boulder|ore|crystal|uranium-[1-4])(?:-glow)?)-([a-z]+)$/.exec(key); return m && m[1] !== 'desert' && sandbox.LAND.LAND_RES.includes(m[1]) ? m[1] : null; }; // (as js/land-ready.js: LAND_SPARE)
const landData = {}, webp = (src) => `data:image/webp;base64,${fs.readFileSync(path.join(root, 'art', src)).toString('base64')}`;
const inlined = {}, biomeData = {}, murmurData = { day: {}, morning: {}, evening: {}, night: {} }, lmData = { day: {}, morning: {}, evening: {}, night: {} }, spaceData = { day: {}, morning: {}, evening: {}, night: {} }, advData = { day: {}, morning: {}, evening: {}, night: {} }, artData = {};
for (const key of Object.keys(manifest)) {
  const entry = typeof manifest[key] === 'string' ? { src: manifest[key] } : { ...manifest[key] };
  const file = path.join(root, 'art', entry.src);
  if (!fs.existsSync(file)) { console.warn('missing art file, skipped:', entry.src); continue; }
  const data = `data:${mime[path.extname(file).toLowerCase()] || 'image/png'};base64,${fs.readFileSync(file).toString('base64')}`;
  if (landDepOf(key)) { (landData[landDepOf(key)] = landData[landDepOf(key)] || {})[entry.src] = data; inlined[key] = entry; continue; }
  const lb = landOldOf(key) ? landOldOf(key) + '-old' : lazyBiomeOf(key);
  const cl = caveLookOf(key);
  if (cl) { (caveData[cl] = caveData[cl] || {})[key] = data; entry.src = ''; } else if (lb) { (biomeData[lb] = biomeData[lb] || {})[key] = data; entry.src = ''; } else if (lmArtKey(key)) { lmData.day[key] = data; entry.src = ''; } else if (spaceArtKey(key)) { spaceData.day[key] = data; entry.src = ''; } else if (advArtKey(key)) { advData.day[key] = data; entry.src = ''; } else if (murmurArtKey(key)) { murmurData.day[key] = data; entry.src = ''; } else { (artData[artGroupOf(entry.src)] = artData[artGroupOf(entry.src)] || {})[key] = data; entry.src = ''; }
  inlined[key] = entry;
}
let biomeBytes = 0, artBytes = 0, landBytes = 0;
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
inlined['ground-nl-desert'] = { src: '' }; artData.other['ground-nl-desert'] = webp('biomes/desert/land-ground.webp'); // (its swatch is the first the menu shows, and the Desert's other art is here too)
for (const g of ART_GROUPS) {
  const js = `window.ART_DATA = window.ART_DATA || {};\nwindow.ART_DATA[${JSON.stringify(g)}] = ${JSON.stringify(artData[g] || {})};\n`;
  fs.writeFileSync(path.join(root, 'dist', `art-${g}.js`), js);
  artBytes += js.length;
}
{ // (the cane and the energy crops, the same in every biome: js/land-cane.js)
  const D = {}; for (const f of fs.readdirSync(path.join(root, 'art/resources'))) if (/^land-.*\.webp$/.test(f)) D[`resources/${f}`] = webp(`resources/${f}`);
  const js = `window.LAND_DATA = window.LAND_DATA || {};\nwindow.LAND_DATA.plants = ${JSON.stringify(D)};\n`; fs.writeFileSync(path.join(root, 'dist/land-plants.js'), js); landBytes += js.length;
}
for (const b of sandbox.LAND.LAND_RES) {
  const dir = path.join(root, 'art/biomes', b), D = (landData[b] = landData[b] || {}), write = (file, js) => { fs.writeFileSync(path.join(root, 'dist', file), js); landBytes += js.length; };
  for (const f of fs.readdirSync(dir)) if (/^land-.*\.webp$/.test(f)) {
    if (f === 'land-ground.webp' && b === 'desert') continue; // (in art-other.js, above)
    if (f === 'land-ground.webp') (biomeData[b] = biomeData[b] || {})['ground-nl-' + b] = webp(`biomes/${b}/${f}`); // (with the biome's plants: its swatch in the menus is these)
    else D[`biomes/${b}/${f}`] = webp(`biomes/${b}/${f}`);
  }
  write(`land-${b}.js`, `window.LAND_DATA = window.LAND_DATA || {};\nwindow.LAND_DATA[${JSON.stringify(b)}] = ${JSON.stringify(D)};\n`);
  for (const k of ['uranium', 'titanium']) for (const left of [1, 2, 3, 4]) {
    const data = {}, id = `${k}-${b}-${left}`;
    for (const [key, src] of Object.entries(sandbox.LAND.LAND_METAL_ART)) if (key.startsWith(`${k}-${left}-`) && key.endsWith('-' + b)) data[key] = webp(src);
    write(`metal-${id}.js`, `window.METAL_DATA = window.METAL_DATA || {};\nwindow.METAL_DATA[${JSON.stringify(id)}] = ${JSON.stringify(data)};\n`);
  }
}
for (const b of [...LAZY_BIOMES, ...LAZY_BIOMES.filter((b) => biomeData[b + '-old']).map((b) => b + '-old'), 'titanium']) { // (titanium: the deposit's pictures on every biome, loaded only in a game with Titanium on: ensureTiArt)
  const js = `window.BIOME_DATA = window.BIOME_DATA || {};\nwindow.BIOME_DATA[${JSON.stringify(b)}] = ${JSON.stringify(biomeData[b] || {})};\n`;
  fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
  fs.writeFileSync(path.join(root, 'dist', `biome-${b}.js`), js);
  biomeBytes += js.length;
}

{ // (what lies below ground: Argos' Stone, Ore and Crystal alone, landBare in js/landres.js)
  const D = {}; for (const [k, e] of Object.entries(manifest)) if (/^(boulder|ore|crystal)-[123](-glow|-rich)?-lunar$/.test(k)) { const f = e.src || e; D[f] = webp(f); }
  const js = `window.LAND_DATA = window.LAND_DATA || {};\nwindow.LAND_DATA.bare = ${JSON.stringify(D)};\n`; fs.writeFileSync(path.join(root, 'dist/land-bare.js'), js); landBytes += js.length;
}
for (const l of CAVE_LOOKS) fs.writeFileSync(path.join(root, 'dist', `cave-${l}.js`), `window.CAVE_DATA = window.CAVE_DATA || {};\nwindow.CAVE_DATA[${JSON.stringify(l)}] = ${JSON.stringify(caveData[l] || {})};\n`);

const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]);
const code = scripts.map((src) => (src === 'art/art-manifest.js'
  ? `const ART_MANIFEST = ${JSON.stringify(inlined)};\n${Object.entries(sandbox.LAND).map(([k, v]) => `const ${k} = ${JSON.stringify(v)};`).join('\n')}`
  : src === 'js/medals.js' ? `window.MEDAL_ART = ${JSON.stringify(Object.fromEntries(fs.readdirSync(path.join(root, 'art/medals')).map((f) => [f.replace('.webp', ''), webp('medals/' + f)])))};\n${read(src)}`
  : src === 'js/skins.js' ? `window.SKIN_ART = ${JSON.stringify(Object.fromEntries(fs.readdirSync(path.join(root, 'art/skins')).map((f) => [f.replace('.webp', ''), webp('skins/' + f)])))};\n${read(src)}`
  : src === 'js/playercard.js' ? `window.CARD_PIC = ${JSON.stringify(webp('card/banner.webp'))};\n${read(src)}`
  : src === 'js/planet-slab.js' ? `window.PLANET_ART = ${JSON.stringify(Object.fromEntries(fs.readdirSync(path.join(root, 'art/planet')).map((f) => [f.replace('.webp', ''), webp('planet/' + f)])))};\n${read(src)}`
  : read(src))).join('\n;\n');

// Day and night: each time's re-lit sprites go in a bundle beside the page (dist/tod-<time>.js, loaded
// when that time comes round); the headlights and light pool are small enough to go inline.
const [todKeys, murmurTodKeys, lmTodKeys, spaceTodKeys, advTodKeys] = (() => { const sb = {}; vm.runInNewContext(read('art/tod/tod-keys.js').replace('const TOD_KEYS', 'this.TOD_KEYS').replace('const MURMUR_TOD_KEYS', 'this.MURMUR_TOD_KEYS').replace('const LANDMARK_TOD_KEYS', 'this.LANDMARK_TOD_KEYS').replace('const SPACE_TOD_KEYS', 'this.SPACE_TOD_KEYS').replace('const ADV_TOD_KEYS', 'this.ADV_TOD_KEYS'), sb); return [sb.TOD_KEYS || [], sb.MURMUR_TOD_KEYS || [], sb.LANDMARK_TOD_KEYS || [], sb.SPACE_TOD_KEYS || [], sb.ADV_TOD_KEYS || []]; })();
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
let todBytes = 0;
for (const t of ['morning', 'evening', 'night']) {
  const data = {};
  for (const key of todKeys) {
    const e = manifest[key], src = e && (typeof e === 'string' ? e : e.src);
    const file = src && path.join(root, 'art/tod', t, src.replace(/\.(png|webp)$/, '.webp'));
    if (file && fs.existsSync(file)) data[key] = `data:image/webp;base64,${fs.readFileSync(file).toString('base64')}`;
  }
  const js = `window.TOD_DATA = window.TOD_DATA || {};\nwindow.TOD_DATA[${JSON.stringify(t)}] = ${JSON.stringify(data)};\n`;
  fs.writeFileSync(path.join(root, 'dist', `tod-${t}.js`), js);
  todBytes += js.length;
  for (const key of lmTodKeys) {
    const e = manifest[key], src = e && (typeof e === 'string' ? e : e.src);
    const file = src && path.join(root, 'art/tod', t, src.replace(/\.(png|webp)$/, '.webp'));
    if (file && fs.existsSync(file)) lmData[t][key] = `data:image/webp;base64,${fs.readFileSync(file).toString('base64')}`;
  }
  for (const key of spaceTodKeys) {
    const e = manifest[key], src = e && (typeof e === 'string' ? e : e.src);
    const file = src && path.join(root, 'art/tod', t, src.replace(/\.(png|webp)$/, '.webp'));
    if (file && fs.existsSync(file)) spaceData[t][key] = `data:image/webp;base64,${fs.readFileSync(file).toString('base64')}`;
  }
  for (const key of advTodKeys) {
    const e = manifest[key], src = e && (typeof e === 'string' ? e : e.src);
    const file = src && path.join(root, 'art/tod', t, src.replace(/\.(png|webp)$/, '.webp'));
    if (file && fs.existsSync(file)) advData[t][key] = `data:image/webp;base64,${fs.readFileSync(file).toString('base64')}`;
  }
  for (const key of murmurTodKeys) {
    const e = manifest[key], src = e && (typeof e === 'string' ? e : e.src);
    const file = src && path.join(root, 'art/tod', t, src.replace(/\.(png|webp)$/, '.webp'));
    if (file && fs.existsSync(file)) murmurData[t][key] = `data:image/webp;base64,${fs.readFileSync(file).toString('base64')}`;
  }
}
const murmurJs = `window.MURMUR_DATA = ${JSON.stringify(murmurData)};\n`;
fs.writeFileSync(path.join(root, 'dist', 'murmur.js'), murmurJs);
const lmJs = `window.LANDMARK_DATA = ${JSON.stringify(lmData)};\n`;
fs.writeFileSync(path.join(root, 'dist', 'landmarks.js'), lmJs);
const spaceJs = `window.SPACE_DATA = ${JSON.stringify(spaceData)};\n`;
fs.writeFileSync(path.join(root, 'dist', 'space-art.js'), spaceJs);
const advJs = `window.ADV_DATA = ${JSON.stringify(advData)};\n`;
fs.writeFileSync(path.join(root, 'dist', 'titanium-art.js'), advJs);
const todShared = {};
for (const f of fs.readdirSync(path.join(root, 'art/tod/shared'))) {
  if (f.endsWith('.webp') && f !== 'light-pool.webp') todShared[f.replace('.webp', '')] = `data:image/webp;base64,${fs.readFileSync(path.join(root, 'art/tod/shared', f)).toString('base64')}`;
}

// The Lore guide's pictures (#screen-lore: data-src, made each img's src when the guide first opens) go in a
// bundle of their own beside the page (dist/lore.js, loaded when the guide first opens: see openLore).
let loreBytes = 0, loreN = 0;
const loreData = {};
for (const src of [...[...html.matchAll(/data-src="(art\/[^"]+)"/g)].map((m) => m[1]), 'art/lore/region-colony.webp']) { // (and the About screen's picture: regionPic)
  const file = path.join(root, src);
  if (loreData[src]) continue;
  if (!fs.existsSync(file)) { console.warn('missing Lore image, skipped:', src); continue; }
  const d = fs.readFileSync(file); loreBytes += d.length; loreN++;
  loreData[src] = `data:${mime[path.extname(file).toLowerCase()] || 'image/png'};base64,${d.toString('base64')}`;
}
fs.writeFileSync(path.join(root, 'dist', 'lore.js'), `window.LORE_DATA = ${JSON.stringify(loreData)};\n`);

// Passenger Town's buildings (art/town: the list, town-art.js, and its pictures) go in a bundle of their own beside the
// page (dist/town.js, loaded for a Passenger Town map: see ensureTownArt in js/city.js).
let townBytes = 0;
{
  const sb = { window: {} };
  vm.runInNewContext(read('art/town/town-art.js'), sb);
  vm.runInNewContext(read('art/town/street-art.js'), sb); // (its streets and sentries)
  const A = sb.window.TOWN_ART, data = {};
  for (const f of fs.readdirSync(path.join(root, 'art/town'))) if (f.endsWith('.webp')) data[f.replace('.webp', '')] = `data:image/webp;base64,${fs.readFileSync(path.join(root, 'art/town', f)).toString('base64')}`;
  const js = `window.TOWN_STREET = ${JSON.stringify(sb.window.TOWN_STREET)};\nwindow.TOWN_ART = ${JSON.stringify({ ...A, data })};\n`;
  fs.writeFileSync(path.join(root, 'dist', 'town.js'), js);
  townBytes = js.length;
}

// The Walking Factory's art (art/walker: the list, walker-art.js, and its pictures, every time of day) goes in a bundle of
// its own beside the page (dist/walker-art.js, loaded for a Walking Factory map: see ensureWalkerArt in js/walker.js).
let walkerBytes = 0;
{
  const sb = { window: {} }, dir = path.join(root, 'art/walker'), data = {};
  vm.runInNewContext(read('art/walker/walker-art.js'), sb);
  const walk = (d, pre) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p, pre + f + '/'); else if (f.endsWith('.webp')) data[pre + f.replace('.webp', '')] = `data:image/webp;base64,${fs.readFileSync(p).toString('base64')}`; } };
  walk(dir, '');
  const js = `window.WALKER_ART = ${JSON.stringify({ ...sb.window.WALKER_ART, data })};\n`;
  fs.writeFileSync(path.join(root, 'dist', 'walker-art.js'), js);
  walkerBytes = js.length;
}

// The ocean floor's pictures (art/sea: the list, sea-art.js, and the pictures) go in a bundle of their own beside the page
// (dist/sea-art.js, loaded for a game on The Gray Sound: see ensureSeaArt in js/ocean-ui.js).
let seaBytes = 0;
{
  const sb = { window: {} }, dir = path.join(root, 'art/sea'), data = {};
  vm.runInNewContext(read('art/sea/sea-art.js'), sb);
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.webp')) data[f.replace('.webp', '')] = `data:image/webp;base64,${fs.readFileSync(path.join(dir, f)).toString('base64')}`;
  const js = `window.SEA_ART = ${JSON.stringify({ ...sb.window.SEA_ART, data })};\n`;
  fs.writeFileSync(path.join(root, 'dist', 'sea-art.js'), js);
  seaBytes = js.length;
}

// The Giant Forest's pictures (art/forest: the list, forest-art.js, and the pictures) go in a bundle of their own beside the
// page (dist/forest-art.js, loaded for a game on that map: see ensureForestArt in js/forest-ui.js).
let forestBytes = 0;
{
  const sb = { window: {} }, dir = path.join(root, 'art/forest'), data = {};
  vm.runInNewContext(read('art/forest/forest-art.js'), sb);
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.webp')) data[f.replace('.webp', '')] = `data:image/webp;base64,${fs.readFileSync(path.join(dir, f)).toString('base64')}`;
  const js = `window.FOREST_ART = ${JSON.stringify({ ...sb.window.FOREST_ART, data })};\n`;
  fs.writeFileSync(path.join(root, 'dist', 'forest-art.js'), js);
  forestBytes = js.length;
}

// The Geode's pictures (art/geode: the list, geode-art.js, and the pictures) likewise (dist/geode-art.js, loaded for a game on
// that map: see ensureGeodeArt in js/geode-ui.js).
let geodeBytes = 0;
{
  const sb = { window: {} }, dir = path.join(root, 'art/geode'), data = {};
  vm.runInNewContext(read('art/geode/geode-art.js'), sb);
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.webp')) data[f.replace('.webp', '')] = `data:image/webp;base64,${fs.readFileSync(path.join(dir, f)).toString('base64')}`;
  const js = `window.GEODE_ART = ${JSON.stringify({ ...sb.window.GEODE_ART, data })};\n`;
  fs.writeFileSync(path.join(root, 'dist', 'geode-art.js'), js);
  geodeBytes = js.length;
}

// The Salt Mirror's pictures (art/salt: the list, salt-art.js, and the pictures) likewise (dist/salt-art.js, loaded for a game on
// that map: see ensureSaltArt in js/salt-ui.js).
let saltBytes = 0;
{
  const sb = { window: {} }, dir = path.join(root, 'art/salt'), data = {};
  vm.runInNewContext(read('art/salt/salt-art.js'), sb);
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.webp')) data[f.replace('.webp', '')] = `data:image/webp;base64,${fs.readFileSync(path.join(dir, f)).toString('base64')}`;
  const js = `window.SALT_ART = ${JSON.stringify({ ...sb.window.SALT_ART, data })};\n`;
  fs.writeFileSync(path.join(root, 'dist', 'salt-art.js'), js);
  saltBytes = js.length;
}

// Stormhold's pictures (art/storm: the list, storm-art.js, and the pictures) likewise (dist/storm-art.js, loaded for a game on
// that map: see ensureStormArt in js/stormhold-ui.js).
let stormBytes = 0;
{
  const sb = { window: {} }, dir = path.join(root, 'art/storm'), data = {};
  vm.runInNewContext(read('art/storm/storm-art.js'), sb);
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.webp')) data[f.replace('.webp', '')] = `data:image/webp;base64,${fs.readFileSync(path.join(dir, f)).toString('base64')}`;
  const js = `window.STORM_ART = ${JSON.stringify({ ...sb.window.STORM_ART, data })};\n`;
  fs.writeFileSync(path.join(root, 'dist', 'storm-art.js'), js);
  stormBytes = js.length;
}

// Blackrock's pictures (art/blackrock) likewise (dist/blackrock-art.js, loaded for a game on that map: see brockPic in js/blackrock-ui.js).
{
  const dir = path.join(root, 'art/blackrock'), data = {};
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.webp')) data[f.replace('.webp', '')] = `data:image/webp;base64,${fs.readFileSync(path.join(dir, f)).toString('base64')}`;
  fs.writeFileSync(path.join(root, 'dist', 'blackrock-art.js'), `window.BLACKROCK_ART = ${JSON.stringify(data)};\n`);
}

// The Ring's backdrop (art/ring: the list and layout, ring-art.js, and its pictures) goes in a bundle of its own beside the
// page (dist/ring-art.js, loaded for a game on The Ring: see ensureRingArt in js/ring.js).
let ringBytes = 0;
{
  const sb = { window: {} }, data = {};
  vm.runInNewContext(read('art/ring/ring-art.js'), sb);
  for (const f of fs.readdirSync(path.join(root, 'art/ring'))) if (f.endsWith('.webp')) data[f.replace('.webp', '')] = `data:image/webp;base64,${fs.readFileSync(path.join(root, 'art/ring', f)).toString('base64')}`;
  const js = `window.RING_ART = ${JSON.stringify({ ...sb.window.RING_ART, data })};\n`;
  fs.writeFileSync(path.join(root, 'dist', 'ring-art.js'), js);
  ringBytes = js.length;
}

// Orbital platforms' backdrop (art/orbital: the list, orbital-art.js, and its pictures) goes in a bundle of its own beside
// the page too (dist/orbital-art.js, loaded for an Orbital platforms map: see ensureOrbArt in js/orbital.js).
let orbitalBytes = 0;
{
  const sb = { window: {} }, dir = path.join(root, 'art/orbital'), data = {};
  vm.runInNewContext(read('art/orbital/orbital-art.js'), sb);
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.webp')) data[f.replace('.webp', '')] = `data:image/webp;base64,${fs.readFileSync(path.join(dir, f)).toString('base64')}`;
  const js = `window.ORBITAL_ART = ${JSON.stringify({ ...sb.window.ORBITAL_ART, data })};\n`;
  fs.writeFileSync(path.join(root, 'dist', 'orbital-art.js'), js);
  orbitalBytes = js.length;
}

// The Contingency globe's surface (art/globe/: js/contingency-draw.js) goes in two bundles beside the page too: globe.js
// (the 2048 picture, the clouds and the night lights, fetched when Contingency first opens, or for the menu's planet) and globe-hd.js (the 4096 one, only on a big or
// sharp screen).
let globeBytes = 0;
for (const [file, names] of [['globe.js', ['ithaca-2048.webp', 'ithaca-clouds.webp', 'ithaca-night.webp']], ['globe-hd.js', ['ithaca-4096.webp']]]) {
  const data = {};
  for (const n of names) data['art/globe/' + n] = `data:image/webp;base64,${fs.readFileSync(path.join(root, 'art/globe', n)).toString('base64')}`;
  const js = `window.GLOBE_DATA = Object.assign(window.GLOBE_DATA || {}, ${JSON.stringify(data)});\n`;
  globeBytes += js.length;
  fs.writeFileSync(path.join(root, 'dist', file), js);
}

// The main menu's Colony at night picture (art/menu/colony-night.webp, 650 KB: js/menucolony.js) goes in a bundle beside the
// page too, menu-colony.js, fetched when the menu first shows it (its roads and beacons, art/menu/colony-night.js, are inline).
const colonyJs = `window.MENU_COLONY_PIC = ${JSON.stringify(`data:image/webp;base64,${fs.readFileSync(path.join(root, 'art/menu/colony-night.webp')).toString('base64')}`)};\n`;
fs.writeFileSync(path.join(root, 'dist', 'menu-colony.js'), colonyJs);

// ...and so does every scene behind the menu (art/menu/<id>.gz: js/menuscenes.js), each in one of its own, menu-<id>.js, fetched when its turn comes.
let sceneBytes = 0;
for (const f of fs.readdirSync(path.join(root, 'art/menu'))) if (f.endsWith('.gz')) {
  const id = f.slice(0, -3), js = `(window.MENU_DATA = window.MENU_DATA || {})[${JSON.stringify(id)}] = ${JSON.stringify(fs.readFileSync(path.join(root, 'art/menu', f)).toString('base64'))};\n`;
  fs.writeFileSync(path.join(root, 'dist', `menu-${id}.js`), js);
  sceneBytes += js.length;
}

// The main menu's What's new pictures (art/news/, one a card of js/news.js) go in one beside the page too, news-art.js,
// fetched once the menu is up (wnewPictures in js/whatsnew.js).
const newsPics = {};
for (const f of fs.readdirSync(path.join(root, 'art/news'))) if (f.endsWith('.webp')) newsPics[f.replace('.webp', '')] = `data:image/webp;base64,${fs.readFileSync(path.join(root, 'art/news', f)).toString('base64')}`;
const newsJs = `window.NEWS_PICS = ${JSON.stringify(newsPics)};\n`;
fs.writeFileSync(path.join(root, 'dist', 'news-art.js'), newsJs);

// The special maps' pictures (art/maps/, a preset's `pic` in js/defs.js) go in one too, maps-art.js, fetched when the map picker opens (mapPages in js/ui.js).
const mapPics = {};
for (const f of fs.readdirSync(path.join(root, 'art/maps'))) if (f.endsWith('.webp')) mapPics[f.replace('.webp', '')] = `data:image/webp;base64,${fs.readFileSync(path.join(root, 'art/maps', f)).toString('base64')}`;
fs.writeFileSync(path.join(root, 'dist', 'maps-art.js'), `window.MAP_PICS = ${JSON.stringify(mapPics)};\n`);

// The build number (index.html's terrafall-build tag, "dev" in the repository): this commit's short hash and the date,
// as the publishing workflow writes it, marked as the one-file build (Send feedback names it).
let build = '';
try { build = require('child_process').execSync('git rev-parse --short=7 HEAD', { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch (e) { build = ''; }
build = `${build || 'dev'} ${new Date().toISOString().slice(0, 10)} one-file`;
html = html.replace('<meta name="terrafall-build" content="dev">', `<meta name="terrafall-build" content="${build}">`);

// The menu planet's face (art/lore/ithaca-map.webp, the atlas made small: js/menuplanet.js) is small enough to go inline.
const ithacaMap = `data:image/webp;base64,${fs.readFileSync(path.join(root, 'art/lore/ithaca-map.webp')).toString('base64')}`;
// ...and so are its clouds (the Contingency globe's, art/globe/ithaca-clouds.webp, 42 KB).
const ithacaClouds = `data:image/webp;base64,${fs.readFileSync(path.join(root, 'art/globe/ithaca-clouds.webp')).toString('base64')}`;

// ...and Contingency's callsign emblems (art/contingency/, about 230 KB: cgsEmblem in js/contingency-setup.js).
const emblems = {};
for (const f of fs.readdirSync(path.join(root, 'art/contingency'))) if (f.endsWith('.webp')) emblems['art/contingency/' + f] = `data:image/webp;base64,${fs.readFileSync(path.join(root, 'art/contingency', f)).toString('base64')}`;

// The main menu's Campaigns pictures (art/menu/: small crops of the Lore guide's art) are small enough to go inline too.
html = html.replace(/src="(art\/menu\/[a-z0-9-]+\.webp)"/g, (m, src) => `src="data:image/webp;base64,${fs.readFileSync(path.join(root, src)).toString('base64')}"`);

const icon = `data:image/png;base64,${fs.readFileSync(path.join(root, 'icons/favicon-32.png')).toString('base64')}`;
html = html
  .replace(/<link rel="manifest"[^>]*>\n/, '')
  .replace(/<link rel="apple-touch-icon"[^>]*>\n/, '')
  .replace(/<link rel="icon"[^>]*>/, `<link rel="icon" href="${icon}" type="image/png">`)
  .replace('<link rel="stylesheet" href="style.css">', () => `<style>\n${read('style.css')}</style>`)
  .replace(/(<script src="[^"]+"><\/script>\n?)+/, () => `<script>\nwindow.BOTFALL_NO_SW = true;\nwindow.TOD_BUNDLE = true;\nwindow.MAPS_BUNDLE = true;\nwindow.MENU_BUNDLE = true;\nwindow.BIOME_BUNDLE = true;\nwindow.ART_BUNDLE = ${JSON.stringify(ART_GROUPS)};\nwindow.MURMUR_BUNDLE = true;\nwindow.LANDMARK_BUNDLE = true;\nwindow.CAVE_BUNDLE = true;\nwindow.SPACE_BUNDLE = true;\nwindow.ADV_BUNDLE = true;\nwindow.TOWN_BUNDLE = true;\nwindow.WALKER_BUNDLE = true;\nwindow.ORBITAL_BUNDLE = true;\nwindow.RING_BUNDLE = true;\nwindow.SEA_BUNDLE = true;\nwindow.FOREST_BUNDLE = true;\nwindow.GEODE_BUNDLE = true;\nwindow.SALT_BUNDLE = true;\nwindow.STORM_BUNDLE = true;\nwindow.BLACKROCK_BUNDLE = true;\nwindow.GLOBE_BUNDLE = true;\nwindow.LORE_BUNDLE = true;\nwindow.MENU_COLONY_BUNDLE = true;\nwindow.NEWS_BUNDLE = true;\nwindow.ITHACA_MAP = ${JSON.stringify(ithacaMap)};\nwindow.ITHACA_CLOUDS = ${JSON.stringify(ithacaClouds)};\nwindow.CONT_EMBLEMS = ${JSON.stringify(emblems)};\nwindow.TOD_SHARED = ${JSON.stringify(todShared)};\n${code.replace(/<\/script/g, '<\\/script')}\n</script>\n`);

fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
const out = path.join(root, 'dist', 'terrafall.html');
fs.writeFileSync(out, html);
console.log(`wrote ${path.relative(root, out)} (${Math.round(html.length / 1024)} KB, ${Object.keys(inlined).length} custom art files, ${loreN} Lore pictures) and dist/lore.js (${Math.round(loreBytes / 1024)} KB) and dist/tod-{morning,evening,night}.js (${Math.round(todBytes / 1024)} KB) and dist/art-{buildings,bots,effects,other}.js (${Math.round(artBytes / 1024)} KB) and dist/biome-*.js (${Math.round(biomeBytes / 1024)} KB) and dist/land-*.js, dist/metal-*.js (${Math.round(landBytes / 1024)} KB) and dist/murmur.js (${Math.round(murmurJs.length / 1024)} KB) and dist/landmarks.js (${Math.round(lmJs.length / 1024)} KB) and dist/space-art.js (${Math.round(spaceJs.length / 1024)} KB) and dist/titanium-art.js (${Math.round(advJs.length / 1024)} KB) and dist/town.js (${Math.round(townBytes / 1024)} KB) and dist/walker-art.js (${Math.round(walkerBytes / 1024)} KB) and dist/orbital-art.js (${Math.round(orbitalBytes / 1024)} KB) and dist/ring-art.js (${Math.round(ringBytes / 1024)} KB) and dist/sea-art.js (${Math.round(seaBytes / 1024)} KB) and dist/forest-art.js (${Math.round(forestBytes / 1024)} KB) and dist/geode-art.js (${Math.round(geodeBytes / 1024)} KB) and dist/salt-art.js (${Math.round(saltBytes / 1024)} KB) and dist/storm-art.js (${Math.round(stormBytes / 1024)} KB) and dist/globe{,-hd}.js (${Math.round(globeBytes / 1024)} KB) and dist/menu-colony.js (${Math.round(colonyJs.length / 1024)} KB), the menu's scenes, menu-<scene>.js (${Math.round(sceneBytes / 1024)} KB) and dist/news-art.js (${Math.round(newsJs.length / 1024)} KB)`);

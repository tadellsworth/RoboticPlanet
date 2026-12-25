// Browser check for the Murmur's voices (murmurVoices in js/audio.js), on index.html loaded from file:// (no server): a
// desktop-sized window starts a game with the sound on, and a Murmur strike is staged by the Command Base, in view: a
// pack of Scuttlers and two Brutes at a Worker and the base, a Spitter at a Pulse Turret, a Sapper going under it, a
// Leech at a Fuel Station, a Harrow just past the edge of the view, then the pack killed. Each form's voice has to fire,
// never more than 4 at once, nothing in the lull before a surge, and the page logs no errors.
// Usage: node tools/murmur-voices-e2e.js
const path = require('node:path');
const { chromium } = require('playwright');
const url = 'file://' + path.join(__dirname, '..', 'index.html');
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })).newPage();
  page.setDefaultTimeout(240000); // (a loaded machine is slow to open the page)
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.addInitScript(() => { window.BOTFALL_NO_SW = true; });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'), null, { timeout: 240000 });
  await page.evaluate(() => { UI.menu.seed = 21; }); // (the same planet every time: on some, what is set up below finds no room or no way)
  await page.waitForTimeout(1200);
  await page.click('#m-new');
  await page.waitForTimeout(800);
  await page.evaluate(() => { const b = document.getElementById('briefing'); if (b && !b.hidden) b.click(); });
  await page.mouse.click(720, 450);
  await page.waitForTimeout(300);
  const setup = await page.evaluate(() => {
    audioUnlock();
    const L = getE(S.players[ME].lander), nest = S.buildings.find((b) => !b.dead && isNestB(b));
    if (!nest || !S.wildlife) return { ok: false, why: 'no Murmur in this game', wild: S.wildlife, biome: biome() };
    const free = (x, y) => { for (let d = 0; d < 12; d++) for (let j = y - d; j <= y + d; j++) for (let i = x - d; i <= x + d; i++) if (inMap(i, j) && walkable(tIdx(i, j)) && !S.bAt[tIdx(i, j)]) return { x: i, y: j }; return { x, y }; };
    const put = (type, at, task) => { const u = spawnCritter(nest, type, task); u.x = at.x + 0.5; u.y = at.y + 0.5; u.path = null; u.pose = 'walk'; u.poseT = 0; u.charge = 1; if (type !== 'scuttler') u.hp = u.maxHp = 400; return u; }; // (the bigger ones staged to last: the guns would cut them down first)
    const site = (type, dx, dy) => { for (let d = 0; d < 10; d++) for (let j = -d; j <= d; j++) for (let i = -d; i <= d; i++) { const x = L.x + dx + i, y = L.y + dy + j; try { if (canPlace && canPlace(ME, type, x, y)) return addBuilding(ME, type, x, y, true); } catch (e) { /* next */ } } return null; };
    const turret = site('turret', 7, 0), fuel = site('charger', -6, 0);
    const w = addBot(ME, 'worker', L.x - 2.5, L.y + 4.5);
    const raid = (x, y) => ({ type: 'raid', x, y, night: 1, arrived: false, p: ME });
    for (let k = 0; k < 7; k++) put('scuttler', free(Math.floor(w.x) + (k % 3) - 1, Math.floor(w.y) + 2 + (k % 2)), raid(Math.floor(w.x), Math.floor(w.y)));
    for (let k = 0; k < 2; k++) put('brute', free(L.x + 1 + k, L.y + 4), raid(L.x, L.y));
    if (turret) put('spitter', free(turret.x - 3, turret.y + 2), { type: 'raid', role: 'spit', gun: turret.id, night: 1, p: ME });
    put('sapper', free(L.x + 9, L.y - 4), { type: 'raid', role: 'sap', ph: 0, x: L.x + 4, y: L.y - 2, night: 1, p: ME });
    if (fuel) put('leech', free(fuel.x + 2, fuel.y + 1), { type: 'raid', role: 'leech', horde: 1, lb: fuel.id, night: 1, p: ME });
    centerOn(L.x + 1, L.y + 1);
    R.cam.z = Math.max(R.cam.z, 30);
    UI.speed = 1;
    return { ok: true, turret: !!turret, fuel: !!fuel, ctx: AUDIO.ctx && AUDIO.ctx.state, biome: biome() };
  });
  check('a game with the Murmur, the sound running', setup.ok && setup.ctx === 'running', setup);
  if (!setup.ok) { await browser.close(); process.exit(1); }
  let most = 0;
  const run = async (secs) => { for (let k = 0; k < secs * 4; k++) { await page.evaluate(() => { for (let n = 0; n < 7; n++) simStep(SIM_STEP); }); await page.waitForTimeout(120); most = Math.max(most, await page.evaluate(() => mvBusy())); } };
  await run(14);
  // They answer: a pack on screen by a transmitting Uplink falls into its pulse (rare: the chance forced here).
  const ans = await page.evaluate(() => {
    if (!MV.pack.length) MV.pack = S.bots.filter((v) => !v.dead && v.type === 'scuttler' && (() => { const q = worldToScreen(v.x, v.y); return q.x > 0 && q.y > 0 && q.x < R.w && q.y < R.h; })()); // (none running this moment: those standing on screen)
    if (!MV.pack.length) { const c = screenToWorld(R.w / 2, R.h / 2), nest = S.buildings.find((b) => !b.dead && isNestB(b)); for (let k = 0; k < 3; k++) { const v = spawnCritter(nest, 'scuttler'); v.x = c.x + k * 0.4; v.y = c.y; MV.pack.push(v); } }
    const u = MV.pack[0], r = Math.random;
    MV.ends = [];
    Math.random = () => 0;
    try { murmurAnswer(u.x, u.y); } finally { Math.random = r; }
    return { pack: MV.pack.length, answer: MV.count.answer || 0, beats: MV.answer };
  });
  check('a pack near an Uplink answers its pulse', ans.answer === 1 && ans.beats >= 2, ans);
  // A Harrow just past the edge of the view (it breathes before it's seen), then the pack killed where it stands.
  // (Zoomed in for it: this map is 40 tiles wide and was all in the picture, so it always came up in full view.)
  const off = await page.evaluate(() => {
    R.cam.z = 60; clampCam();
    const c = screenToWorld(R.w / 2, R.h / 2), e = screenToWorld(R.w + 60, R.h / 2);
    const h = spawnHarrow(e.x + 4, c.y, ME), p = h && worldToScreen(h.x, h.y);
    MV.breathT = 0;
    return p && { x: Math.round(p.x), y: Math.round(p.y), w: R.w, h: R.h, z: R.cam.z };
  });
  check('a Harrow comes up out of sight', off && (off.x > off.w || off.y < 0 || off.y > off.h), off);
  await run(6);
  await page.evaluate(() => { for (const u of S.bots) if (!u.dead && u.type === 'scuttler') { const p = worldToScreen(u.x, u.y); if (p.x > 0 && p.y > 0 && p.x < R.w && p.y < R.h) damageBot(u, 999); } });
  await run(2);
  // (what each saw and asked for: MV.tried; MV.count is what played, with at most 4 at once some are left out)
  const { c, played } = await page.evaluate(() => ({ c: { ...MV.tried, hum: MV.count.hum, breath: MV.count.breath }, played: MV.count })); // (the hum and the breath are played directly)
  console.log('voices asked for:', JSON.stringify(c));
  console.log('voices played:', JSON.stringify(played), 'most at once:', most);
  check('voices played', Object.values(played).reduce((a, b) => a + b, 0) > 10, played);
  check('the Scuttlers chitter and bite', c.scuttler > 0 && c.bite > 0, c);
  check('the Brutes grunt at a smash (or growl charging)', c.brute > 0 || c.growl > 0, c);
  if (setup.turret) check('the Spitter spits, and the slurry hisses', c.spit > 0 && c.splat > 0, c);
  check('the Sapper digs, scrapes under and bursts up', c.dig > 0 && c.under > 0 && c.up > 0, c);
  if (setup.fuel) check('the Leech sucks and hums', c.leech > 0 && c.hum > 0, c);
  check('the Harrow breathes out of sight', c.breath > 0, c);
  check('the dead sigh', c.death > 0, c);
  check('never more than 4 Murmur voices at once', most <= 4, most);
  // The lull before a surge: nothing.
  const lull = await page.evaluate(async () => {
    const was = window.murmurLull, before = JSON.stringify(MV.count);
    window.murmurLull = () => true;
    for (const u of S.bots) if (!u.dead && u.type === 'scuttler') u.cd = 0;
    for (let k = 0; k < 20; k++) { for (let n = 0; n < 7; n++) simStep(SIM_STEP); await new Promise((r) => setTimeout(r, 110)); }
    const after = JSON.stringify(MV.count), hum = !!MV.hum;
    window.murmurLull = was;
    return { same: before === after, hum };
  });
  check('silent in the lull before a surge', lull.same && !lull.hum, lull);
  check('no errors on the page', errors.length === 0, errors);
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'all passed');
  process.exit(fails ? 1 : 0);
})();

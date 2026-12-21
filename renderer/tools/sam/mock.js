// In-game mocks for the SAM Launcher options: start the game (served read-only from the worktree of main), build the
// stage (mk.js: a Pulse Turret, the SAM's tile and a Flak Gun in a row, an enemy bomber overhead), take "today" (the
// tile empty), then each option with its art loaded and hooked in.
// Usage: PORT=8871 node mock.js <out dir> <art root (out/)>
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const fs = require('node:fs'), path = require('node:path');
const PORT = process.env.PORT || 8871;
const [OUT, ROOT] = process.argv.slice(2);
const CAP = { A: 4, B: 4, C: 2 };
const dataURL = (f) => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');
const SHOTS = [
  { tag: 'idle-normal', spot: 'row', z: 34, fire: null, flash: null, loaded: 'full' },
  { tag: 'fire-normal', spot: 'row', z: 34, fire: 0.5, flash: 2, loaded: 'one' },
  { tag: 'fire-close', spot: 'sam', z: 64, fire: 0.22, flash: 1, loaded: 'one' },
  { tag: 'empty-close', spot: 'sam', z: 64, fire: null, flash: null, loaded: 'empty' },
  { tag: 'fire-night', spot: 'row', z: 34, fire: 0.5, flash: 2, loaded: 'one', tod: 'night' },
  { tag: 'idle-close-night', spot: 'sam', z: 64, fire: null, flash: null, loaded: 'full', tod: 'night' },
];
function artFor(V, sh) {
  const cap = CAP[V], load = sh.loaded === 'full' ? cap : sh.loaded === 'empty' ? 0 : cap - 1;
  const d = path.join(ROOT, V, 'art'), night = sh.tod === 'night';
  const art = {}, nart = {};
  const add = (key, rel) => { const f = path.join(d, rel); if (fs.existsSync(f)) art[key] = dataURL(f); const n = path.join(d, 'tod', 'night', rel); if (night && fs.existsSync(n)) nart[key] = dataURL(n); };
  for (const t of [0, 1]) add(`sam@${t}`, V === 'B' ? `buildings/sam-${load}@${t}.png` : `buildings/sam@${t}.png`);
  for (let r = 0; r < 16; r++) V === 'B' ? add(`sam-head-${r}`, `buildings/sam-head-${r}.png`) : add(`sam-head-${r}-${load}`, `buildings/sam-head-${r}-${load}.png`);
  for (const k of ['sam-muzzle', 'sam-backblast', 'sam-missile-flame', 'sam-missile@0', 'sam-missile@1']) add(k, `effects/${k}.png`);
  const muz = JSON.parse(fs.readFileSync(path.join(d, 'buildings', 'sam-muzzles.json'), 'utf8'));
  return { cfg: { v: V.toLowerCase(), cap, load, fire: sh.fire, flash: sh.flash, tube: 0 }, art, nart, muz };
}
(async () => {
  const browser = await chromium.launch({ args: ['--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  fs.mkdirSync(OUT, { recursive: true });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript(() => { window.BOTFALL_NO_SW = true; try { localStorage.clear(); } catch (e) { /* */ } });
  await page.goto(`http://127.0.0.1:${PORT}/index.html`);
  await page.waitForFunction(() => typeof S !== 'undefined' && typeof startNewGame === 'function', null, { timeout: 60000 });
  await page.waitForTimeout(2500);
  await page.addScriptTag({ path: path.join(__dirname, 'mk.js') });
  console.log(JSON.stringify(await page.evaluate(() => MK.stage())));
  await page.waitForTimeout(2500);
  await page.evaluate(() => { UI.paused = true; const cv = R.canvas || document.querySelector('canvas'); document.body.style.visibility = 'hidden'; cv.style.visibility = 'visible'; document.querySelectorAll('.toast').forEach((t) => t.remove()); });
  const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
  for (const sh of SHOTS) {
    if (only && !only.test(sh.tag)) continue;
    const night = sh.tod === 'night';
    await page.evaluate(([tod]) => { setTodMode(tod); }, [sh.tod || 'day']);
    await page.evaluate(() => MK.apply(null, {}, {}, null));
    await page.evaluate(([s, z]) => MK.view(s, z), [sh.spot, sh.z]);
    await page.waitForTimeout(night ? 6000 : 2500);
    await page.screenshot({ path: path.join(OUT, `${sh.tag}--today.png`) });
    const at = await page.evaluate(([s]) => { const p = MK.spots[s], q = worldToScreen(p[0], p[1]); return [Math.round(q.x), Math.round(q.y)]; }, [sh.spot]);
    fs.writeFileSync(path.join(OUT, `${sh.tag}--at.json`), JSON.stringify(at));
    for (const V of ['A', 'B', 'C']) {
      const a = artFor(V, sh);
      await page.evaluate(([c, ar, n, m]) => MK.apply(c, ar, n, m), [a.cfg, a.art, a.nart, a.muz]);
      await page.evaluate(([s, z]) => MK.view(s, z), [sh.spot, sh.z]);
      await page.waitForTimeout(1500);
      await page.screenshot({ path: path.join(OUT, `${sh.tag}--${V}.png`) });
    }
    console.log(sh.tag, errs.length ? errs.slice(-2).join(' ; ') : 'ok');
  }
  await browser.close();
})();

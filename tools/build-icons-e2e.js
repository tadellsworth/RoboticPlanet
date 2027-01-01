// Browser check of the Build menu's pictures, on every map: the menu is opened at once in a new game, with the maps' own art slow to
// come, and every picture in it must be there a little later (none broken, none empty), and no page errors.
// Pictures of the menu at 1440 x 900 go to outDir. Usage: node tools/build-icons-e2e.js [outDir] [map number ...]
const path = require('node:path');
const { chromium } = require('playwright');
const out = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '', only = process.argv.slice(3).map(Number);
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
(async () => {
  const browser = await chromium.launch({ args: ['--disable-dev-shm-usage', '--allow-file-access-from-files'] });
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message + ' ' + (e.stack || '').split('\n')[1]));
  page.setDefaultTimeout(240000);
  await page.addInitScript(() => { window.BOTFALL_NO_SW = true; localStorage.setItem('terrafall.welcomed', '1'); });
  await page.route(/art\/(blackrock|stormhold|sea)\//, async (r) => { await new Promise((f) => setTimeout(f, 400)); await r.continue(); });
  await page.goto('file://' + path.join(__dirname, '..', 'index.html'), { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'));
  await page.waitForTimeout(1000);
  const maps = await page.evaluate(() => SHAPE_PRESETS.map((m, i) => [i, m.name]).filter(([i]) => !SHAPE_PRESETS[i].world));
  for (const [i, name] of maps) {
    if (only.length && !only.includes(i)) continue;
    const first = await page.evaluate((shape) => {
      newGame({ shape, seed: 11, size: 1, rough: 1, rich: 2, players: 2, murmur: 'off', nuke: true, mega: true, difficulty: 'normal' }); enterGame(); S.paused = true; openBuildMenu();
      return [...document.querySelectorAll('#sheet-body .bcard img')].filter((e) => !e.getAttribute('src')).map((e) => e.closest('.bcard').textContent.trim().slice(0, 30));
    }, i);
    const look = () => page.evaluate(async () => {
      const bad = [], g = Object.assign(document.createElement('canvas'), { width: 32, height: 32 }).getContext('2d', { willReadFrequently: true }), l = [...document.querySelectorAll('#sheet-body .bcard img')];
      for (const e of l) {
        await e.decode().catch(() => 0); g.clearRect(0, 0, 32, 32); if (e.naturalWidth > 1) g.drawImage(e, 0, 0, 32, 32);
        let n = 0; const d = g.getImageData(0, 0, 32, 32).data; for (let k = 3; k < d.length; k += 4) n += d[k] > 60;
        if (n < 60) bad.push(e.closest('.bcard').textContent.trim().replace(/\s+/g, ' ').slice(0, 30));
      }
      return { n: l.length, bad };
    });
    let r; for (let k = 0; k < 20; k++) { r = await look(); if (r.n && !r.bad.length) break; await page.waitForTimeout(400); }
    check(`${name}: ${r.n} pictures`, r.n > 5 && !r.bad.length && !first.length, { first, bad: r.bad });
    if (out) { await page.evaluate(() => { const b = document.querySelector('#build-tabs [data-g="defend"]'); if (b) b.click(); }); await page.screenshot({ path: `${out}/icons-${i}.png` }); }
  }
  check('no page errors', !errors.length, errors.slice(0, 5));
  await browser.close();
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

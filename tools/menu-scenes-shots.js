#!/usr/bin/env node
/*
 * Pictures of the scenes behind the main menu (js/menuscenes.js), to choose their camera paths by eye.
 *
 *   node tools/menu-scenes-shots.js <server> <folder> [id ...] [--size 1366x768] [--at 2] [--map] [--bare]
 *
 * For each scene (all, or those named): <id>-1.jpg, -2 and -3, behind the real menu, at the start, the middle and the end of its path. --map: <id>-map.jpg
 * too, the whole map with the tile numbers over it, which is where a path is read off. --bare: <id>-1b.jpg and so on as well, without the menu.
 * --at 2: only that one of the three points (the middle), for a quick look at another size.
 * Needs playwright (NODE_PATH) and a server for the folder of the game, as tools/menu-test.js.
 */
const path = require('path'), fs = require('fs');
const args = process.argv.slice(2), flag = (n) => { const k = args.indexOf(n); if (k < 0) return null; return args.splice(k, n === '--size' || n === '--at' ? 2 : 1)[1] || true; };
const [w, h] = String(flag('--size') || '1366x768').split('x').map(Number), at = Number(flag('--at')) || 0, map = flag('--map'), bare = flag('--bare'), [server, out, ...ids] = args;
if (!server || !out) { console.log('node tools/menu-scenes-shots.js <server> <folder> [id ...] [--size 1366x768] [--at 2] [--map] [--bare]'); process.exit(1); }

(async () => {
  const { chromium } = require('playwright'), b = await chromium.launch(), p = await b.newPage({ viewport: { width: w, height: h } });
  p.setDefaultTimeout(300000); p.on('pageerror', (e) => console.log('error in the page:', e.message)); fs.mkdirSync(out, { recursive: true });
  await p.addInitScript(() => { window.BOTFALL_NO_SW = true; localStorage.setItem('terrafall.welcomed', '1'); });
  await p.goto(server, { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => typeof MSC === 'object' && typeof S === 'object' && !!S);
  await p.evaluate(() => { mscNext = () => {}; }); // (this one stays)
  for (const id of ids.length ? ids : await p.evaluate(() => MENU_SCENES.map((e) => e.id))) {
    await p.evaluate((id) => { MSC.bad.clear(); localStorage.setItem(MSCENE.key, JSON.stringify(MENU_SCENES.map((e) => e.id).filter((q) => q !== id))); mscSaver = () => false; startDemo(); }, id);
    await p.waitForFunction((id) => MSC.phase === 'on' && (!MSC.show || MSC.show.id === id), id, { polling: 200 });
    if (await p.evaluate(() => !MSC.show)) { console.log(`${id}: could not be opened`); process.exitCode = 1; continue; }
    const shot = async (u, name) => {
      await p.evaluate((u) => { MSC.cur.t = u * (MSCENE.stay + 2 * MSCENE.fade); mscCam = (e) => { const c = mscView(e, u); R.cam.x = c.x; R.cam.y = c.y; R.cam.z = c.z; }; }, u); await p.waitForTimeout(3000);
      await p.waitForFunction(() => !artPending() && !ARTQ.q.length && !ARTQ.busy, null, { polling: 200 }); await p.waitForTimeout(1500); await p.screenshot({ path: path.join(out, `${id}-${name}.jpg`), type: 'jpeg', quality: 80 });
    };
    const menu = (on) => p.evaluate((on) => { document.getElementById('screen-menu').style.visibility = on ? '' : 'hidden'; }, on);
    for (const [k, u] of [0, 0.5, 0.999].entries()) { if (at && at !== k + 1) continue; await shot(u, k + 1); if (bare) { await menu(false); await shot(u, `${k + 1}b`); await menu(true); } }
    if (map) {
      await menu(false);
      await p.evaluate(() => {
        window.mscCamWas = mscCam; const z = Math.min(innerWidth / S.W, innerHeight / S.H); mscCam = () => { R.cam.z = z; R.cam.x = S.W / 2; R.cam.y = S.H / 2; };
        const g = document.createElement('div'); g.id = 'msc-grid'; g.style.cssText = 'position:fixed;inset:0;z-index:99;font:11px monospace;color:#fff;text-shadow:0 0 3px #000,0 0 3px #000'; const x0 = innerWidth / 2 - S.W / 2 * z, y0 = innerHeight / 2 - S.H / 2 * z;
        for (let y = 0; y < S.H; y += 10) for (let x = 0; x < S.W; x += 10) g.insertAdjacentHTML('beforeend', `<span style="position:absolute;left:${x0 + x * z}px;top:${y0 + y * z}px;border-left:1px solid #fff8;border-top:1px solid #fff8;padding:0 2px">${x},${y}</span>`);
        document.body.appendChild(g);
      });
      await shot(0, 'map'); await p.evaluate(() => { mscCam = window.mscCamWas; document.getElementById('msc-grid').remove(); }); await menu(true);
    }
    console.log(id);
  }
  await b.close();
})();

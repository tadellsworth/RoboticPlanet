// Browser check for Shift-queued orders, on index.html loaded from file:// (no server): a desktop-sized window starts a
// game, warbots are put beside the Command Base with two rival buildings and open ground in view, the warbots are
// selected, and Shift+right-clicks on the two buildings and the ground build a queue of three steps on each (attack,
// attack, move); the selection bar counts the orders queued, the queue is drawn (screenshot), a plain right-click
// replaces it. No page errors. Screenshots go to outDir.
// Usage: node tools/order-queue-e2e.js [outDir]
const path = require('node:path');
const { chromium } = require('playwright');
const out = process.argv[2] || '.';
const url = 'file://' + path.join(__dirname, '..', 'index.html');
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
(async () => {
  const browser = await chromium.launch({ args: ['--disable-dev-shm-usage', '--allow-file-access-from-files'] }); // (file://: building icons draw from local images)
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })).newPage();
  page.setDefaultTimeout(240000); // (a loaded machine is slow to open the page)
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.addInitScript(() => { window.BOTFALL_NO_SW = true; });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'), null, { timeout: 240000 });
  await page.evaluate(() => { UI.menu.seed = 21; }); // (the same planet every time: on some, what is set up below finds no room or no way)
  await page.waitForTimeout(1200);
  await page.click('#m-new');
  await page.waitForTimeout(800);
  await page.evaluate(() => { const b = document.getElementById('briefing'); if (b && !b.hidden) b.click(); });
  await page.waitForTimeout(300);
  // Six warbots by the Command Base; two rival buildings (a foe's, or a wild one's) on open ground; a spot to move to.
  const set = await page.evaluate(() => {
    for (const P of S.players) if (P.ai) P.aiT = 1e9; // (the rival keeps still)
    const L = getE(S.players[ME].lander), foe = S.players.find((P) => P.id !== ME && foes(P.id, ME));
    const owner = foe ? foe.id : (S.players.push({ id: S.players.length, ai: true, out: true, stats: {} }), S.players.length - 1);
    const free = (x, y) => { for (let r = 0; r < 10; r++) for (let j = y - r; j <= y + r; j++) for (let i = x - r; i <= x + r; i++) if (inMap(i, j) && walkable(tIdx(i, j)) && !S.bAt[tIdx(i, j)] && !S.road[tIdx(i, j)]) return [i, j]; return null; };
    const us = [];
    for (let k = 0; k < 6; k++) { const u = addBot(ME, 'warbot', L.x + 1.5 + (k % 3) * 0.6, L.y + 3 + ((k / 3) | 0) * 0.6); u.ammo = 10; u.bat = 100; us.push(u); }
    const a = free(Math.floor(L.x) + 7, Math.floor(L.y) - 2), A = addBuilding(owner, 'outpost', a[0], a[1], true);
    const b = free(Math.floor(L.x) + 8, Math.floor(L.y) + 6), B = addBuilding(owner, 'outpost', b[0], b[1], true);
    const C = free(Math.floor(L.x) - 5, Math.floor(L.y) + 7);
    selectBots(us.map((u) => u.id), false);
    centerOn(L.x + 1, L.y + 2);
    return { A: A.id, B: B.id, C, ids: us.map((u) => u.id), foes: foes(owner, ME) };
  });
  check('two rival buildings to attack', set.foes && set.A && set.B, set);
  await page.waitForTimeout(300);
  const at = (x, y) => page.evaluate(([x, y]) => worldToScreen(x, y), [x, y]);
  const bAt = (id) => page.evaluate((id) => { const b = getE(id); return worldToScreen(b.x + 0.5, b.y + 0.5); }, id);
  const shiftRight = async (p) => { await page.keyboard.down('Shift'); await page.mouse.click(p.x, p.y, { button: 'right' }); await page.keyboard.up('Shift'); await page.waitForTimeout(250); };
  await shiftRight(await bAt(set.A));
  await shiftRight(await bAt(set.B));
  await shiftRight(await at(set.C[0] + 0.5, set.C[1] + 0.5));
  const st = await page.evaluate((ids) => ({ q: ids.map((id) => (getE(id).oq || []).map((s) => s[0]).join('')), status: document.getElementById('sel-status').textContent, sel: UI.sel.length }), set.ids);
  check('Shift+right-click builds attack, attack, move on every selected warbot', st.q.every((q) => q === 'aam'), st);
  check('the selection stays, and its bar counts the orders queued', st.sel === 6 && /2 more orders queued/.test(st.status), st);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/order-queue-1-path.png` });
  const drawn = await page.evaluate(() => typeof drawOrderQueues === 'function');
  check('the queue drawing is there', drawn, drawn);
  // A plain right-click replaces the queue.
  await page.mouse.click((await at(set.C[0] + 0.5, set.C[1] + 0.5)).x, (await at(set.C[0] + 0.5, set.C[1] + 0.5)).y, { button: 'right' });
  await page.waitForTimeout(300);
  const st2 = await page.evaluate((ids) => ids.filter((id) => getE(id).oq).length, set.ids);
  check('a plain right-click drops the queues', st2 === 0, st2);
  await page.screenshot({ path: `${out}/order-queue-2-plain.png` });
  check('no page errors', !errors.length, errors);
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();

/*
 * A host's settings reach every guest's page, and the relay passes them on unread. This plays a host with a changed game:
 * settings that carry HTML, a picture from elsewhere, and absurd counts. None may run, load or hang the guest's page.
 *   NODE_PATH=... node tools/lobby-safety-e2e.js        (about half a minute; no server needed)
 */
'use strict';
const path = require('node:path'), { chromium } = require('playwright');
let bad = 0;
const check = (name, ok, more) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || more === undefined ? '' : ': ' + JSON.stringify(more)}`); if (!ok) bad++; };
const SET = { mode: 'versus', shape: 0, size: 1, rough: 1, rich: 1, biome: 'jungle', diff: 'normal', players: 2, places: 4, seed: 7, victory: 'capture', murmur: 'normal' };
(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage(), asked = [];
  page.setDefaultTimeout(240000);
  page.on('request', (r) => { if (/evil\.test/.test(r.url())) asked.push(r.url()); });
  await page.addInitScript(() => { window.BOTFALL_NO_SW = true; });
  await page.goto('file://' + path.join(process.argv[2] ? path.resolve(process.argv[2]) : path.join(__dirname, '..'), 'index.html'), { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof NET === 'object' && !!NET.onLobby);
  // A guest in seat 1 of someone's room: what the relay would send.
  const lobby = (settings) => page.evaluate((s) => {
    NET.state = 'lobby'; NET.joined = true; NET.lastIn = Date.now();
    netIn(JSON.stringify({ t: 'hello', seat: 1, host: 0, started: false, caps: [] }));
    netIn(JSON.stringify({ t: 'lobby', host: 0, started: false, settings: s, seats: [{ seat: 0, name: 'Eve', on: true, ready: true }, { seat: 1, name: 'Bo', on: true, ready: false }] }));
    return NET.settings;
  }, settings);
  await page.evaluate(() => { document.getElementById('m-multi').click(); });
  const plain = await lobby(SET);
  check('ordinary settings come through as sent', JSON.stringify(plain) === JSON.stringify(SET), plain);
  check('the lobby shows them', await page.evaluate(() => !document.getElementById('mp-lobby').hidden && document.querySelectorAll('#mp-players > *').length >= 2));
  await lobby({ ...SET, biome: 'x"), url("https://evil.test/pic' });
  await page.waitForTimeout(700);
  const styled = await page.evaluate(() => [...document.querySelectorAll('[style]')].map((e) => e.getAttribute('style')).filter((v) => /url\([^)]*evil\.test/.test(v)));
  check('a region\'s name can\'t fetch a picture from elsewhere', !asked.length && !styled.length, [asked, styled]);
  const t = Date.now();
  await lobby({ ...SET, players: 1000000, cols: 1000000 });
  check('absurd counts don\'t hang the page', Date.now() - t < 20000, Date.now() - t);
  const side = (cs, who) => ({ cs, who, was: false });
  await lobby({ cg: { clock: 180, each: 'one', resume: { turn: '<img src=x onerror="window.PWN=1">', gid: 'g', way: 'each', diff: 'normal', sides: [side(0, 'Eve'), side(1, 'Bo'), side(2, null), side(3, null)], ai: [] } } }).catch((e) => console.log('      (the page said: ' + e.message.split('\n')[0] + ')'));
  await page.waitForTimeout(1500);
  const cg = await page.evaluate(() => ({ ran: window.PWN || 0, img: document.querySelectorAll('.cgm-year img').length, year: (document.querySelector('.cgm-year') || {}).textContent || '' }));
  check('a campaign\'s year can\'t carry HTML', !cg.ran && !cg.img, cg);
  console.log('      the room says: ' + cg.year);
  console.log(bad ? `${bad} FAILED` : 'ALL PASSED');
  await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 4000))]);
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

// Browser check for Replays (js/replay.js), on index.html loaded from file:// (no server): a game is started from the
// main menu and played three game minutes with orders given through the screens' act(), then left (the recording is
// kept); More, Replays lists it; Watch plays it: the bar's play / pause, the 8× speed, a seek on the timeline (a
// checkpoint loaded and run on), Space, the end of the recording reached in sync. No page errors. A screenshot of
// the bar and of the Replays screen go to outDir.
// Usage: node tools/replay-e2e.js [outDir]
const path = require('node:path');
const { chromium } = require('playwright');
const out = process.argv[2] || '.';
const url = 'file://' + path.join(__dirname, '..', 'index.html');
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
(async () => {
  const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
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
  // Three game minutes, a frame's worth of steps at a time, with a building placed through act() every 15 s.
  const rec = await page.evaluate(async () => {
    const L = getE(S.players[ME].lander), kinds = ['quarry', 'harvester', 'mine', 'grower', 'kiln', 'turret'];
    let placed = 0;
    for (let k = 0; S.tick < 3 * 60 * 30; k++) {
      playStep();
      if (S.tick % 450 === 0) {
        let ok = false;
        for (let r = 3; r < 12 && !ok; r++) for (let a = 0; a < 12 && !ok; a++) act('place', [kinds[placed % kinds.length], L.x + Math.round(Math.cos(a * 0.52) * r), L.y + Math.round(Math.sin(a * 0.52) * r)], (res) => { ok = !!(res && res.ok); });
        if (ok) placed++;
      }
      if (k % 600 === 0) await new Promise((r) => setTimeout(r, 0));
    }
    return { on: REC.on, orders: REC.r.orders.length, placed, cps: REC.r.cps.length, tick: S.tick, h: hashState() >>> 0 };
  });
  check(`recording a game: ${rec.orders} orders (${rec.placed} buildings), ${rec.cps} checkpoints`, rec.on && rec.placed >= 5 && rec.cps === 1, rec);
  // (Left: the game as it stands then, after the frames since, is the recording's end.)
  Object.assign(rec, await page.evaluate(async () => { const o = { tick: S.tick, h: hashState() >>> 0 }; toMenu(); await REC.saving; return o; }));
  // More, Replays.
  await page.evaluate(() => document.getElementById('m-replays').click());
  await page.waitForSelector('#rp-list .rp-row', { timeout: 180000 });
  const rows = await page.$$eval('#rp-list .rp-row', (r) => r.map((x) => x.textContent.replace(/\s+/g, ' ').trim()));
  check('Replays lists the game', rows.length === 1 && /Planet #\d+/.test(rows[0]) && /3:00/.test(rows[0]), rows);
  await page.screenshot({ path: path.join(out, 'replays-screen.png') });
  await page.click('#rp-list .rp-row button[data-a="watch"]');
  await page.waitForFunction(() => RP.on && UI.inGame && !RP.busy && !(typeof landHolds === 'function' && landHolds()), null, { timeout: 180000 }); // (landHolds: it stands still while its map is painted, under a cover)
  const t1 = await page.evaluate(() => S.tick);
  await page.waitForTimeout(1500);
  const t2 = await page.evaluate(() => ({ tick: S.tick, bar: !document.getElementById('replay-bar').hidden, me: ME, watching: document.body.classList.contains('replaying') }));
  check('Watch: the replay plays, the bar is up', t2.bar && t2.watching && t2.tick > t1, { t1, t2 });
  await page.click('#rp-play');
  const p1 = await page.evaluate(() => S.tick);
  await page.waitForTimeout(600);
  const p2 = await page.evaluate(() => ({ tick: S.tick, playing: RP.playing }));
  check('Pause holds the game', p2.tick === p1 && !p2.playing, { p1, p2 });
  await page.keyboard.press('Space');
  await page.waitForTimeout(200);
  check('Space plays again', await page.evaluate(() => RP.playing && document.getElementById('screen-pause').hidden), null);
  await page.click('#rp-speed button[data-v="8"]');
  check('8× speed', await page.evaluate(() => UI.speed === 8), null);
  // The act() of a replay gives no orders.
  const before = await page.evaluate(() => { const n = S.buildings.length; act('place', ['quarry', 5, 5]); return S.buildings.length === n; });
  check('a replay takes no orders', before, null);
  // Seek near the end (from the checkpoint at 2:00, run on to it), then play to the end.
  // (A seek runs 30 ms of steps a frame: with a frame a second, as on a loaded machine, its 1600 to 2400 steps take minutes. So its frames are run here too, one after the other, without the drawing.)
  const sought = () => page.evaluate(async () => { for (const t0 = performance.now(); (RP.busy || RP.seek >= 0) && performance.now() - t0 < 200000;) { rpFrame(0); await new Promise((r) => setTimeout(r, 0)); } return { tick: S.tick, desync: RP.desync, there: RP.seek < 0 && !RP.busy }; });
  // (Paused for it: playing, it goes on from where it lands, up to 40 ticks in the very next frame at 8×.)
  await page.click('#rp-play');
  await page.evaluate(() => { const r = document.getElementById('rp-range'); r.value = String(RP.r.endTick - 200); r.dispatchEvent(new Event('input')); r.dispatchEvent(new Event('change')); });
  const s = await sought();
  s.want = await page.evaluate(() => RP.r.endTick - 200);
  check('seek on the timeline lands where asked, in sync', s.there && Math.abs(s.tick - s.want) <= 2 && s.desync === -1, s);
  await page.click('#rp-play');
  await page.waitForFunction(() => RP.end, null, { timeout: 180000 });
  const e = await page.evaluate(() => ({ tick: S.tick, h: hashState() >>> 0, desync: RP.desync, note: document.getElementById('rp-note').textContent }));
  check('the end of the recording: the same game, in sync', e.tick === rec.tick && e.h === rec.h && e.desync === -1 && /End of the recording/.test(e.note), { e, rec });
  // Back near the start, a frame of play, for the picture.
  await page.evaluate(() => { const r = document.getElementById('rp-range'); r.value = String(RP.r.t0 + 2400); r.dispatchEvent(new Event('change')); });
  await sought();
  await page.click('#rp-speed button[data-v="1"]');
  await page.click('#rp-play');
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(out, 'replay-bar.png') });
  check('no page errors', errors.length === 0, errors);
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'All replay browser checks passed.');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

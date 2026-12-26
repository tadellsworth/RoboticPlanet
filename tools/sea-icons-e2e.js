// The Build menu's pictures on The Grey Sound, in a real browser: every card has its own, none is a broken link, whatever
// happens to the downloads. Usage: node tools/sea-icons-e2e.js (needs Playwright and Chromium).
const { chromium } = require('playwright');
const path = require('path');
const page0 = 'file://' + path.join(__dirname, '..', 'index.html');
let bad = 0;
const check = (name, ok, more) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || more === undefined ? '' : ': ' + JSON.stringify(more)}`); if (!ok) bad++; };
const SEA = ['pdome', 'subpen', 'torpturret'];

/** The cards of the open Build menu: { type: { ok (its picture shows), src } }. */
const cards = (p) => p.evaluate(async () => {
  const out = {};
  for (const i of document.querySelectorAll('#sheet-body .bcard img')) { const c = i.closest('.bcard'), src = i.getAttribute('src'); await i.decode().catch(() => {}); out[c.dataset.t || c.id] = { ok: i.naturalWidth > 0, src }; }
  return out;
});
/** A game on The Grey Sound with its Build menu open; `route` decides what happens to art/sea's small pictures. */
async function game(b, route) {
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(), errs = [];
  p.setDefaultTimeout(40000); p.on('pageerror', (e) => errs.push(e.message));
  if (route) await p.route(/art\/sea\/icon-/, route);
  await p.addInitScript(() => { window.BOTFALL_NO_SW = true; });
  await p.goto(page0, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'));
  await p.evaluate(() => { UI.menu.seed = 9; UI.menu.shape = SHAPE_PRESETS.findIndex((s) => s.ocean); UI.menu.size = 1; });
  await p.waitForTimeout(500); await p.click('#m-new');
  await p.waitForFunction(() => UI.inGame && S && S.ocean && seaArtIn());
  await p.evaluate(() => { const g = document.getElementById('briefing'); if (g && !g.hidden) g.click(); });
  await p.click('#btn-build'); await p.waitForSelector('#sheet-body .bcard[data-t="pdome"]', { state: 'attached' });
  return { p, errs };
}

(async () => {
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  await Promise.all([
    (async () => { // as it should go
      const { p, errs } = await game(b); await p.waitForFunction(() => ['icon-pen@0', 'icon-torp@0'].every((n) => seaImg(n)));
      const c = await cards(p), lost = Object.keys(c).filter((t) => !c[t].ok), srcs = SEA.map((t) => c[t].src);
      check(`all ${Object.keys(c).length} cards show their picture`, !lost.length, lost);
      check('the Pressure Dome, the Sub Pen and the Torpedo Turret each have their own', new Set(srcs).size === 3);
      check('they are drawn from the art the game holds, not links', srcs.every((s) => /^data:/.test(s)), srcs.map((s) => s.slice(0, 40)));
      const sub = await p.evaluate(() => { seaImg('icon-pike@0'); return new Promise((r) => { const f = () => (seaImg('icon-pike@0') ? r(subPicture('pike', 0)) : setTimeout(f, 50)); f(); }); });
      check('a submarine\'s row has its picture too', /src="data:/.test(sub), sub.slice(0, 80));
      check('no errors', !errs.length, errs);
    })(),
    (async () => { // the small pictures never come
      const { p, errs } = await game(b, (r) => r.abort()); await p.waitForFunction(() => seaPicLost('icon-pen@0', 'icon-torp@0'));
      const c = await cards(p), lost = Object.keys(c).filter((t) => !c[t].ok);
      check('downloads fail: still no broken picture', !lost.length, lost);
      check('downloads fail: a submarine\'s row has none', await p.evaluate(() => subPicture('pike', 0) === ''));
      check('downloads fail: no errors', !errs.length, errs);
    })(),
    (async () => { // they come after the menu is open
      let go; const gate = new Promise((r) => { go = r; });
      const { p, errs } = await game(b, async (r) => { await gate; await r.continue(); });
      const a = await cards(p); check('downloads late: nothing broken meanwhile', SEA.every((t) => a[t].ok));
      go(); await p.waitForFunction(() => seaImg('icon-pen@0') && seaImg('icon-torp@0'));
      const c = await cards(p);
      check('downloads late: the open menu gets them', c.subpen.src !== a.subpen.src && c.torpturret.src !== a.torpturret.src && SEA.every((t) => c[t].ok));
      check('downloads late: no errors', !errs.length, errs);
    })(),
  ]);
  await b.close();
  console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('ERR', e.message.slice(0, 400)); process.exit(1); });

#!/usr/bin/env node
/*
 * The picture of a card in What's new, the row on the main menu (js/whatsnew.js; js/news.js says how a card is added).
 *
 *   node tools/news-card.js <screenshot> <name> [x,y[,near]]        e.g.  node tools/news-card.js shot.png caves 60,45,1.5
 *
 * Any screenshot of the game will do (photo mode gives one without the interface; 1400 px wide or more). x,y is where in it
 * the thing that matters stands, in percent from the left and the top (50,50 if left out), and near how much of it to cut
 * away (1, the default: as much as fits; 2: half as wide). The thing ends up right of and below the middle, clear of the
 * name, which stands at the top left. It writes art/news/<name>.webp (NEWS_CARD in js/news.js: its size and weight) and
 * dist/news-card.jpg, the menu's row with it as the newest, the second and an older one, to look at. Needs playwright.
 */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http'), vm = require('vm');
const { chromium } = require('playwright');
const root = path.join(__dirname, '..'), PLACE = [0.6, 0.55]; // (where in the picture the thing that matters stands)
const [shot, name, at = '50,50'] = process.argv.slice(2);
const [fx, fy, near = 1] = at.split(',').map(Number);
if (!shot || !fs.existsSync(shot) || !/^[a-z0-9-]+$/.test(name || '') || !(fx >= 0 && fx <= 100 && fy >= 0 && fy <= 100 && near >= 1)) {
  console.log('Usage: node tools/news-card.js <screenshot> <name> [x,y[,near]]   (name: small letters, digits and -; x,y: percent; near: 1 or more)');
  process.exit(1);
}
const { NEWS, NEWS_CARD, newsCards } = vm.runInNewContext(fs.readFileSync(path.join(root, 'js/news.js'), 'utf8') + '\n;({ NEWS, NEWS_CARD, newsCards });');
const cards = newsCards(), mine = cards.find((c) => c.card === name);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json' };
const dataUrl = (f) => `data:${MIME[path.extname(f).toLowerCase()]};base64,${fs.readFileSync(f).toString('base64')}`;

// The game, from this folder, with a stand-in for the card while js/news.js hasn't got it yet.
const standIn = `\n;NEWS.unshift(${JSON.stringify({ ...NEWS[0], items: [[name, '', { card: name, name: name.replace(/-/g, ' '), line: 'Its line comes from js/news.js' }]] })});`;
const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]), f = path.join(root, u === '/' ? 'index.html' : u);
  fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(e ? '' : u === '/js/news.js' && !mine ? b + standIn : b); });
});

(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), cut = await b.newPage();
  const R = await cut.evaluate(async ({ src, fx, fy, near, PLACE, C }) => {
    const img = new Image(); img.src = src; await img.decode();
    const W = img.naturalWidth, H = img.naturalHeight, w = Math.min(W, H * C.w / C.h) / near, h = w * C.h / C.w;
    const x = Math.max(0, Math.min(W - w, fx / 100 * W - PLACE[0] * w)), y = Math.max(0, Math.min(H - h, fy / 100 * H - PLACE[1] * h));
    const bmp = await createImageBitmap(img, Math.round(x), Math.round(y), Math.round(w), Math.round(h), { resizeWidth: C.w, resizeHeight: C.h, resizeQuality: 'high' });
    const cv = document.createElement('canvas'); cv.width = C.w; cv.height = C.h;
    const g = cv.getContext('2d'); g.drawImage(bmp, 0, 0);
    const p = g.getImageData(0, 0, Math.round(C.w * 0.6), Math.round(C.h * 0.35)).data; // (where the name stands)
    let light = 0; for (let i = 0; i < p.length; i += 4) light += (0.2126 * p[i] + 0.7152 * p[i + 1] + 0.0722 * p[i + 2]) / 255 / (p.length / 4);
    let q = 0.9, url; do { url = cv.toDataURL('image/webp', q); q -= 0.04; } while (url.length * 0.75 > C.kb * 1024 && q > 0.3);
    return { url, w: Math.round(w), h: Math.round(h), light };
  }, { src: dataUrl(shot), fx, fy, near, PLACE, C: NEWS_CARD });
  const out = path.join(root, 'art/news', name + '.webp'), buf = Buffer.from(R.url.split(',')[1], 'base64');
  fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, buf);
  console.log(`art/news/${name}.webp: ${NEWS_CARD.w} x ${NEWS_CARD.h}, ${Math.round(buf.length / 1024)} KB, cut from ${R.w} x ${R.h} of the screenshot`);
  if (R.w < NEWS_CARD.w * 0.85) console.log(`  It will look soft: the cut is only ${R.w} px wide. Take the screenshot larger or closer in, or cut less near.`);
  if (R.light > 0.5) console.log('  It is bright at the top left, where the name stands: a darker screenshot or another cut reads better.');

  // The row with it: as the newest, the second and one of the older ones.
  await new Promise((done) => srv.listen(0, '127.0.0.1', done));
  const page = await b.newPage({ viewport: { width: 1600, height: 900 } });
  await page.addInitScript(() => { window.BOTFALL_NO_SW = true; window.requestAnimationFrame = () => 0; }); // (the game behind the menu stands still)
  await page.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => WNEW.asked, null, { timeout: 120000 });
  const rows = [];
  for (const k of [0, 1, 2]) {
    await page.evaluate(([name, k]) => {
      const all = newsCards(), c = all.find((x) => x.card === name), rest = all.filter((x) => x !== c); // (the oldest that shows makes way)
      rest.splice(k, 0, c); window.newsCards = () => rest;
      for (const t of WNEW.tiles) t.remove(); WNEW.asked = false; initWhatsNew();
    }, [name, k]);
    await page.waitForFunction((n) => document.querySelectorAll('.wnew-p').length >= n, Math.min(NEWS_CARD.n, cards.length + (mine ? 0 : 1)), { timeout: 5000 }).catch(() => {}); // (one missing: its tile is navy)
    await page.waitForTimeout(500);
    rows.push((await page.locator('#m-wnew').screenshot()).toString('base64'));
  }
  await cut.setViewportSize({ width: 1300, height: 200 });
  await cut.setContent(`<body style="margin:0;padding:20px;background:#0a0e1a;display:grid;gap:20px">${rows.map((r) => `<img src="data:image/png;base64,${r}">`).join('')}`);
  await cut.waitForTimeout(200);
  fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
  await cut.screenshot({ path: path.join(root, 'dist/news-card.jpg'), type: 'jpeg', quality: 88, fullPage: true });
  console.log('Look at it: dist/news-card.jpg');
  if (!mine) console.log(`Then give its item, at the top of NEWS in js/news.js, the card:\n  { card: '${name}', name: '...', line: '...' }${cards.length < NEWS_CARD.n ? '' : `\nand delete art/news/${cards[NEWS_CARD.n - 1].card}.webp, which drops off.`}`);
  await b.close(); srv.close();
})().catch((e) => { console.log('FAIL', e.message); process.exit(1); });

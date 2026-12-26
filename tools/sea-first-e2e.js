// A first visit to The Grey Sound over a slow link, in the real page: what the map starts with is sent for ahead of the rest
// of the game's pictures (nearly 3,000 of them). Before, its list (art/sea/sea-art.js) waited behind them, and the dome, the
// kelp and the fish came in last. It goes by the order the server is asked in, not by the clock:
//   the list of the sea's pictures (just behind the map's ground), then the domes, the kelp, the first suits, the submarines and the fish, all before most
//   of the rest; the Command Base and the first robots with them; and nothing asked for is missing.
// Run: node tools/sea-first-e2e.js [port]   (Playwright; about 20 seconds)
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..'), PORT = +process.argv[2] || 8674, SOON = 350, LATE = 800; // (so many requests after the game was started)
const MIME = { html: 'text/html', js: 'application/javascript', css: 'text/css', webp: 'image/webp', png: 'image/png', json: 'application/json', svg: 'image/svg+xml', woff2: 'font/woff2' };
const at = new Map(), lost = []; let n = 0, go = 0, fails = 0;
const check = (ok, what) => { if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]), f = path.normalize(path.join(ROOT, u === '/' ? 'index.html' : u));
  if (!at.has(u)) at.set(u, ++n);
  setTimeout(() => fs.readFile(f, (e, d) => { // (a slow link: 60 ms each, and the browser asks for six at a time)
    if (e || !f.startsWith(ROOT)) { lost.push(u); r.writeHead(404); r.end(); return; }
    r.writeHead(200, { 'content-type': MIME[f.split('.').pop()] || 'application/octet-stream' }); r.end(d);
  }), 60);
});
(async () => {
  await new Promise((q) => srv.listen(PORT, q));
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 800 } }), errs = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.setDefaultTimeout(40000);
  await p.goto(`http://localhost:${PORT}/`, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'));
  await p.evaluate(() => { UI.menu.seed = 9; UI.menu.shape = SHAPE_PRESETS.findIndex((s) => s.ocean); UI.menu.size = 1; UI.menu.murmur = 'off'; });
  await p.waitForTimeout(300); go = n; await p.click('#m-new');
  await p.waitForFunction(() => UI.inGame && S && S.ocean && seaArtIn() && LIFE.shoals.length && [..._seaArt.img.values()].every((e) => e.img || e.lost) && ART['lander@0']);
  const q = await p.evaluate(() => ({ first: _seaArt.first, asked: [..._seaArt.img.keys()], left: artPending(), base: ['lander', 'worker', 'hauler', 'warbot'].flatMap((k) => Object.keys(ART_MANIFEST).filter((x) => x.startsWith(k + '@'))).map((k) => (typeof ART_MANIFEST[k] === 'string' ? ART_MANIFEST[k] : ART_MANIFEST[k].src)) }));
  const last = (names) => Math.max(...names.map((x) => at.get(x) || 1e9)) - go, sea = (x) => `/art/sea/${x}.webp`, list = last(['/art/sea/sea-art.js']);
  console.log(`  the game started at request ${go} of ${n}; after it, the sea's list ${list}, its first pictures by ${last(q.first.map(sea))}, all it wanted by ${last(q.asked.map(sea))}, the base and robots by ${last(q.base.map((x) => '/art/' + x))}; ${q.left} of the rest still to come`);
  check(list < SOON, 'the list of the sea’s pictures doesn’t wait for the rest of the game’s');
  check(['dome-whole@0', 'glass-whole', 'kelp-0-3', 'life-silver', 'life-shark', 'pike@0'].every((x) => q.first.includes(x)), 'the first pictures: domes, kelp, fish, submarines');
  check(last(q.asked.map(sea)) < LATE, 'every picture of the sea the map starts with goes ahead of most of the rest');
  check(last(q.base.map((x) => '/art/' + x)) < LATE, 'so do the Command Base’s and the first robots’');
  check(q.left > 500, 'and the rest is still coming as the map shows');
  check(!lost.length && !errs.length, 'nothing missing, no errors ' + [...lost, ...errs].slice(0, 4).join(' | '));
  await b.close(); srv.close(); console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.message.slice(0, 400)); process.exit(1); });

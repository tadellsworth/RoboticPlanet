// How a game opens in the natural land (js/land-ready.js), in the real page: each region and Ithaca I is started from Custom Game, on a first visit
// (cold: nothing kept by the browser, Start pressed a second after the menu is up) and on a second one (warm). From Start on it watches every frame
// that is drawn, keeps a small picture of the map every half second, and says for each start:
//   open   when the map came into view (the cover began to fade);
//   new    from when the new look stood for good, and `old` how long the old one was in view before that: FAIL if at all;
//   sharp  from when the picture was as good as the last one, taken when all in view was painted (its ground's fine detail too: till then it is the look's own draft);
//   stall  the longest frame after the map came into view.
// `old` is asked two ways: of the game (R.land, and the drawn crystals of the old frost), and of the pictures (their colors, in patches, against those of the last one).
// Run: node tools/land-start-e2e.js [port] [--one-file] [--only=jungle,world] [--cold | --warm] [--line=40] [--without=<part of a file's name>] [--dir=<folder for the pictures>] [--menu]
//   regions: BIOME_ORDER's, hollow (Hollowgate), world (Ithaca I) and the space maps: ring, orbital, grave, fleet (there `old` is a deck drawn in code, before its pictures are in); --one-file: dist/terrafall.html (node tools/build-single.js first);
//   --offline: with the service worker (sw.js) on, the first region is played twice, then the server stops; the page is opened again and every region of
//   the list started: the first from what was kept, the others with nothing but the small pictures that come with the code;
//   --without=land-frost: no file with that in its name is to be had;
//   --line: a line of so many Mbit/s, 40 ms away (else as fast as this machine goes); --menu: the main menu's backdrop, over the first 12 s, too.
// Playwright; about 15 s a start, so about a minute for `--only=` four starts. Give each run a machine that isn't busy.
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require('playwright');
const arg = (k) => { const a = process.argv.find((x) => x.startsWith('--' + k)); return a ? a.split('=')[1] || true : null; };
const ROOT = path.join(__dirname, '..', arg('one-file') ? 'dist' : ''), HOME = arg('one-file') ? 'terrafall.html' : 'index.html', PORT = +process.argv[2] || 8677, LINE = +arg('line') || 0, WITHOUT = arg('without'), DIR = arg('dir');
const MIME = { html: 'text/html', js: 'application/javascript', css: 'text/css', webp: 'image/webp', png: 'image/png', json: 'application/json', svg: 'image/svg+xml', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]), f = path.normalize(path.join(ROOT, u === '/' ? HOME : u));
  fs.stat(f, (e, st) => {
    if (e || !f.startsWith(ROOT) || WITHOUT && f.includes(WITHOUT)) { r.writeHead(404); r.end(); return; }
    const tag = `"${st.size}-${st.mtimeMs}"`, head = { 'content-type': MIME[f.split('.').pop()] || 'application/octet-stream', etag: tag, 'cache-control': 'max-age=600' }; // (as the published site has it)
    if (q.headers['if-none-match'] === tag) { r.writeHead(304, head); r.end(); return; }
    r.writeHead(200, head); fs.createReadStream(f).pipe(r);
  });
});
/** In the page: every frame drawn is looked at, and a small picture of the map is kept every `each` ms. */
function watchIt([each, menu]) {
  const W = 320, H = 200, c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }), LS = window.LS = { t0: performance.now(), pics: [], old: 0, first: 0, stall: 0, last: 0, looks: null }; c.width = W; c.height = H;
  // (The space maps: have their decks been painted with their own pictures? As they're painted, or changed over to them: bakeMap on The Graveyard, landFinish and landRenewEnd elsewhere)
  const all = () => Object.keys(ART_MANIFEST).every((k) => !spaceBakedKey(k) || !!ART[k] || !landOf(k)); let baked = !!S && !!S.space && !!R.void && all(), of = null;
  const wrap = (name, on) => { const f = window[name]; window[name] = (...a) => { on(); return f(...a); }; }; wrap('bakeMap', () => { if (graveShape()) baked = all(); }); wrap('landFinish', () => { if (LANDR.hold && of !== LANDR.hold) { of = LANDR.hold; baked = all(); } }); wrap('landRenewEnd', () => { baked = all(); });
  window.spaceDecked = () => baked && all();
  let at = -1e9; const draw = window.render;
  const rime = natFrostLayers; natFrostLayers = () => { LS.rime = !!R.land; return rime(); }; // (the crystals of the old look's morning frost: over the new land they are the old look, too)
  window.render = function (dt) {
    LS.rime = false; draw(dt); if (window.LS !== LS || !menu && !UI.inGame) return;
    const t = performance.now(), el = document.getElementById('land-cover'), hid = !!el && !el.hidden && el.className !== 'off' || document.getElementById('game').classList.contains('veil'), wears = !!S && landNew(), old = wears && (!R.land || LS.rime) || !!S && UI.inGame && !!R.void && !spaceDecked();
    if (!hid) { if (!LS.first) LS.first = t; else LS.stall = Math.max(LS.stall, t - LS.last); LS.last = t; if (old) { LS.oldAt = LS.oldAt || t; LS.oldTill = t; } }
    if (t - at < each) return; at = t; g.drawImage(R.canvas, 0, 0, W, H);
    LS.pics.push({ t: t - LS.t0, hid, old, d: g.getImageData(0, 0, W, H).data, cam: [R.cam.x, R.cam.y, R.cam.z].map((v) => v.toFixed(2)).join() });
  };
}
/** In the page: is the map in view, and all of what is in view painted with the land's own pictures (or are those not coming)? */
function settledIt() {
  const G = R.land; if (UI.inGame && S.space) { if (LANDR.hold || artPending() || !spaceDecked() || (R.orbital ? !ORBV.far || !ORBV.far.st : !RSP.shown) || typeof SPL === 'object' && SPL.isles && SPL.isleFor === S && SPL.isles.some((k) => !k.done)) return false; if (!G) return true; }
  if (!UI.inGame || !G || LANDR.hold || LANDR.job || LANDR.fresh.size || landWaits(true) || S.region && LANDR.far && landWaits()) return false;
  const lv = hdLevel(R.cam.z), v = landInView(HD_CHUNK); for (let b = v[1]; b <= v[3]; b++) for (let a = v[0]; a <= v[2]; a++) if (!R.hd || !R.hd.chunks.has((lv * 4096 + b) * 4096 + a)) return false;
  return true;
}
/** In the page: each picture against the last one: far: how much of its colour is another's (the mean of 20 x 20 patches, the middle half of them); fine: how much of its detail is missing. */
function judgeIt() {
  const L = window.LS, P = L.pics, W = 320, H = 200, n = 20, Z = P[P.length - 1]; window.LS = null; if (!Z) return { out: [], first: 0, oldFor: 0, oldTill: 0, stall: 0, sheet: '' }; // (never drawn)
  const cells = (d) => { const o = []; for (let y = 0; y < H; y += n) for (let x = 0; x < W; x += n) { let r = 0, g = 0, b = 0, v = 0; for (let j = y; j < y + n; j++) for (let i = x; i < x + n; i++) { const q = (j * W + i) * 4; r += d[q]; g += d[q + 1]; b += d[q + 2]; if (i > x) v += Math.abs(d[q + 1] - d[q - 3]); } const m = n * n; o.push([r / m, g / m, b / m, v / m]); } return o; }, last = cells(Z.d);
  const out = P.map((p) => { const C = cells(p.d), f = C.map((q, k) => Math.max(...[0, 1, 2].map((z) => Math.abs(q[z] - last[k][z])))).sort((a, b) => a - b), s = C.map((q, k) => Math.abs(q[3] - last[k][3]) / (last[k][3] + 1)).sort((a, b) => a - b); return { t: p.t, hid: p.hid, old: p.old, far: f[f.length * 0.6 | 0], fine: s[s.length * 0.6 | 0], cam: p.cam === Z.cam }; });
  const c = document.createElement('canvas'), g = c.getContext('2d'), show = P.filter((p, k) => k % 2 === 0).slice(0, 24); c.width = 6 * W; c.height = Math.ceil(show.length / 6) * (H + 16); g.font = '13px sans-serif';
  show.forEach((p, k) => { const x = k % 6 * W, y = Math.floor(k / 6) * (H + 16), im = new ImageData(p.d, W, H); g.putImageData(im, x, y + 16); g.fillStyle = p.hid ? '#888' : p.old ? '#f66' : '#6f6'; g.fillText(`${(p.t / 1000).toFixed(1)} s ${p.hid ? '(under the cover)' : p.old ? 'OLD' : ''}`, x + 4, y + 12); });
  return { out, first: L.first && L.first - L.t0, oldFor: L.oldAt ? L.oldTill - L.oldAt : 0, oldTill: L.oldAt ? L.oldTill - L.t0 : 0, stall: L.stall, sheet: c.toDataURL('image/jpeg', 0.8) };
}
const SPACE = { ring: 'asteroids', orbital: 'orbital', grave: 'graveyard', fleet: 'vfleet' };
let fails = 0; const s1 = (ms) => (ms / 1000).toFixed(1).padStart(4);
async function open(ctx, errs) {
  const p = await ctx.newPage(); p.setDefaultTimeout(90000); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (/a frame failed/.test(m.text())) errs.push(m.text().slice(0, 200)); }); if (!arg('offline')) await p.addInitScript(() => { window.BOTFALL_NO_SW = true; });
  if (LINE) { const c = await ctx.newCDPSession(p); await c.send('Network.enable'); await c.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: LINE * 125000, uploadThroughput: LINE * 25000 }); }
  return p;
}
async function start(ctx, name, how, wait) {
  const errs = [], p = await open(ctx, errs); await p.goto(`http://localhost:${PORT}/`, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => typeof S !== 'undefined' && S && document.getElementById('m-new'));
  if (arg('menu')) { await p.evaluate(watchIt, [500, true]); await p.waitForTimeout(12000); report(name + ' menu', how, await p.evaluate(judgeIt), errs, true); }
  await p.evaluate((name) => {
    const m = UI.menu; m.seed = 4242; m.murmur = 'off'; m.shapeRnd = m.biomeRnd = 0; localStorage.setItem('terrafall.played', '1');
    const own = { ring: 'asteroids', orbital: 'orbital', grave: 'graveyard', fleet: 'vfleet' }[name];
    if (name === 'world') setMenuMode('gwar'); else if (own) m.shape = SHAPE_PRESETS.findIndex((s) => s[own]); else { m.shape = name === 'hollow' ? SHAPE_PRESETS.findIndex((s) => s.caves) : 0; if (name !== 'hollow') m.biome = BIOME_ORDER.indexOf(name); }
    showMenuView('setup'); syncMenu();
  }, name);
  await p.waitForTimeout(wait);
  await p.evaluate(watchIt, [250, false]); await p.evaluate(() => { LS.t0 = performance.now(); startNewGame(); }); await p.waitForFunction(settledIt, null, { timeout: 45000, polling: 500 }).catch(() => {}); await p.waitForTimeout(1500);
  const r = await p.evaluate(judgeIt); report(name, how, r, errs); await p.close();
}
function report(name, how, r, errs, menu) {
  const P = r.out, seen = P.filter((q) => !q.hid), stood = (bad) => { let t = r.first; for (const q of seen) if (bad(q)) t = q.t + 250; return t; }, odd = menu ? 0 : seen.filter((q) => q.far > 26 && q.cam).length; // (26 of 255: day against night, or one look's ground against another's; a draft stays under 12)
  const bad = r.oldFor > 0 || odd > 2 || errs.length > 0 || !r.first; if (bad) fails++;
  console.log(`${bad ? 'FAIL' : 'ok  '} ${name.padEnd(9)} ${how.padEnd(5)} ${r.first ? '' : 'NEVER CAME INTO VIEW '}open ${s1(r.first)}  new ${s1(r.oldFor ? r.oldTill : r.first)}  old ${s1(r.oldFor)}${menu ? '' : `  sharp ${s1(stood((q) => q.fine > 0.16))}  (colours off by ${Math.max(0, ...seen.filter((q) => q.cam).map((q) => q.far)).toFixed(0)})`}  stall ${Math.round(r.stall)} ms ${errs.slice(0, 2).join(' | ')}`);
  if (DIR && r.sheet) { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(path.join(DIR, `${name.replace(' ', '-')}-${how}${arg('one-file') ? '-one' : ''}.jpg`), Buffer.from(r.sheet.split(',')[1], 'base64')); }
}
(async () => {
  await new Promise((q) => srv.listen(PORT, q));
  const only = arg('only'), all = ['desert', 'jungle', 'polar', 'autumn', 'savanna', 'swamp', 'volcanic', 'lunar', 'alien', 'springs', 'tropical', 'hollow', 'world', 'ring', 'orbital', 'grave', 'fleet'], list = only ? only.split(',') : all;
  const b = await chromium.launch(), load = () => require('node:os').loadavg()[0].toFixed(1); console.log(`${HOME}${LINE ? `, a line of ${LINE} Mbit/s` : ''}; load ${load()} at the start (times in s after Start)`);
  const held = new Set(); srv.on('connection', (c) => { held.add(c); c.on('close', () => held.delete(c)); });
  if (arg('offline')) {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); for (const how of ['1st', '2nd']) await start(ctx, list[0], how, 3000);
    srv.close(); for (const c of held) c.destroy(); await ctx.setOffline(true); for (const name of list) await start(ctx, name, 'off', 3000); list.length = 0;
  }
  for (const name of list) {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
    if (!arg('warm')) await start(ctx, name, 'cold', 1000); else { const p = await open(ctx, []); await p.goto(`http://localhost:${PORT}/`, { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => typeof S !== 'undefined' && S); await p.evaluate(([b, own]) => { if (own) landWantFor({ shape: SHAPE_PRESETS.findIndex((s) => s[own]) }); else if (b === 'world') BIOME_ORDER.forEach((x) => landWant(x)); else landWant(b); }, [name, SPACE[name]]); await p.waitForTimeout(6000); await p.close(); } // (the visit before)
    if (!arg('cold')) await start(ctx, name, 'warm', 3000);
    await ctx.close();
  }
  console.log(`load ${load()} at the end; ${fails ? `${fails} FAILED` : 'all passed'}`); await b.close(); srv.close(); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.message.slice(0, 400)); process.exit(1); });

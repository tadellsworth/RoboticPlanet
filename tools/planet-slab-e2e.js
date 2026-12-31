// The planet on the setup screen as a slab (js/planet-slab.js): every map draws one, at its real layout, without an error;
// a small box gets the flat picture; the last of several quick changes is the one shown; if a biome's art can't be had,
// it is still a slab, in the biome's colors, and the art goes on when it comes.
// Run: node tools/planet-slab-e2e.js   (about a minute; needs playwright: NODE_PATH)
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..'); let bad = 0;
const check = (n, ok, d) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : '  ' + JSON.stringify(d))); if (!ok) bad++; };
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp' }[path.extname(f)] || 'application/octet-stream' }); r.end(b); } }); }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  const b = await chromium.launch(), errs = [];
  const open = async (block) => {
    const p = await b.newPage({ viewport: { width: 1366, height: 768 } }); p.on('pageerror', (e) => errs.push(e.message));
    await p.addInitScript(() => { window.BOTFALL_NO_SW = true; }); if (block) await p.route('**/art/planet/**', (r) => r.abort());
    await p.goto(`http://127.0.0.1:${srv.address().port}/index.html?relay=ws://127.0.0.1:1`, { waitUntil: 'domcontentloaded', timeout: 90000 }); await p.waitForFunction(() => window.UI !== undefined || document.getElementById('m-customise')); await p.waitForTimeout(1200);
    await p.click('#m-customise'); await p.waitForFunction(() => document.getElementById('m-preview').clientWidth > 0 && !document.getElementById('m-pv').classList.contains('busy'), null, { timeout: 60000 }); // (its own first picture is done)
    await p.evaluate(() => {
      window.pick = (i) => { const m = UI.menu, P = SHAPE_PRESETS[i]; Object.assign(m, { shape: i, shapeRnd: false, biomeRnd: false, biome: i % 11, seed: 4000 + i, size: 1, mode: 'versus', players: P.only || (P.players && P.players[0]) || 2 }); };
      window.say = () => { const cv = document.getElementById('m-preview'), L = SLAB.live.get(cv), d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, s = new Set(); let n = 0; for (let k = 0; k < d.length; k += 4 * 37) if (d[k + 3] > 200) { n++; s.add((d[k] >> 4) * 256 + (d[k + 1] >> 4) * 16 + (d[k + 2] >> 4)); } return { slab: !!(L && L.base), full: n / (d.length / 148), tones: s.size, places: L && L.places ? L.places.length : 0 }; };
    });
    return p;
  };
  const pages = await Promise.all([open(), open(), open()]), all = await pages[0].evaluate(() => SHAPE_PRESETS.map((s, i) => [i, s.name, !!s.removed]).filter((s) => !s[2]).map((s) => s.slice(0, 2))), got = [];
  await Promise.all(pages.map(async (p, w) => {
    for (const [k, [i, name]] of all.entries()) if (k % 3 === w) got.push(await p.evaluate(async ([i, name]) => {
      pick(i); const q = previewSettings(), D = mapDims(q.st), m = generateMap(q.seed, D.W, D.H, { ...q.st }); m.W = D.W; m.H = D.H;
      try { await planetSlab(document.getElementById('m-preview'), m, q); } catch (e) { return { name, err: String(e) }; }
      return { name, ...say(), want: q.bare ? 0 : q.st.players };
    }, [i, name]).catch((e) => ({ name, err: e.message })));
  }));
  check(`all ${all.length} maps draw a slab, with a place for each colony`, got.length === all.length && got.every((g) => g.slab && g.full > 0.04 && g.tones > 20 && g.places === g.want), got.filter((g) => !(g.slab && g.full > 0.04 && g.tones > 20 && g.places === g.want)));
  for (const p of pages) await p.close();
  const P = await open();
  const last = await P.evaluate(async () => { const cv = document.getElementById('m-preview'); const W = []; for (const i of [0, 3, 24]) { pick(i); const q = previewSettings(), D = mapDims(q.st), m = generateMap(q.seed, D.W, D.H, { ...q.st }); m.W = D.W; m.H = D.H; W.push(new Promise((r) => renderPreview(cv, m, q, () => r(i)))); await new Promise((r) => setTimeout(r, 30)); } const job = SLAB.live.get(cv); await Promise.all(W); return [SLAB.live.get(cv) === job, !!(job && job.base), cv.clientWidth, PV.drawn]; });
  check('of three quick changes, the last is the one shown', last[0] && last[1], last);
  check('a small box gets the flat picture', await P.evaluate(() => { const c = document.createElement('canvas'); c.box = [120, 150]; document.body.appendChild(c); pick(0); const q = previewSettings(), D = mapDims(q.st), m = generateMap(q.seed, D.W, D.H, { ...q.st }); m.W = D.W; m.H = D.H; renderPreview(c, m, q); const ok = !slabOn(c) && c.getContext('2d').getImageData(60, 75, 1, 1).data[3] === 255; c.remove(); return ok; }));
  await P.evaluate(() => { pick(5); PV.drawn = ''; schedulePreview(true); });
  await P.waitForFunction(() => !document.getElementById('m-pv').classList.contains('busy') && say().slab, null, { timeout: 30000 }).then(() => check('the setup screen draws it by itself, and says when it is done', true), () => check('the setup screen draws it by itself, and says when it is done', false));
  const Q = await open(true);
  await Q.evaluate(() => { pick(3); PV.drawn = ''; schedulePreview(true); }); await Q.waitForTimeout(2500);
  const now = () => Q.evaluate(() => ({ ...say(), busy: document.getElementById('m-pv').classList.contains('busy'), want: SLAB.live.get(document.getElementById('m-preview'))?.want })), out = process.argv[2];
  const f = await now(); if (out) await Q.screenshot({ path: path.join(out, 'none.png') });
  check('with no art at all it is still a slab, asking again', f.slab && !f.busy && f.full > 0.04 && f.tones > 20 && !!f.want, f);
  await Q.unroute('**/art/planet/**'); await Q.route('**/art/planet/desert.webp', (r) => r.abort());
  await Q.waitForFunction(() => { const L = SLAB.live.get(document.getElementById('m-preview')); return L && L.base && !L.want; }, null, { timeout: 40000 }).then(() => check('the art goes on by itself once it comes', true), () => check('the art goes on by itself once it comes', false));
  await Q.evaluate(() => { pick(0); PV.drawn = ''; schedulePreview(true); }); await Q.waitForTimeout(2500); const h = await now(); if (out) await Q.screenshot({ path: path.join(out, 'stand.png') });
  check('one biome\'s art missing: another\'s grain in its own colors', h.slab && !h.busy && h.want === 'desert' && await Q.evaluate(() => !!SLAB.had), h);
  await Q.unroute('**/art/planet/desert.webp'); await Q.waitForFunction(() => { const L = SLAB.live.get(document.getElementById('m-preview')); return L && L.base && !L.want; }, null, { timeout: 40000 }).catch(() => {}); if (out) await Q.screenshot({ path: path.join(out, 'real.png') });
  check('no errors on the page', !errs.length, errs);
  console.log(bad ? bad + ' FAILED' : 'ALL PASSED'); await b.close(); srv.close(); process.exit(bad ? 1 : 0);
})();

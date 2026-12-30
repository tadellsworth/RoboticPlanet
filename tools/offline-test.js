#!/usr/bin/env node
/*
 * The service worker (sw.js) in Chrome, against a small server that counts: an opening with nothing new asks for a handful of files, a release only for
 * what changed, and the game opens from its own copy when the host turns it away ("Rate limit exceeded", 429) or can't be reached.
 *   node tools/offline-test.js [port] [--old <file>]    --old: a sw.js from before the list; its copies are taken over without a new download
 * Needs playwright (NODE_PATH).
 */
const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright'), { filesList } = require('./files-list.js');
const ROOT = path.join(__dirname, '..'), args = process.argv.slice(2), PORT = +args.find((a) => /^\d+$/.test(a)) || 8697, old = args.includes('--old') ? args[args.indexOf('--old') + 1] : '';
const TYPE = { js: 'text/javascript', html: 'text/html', css: 'text/css', webp: 'image/webp', json: 'application/json', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg' };
let fails = 0; const check = (n, ok, more) => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${n}${more == null ? '' : '  ' + more}`); };
let asked = [], mode = 'ok', worker = old ? fs.readFileSync(old) : null, extra = {}, withList = !old; const L = filesList();
const server = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]).slice(1) || 'index.html'; asked.push(u);
  if (mode === 'down') return q.socket.destroy(); if (mode === 'limit') { r.writeHead(429, { 'content-type': 'text/html' }); return r.end('<h1>Rate limit exceeded</h1>'); }
  let body = u === 'sw.js' && worker ? worker : u === 'files.json' ? (withList ? JSON.stringify(L) : null) : extra[u] || null; const f = path.join(ROOT, u);
  if (body == null && u !== 'files.json' && fs.existsSync(f) && fs.statSync(f).isFile()) body = fs.readFileSync(f);
  if (body == null) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPE[u.split('.').pop()] || 'application/octet-stream', 'cache-control': 'max-age=600' }); r.end(body);
});
(async () => {
  await new Promise((ok) => server.listen(PORT, '127.0.0.1', ok)); const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 1366, height: 768 } });
  const open = async () => {
    asked = []; const p = await c.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message)); await p.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'domcontentloaded' }).catch((e) => errs.push(e.message));
    const up = await p.waitForFunction(() => typeof S === 'object' && !!S && typeof artPending === 'function' && !artPending() && !!document.querySelector('#m-new'), null, { polling: 500, timeout: 90000 }).then(() => true, () => false);
    for (let was = -1, n = 0; n < 4;) { await p.waitForTimeout(1000); n = asked.length === was ? n + 1 : 0; was = asked.length; if (n === 0 && asked.length > 5000) break; }
    const title = await p.evaluate(() => document.title + ' ' + document.body.innerText.slice(0, 40)).catch(() => ''), out = { up, n: asked.length, errs, title, asked, p }; return out;
  };
  let v = await open(); console.log(`first visit: ${v.n} requests`); await v.p.close(); v = await open(); console.log(`second: ${v.n}`); await v.p.close(); // (the first page's own files may come before the worker is in charge)
  if (old) { worker = null; withList = true; v = await open(); console.log(`the new worker arrives: ${v.n}`); await v.p.close(); }
  // (each opening may show another scene behind the menu, whose own pictures are new to this browser: only files asked for twice count)
  let seen = new Set(v.asked); const again = (w) => w.asked.filter((u) => seen.has(u) && !['index.html', 'files.json', 'sw.js', 'build.txt'].includes(u));
  v = await open(); check('opened again with nothing new: only what this browser never had', v.up && !v.errs.length && v.n < 400 && (old || !again(v).length), `${v.n} requests, ${again(v).length} of them a second time ${again(v).slice(0, 5)} ${v.errs}`); await v.p.close();
  for (const u of v.asked) seen.add(u); // (how many are new hangs on the scene drawn behind the menu, so what counts is that nothing comes twice)
  v = await open(); check('...and once more', v.up && !v.errs.length && (old || !again(v).length), `${v.n} requests, ${again(v).length} of them a second time ${again(v).slice(0, 5)}`);
  await v.p.close();
  const now = fs.readFileSync(path.join(ROOT, 'js/util.js')) + '\nwindow.NEWER = 1;\n'; extra['js/util.js'] = now; L['js/util.js'] = require('crypto').createHash('sha1').update(now).digest('hex').slice(0, 12);
  v = await open(); check('a release: the changed file is asked for, and used at once', v.up && v.asked.includes('js/util.js') && !v.asked.includes('js/defs.js') && (await v.p.evaluate(() => window.NEWER === 1)), `${v.n} requests`); await v.p.close();
  L['js/util.js'] = 'ffffffffffff'; v = await open(); await v.p.close(); v = await open(); check('a list ahead of the file (just after a release): it is asked for again each time', v.up && v.asked.includes('js/util.js'), `${v.n} requests`); await v.p.close(); L['js/util.js'] = require('crypto').createHash('sha1').update(now).digest('hex').slice(0, 12);
  v = await open(); await v.p.close();
  mode = 'limit'; v = await open(); check('turned away (429): the game opens from its own copy', v.up && !/Rate limit/.test(v.title), `${v.n} requests, "${v.title.replace(/\s+/g, ' ')}" ${v.errs}`); await v.p.close();
  mode = 'down'; v = await open(); check('no line at all: the game opens', v.up, `${v.errs}`); await v.p.close();
  mode = 'ok'; withList = false; v = await open(); check('no list on the server: code is asked for each time, as on a local server', v.up && v.asked.includes('js/defs.js'), `${v.n} requests`); await v.p.close();
  await b.close(); server.close(); console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL', e); process.exit(1); });

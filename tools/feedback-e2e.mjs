// Send feedback end to end: the real page, the relay's own code (relay/src/feedback.js) and a stand-in GitHub.
// Usage: node tools/feedback-e2e.mjs   (serves itself; needs playwright)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
import { handleFeedback, Gate } from '../relay/src/feedback.js'; import { fakeState } from '../relay/test/objects.mjs';
const { chromium } = createRequire(import.meta.url)('playwright'), root = fileURLToPath(new URL('..', import.meta.url));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const page = http.createServer((q, r) => { const f = path.join(root, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); });
const up = (s) => new Promise((ok) => s.listen(0, '127.0.0.1', () => ok(s.address().port)));
let fails = 0;
let mode = 'ok', got = [], n = 0, ip = '1';
const gh = http.createServer((q, r) => { let b = ''; q.on('data', (d) => b += d); q.on('end', () => {
  if (mode === 'hang') return;
  got.push({ m: q.method, u: q.url, auth: q.headers.authorization, b: JSON.parse(b || '{}') });
  const bad = mode === '401' || (mode === 'nosave' && q.method === 'PUT') || (mode === 'nolabel' && JSON.parse(b).labels);
  r.writeHead(bad ? (mode === '401' ? 401 : 422) : 201, { 'content-type': 'application/json' }); r.end(JSON.stringify(bad ? {} : { number: ++n })); }); });
const ghPort = await up(gh);
const env = { FEEDBACK_TOKEN: 'T', FEEDBACK_REPO: 'o/r', FEEDBACK_API: `http://127.0.0.1:${ghPort}`, GATE: { idFromName: (x) => x, get: () => ({ fetch: (u, o) => gate.fetch(new Request(u, o)) }) } }, gate = new Gate(fakeState(), env);
const rl = http.createServer(async (q, r) => { const c = []; for await (const d of q) c.push(d);
  const R = await handleFeedback(new Request('http://x' + q.url, { method: q.method, headers: { ...q.headers, 'cf-connecting-ip': ip }, body: q.method === 'POST' ? Buffer.concat(c) : undefined }), env).catch((e) => new Response('CRASH ' + e.message, { status: 500, headers: { 'access-control-allow-origin': '*' } }));
  r.writeHead(R.status, Object.fromEntries(R.headers)); r.end(await R.text()); });
const rlPort = await up(rl), site = await up(page);
const say = (a, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + a + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
const br = await chromium.launch(), p = await br.newPage({ viewport: { width: 1440, height: 900 } }); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); await p.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort());
await p.addInitScript(() => { window.BOTFALL_NO_SW = true; localStorage.setItem('terrafall.welcomed', '1'); localStorage.setItem('terrafall.graphics', 'saver'); });
await p.goto(`http://127.0.0.1:${site}/index.html?relay=ws://127.0.0.1:${rlPort}`); await p.waitForFunction(() => typeof openFeedback === 'function' && !document.getElementById('screen-menu').hidden); await p.waitForTimeout(1000);
const send = async (text, contact) => { await p.evaluate(() => { if (!document.getElementById('screen-feedback').hidden) closeFeedback(); openFeedback(); }); await p.fill('#fb-text', text, { timeout: 8000 }); if (contact) await p.fill('#fb-contact', contact); await p.click('#fb-send'); await p.waitForFunction(() => !FB.busy, null, { timeout: 60000 }); return p.evaluate(() => ({ done: !document.getElementById('fb-done').hidden, thanks: document.getElementById('fb-thanks').textContent, msg: document.getElementById('fb-msg').textContent, kept: document.getElementById('fb-text').value })); };
let r = await send('Menu test @someone', 'me@x.com'); say('menu report filed', r.done && got.length === 1 && got[0].u === '/repos/o/r/issues' && !/@someone/.test(got[0].b.body) && got[0].b.body.includes('me@x.com'), [r, got]);
await p.evaluate(() => { closeFeedback(); newGame({ shape: 0, seed: 11, size: 2, rough: 1, rich: 2, players: 2, mode: 'versus', difficulty: 'normal', murmur: 'off' }); UI.inGame = true; }).catch((e) => console.log('start', e.message)); await p.waitForTimeout(4000);
got = []; ip = '2'; r = await send('Bug in a game'); const sv = got.find((g) => /saves/.test(g.u)), sh = got.find((g) => /shots/.test(g.u)), is = got.find((g) => /issues/.test(g.u));
say('bug report brings save, picture, map facts', r.done && sv && sh && is && /seed/.test(is.b.body), [r, got.map((g) => g.u)]);
if (sv) { const t = Buffer.from(sv.b.content, 'base64').toString(); say('the attached save is whole', !!JSON.parse(t) && t.length > 1000, t.length); }
mode = 'nosave'; r = await send('Save refused'); say('GitHub refuses the save: the words still arrive', r.done && /couldn't be stored/.test(got.at(-1).b.body), r);
mode = '401'; r = await send('Expired key'); say('GitHub refuses the key: the server keeps the report and says so', r.done && /We have your report/.test(r.thanks) && !r.kept, r);
mode = 'ok'; got = []; await gate.alarm(); say('...and files it later, save and all', got.length === 3 && /Expired key/.test(got[2].b.body) && /kept by the game's server/.test(got[2].b.body), got.map((g) => g.u));
for (let i = 0; i < 4; i++) r = await send('flood ' + i); say('a flood is stopped, with why', /Too many reports/.test(r.msg) && r.kept === 'flood 3', r);
say('no errors on the page', !errs.length, errs);
await br.close(); console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);

// Browser check for skins (js/skins.js) in a multiplayer game, on index.html served from here: two pages and the real relay's room
// run in this script (as tools/chat-test.js). Each wears a skin; both games know both, both draw them, and stay in step.
// Usage: node tools/skins-test.js [outDir]
const path = require('node:path'), fs = require('node:fs'), http = require('node:http');
const { chromium } = require('playwright');
const root = path.join(__dirname, '..'), out = process.argv[2] || '';
if (out) fs.mkdirSync(out, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg' };
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const { roomState, connect } = await import('../relay/test/stand-in.mjs');
  const { Room } = await import('../relay/src/index.js');
  const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}/index.html?relay=ws://relay.test`;
  const rooms = new Map(), log = [], last = new Map(); // (last: each page's latest line; `dead`: silent both ways, not closed; `gate`: what its next one waits for)
  let opening = Promise.resolve(); // (one socket at a time: the stand-in's WebSocketPair is a global)
  const route = async (page) => page.routeWebSocket(/relay\.test\/room\//, (ws) => {
    const u = new URL(ws.url()), code = u.pathname.split('/')[2], q = Object.fromEntries(u.searchParams);
    if (!rooms.has(code)) rooms.set(code, new Room(roomState(), {}));
    const held = [], L = { dead: false, gate: null }, before = last.get(page); let D = null, gone = false;
    last.set(page, L);
    opening = opening.then(async () => {
      if (before && before.gate) await before.gate;
      D = await connect(rooms.get(code), q, { code, out: { push: (t) => { if (!gone && !L.dead) ws.send(t); } } });
      for (const t of held) await D.sayText(t);
    });
    ws.onMessage((t) => { if (L.dead) return; if (!/"ping"/.test(t)) log.push(t); if (D) D.sayText(t); else held.push(t); });
    ws.onClose(() => { gone = true; if (D && !L.dead) D.drop(); ws.close({ code: 1000 }); }); // (a dead line's end the relay doesn't hear of)
  });
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const errors = [];
  const device = async (name, gl) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: +process.env.DPR || 1 });
    await ctx.addInitScript(([name, gl]) => {
      window.BOTFALL_NO_SW = true;
      try { if (!localStorage.getItem('terrafall.name')) localStorage.setItem('terrafall.name', name); localStorage.setItem('terrafall.skin', name === 'Tess' ? 'gold' : 'camo'); localStorage.setItem('terrafall.contingency.coach', '1'); localStorage.setItem('terrafall.graphics', 'saver'); } catch (e) { /* none */ }
      if (!gl) { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return /webgl/.test(k) ? null : g.call(this, k, ...a); }; }
    }, [name, gl]);
    const page = await ctx.newPage();
    page.setDefaultTimeout(240000); // (a loaded machine is slow to open the page)
    page.on('pageerror', (e) => errors.push(`${name}: ${e.message} ${(e.stack || '').split('\n')[1] || ''}`));
    await route(page);
    await open(page);
    return page;
  };
  const open = async (page) => {
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof cgmLobby === 'function' && typeof NET === 'object' && !!NET.onLobby && !!document.getElementById('m-contingency'), null, { timeout: 240000 });
    await page.evaluate(() => { const s = document.getElementById('splash'); if (s) s.hidden = true; });
    // (the line is this script's own: a page busy for 4 s, as on a loaded machine, would call it down and send no chat)
    await page.evaluate(() => { Object.defineProperty(NET, 'lastIn', { get: () => Date.now(), set() {} }); });
  };
  const shot = async (page, name) => { if (out) { await page.waitForTimeout(700); await page.screenshot({ path: path.join(out, name + '.png') }); } };
  const txt = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); return e && !e.hidden ? e.textContent.replace(/\s+/g, ' ').trim() : null; }, sel);
  const until = (page, f, x, ms = 45000) => page.waitForFunction(f, x, { timeout: ms }).then(() => true, () => false);

  const A = await device('Tess', false), B = await device('Riley', false);
  const lines = (page, id) => page.evaluate((id) => { const e = document.getElementById(id); return e.offsetParent || getComputedStyle(e).position === 'fixed' ? [...e.children].map((x) => x.textContent) : null; }, id);
  const sees = (page, t, id) => until(page, ([t, id]) => document.getElementById(id).textContent.includes(t), [t, id], 30000);
  const host = async () => {
    await A.evaluate(() => openMulti()); await A.click('#mp-host'); await until(A, () => NET.state === 'lobby' && !!NET.code);
    const code = await A.evaluate(() => NET.code);
    await B.evaluate((c) => openMulti(c), code); await B.click('#mp-join'); await until(A, () => NET.seats.filter((s) => s.on).length === 2); await until(B, () => NET.state === 'lobby');
  };
  const win = (page, m) => page.evaluate((m) => { localStorage.setItem('terrafall.achievements', JSON.stringify(Object.fromEntries(m.map((k) => [MEDALS_EARNED[k].ach, Date.now()])))); return skinMine(); }, m);
  check('no medal, no skin', await A.evaluate(() => skinMine()) === '');
  await win(A, ['warmaster']); await win(B, ['sergeant']); await open(A); await open(B);
  check('each has the one they picked', await A.evaluate(() => skinMine()) === 'gold' && await B.evaluate(() => skinMine()) === 'camo');
  await host();
  if (await B.evaluate(() => { const b = document.getElementById('mp-ready'); return !!b && !b.hidden; })) await B.click('#mp-ready');
  await A.click('#mp-start'); await wait(200); if (await A.evaluate(() => /anyway/.test(document.getElementById('mp-start').textContent))) await A.click('#mp-start');
  const playing = () => UI.inGame && MP.on;
  check('the game starts', await until(A, playing, null, 240000) && await until(B, playing, null, 240000));
  const both = () => { const s = S.players.map((P) => P.skin || ''); return s.includes('gold') && s.includes('camo'); };
  check('both games know both skins', await until(A, both) && await until(B, both), [await A.evaluate(() => S.players.map((P) => P.skin)), await B.evaluate(() => S.players.map((P) => P.skin))]);
  check('whose is whose', await A.evaluate(() => S.players[ME].skin) === 'gold' && await B.evaluate(() => S.players[ME].skin) === 'camo');
  // (each looks at the other's base)
  const drawn = () => { const P = S.players.find((x) => x.id !== ME && x.skin), L = getE(P.lander); R.cam.x = L.x + 1; R.cam.y = L.y + 1; const a = artFor('lander', L.owner), v = a.skins && a.skins[P.skin]; return !!v && v !== a && skinArt(a, L.owner) === v; };
  check('each draws the other\'s', await until(A, drawn, null, 60000) && await until(B, drawn, null, 60000));
  await shot(A, 'theirs');
  // another one in the middle of a game, and none
  await A.evaluate(() => localStorage.setItem('terrafall.skin', '')); const plain = () => !S.players.some((P) => P.skin === 'gold');
  check('taken off in the game: both see it', await until(B, plain) && await until(A, plain));
  const at = await A.evaluate(() => MP.turn + 20), sum = (page) => page.waitForFunction((t) => MP.turn >= t && !MP.desync, at, { timeout: 60000 }).then(() => true, () => false);
  check('the two stay in step', await sum(A) && await sum(B) && await A.evaluate(() => S.winner < 0));
  check('no page errors', !errors.length, errors);
  await browser.close(); srv.close();
  console.log(fails ? `${fails} FAILED` : 'All passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

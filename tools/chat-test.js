// Browser check for the chat of an ordinary multiplayer game (js/polish3.js), on index.html served from here: two pages, each
// a person's device, and the real relay's room (relay/src/index.js) run in this script on the stand-in runtime of relay/test.
// Nothing leaves this computer. (A Contingency campaign's chat: tools/contingency-mp-e2e.js chat.)
//  - The lobby: Comms, lines both ways, Mute kept from a game, a line half typed as the game starts, which goes along (one left
//    a while before that too, for when the chat is opened again).
//  - The game: Enter opens it, Enter sends, Esc closes, the keys typed in it aren't the game's; no Team where there's none;
//    Mute counts what's missed; a line says that it waits for the connection only while it does; one said while the connection
//    is silent but not closed yet reaches the other person once it's back, once. Another room afterwards starts with an empty chat.
// Usage: node tools/chat-test.js [outDir]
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
      try { if (!localStorage.getItem('terrafall.name')) localStorage.setItem('terrafall.name', name); localStorage.setItem('terrafall.contingency.coach', '1'); localStorage.setItem('terrafall.graphics', 'saver'); } catch (e) { /* none */ }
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
  await host();
  check('the lobby has Comms, and no campaign\'s chat', await until(A, () => !!document.getElementById('mp-chat').offsetParent) && await A.evaluate(() => document.getElementById('cg-chat').hidden && document.getElementById('chat').hidden && document.getElementById('btn-chat').hidden));
  await A.click('#mp-chatin'); await A.keyboard.type('Hello Riley'); await A.keyboard.press('Enter');
  await B.click('#mp-chatin'); await B.keyboard.type('Hello Tess'); await B.keyboard.press('Enter');
  check('lines go both ways', await sees(B, 'Tess: Hello Riley', 'mp-chatlog') && await sees(A, 'Riley: Hello Tess', 'mp-chatlog') && await sees(A, 'You: Hello Riley', 'mp-chatlog'), [await lines(A, 'mp-chatlog'), await lines(B, 'mp-chatlog')]);
  await shot(A, 'lobby');
  if (await B.evaluate(() => { const b = document.getElementById('mp-ready'); return !!b && !b.hidden; })) await B.click('#mp-ready');
  await wait(300); await B.click('#mp-chatin'); await B.keyboard.type('Let us beg');
  await B.evaluate(() => { P3.typed = performance.now() + 240000; }); // (typed in the last 4 s it comes along: a loaded machine takes longer than that to start the game)
  await A.click('#mp-chatin'); await A.keyboard.type('Wait for'); await A.evaluate(() => { P3.typed = performance.now() - 5000; }); // (and one left half typed a while ago)
  await A.click('#mp-start'); await wait(200); if (await A.evaluate(() => /anyway/.test(document.getElementById('mp-start').textContent))) await A.click('#mp-start');
  const playing = () => UI.inGame && MP.on;
  check('the game starts', await until(A, playing, null, 240000) && await until(B, playing, null, 240000));
  check('a line half typed in the lobby comes along', await until(B, () => document.activeElement.id === 'chat-in' && document.getElementById('chat-in').value === 'Let us beg'), await B.evaluate(() => [document.activeElement.id, document.getElementById('chat-in').value, P3.at]));
  await B.keyboard.type('in, Tess'); await B.keyboard.press('Enter');
  check('...and is said in the game', await sees(A, 'Riley: Let us begin, Tess', 'chat-log') && await until(A, () => !document.getElementById('chat').hidden && !document.getElementById('btn-chat').hidden, null, 10000), await lines(A, 'chat-log'));
  await A.evaluate(() => { if (UI.briefing) closeBriefing(); document.activeElement && document.activeElement.blur(); });
  check('a line left half typed before that doesn\'t open the chat', await A.evaluate(() => !P3.chatOpen && document.getElementById('chat-form').hidden));
  await A.keyboard.press('Enter'); const opened = await until(A, () => document.activeElement.id === 'chat-in');
  check('...and is there when it is opened', await A.evaluate(() => { const e = document.getElementById('chat-in'), v = e.value; e.value = ''; return v === 'Wait for'; }));
  await A.keyboard.type('bqr'); const tool = await A.evaluate(() => [document.getElementById('chat-in').value, !!document.querySelector('.panel:not([hidden]) .build-grid')]);
  check('Enter opens it in the game, and what\'s typed isn\'t the game\'s keys', opened && tool[0] === 'bqr', tool);
  check('no Team in a game of two', await A.evaluate(() => document.getElementById('chat-to').hidden));
  await A.keyboard.press('Escape'); check('Esc closes it', await A.evaluate(() => document.getElementById('chat-form').hidden && !P3.chatOpen && !topScreen()));
  await A.evaluate(() => document.getElementById('chat-mute').click()); await B.evaluate(() => chatSend('Are you there?'));
  check('Mute counts what\'s missed', await until(A, () => document.getElementById('chat-n').textContent === '1' && !P3.chat.some((l) => /Are you there/.test(l.text))), await txt(A, '#btn-chat'));
  await A.evaluate(() => document.getElementById('chat-mute').click());
  await shot(A, 'game');
  // On a page too busy to hear anything for 4 s the line is up all the same, and what's said goes at once; with the line down it waits.
  const say = (t, down) => A.evaluate(([t, down]) => { if (down) NET.ws.close(); else MP.linkOK = false; chatSend(t); return [...document.querySelectorAll('#chat-log li.me')].at(-1).textContent; }, [t, down]);
  const busy = await say('Said at once', false);
  check('a busy page: a line that went at once doesn\'t say it waits', busy === 'You: Said at once' && await sees(B, 'Tess: Said at once', 'chat-log'), [busy, await lines(B, 'chat-log')]);
  const held = await say('Said without a line', true), sent = (page) => until(page, () => P3.chat.some((l) => l.text === 'Said without a line' && !l.wait));
  check('the line down: it says that it waits, until it has gone', held === 'You (sent when the connection is back): Said without a line' && await sent(B) && await sent(A), [held, await A.evaluate(() => [NET.state, NET.outbox.length, P3.chat.slice(-2)])]);
  // The line goes silent without closing, the host's and then the guest's: the page notices after 12 s and starts another.
  for (const [who, P, Q] of [['the host', A, B], ['the guest', B, A]]) {
    const L = last.get(P); let back; L.gate = new Promise((r) => { back = r; });
    const line = (t) => P.evaluate((t) => { const e = [...document.querySelectorAll('#chat-log li.me')].find((x) => x.textContent.endsWith(t)); return e && e.textContent; }, t);
    const said = (t) => P.evaluate((t) => { chatOpen(); return chatSend(t); }, t);
    await said(`Before, says ${who}`); await sees(Q, `Before, says ${who}`, 'chat-log');
    L.dead = true; await said(`Into the silence, says ${who}`);
    await P.evaluate(() => { Object.defineProperty(NET, 'lastIn', { value: Date.now(), writable: true }); }); // (its own clock again)
    const waits = await until(P, (t) => [...document.querySelectorAll('#chat-log li.me')].some((e) => e.textContent === `You (sent when the connection is back): Into the silence, says ${t}`), who, 60000);
    check(`${who}'s line dead: what was said into it says that it waits, once the page knows`, waits, await line(`Into the silence, says ${who}`));
    await said(`And a second one, says ${who}`); back();
    const got = await sees(Q, `And a second one, says ${who}`, 'chat-log') && await sees(Q, `Into the silence, says ${who}`, 'chat-log'); await wait(1500);
    const n = await Q.evaluate((w) => P3.chat.map((l) => l.text).filter((t) => t.endsWith(`says ${w}`)), who);
    check(`...and it all reaches the other, once each`, got && n.length === 3 && n[1] === `Into the silence, says ${who}` && await until(P, () => !P3.chat.some((l) => l.wait)), n);
    await P.evaluate(() => { Object.defineProperty(NET, 'lastIn', { get: () => Date.now(), set() {} }); chatClose(); });
  }
  // another room: its own chat
  for (const P of [A, B]) await P.evaluate(() => { mpStop(); netClose(); toMenu(); });
  await host();
  check('another room starts with an empty chat', await until(A, () => !!document.getElementById('mp-chat').offsetParent && !document.getElementById('mp-chatlog').children.length) && await B.evaluate(() => !document.getElementById('mp-chatlog').children.length), [await lines(A, 'mp-chatlog'), await lines(B, 'mp-chatlog')]);
  check('no page errors', !errors.length, errors);
  await browser.close(); srv.close();
  console.log(fails ? `${fails} FAILED` : 'All passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

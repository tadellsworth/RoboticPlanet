#!/usr/bin/env node
// Browser check for friends (js/friends.js), on index.html served from here: three pages, each a person's own device signed in to an
// account of its own (no Google here), and the relay's real code (relay/src: accounts, friends, Board, rooms) run in this script on the
// stand-ins of relay/test. Nothing leaves this computer; every name is made up.
//  - Friends turned on, a request by code, accepted from the line over the menu; who is online and in a game; a friend's card.
//  - Invite with no room yet: one is made, the friend's page shows Join and gets in. Add friend on a player's card in the lobby.
//  - In a game an invitation waits, with no Join; it comes back on the menu. Offline, blocked, off, signed out; the server without friends.
// Usage: node tools/friends-e2e.js [outDir for pictures]
'use strict';
const path = require('node:path'), fs = require('node:fs'), http = require('node:http');
const { chromium } = require('playwright');
const root = path.join(__dirname, '..'), out = process.argv[2] || '';
if (out) fs.mkdirSync(out, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

(async () => {
  const Reply = globalThis.Response, { objects, person } = await import('../relay/test/objects.mjs'), { world, connect } = await import('../relay/test/stand-in.mjs'), { default: worker, Room, Board } = await import('../relay/src/index.js');
  globalThis.Response = class extends Reply { constructor(b, o) { super(b, o && o.status === 101 ? {} : o); } }; // (Node's takes no 101)
  const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const base = `http://localhost:${srv.address().port}/index.html?relay=ws://relay.test`;
  const W = world(Room, Board), env = Object.assign(W.board.env, objects()), stop = W.run();
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] }), errors = [];
  let opening = Promise.resolve(), ips = 0;
  const page = async (name, token, o = {}) => {
    const ctx = await browser.newContext({ viewport: { width: o.w || 1600, height: o.h || 900 } }), ip = '10.0.1.' + ++ips;
    await ctx.addInitScript(([name, token]) => { window.BOTFALL_NO_SW = true; window.BOTFALL_BRIEF = true; try { if (!localStorage.getItem('t0')) { localStorage.setItem('t0', '1'); localStorage.setItem('terrafall.name', name); localStorage.setItem('terrafall.graphics', 'saver'); if (token) localStorage.setItem('terrafall.account', JSON.stringify({ token, name: 'Given', expires: 9e15 })); } } catch (e) { /* none */ } }, [name, token]);
    await ctx.route(/^http:\/\/relay\.test\//, async (R) => { const q = R.request(), h = await q.allHeaders(); const a = await worker.fetch(new Request(q.url(), { method: q.method(), headers: { ...h, 'cf-connecting-ip': ip }, body: q.postData() || undefined }), env); await R.fulfill({ status: a.status, headers: Object.fromEntries(a.headers), body: await a.text() }); });
    const p = await ctx.newPage(); p.setDefaultTimeout(15000); p.ctx = ctx;
    p.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
    await p.routeWebSocket(/relay\.test\//, (ws) => {
      const u = new URL(ws.url()), code = u.pathname.split('/')[2], held = []; let D = null, gone = false;
      const sink = { push: (t) => { if (!gone) ws.send(t); } };
      opening = opening.then(async () => { D = code ? await connect(W.room(code), Object.fromEntries(u.searchParams), { code, ip, out: sink }) : await W.page({ ip, out: sink }); D.server.room.ctx.getWebSocketAutoResponseTimestamp = () => new Date(); for (const t of held) D.server.room.webSocketMessage(D.server, t); });
      ws.onMessage((t) => { if (t === '{"t":"ping"}') { sink.push('{"t":"pong"}'); return; } if (D) D.server.room.webSocketMessage(D.server, t); else held.push(t); });
      ws.onClose(() => { if (gone) return; gone = true; if (D) D.drop(); });
    });
    await p.goto(base, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await p.waitForFunction(() => typeof NET === 'object' && !!NET.onLobby && !!ON.ws, null, { timeout: 120000 });
    return p;
  };
  const until = (p, f, x, ms = 20000) => p.waitForFunction(f, x, { timeout: ms }).then(() => true, () => false);
  const shot = async (p, n) => { if (out) { await p.waitForTimeout(600); await p.screenshot({ path: path.join(out, n + '.png') }); } };
  const text = (p, s) => p.evaluate((q) => { const e = document.querySelector(q); return e && e.getClientRects().length ? e.innerText.replace(/\s+/g, ' ').trim() : null; }, s);
  const row = (name) => `[...document.querySelectorAll('#fr-main .fr-row')].find((r) => r.innerText.includes(${JSON.stringify(name)}))`;
  const press = (p, name, k) => p.evaluate(`{ const b = ${row(name)}.querySelector('[data-fr="${k}"]'); b.click(); }`);
  const says = (p, name, re) => until(p, `{ const r = ${row(name)}; !!r && ${re}.test(r.innerText) }`);
  const turnOn = async (p, name) => { await p.click('#m-friends'); await p.waitForSelector('#fr-name'); await p.fill('#fr-name', name); await p.click('[data-form="join"] button'); return until(p, () => frOn() && !!document.querySelector('.fr-code b')); };

  const [tA, tB, tC] = [await person(env, 1), await person(env, 2), await person(env, 3)];
  const [a, b, c] = await Promise.all([page('Marlow', tA), page('Ines', tB), page('Okoro', tC, { w: 1280, h: 720 })]);
  await shot(a, 'menu-off');
  await a.click('#m-friends'); await a.waitForSelector('#fr-name'); await shot(a, 'turn-on'); await a.click('#fr-close');
  check('turned on, with a name and a friend code', await turnOn(a, 'Marlow') && await turnOn(b, 'Ines') && await turnOn(c, 'Okoro'), errors);
  await b.click('#fr-close');
  const codeB = await b.evaluate(() => PAL.st.code);
  await a.fill('#fr-add', 'ZZZZ-ZZZZ'); await a.click('[data-form="ask"] button');
  check('a wrong code says so, and stays to be put right', await until(a, () => /Nobody has/.test($('fr-msg').textContent)) && await a.inputValue('#fr-add') === 'ZZZZ-ZZZZ');
  await a.fill('#fr-add', codeB.slice(0, 4).toLowerCase() + ' ' + codeB.slice(4)); await a.press('#fr-add', 'Enter');
  check('a request goes out', await until(a, () => /Request sent/.test($('fr-msg').textContent)) && /Waiting for an answer/.test(await text(a, '#fr-main')) && !/Ines/.test(await text(a, '#fr-main')));
  check('the other sees it over the menu at once, and on the button', await until(b, () => !$('fr-note').hidden && /Marlow wants to be friends/.test($('fr-note').innerText)) && await b.evaluate(() => $('m-friends-n').className === 'mf-n call'), await text(b, '#fr-note'));
  await shot(b, 'request'); await b.click('#fr-note-yes');
  check('accepted: friends on both sides, online', await says(a, 'Ines', '/Online/') && await until(b, () => PAL.on.size === 1) && await b.evaluate(() => $('m-friends-n').textContent === '1'), await text(a, '#fr-main'));
  await a.evaluate(() => document.querySelector('.fr-who[data-fr="card"]').click());
  check('a friend\'s card', await until(a, () => !$('pcard').hidden && /Ines/.test($('pcard').innerText) && !$('pcard').querySelector('.pc-btns'))); await shot(a, 'card'); await a.click('#pc-x');
  check('...closed, back on the Friends screen', await a.evaluate(() => $('pcard').hidden && !$('screen-friends').hidden));

  await press(a, 'Ines', 'invite');
  check('Invite with no room yet makes a private one and sends it', await until(a, () => NET.state === 'lobby' && !NET.pub && /Ines is invited/.test($('fr-note').innerText)), await a.evaluate(() => [NET.state, $('fr-note').innerText]));
  check('the friend sees it, with Join', await until(b, () => !$('fr-note').hidden && !$('fr-note-yes').hidden && $('fr-note-yes').textContent === 'Join')); await shot(b, 'invite');
  await b.click('#fr-note-yes');
  check('Join leads into the room', await until(b, () => NET.state === 'lobby') && await until(a, () => NET.seats.length === 2) && await b.evaluate(() => NET.code) === await a.evaluate(() => NET.code));
  await shot(a, 'lobby');
  const code = await a.evaluate(() => NET.code);
  await c.evaluate((k) => { closeFriends(); openMulti(k); $('mp-join').click(); }, code); await until(a, () => NET.seats.length === 3);
  const seat = await a.evaluate(() => NET.seats.find((s) => s.name === 'Okoro').seat);
  await a.waitForTimeout(800); await a.evaluate((s) => cardOpen(s), seat);
  check('a stranger\'s card has Add friend', (await text(a, '[data-pc="friend"]')).toLowerCase() === 'add friend', await text(a, '#pcard')); await shot(a, 'lobby-card');
  await a.click('[data-pc="friend"]');
  check('...which sends a request', await until(a, () => /request sent/i.test(document.querySelector('[data-pc="friend"]').textContent)) && await until(c, () => /Marlow wants to be friends/.test($('fr-note').innerText)), await text(a, '[data-pc="friend"]'));
  await c.click('#fr-note-yes'); check('...and is accepted', await until(a, () => PAL.st.friends.length === 2));
  await a.evaluate((s) => { cardClose(); cardOpen(s); }, await a.evaluate(() => NET.seats.find((s) => s.name === 'Ines').seat)); await a.click('[data-pc="friend"]');
  check('a friend already: it says so', await until(a, () => /friends already/i.test(document.querySelector('[data-pc="friend"]').textContent))); await a.evaluate(() => cardClose());

  // (Okoro leaves for a game of their own)
  await c.evaluate(() => { mpLeaveLobby(); closeMulti(); }); await c.evaluate(() => startGame && $('screen-menu') && ($('m-quick') ? $('m-quick').click() : 0)).catch(() => {});
  if (!(await until(c, () => UI.inGame, null, 15000))) await c.evaluate(() => { newGame({ seed: 5, w: 40, h: 40, players: 2 }); UI.inGame = true; });
  await a.click('#mp-invite'); check('a friend in a game shows as that', await says(a, 'Okoro', '/In a game/'), await text(a, '#fr-main')); await shot(a, 'friends');
  await press(a, 'Okoro', 'invite');
  check('an invitation in a game: a line without Join', await until(c, () => !$('fr-note').hidden && $('fr-note-yes').hidden && /Leave this one to join/.test($('fr-note').innerText)), await text(c, '#fr-note')); await shot(c, 'invite-in-game');
  await c.click('#fr-note-no'); await c.evaluate(() => { UI.inGame = false; });
  check('...and Join once the game is left', await until(c, () => !$('fr-note').hidden && !$('fr-note-yes').hidden)); await c.click('#fr-note-no');
  await c.waitForTimeout(1500); check('...Not now is heard', await c.evaluate(() => $('fr-note').hidden));

  await b.evaluate(() => { mpLeaveLobby(); closeMulti(); openFriends(); }); await until(b, () => !!$('fr-hide')); await b.click('#fr-hide');
  check('Appear offline', await says(a, 'Ines', '/Offline/') && await says(b, 'Marlow', '/Online/'));
  await b.click('#fr-hide'); check('...and back', await says(a, 'Ines', '/Online/'));
  await press(b, 'Marlow', 'menu'); await b.evaluate(() => document.querySelector('[data-fr="sure"][data-k="block"]').click()); await shot(b, 'block'); await b.evaluate(() => document.querySelector('.fr-menu [data-fr="block"]').click());
  check('blocked: gone from both lists', await until(b, () => PAL.st.friends.length === 0 && PAL.st.blocked.length === 1) && await until(a, () => PAL.st.friends.length === 1));
  await c.reload(); await until(c, () => typeof PAL === 'object' && frOn());
  check('a reloaded page is back online by itself', await says(a, 'Okoro', '/Online/') && await c.evaluate(() => PAL.on.size === 1));
  await c.evaluate(() => acctSignedOut('')); check('signed out: nothing of it stays, and they\'re offline', await says(a, 'Okoro', '/Offline/') && await c.evaluate(() => !PAL.st && PAL.on.size === 0 && !localStorage.getItem('terrafall.friends')));
  await c.click('#m-friends'); check('...the screen asks to sign in', /Sign in/i.test(await text(c, '#fr-main'))); await shot(c, 'signed-out-1280');
  await a.evaluate(() => document.querySelector('[data-fr="askleave"]').click()); await a.evaluate(() => document.querySelector('[data-fr="leave"]').click());
  check('turned off: the way to turn it on again', await until(a, () => !frOn() && !!document.querySelector('[data-form="join"]')));
  check('...and the server keeps nothing of them', !env.FRIENDS.objs.get('friends').state.db.prepare('SELECT name FROM folk').all().some((r) => r.name === 'Marlow'));

  // Fits: a small laptop, with a full list.
  await b.setViewportSize({ width: 1280, height: 720 });
  await b.evaluate(() => { const st = { ...PAL.st, ticket: '', asks: [{ id: 'AAAAAAAA', name: 'Halvorsen' }], friends: Array.from({ length: 30 }, (_, k) => ({ id: 'BBBBBB' + (10 + k), name: ['Juno', 'Okoro', 'Lindqvist-Aldana', 'Ada'][k % 4] + ' ' + k })) }; PAL.st = st; PAL.on = new Map(st.friends.slice(0, 7).map((f, k) => [f.id, { id: f.id, s: k % 3 ? 1 : 2, ic: ['general', 'gear', 'bison', 'warmaster'][k % 4] }])); frPaint(); });
  const over = () => b.evaluate(() => { const l = []; for (const e of $('screen-friends').querySelectorAll('*')) { const r = e.getBoundingClientRect(); if (r.width && (r.right > innerWidth + 1 || r.left < -1)) l.push(e.className || e.tagName); } return l; });
  check('nothing runs off the screen at 1280x720', !(await over()).length, await over()); await shot(b, 'full-1280');
  await b.setViewportSize({ width: 390, height: 844 }); check('...nor on a phone', !(await over()).length, await over()); await shot(b, 'phone');

  env.FRIENDS_OFF = '1'; const d = await page('Ada', tC); await d.click('#m-friends');
  check('a server without friends: it says so, and the rest goes on', await until(d, () => /isn't available/.test($('fr-main').innerText)) && await d.evaluate(() => ON.got));
  check('no page errors', !errors.length, errors);
  stop(); await browser.close(); srv.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

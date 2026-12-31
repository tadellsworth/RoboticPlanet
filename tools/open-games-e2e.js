#!/usr/bin/env node
// Browser check for open games and the players-online number (js/online.js), on index.html served from here: several
// pages, each a person's device with an address of its own, and the real relay's rooms and Board (relay/src) run in this
// script on the stand-in runtime of relay/test, the pages' sockets led to them by Playwright. Nothing leaves this computer.
//  - medals: one is picked beside the name, and the others see it on the list, in the lobby and before the start; the creator's by its code,
//           for the account that has it alone: a page that asks for it without is refused; an older relay gets no word of any of it.
//  - list:  one hosts and goes public: another sees it appear by itself and joins, it's gone while full, back when a place
//           opens, gone at the start, and a mute in the game. One hosts private and never shows, and a friend's link leads there. The number goes up and down, on the menu too.
//  - rude:  the host removes someone, who can't come back by the list or the code; a mute, in the lobby and by the chat
//           name; a bad word in a name and in chat; a guest has no switch and no Remove. The host leaves and a stranger takes
//           the free seat: the one who waited is host, and starts the game as the lobby shows it. A host with a changed
//           page sends markup, a picture's address and a million players: nothing of it runs, loads or freezes.
//  - press: one press of Join or Host is one, however often it's pressed, the buttons say so, and Back meanwhile leaves no
//           empty seat; Public and Private straight after each other; the game changed under a Ready, by its host and by the next
//           one; what a new host and one who takes the game off the list are told; someone joining while the host is in Change
//           settings; settings with parts missing; a click on a card and on a chat name while the lobby is redrawn.
//  - line:  Global War on the list; Done pressed twice doesn't start the game, nor does Start before the others' Ready is known
//           to be off; Share while the code lets nobody in; a line that drops in a public lobby, the guest's and the host's: what
//           each is told, and that both come back; the number and the list back as soon as they're looked for; the pause button's
//           words; New game on the end screen for someone who wasn't player one. Titanium not named for a co-op game; Places with three in. At 1280x720, where a line too many was cut off.
//  - twice: Done, and Back, pressed twice on a page busy for seconds; Share when every place is taken; leaving Ready and coming in again,
//           and a line that drops under a Ready, aren't "the game has changed"; the way in named while the code is shut; a host back too late
//           is told; a line that goes quiet without closing: the list says so and is back soon after; the first restore point; why the game
//           can't go back while someone is at another tab.
//  - rest:  paused with one page closed, and the end screen left open: the room may sleep; and the one away, back after that,
//           has the game as it stands, in step.
//  - stop:  a step of the game that throws. On one page only: it says so at once, its colony goes to the computer once and isn't taken
//           back while it stands still, the other one plays on, and Rejoin after a reload brings it back. On both: the guest reloads
//           the page, is given the game as it stopped, agrees to go back to the restore point, and both play on in step.
//  - away:  a game nobody touches pauses and says so, not while someone moves the mouse; the room sleeps through the
//           pause; a key goes on with it, both in step.
//  - rematch: the end screen's Rematch (js/rematch.js): the host's opens a new room with the same planet, the other one's lights up and joins it, colors
//           kept; a random map stays the one it was; a second rematch of that; a click before the room is there.
//  - other: a game of another version has no Join; a relay without a Board (today's) shows neither number, list nor
//           switch and still hosts and joins by code; no server at all: nothing shown, no error; a resumed game stays private. The
//           server's limit for the day reached: Host and Join say so, and single player starts as ever.
//  - look:  the pictures (with outDir): the menu, the list full and empty, the lobby as host and guest, at 1280, 1600, 1920
//           and a phone: nothing runs off the screen or its tile, and the lobby's head stays on one row.
// Usage: node tools/open-games-e2e.js [medals|list|rude|press|line|twice|rest|stop|away|rematch|other|look|all] [outDir] [width: that size of look alone]
'use strict';
const path = require('node:path'), fs = require('node:fs'), http = require('node:http');
const { chromium } = require('playwright');
const PARTS = ['medals', 'list', 'rude', 'press', 'line', 'twice', 'rest', 'stop', 'away', 'rematch', 'other', 'look'], part = PARTS.includes(process.argv[2]) ? process.argv[2] : 'all', want = (k) => part === 'all' || part === k;
const root = path.join(__dirname, '..'), out = [...PARTS, 'all'].includes(process.argv[2]) ? process.argv[3] || '' : '';
if (out) fs.mkdirSync(out, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

(async () => {
  const { world, connect } = await import('../relay/test/stand-in.mjs'), { Room, Board } = await import('../relay/src/index.js');
  const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}/index.html?relay=ws://relay.test`;
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] }), errors = [];
  let W, opening = Promise.resolve(), ips = 0; // (one socket at a time: the stand-in's WebSocketPair is a global)
  const fresh = (o = {}) => { if (W) W.stop(); W = world(Room, Board); W.stop = W.run(); if (o.old) delete W.board.env.BOARD; W.old = !!o.old; W.dead = !!o.dead; W.day = !!o.day; };
  const page = async (name, o = {}) => {
    const ctx = await browser.newContext({ viewport: { width: o.w || 1600, height: o.h || 900 }, ...(o.phone ? { hasTouch: true, isMobile: true } : {}) }), ip = o.ip || '10.0.1.' + ++ips;
    await ctx.addInitScript(([name]) => { window.BOTFALL_NO_SW = true; try { if (name) localStorage.setItem('terrafall.name', name); localStorage.setItem('terrafall.graphics', 'saver'); } catch (e) { /* none */ } }, [name]);
    const p = await ctx.newPage();
    p.setDefaultTimeout(90000); // (a busy computer)
    p.on('pageerror', (e) => errors.push(`${name}: ${e.message} ${(e.stack || '').split('\n')[1] || ''}`));
    // (cut: the line is down, the sockets it has and any it tries; mend: up again)
    const lines = new Set(); p.cut = () => { p.isCut = true; for (const f of [...lines]) f(); }; p.mend = () => { p.isCut = false; };
    // (deaf: nothing gets through any more either way, and nobody says so; a new try hangs)
    await p.routeWebSocket(/relay\.test\//, async (ws) => {
      if (p.deaf) await new Promise(() => {});
      if (p.isCut) { ws.close({ code: 1011 }); return; }
      const u = new URL(ws.url()), code = u.pathname.split('/')[2], held = [];
      let D = null, gone = false;
      const cut = () => { lines.delete(cut); if (gone) return; gone = true; if (D) D.drop(); ws.close({ code: 1011 }); }; lines.add(cut);
      if (W.dead || (!code && W.old)) { ws.close({ code: 1006 > 4999 ? 1006 : 1011 }); return; }
      if (W.day) { if (code && !u.searchParams.has('since')) ws.send(JSON.stringify({ t: 'error', why: 'busy', day: true })); ws.close({ code: code ? 1000 : 1011 }); return; } // (as relay/src/index.js answers then)
      const sink = { push: (t) => { if (t.startsWith('{"t":"gone"')) w.gone = Date.now(); if (!gone && !p.deaf) ws.send(t); } }, w = W;
      opening = opening.then(async () => {
        if (code) { if (W.tries) W.tries.add(code + u.searchParams.get('id')); await W.gate; } // (a slow line: the relay answers when the test says)
        D = code ? await connect(w.room(code), Object.fromEntries(u.searchParams), { code, ip, out: sink }) : await w.page({ ip, show: u.searchParams.get('show'), out: sink });
        D.server.room.ctx.getWebSocketAutoResponseTimestamp = (s) => s.pinged || null;
        // (a line the server closes is closed at the page's end too: a page too busy to ping for three minutes is let go, and comes back)
        const S = D.server, shut = S.close; S.close = (c) => { const was = S.closed; shut.call(S, c); if (!was && !gone) { gone = true; ws.close({ code: S.code, reason: 'bye' }); } };
        for (const t of held) D.server.room.webSocketMessage(D.server, t);
      });
      // (the bare keepalive is answered by Cloudflare's runtime itself, which keeps when: a page that says only that isn't gone)
      ws.onMessage((t) => { if (p.deaf) return; if (t === '{"t":"ping"}') { if (D) D.server.pinged = new Date(); sink.push('{"t":"pong"}'); return; } if (D) D.server.room.webSocketMessage(D.server, t); else held.push(t); });
      ws.onClose(() => { lines.delete(cut); if (gone) return; gone = true; if (D) D.drop(); });
    });
    await p.goto(base + (o.q || ''), { waitUntil: 'domcontentloaded', timeout: 300000 });
    await p.waitForFunction(() => typeof NET === 'object' && !!NET.onLobby && typeof ON === 'object', null, { timeout: 300000 });
    p.close0 = async () => { await p.goto('about:blank').catch(() => {}); await ctx.close(); }; // (away from the page first: Playwright doesn't report the sockets of a context it closes)
    return p;
  };
  const until = (p, f, x, ms = 60000) => p.waitForFunction(f, x, { timeout: ms }).then(() => true, () => false);
  const txt = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); return e && e.offsetParent ? e.textContent.replace(/\s+/g, ' ').trim() : null; }, sel);
  const rows = (p) => p.evaluate(() => [...document.querySelectorAll('#og-list .og-row')].map((r) => r.innerText.replace(/\s+/g, ' ').trim()));
  const open = (p) => p.evaluate(() => { if (document.getElementById('screen-mp').hidden) document.getElementById('m-multi').click(); });
  const hostGame = async (p, pub, menu) => {
    await p.evaluate((m) => { Object.assign(UI.menu, { mode: 'versus', players: 2, shape: 0, shapeRnd: 0, biomeRnd: 0 }, m); }, menu || {});
    await open(p); await p.click('#mp-host');
    await until(p, () => NET.state === 'lobby' && !!NET.settings);
    if (pub) { await p.click('#mp-vis button[data-v="1"]'); await until(p, () => NET.pub); }
    return p.evaluate(() => NET.code);
  };
  const shot = async (p, name) => { if (out) { await p.waitForTimeout(700); await p.screenshot({ path: path.join(out, name + '.png') }); } };

  if (want('medals')) {
    fresh();
    const { objects, person } = await import('../relay/test/objects.mjs'), { handleAccount, sha } = await import('../relay/src/accounts.js'), { codeText } = await import('../relay/src/medals.js'), env = objects();
    env.MEDAL_CODES = { [await sha(codeText('ONE-CODE'))]: 'creator' };
    const [a, b, c] = await Promise.all([page('Ada'), page('Bo'), page('Cy', { w: 1280, h: 720 })]), room = W.room, tok = await person(env, 7), tok2 = await person(env, 8);
    W.room = (code) => { const r = room(code); r.env = Object.assign(r.env || {}, { ACCOUNTS: env.ACCOUNTS }); return r; };
    // (the account calls, answered by the relay's own code)
    for (const [p, t] of [[a, tok], [b, tok2]]) {
      await p.evaluate(({ t }) => { localStorage.setItem('terrafall.account', JSON.stringify({ token: t, name: 'X', expires: 9e15 })); window.acctFetch = acctFetch = async (path, init = {}) => { const [status, o] = await window.__acct(path, init.method || 'GET', init.body || null, acctMe().token); return { ...o, status }; }; }, { t });
    }
    for (const p of [a, b]) await p.exposeFunction('__acct', async (path, method, body, token) => { const R = await handleAccount({ url: 'https://relay.test/account' + path, method, headers: new Headers({ origin: 'https://terrafall.app', authorization: 'Bearer ' + token }), body: body ? new Blob([body]).stream() : null }, env); return [R.status, typeof R.body === 'string' ? JSON.parse(R.body) : await R.json()]; });
    const see = (p, sel) => p.waitForFunction((s) => [...document.querySelectorAll(s)].every((i) => i.complete), sel, { timeout: 20000 }).catch(() => {}).then(() => p.evaluate((s) => [...document.querySelectorAll(s)].map((i) => i.src.split('/').pop().replace('.webp', '') + (i.complete && i.naturalWidth ? '' : ' (no picture)')), sel));
    await open(a); await open(b); await open(c);
    check('medals: everyone has one beside the name from the start', (await see(a, '#mp-medal img')).length === 1 && (await see(c, '#mp-medal img')).length === 1);
    await b.click('#mp-medal'); await b.click('#md-grid [data-medal="bison"]');
    check('medals: a pick is taken and the picker closes', (await see(b, '#mp-medal img'))[0] === 'bison' && await b.evaluate(() => document.getElementById('mp-medals').hidden));
    await c.click('#mp-medal'); await shot(c, 'medals-pick-1280');
    check('medals: sixteen to pick from, the creator\'s not among them, no code to type when signed out', (await see(c, '#md-grid img')).length === 16 && !(await see(c, '#md-grid img')).includes('creator') && !(await txt(c, '#md-code')));
    await c.click('#md-grid [data-medal="murmur"]');
    await a.click('#mp-medal'); await a.click('#md-code'); await a.fill('#md-in', 'nope'); await a.click('#md-ok');
    check('medals: a wrong code says so', await until(a, () => /doesn't work/.test(document.getElementById('md-say').textContent)));
    await a.fill('#md-in', 'one code'); await a.press('#md-in', 'Enter');
    check('medals: the right one brings the creator\'s', await until(a, () => /yours/.test(document.getElementById('md-say').textContent)) && (await see(a, '#mp-medal img'))[0] === 'creator', await txt(a, '#md-say'));
    await shot(a, 'medals-creator');
    await hostGame(a, true);
    check('medals: the host\'s is on the list', await until(c, () => (document.querySelector('#og-list .og-b .medal') || {}).title === 'Supreme Commander: the creator of Terrafall')); await shot(c, 'medals-list');
    await b.click('#og-list .og-join'); await until(b, () => NET.state === 'lobby' && document.querySelectorAll('#mp-lobby .nm .medal').length === 2);
    check('medals: both show in the lobby, for both', (await see(a, '#mp-lobby .nm .medal')).sort().join() === 'bison,creator' && (await see(b, '#mp-lobby .nm .medal')).sort().join() === 'bison,creator', [await see(a, '#mp-lobby .nm .medal'), await see(b, '#mp-lobby .nm .medal')]);
    await b.evaluate(() => { netLobbySend({ t: 'icon', ic: 'creator', key: acctMe().token }); netLobbySend({ t: 'icon', ic: 'creator' }); }); await a.waitForTimeout(700);
    check('medals: a changed page can\'t put the creator\'s on', (await see(a, '#mp-lobby .nm .medal')).filter((x) => x === 'creator').length === 1);
    await shot(a, 'medals-lobby');
    // Player cards (js/playercard.js)
    const card = (p) => p.evaluate(() => (document.getElementById('pcard').hidden ? null : document.getElementById('pcard-in').innerText.replace(/\s+/g, ' '))), of = (p, n) => p.evaluate((n) => [...document.querySelectorAll('#mp-players .pc-open')].find((x) => x.textContent === n).click(), n);
    await b.evaluate(() => { statsTotals = () => ({ rank: 212, g: { mp: { w: 34 } }, hq: 87, kill: 14206 }); medalsEarned = () => ['general', 'captain', 'maw', 'godslayer']; medalSend(); });
    await until(a, () => NET.seats.some((s) => s.card && s.card.k === 14206)); await of(a, 'Bo');
    const c1 = await card(a); check('card: a name pressed shows that player\'s rank, totals and medals', /Bo General Multiplayer wins 34 Wins vs Commander or harder 178 Command Bases taken 87 Robots destroyed 14,206 Medals: 4 of 55/.test(c1), c1);
    check('card: the best medals first, one career rank only', (await see(a, '#pcard .pc-shelf img')).join() === 'godslayer,general,maw' && (await see(a, '#pcard .pc-medal'))[0] === 'bison'); await shot(a, 'card-host');
    await a.click('#pcard [data-pc="mute"]'); check('card: Mute works from it', /Unmute/i.test(await card(a)) && await a.evaluate(() => P3.muted.size === 1)); await a.click('#pcard [data-pc="mute"]');
    await a.click('#pcard [data-pc="kick"]'); await a.waitForTimeout(400); check('card: Remove asks first', /for good/i.test(await card(a)) && await a.evaluate(() => NET.seats.length === 2));
    await a.keyboard.press('Escape'); check('card: Esc closes it and nothing else, back on the name', (await card(a)) === null && await a.evaluate(() => NET.state === 'lobby' && !document.getElementById('screen-mp').hidden && document.activeElement.classList.contains('pc-open')));
    await b.evaluate(() => { localStorage.setItem('terrafall.cardHide', '1'); medalSend(); }); await until(a, () => NET.seats.every((s) => s.seat === NET.host || !s.card)); await of(a, 'Bo');
    const c2 = await card(a); check('card: a hidden record stays on its own device', /private/.test(c2) && !/\d/.test(c2.replace(/Remove|Mute/g, '')), c2); await a.click('#pc-x');
    await of(b, 'Ada'); const c3 = await card(b); check('card: the creator\'s rank, and no Remove for a guest', /Ada Supreme Commander/.test(c3) && !/Remove/i.test(c3) && /Mute/i.test(c3), c3);
    await b.setViewportSize({ width: 390, height: 780 }); await shot(b, 'card-phone'); await b.setViewportSize({ width: 1440, height: 900 }); // (left open: the start closes it)
    await b.evaluate(() => { const r = document.getElementById('mp-ready'); if (r) r.click(); }); await until(a, () => NET.seats.every((s) => s.seat === NET.host || s.ready)); await a.evaluate(() => mpHostStart());
    check('card: the start closes it', await until(b, () => document.getElementById('pcard').hidden));
    check('medals: and before the start', await until(b, () => document.querySelectorAll('#mp-launch .medal').length === 2)); if (out) { await b.waitForTimeout(900); await b.screenshot({ path: path.join(out, 'medals-launch.png') }); }
    await Promise.all([a, b, c].map((p) => p.close0()));
    fresh({ old: true }); const d = await page('Dee'); await d.evaluate(() => { NET.onLobby0 = NET.onLobby; window.sent = []; const raw = netRaw; netRaw = (t) => { sent.push(t); return raw(t); }; const can = netCan; netCan = (x) => x !== 'icon' && can(x); });
    await hostGame(d, false); check('medals: a relay without them hears nothing of it', !(await d.evaluate(() => sent.join())).includes('icon')); await d.close0();
  }

  if (want('list')) {
    fresh();
    const [a, b, c] = await Promise.all([page('Ada'), page('Bo'), page('Cy')]);
    check('list: the number on the main menu counts all three', await until(a, () => /3 online/.test(document.getElementById('m-online').textContent)), await txt(a, '#m-online'));
    await open(b);
    check('list: the empty list says so at once, with a way to host', /No open games/.test(await txt(b, '#og-none')) && !!(await txt(b, '#og-host')));
    const priv = await hostGame(c, false), code = await hostGame(a, false);
    check('list: a new lobby is private', await a.evaluate(() => !NET.pub && document.querySelector('#mp-vis .on b').textContent === 'Private'));
    await b.waitForTimeout(1500);
    check('list: two private lobbies, nothing on the list', (await rows(b)).length === 0);
    // A friend's link to a private game: it's on no list, and the screen says where it leads, with one bright button to it.
    const e = await page('Eve', { q: '&join=' + priv, w: 1280, h: 720 }), bright = () => e.evaluate(() => [...document.querySelectorAll('#mp-connect .btn.primary')].filter((x) => x.offsetParent).map((x) => x.textContent));
    await until(e, () => ON.got && !document.getElementById('screen-mp').hidden); await shot(e, 'link-1280');
    check('list: a friend\'s link says it is an invitation, and only Join is bright', (await txt(e, '#og-none')).includes(`invited to game ${priv}`) && !/No open games/.test(await txt(e, '#og-none')) && (await bright()).every((t) => /^Join/.test(t)) && (await bright()).length === 2, [await txt(e, '#og-none'), await bright()]);
    await e.click('#og-host');
    check('list: ...its big button joins that game', await until(e, (c) => NET.state === 'lobby' && NET.code === c && !document.getElementById('mp-lobby').hidden, priv), await e.evaluate(() => [NET.state, NET.code]));
    await e.click('#mp-leave'); await until(e, () => !document.getElementById('mp-connect').hidden);
    check('list: ...and out of it again, the screen is as for anyone', /No open games/.test(await txt(e, '#og-none')) && (await bright()).every((t) => /^Host/.test(t)) && (await bright()).length === 2, [await txt(e, '#og-none'), await bright()]);
    await e.close0();
    await a.click('#mp-vis button[data-v="1"]');
    check('list: public, it appears by itself', await until(b, () => document.querySelectorAll('#og-list .og-row').length === 1), await rows(b));
    const r = (await rows(b))[0] || '';
    check('list: host, map, size, mode, places and time', /Ada/.test(r) && /Standard/i.test(r) && /Versus/.test(r) && /1 of 2/.test(r) && /(Small|Medium|Large|Standard)/i.test(r) && /Just now/.test(r), r);
    check('list: no code is shown to strangers', !(await b.evaluate(() => document.getElementById('mp-connect').innerText)).includes(code));
    await b.click('#og-list .og-join');
    check('list: Join takes them into the lobby', await until(b, (c) => NET.state === 'lobby' && NET.code === c && !document.getElementById('mp-lobby').hidden, code));
    check('list: a guest sees that it is public, and has no switch', await b.evaluate(() => { const v = [...document.querySelectorAll('#mp-vis button')].filter((x) => x.offsetParent); return v.length === 1 && v[0].disabled && /Public/.test(v[0].textContent); }));
    const d = await page('Dee'); await open(d);
    check('list: full (two of two), so it is not listed', await until(d, () => ON.got) && (await rows(d)).length === 0);
    check('list: ...and the lobby says so', (await Promise.all([a, b].map((p) => until(p, () => /^Full/.test(document.querySelector('#mp-vis [data-v="1"] small').textContent), null, 20000)))).every(Boolean), await txt(a, '#mp-vis'));
    check('list: four online, and no open game', await until(d, () => /^4 online$/i.test(document.getElementById('mp-online').innerText.trim())), await txt(d, '#mp-online'));
    await b.click('#mp-leave');
    check('list: back at the list, the lobby\'s switch is gone and the number is there', await until(b, () => !document.getElementById('mp-connect').hidden) && !(await txt(b, '#mp-vis')) && !!(await txt(b, '#mp-online')));
    check('list: he leaves, and it is back', await until(d, () => document.querySelectorAll('#og-list .og-row').length === 1));
    await a.click('#mp-placeseg button[data-v="4"]');
    check('list: the host makes it a game for four', await until(d, () => /1 of 4/.test(document.querySelector('#og-list .og-row').textContent)), await rows(d));
    await d.click('#og-list .og-join'); await until(d, () => NET.state === 'lobby'); await d.click('#mp-ready');
    check('list: still listed, two of four', await until(b, () => /2 of 4/.test((document.querySelector('#og-list .og-row') || {}).textContent)), await rows(b));
    // (a third in a game set for two: the lobby's planet is the one they'll get, with a place for each)
    await b.click('#og-list .og-join');
    const planet = await until(a, () => NET.seats.length === 3 && NET.settings.players === 2 && UI.mpPv && UI.mpPv.p.st.players === 3, null, 30000);
    check('list: three in a game set for two: the lobby shows the planet with three places', planet, await a.evaluate(() => [NET.seats.length, NET.settings.players, UI.mpPv && UI.mpPv.p.st.players]));
    await b.click('#mp-leave');
    check('list: ...and with two again, the one for two', await until(a, () => NET.seats.length === 2 && UI.mpPv.p.st.players === 2, null, 30000) && await until(b, () => !document.getElementById('mp-connect').hidden));
    W.gone = 0; // (the relay's part timed by itself: two pages starting a game leave a busy computer little time for the third)
    const starting = (async () => { for (const end = Date.now() + 600e3; Date.now() < end;) { if (W.room(code).started) return Date.now(); await new Promise((r) => setTimeout(r, 5)); } return 0; })();
    await a.click('#mp-start');
    const began = await starting;
    check('list: started, and gone', await until(b, () => document.querySelectorAll('#og-list .og-row').length === 0), await rows(b));
    check('list: the relay said so at once', !!began && !!W.gone && W.gone - began < 200, [began, W.gone, W.gone - began]);
    const inGame = await Promise.all([a, d].map((p) => until(p, () => UI.inGame && MP.on && MP.turn > MP.t0 + 5, null, 300000)));
    check('list: and the two of them are playing, in step', inGame.every(Boolean), inGame);
    await d.evaluate(() => chatSend('hello from Dee')); await a.evaluate(() => chatOpen());
    await until(a, () => /hello from Dee/.test(document.getElementById('chat-log').innerText)); await a.click('#chat-log .chat-who[data-mute]');
    check('list: in the game too, a click on a name mutes them, and Unmute is there', await until(a, () => { const t = document.getElementById('chat-log').innerText; return /Dee is muted/.test(t) && !/hello from Dee/.test(t); }), await txt(a, '#chat-log'));
    await a.click('#chat-log .chat-who[data-mute]');
    check('list: Unmute brings the lines back', await until(a, () => { const t = document.getElementById('chat-log').innerText; return /hello from Dee/.test(t) && !/muted/.test(t); }), await txt(a, '#chat-log'));
    await a.evaluate(() => chatClose());
    check('list: a page in a game asks for nothing', await until(a, () => !onlineListUp() && ON.ws.readyState === 1));
    const h = await Promise.all([a, d].map((p) => p.evaluate(() => MP.turn)));
    check('list: the private one never showed', !JSON.stringify(W.calls).includes(priv) && W.calls.length > 0);
    await d.close0();
    check('list: someone closes the page, and the number goes down', await until(b, () => /^3 online/i.test(document.getElementById('mp-online').innerText.trim()), null, 25000), [await txt(b, '#mp-online'), h]);
    for (const p of [a, b, c]) await p.close0();
  }

  if (want('rude')) {
    fresh();
    const [a, b, c] = await Promise.all([page('Ada'), page('Bo'), page('sh1tlord')]);
    const code = await hostGame(a, true, { players: 4, shape: await a.evaluate(() => SHAPE_PRESETS.findIndex((s, k) => maxPlayers(k) >= 4 && shapeLive(k))) });
    for (const p of [b, c]) { await open(p); await until(p, () => document.querySelectorAll('#og-list .og-row').length === 1); await p.click('#og-list .og-join'); await until(p, () => NET.state === 'lobby'); }
    check('rude: a bad name is not passed on', await until(a, () => NET.seats.length === 3 && NET.seats[2].name === 'Player'), await a.evaluate(() => NET.seats));
    const say = (p, t) => p.evaluate((t) => chatSend(t), t);
    await say(c, 'you sh1t'); await say(b, 'hello Ada');
    check('rude: nor a bad word in chat', await until(a, () => /you s\*\*\*/.test(document.getElementById('mp-chatlog').innerText)), await txt(a, '#mp-chatlog'));
    await a.click('#mp-players [data-mute="2"]'); await say(c, 'spam spam');
    await say(b, 'still here');
    check('rude: muted on one screen: their lines go, the others stay', await until(a, () => { const t = document.getElementById('mp-chatlog').innerText; return /still here/.test(t) && /hello Ada/.test(t) && !/spam|you s/.test(t); }), await txt(a, '#mp-chatlog'));
    check('rude: everyone else still hears them', /spam spam/.test(await txt(b, '#mp-chatlog')));
    await a.click('#mp-players [data-mute="2"]');
    check('rude: and back', await until(a, () => /you s/.test(document.getElementById('mp-chatlog').innerText)));
    await b.click('#mp-chatlog .chat-who[data-mute="2"]');
    check('rude: a click on a name in the chat does the same', await until(b, () => P3.muted.has(2) && !/spam/.test(document.getElementById('mp-chatlog').innerText.replace(/muted.*/g, ''))));
    check('rude: a guest can remove no-one', await b.evaluate(() => !document.querySelector('#mp-players [data-askkick]')));
    await a.click('#mp-players [data-askkick="2"]'); await shot(a, 'remove-1600');
    await a.click('#mp-players [data-kick="2"]');
    check('rude: removed, and told so, back at the list', await until(c, () => NET.state === 'off' && /removed you/.test(document.getElementById('mp-msg').textContent) && !document.getElementById('mp-connect').hidden), await txt(c, '#mp-msg'));
    check('rude: gone from the lobby, the others stay', await until(a, () => NET.seats.length === 2) && await b.evaluate(() => NET.state === 'lobby'));
    await until(c, () => document.querySelectorAll('#og-list .og-row').length === 1); await c.click('#og-list .og-join');
    await c.waitForTimeout(800);
    check('rude: no way back by the list', await c.evaluate(() => NET.state === 'off' && /removed you/.test(document.getElementById('mp-msg').textContent)));
    await c.fill('#mp-code', code); await c.click('#mp-join'); await c.waitForTimeout(800);
    check('rude: nor by the code', await c.evaluate(() => NET.state === 'off' && /removed you/.test(document.getElementById('mp-msg').textContent)) && (await a.evaluate(() => NET.seats.length)) === 2);
    // The host changes hands; then the new one's page isn't the game's own any more.
    await b.evaluate(() => { UI.menu.seed = 424242; });
    await a.evaluate(() => mpLeaveLobby());
    check('rude: the host leaves, and the one who waited is host, of a private game', await until(b, () => NET.host === NET.seat && !NET.pub), await b.evaluate(() => [NET.host, NET.seat, NET.pub]));
    check('rude: ...who is told so, with a button to put it back', await until(b, () => !document.getElementById('mp-left').hidden && /you're the host now, and the planet and rules are now yours\. The game is private again/.test(document.getElementById('mp-left').textContent)));
    await shot(b, 'left-1600');
    check('rude: ...and everyone sees the planet it will be played on', await until(b, () => NET.settings && NET.settings.seed === 424242 && /424242/.test(document.getElementById('mp-pl-seed').textContent)), await b.evaluate(() => NET.settings && NET.settings.seed));
    const d = await page('Dee'); await open(d); await d.waitForTimeout(5000);
    check('rude: ...whose name nobody has seen on the list', await until(d, () => ON.got && ON.v === ON.want && ON.g === 0 && !document.querySelector('#og-list .og-row')), await d.evaluate(() => [ON.got, ON.g, ON.v, ON.want]));
    await b.click('#mp-left-pub');
    check('rude: one click and it is public, in the new name', await until(d, () => { const r = document.querySelectorAll('#og-list .og-row'); return r.length === 1 && /Bo/.test(r[0].textContent); }) && await b.evaluate(() => NET.pub && document.getElementById('mp-left').hidden), await txt(d, '#og-list'));
    await d.click('#og-list .og-join');
    check('rude: a stranger in the free seat isn\'t', await until(d, () => NET.state === 'lobby' && NET.seat === 0 && NET.host === 1) && await b.evaluate(() => NET.host === NET.seat && NET.seats[0].seat === 1 && /Host/.test(document.querySelector('#mp-players li .mp-tags').textContent)), await d.evaluate(() => [NET.seat, NET.host]));
    const cards = await b.evaluate(() => [...document.querySelectorAll('#mp-players li[data-seat]')].map((x) => [+x.dataset.seat, x.style.cssText]));
    check('rude: the same cards in the same colours on both screens', await until(d, (c) => JSON.stringify([...document.querySelectorAll('#mp-players li[data-seat]')].map((x) => [+x.dataset.seat, x.style.cssText])) === c, JSON.stringify(cards)), [cards, await d.evaluate(() => [...document.querySelectorAll('#mp-players li[data-seat]')].map((x) => [+x.dataset.seat, x.style.cssText]))]);
    const asked = []; d.on('request', (r) => asked.push(r.url()));
    const send = (x) => b.evaluate((x) => netRaw(JSON.stringify({ t: 'settings', settings: { ...NET.settings, ...x } })), x), xss = '<img src=x onerror="window.pwned=1">';
    await send({ cg: { resume: { turn: xss, sides: [], ai: [] } } }); await send({ players: 2000 }); await send({ sum: xss, seed: xss, biome: `x"), url("${base.split('/index')[0]}/stolen.png` });
    await d.waitForTimeout(1500);
    const lobby = await d.evaluate(() => ({ pwned: !!window.pwned, room: NET.state === 'lobby' && !document.getElementById('mp-lobby').hidden && !CG.on, seed: NET.settings.seed, players: NET.settings.players }));
    check('rude: a host\'s markup, picture and numbers never get to a guest', !lobby.pwned && lobby.room && lobby.seed === 424242 && lobby.players <= 4 && !asked.some((u) => /stolen/.test(u)), [lobby, asked.filter((u) => /stolen/.test(u))]);
    // (and the page by itself, with a server from before this that passes anything on)
    let slowest = 0;
    for (const bad of [{ players: 1e6, cols: 1e9, slotsN: 1e9 }, { sum: xss, seed: xss }, { biome: 'x), url(stolen.png' }, { biome: 'x"), url("stolen.png' }, { shape: 99, size: -1, rough: 1.5, rich: 'constructor' }, { diff: 'constructor', victory: '__proto__', murmur: xss }, { scen: { id: 'constructor' } }, { horde: { level: 'toString' } }, { coop: 7, mods: { a: 1 }, styles: 'x', teams: true, teamOf: 5 }, { resume: { gid: xss }, places: [{ name: xss, back: true }, 7, null] }, { sum: { toString: 1 }, players: { valueOf: 1 }, places: [{ name: { toString: 1 } }], seed: {} }]) {
      const r = await d.evaluate((x) => { const t = performance.now(); try { netIn(JSON.stringify({ t: 'lobby', code: NET.code, host: 1, started: false, seats: NET.seats, pub: true, settings: { ...NET.settings, resume: undefined, places: 2, ...x } })); return [document.querySelectorAll('#mp-players li').length, performance.now() - t]; } catch (e) { return String(e.stack); } }, bad);
      check(`rude: nor with an older server: ${JSON.stringify(bad).slice(0, 60)}`, Array.isArray(r) && r[0] > 0 && r[0] < 9, r); slowest = Math.max(slowest, +r[1] || 0);
    }
    await d.evaluate(() => netIn(JSON.stringify({ t: 'part', id: 'z', k: 4294967290, n: 2, s: 'x' })));
    await d.waitForTimeout(500);
    check('rude: ...nothing ran, nothing loaded, nothing stuck', await d.evaluate(() => !window.pwned && !document.querySelector('#screen-mp img[onerror]')) && !asked.some((u) => /stolen/.test(u)) && slowest < 10000, [slowest, asked.filter((u) => /stolen/.test(u))]);
    for (const p of [a, b, c, d]) await p.close0();
  }

  if (want('press')) {
    fresh();
    const [a, b, c] = await Promise.all([page('Ada'), page('Bo'), page('Cy')]), seats = (code) => W.room(code).seats.filter(Boolean).length;
    await a.evaluate(() => Object.assign(UI.menu, { mode: 'versus', players: 2, shape: 0, shapeRnd: 0, biomeRnd: 0 })); await open(a);
    let go; const slow = () => { W.gate = new Promise((r) => { go = () => { W.gate = null; r(); }; }); W.tries = new Set(); }; // (tries: each press's own; a line that asks again on a busy computer is the same one)
    slow(); await a.evaluate(() => { for (let k = 0; k < 3; k++) document.getElementById('mp-host').click(); });
    check('press: Host says it is under way, and the other ways in wait', await a.evaluate(() => { const t = (k) => document.getElementById(k); return t('mp-host').textContent === 'Making a room…' && t('mp-join').textContent === 'Join' && ['mp-host', 'mp-join', 'mp-host-cg'].every((k) => t(k).getAttribute('aria-disabled') === 'true'); }), await a.evaluate(() => [...document.querySelectorAll('#mp-connect .btn')].map((x) => [x.id, x.textContent, x.getAttribute('aria-disabled')])));
    await a.waitForTimeout(500); go(); await until(a, () => NET.state === 'lobby' && !!NET.settings); const code = await a.evaluate(() => NET.code);
    check('press: three presses of Host, one room', W.tries.size === 1, W.tries.size);
    // Public and Private at once, before the relay has answered either.
    await a.evaluate(() => { for (const v of [1, 0]) document.querySelector(`#mp-vis button[data-v="${v}"]`).click(); }); await a.waitForTimeout(3000);
    check('press: Public, then Private straight away: private', await a.evaluate(() => !NET.pub && document.querySelector('#mp-vis .on b').textContent === 'Private') && !W.room(code).pub);
    await a.evaluate(() => { for (const v of [1, 0, 1]) document.querySelector(`#mp-vis button[data-v="${v}"]`).click(); });
    check('press: ...and Public again: public', await until(a, () => NET.pub && document.getElementById('mp-left').hidden));
    await open(b); await until(b, () => document.querySelectorAll('#og-list .og-row').length === 1);
    slow(); await b.dblclick('#og-list .og-join'); await shot(b, 'joining-1600');
    check('press: a double click on Join: it says Joining…, and the others wait', await b.evaluate(() => { const j = document.querySelector('#og-list .og-join'); return j.textContent === 'Joining…' && j.getAttribute('aria-disabled') === 'true' && document.getElementById('mp-host').getAttribute('aria-disabled') === 'true' && document.getElementById('mp-host').textContent === 'Host a game'; }), await b.evaluate(() => [document.querySelector('#og-list .og-join').outerHTML, NET.state]));
    await b.evaluate(() => { onlineJoin(ON.rows.keys().next().value); document.getElementById('mp-code').value = 'ABCDE'; document.getElementById('mp-join').click(); document.getElementById('mp-host').click(); });
    await b.waitForTimeout(500); go();
    check('press: one press, one line and one seat', await until(b, () => NET.state === 'lobby' && !document.getElementById('mp-lobby').hidden) && W.tries.size === 1 && seats(code) === 2, [W.tries.size, seats(code)]);
    check('press: the host sees two, nobody away', await until(a, () => NET.seats.length === 2 && NET.seats.every((s) => s.on)), await a.evaluate(() => NET.seats));
    await b.click('#mp-leave'); await until(b, () => document.querySelectorAll('#og-list .og-row').length === 1);
    check('press: back at the list, Join is Join again', await b.evaluate(() => [...document.querySelectorAll('#og-list .og-join, #mp-join')].every((x) => x.textContent === 'Join' && !x.hasAttribute('aria-disabled'))));
    slow(); await b.click('#og-list .og-join'); await b.click('#mp-back'); go(); // (Back while it's under way)
    check('press: Back while joining leaves no empty seat', await until(a, () => NET.seats.length === 1) && (await b.waitForTimeout(3000), seats(code) === 1), [seats(code), await a.evaluate(() => NET.seats)]);
    check('press: ...so the game is on the list for the next one', await b.evaluate(() => NET.state === 'off' && document.getElementById('screen-mp').hidden) && (await open(b), await until(b, () => document.querySelectorAll('#og-list .og-row').length === 1)));
    // Somebody comes while the host is in Change settings.
    await a.click('#mp-placeseg button[data-v="4"]'); await a.click('#mp-settings'); await until(a, () => document.getElementById('screen-mp').hidden);
    check('press: the settings\' labels fit', await a.evaluate(() => ['m-l-diff', 'm-l-style'].every((k) => { const e = document.getElementById(k); return e.scrollWidth <= e.clientWidth + 1; })), await a.evaluate(() => ['m-l-diff', 'm-l-style'].map((k) => { const e = document.getElementById(k); return [e.textContent, e.scrollWidth, e.clientWidth]; })));
    // (looked at in the page the moment it shows: it stays seven seconds, and a busy computer may take longer to look from here)
    await a.evaluate(() => {
      const e = document.getElementById('mp-note'); window.noted = null;
      new MutationObserver(() => {
        if (e.hidden || window.noted) return;
        const r = e.getBoundingClientRect(); e.style.pointerEvents = 'auto'; const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); e.style.pointerEvents = '';
        window.noted = { text: e.innerText.trim(), over: e.contains(top) && r.top >= 0 && r.right <= innerWidth };
      }).observe(e, { attributes: true, attributeFilter: ['hidden'] });
    });
    await b.click('#og-list .og-join');
    check('press: someone joins while the host changes the settings: a line on top says who', await until(a, () => !!window.noted) && await a.evaluate(() => window.noted.text === 'Bo joined your game' && window.noted.over), await a.evaluate(() => window.noted));
    const hold = (ms) => a.evaluate((ms) => { onlineNote('Bo', 'joined your game'); ON.noteTill = Date.now() + ms; }, ms); // (a picture takes a busy computer longer than the line stays)
    await hold(60e3); await shot(a, 'joined-1600'); await a.setViewportSize({ width: 1280, height: 720 }); await shot(a, 'joined-1280'); await hold(1000); await a.setViewportSize({ width: 1600, height: 900 });
    check('press: ...and goes by itself', await until(a, () => document.getElementById('mp-note').hidden, null, 20000));
    await a.click('#m-new'); await until(a, () => !document.getElementById('mp-lobby').hidden && !document.getElementById('screen-mp').hidden);
    // Ready, and the game changes under it.
    await b.click('#mp-ready'); await until(a, () => NET.seats[1].ready);
    check('press: Ready, and nothing changed: Ready it stays', await until(b, () => mpMe().ready && !ON.again) && (await b.waitForTimeout(1000), await b.evaluate(() => mpMe().ready)));
    const other = await a.evaluate(() => SHAPE_PRESETS.findIndex((s, k) => k !== UI.menu.shape && maxPlayers(k) >= 2 && shapeLive(k)));
    await a.evaluate((k) => { UI.menu.shape = k; mpSendSettings(); renderLobby(); }, other);
    check('press: the host changes the map: Ready goes off, and the guest is told why', await until(b, () => !mpMe().ready && /The game has changed: look it over, then tap Ready again/.test(document.getElementById('mp-lmsg').textContent)) && await until(a, () => !NET.seats[1].ready && !/Everyone is ready/.test(document.getElementById('screen-mp').innerText)), await txt(b, '#mp-lmsg'));
    await shot(b, 'changed-1600');
    await b.click('#mp-ready'); check('press: ...and Ready again', await until(a, () => NET.seats[1].ready) && await until(b, () => !/has changed/.test(document.getElementById('mp-lmsg').textContent)), await txt(b, '#mp-lmsg'));
    await a.evaluate(() => { UI.menu.mode = 'colony'; mpSendSettings(); renderLobby(); });
    check('press: ...nor for another mode', await until(a, () => !NET.seats[1].ready)); await a.evaluate(() => { UI.menu.mode = 'versus'; mpSendSettings(); renderLobby(); });
    // Off the list: the code is out.
    await a.click('#mp-vis button[data-v="0"]');
    check('press: private again: people may still have the code', await until(a, () => /Private again\. People who saw it on the list may still have its code(, so it lets nobody new in)?: a new game gets a new one/.test((document.getElementById('mp-left').offsetParent && document.getElementById('mp-left').textContent) || '') && document.getElementById('mp-left-pub').hidden), await txt(a, '#mp-left'));
    await shot(a, 'private-again-1600'); await a.click('#mp-left-x'); check('press: ...and closed', await a.evaluate(() => document.getElementById('mp-left').hidden));
    // (a relay that shuts a game off the list says so: the code lets nobody new in till the host says)
    const left = (x) => a.evaluate((x) => { if (x) netIn(JSON.stringify({ t: 'lobby', code: NET.code, host: NET.host, started: false, seats: NET.seats, pub: false, settings: NET.settings, ...x })); const e = document.getElementById('mp-left'), b = document.getElementById('mp-left-code'); return [e.offsetParent ? document.getElementById('mp-left-t').textContent : '', !!b.offsetParent, document.getElementById('mp-vis').textContent]; }, x);
    await left({ shut: true }); await a.click('#mp-vis button[data-v="0"]'); let L = await left();
    check('press: shut: Private pressed again says so, with a button to let people in', /so it lets nobody new in/.test(L[0]) && L[1] && /Nobody new gets in/.test(await txt(a, '#mp-vis')), L); await shot(a, 'shut-1600'); await a.click('#mp-left-x');
    await a.evaluate(() => { window.said = []; window.raw = netRaw; netRaw = (x) => { said.push(x); return true; }; }); await a.click('#mp-share'); await a.click('#mp-left-code');
    check('press: ...so does copying the invite; the button asks the relay to open it', (await a.evaluate(() => { netRaw = window.raw; return said.filter((x) => /public/.test(x)).join(); })) === '{"t":"public","on":false,"code":true}');
    L = await left({}); check('press: ...and open, it says the rest', /still have its code: a new game/.test(L[0]) && !L[1] && /Only people with the code/.test(L[2]), L); // (the word and the look in one go: the real relay behind it still says shut)
    await a.click('#mp-left-x');
    check('press: guests aren\'t told how to run it', await b.evaluate(() => document.getElementById('mp-left').hidden));
    // The next host's game under a Ready.
    await a.click('#mp-vis button[data-v="1"]'); await until(a, () => NET.pub); await open(c); await until(c, () => document.querySelectorAll('#og-list .og-row').length === 1); await c.click('#og-list .og-join'); await until(c, () => NET.state === 'lobby' && NET.seats.length === 3);
    await c.click('#mp-ready'); await until(b, () => (NET.seats.find((s) => s.name === 'Cy') || {}).ready);
    await a.evaluate(() => mpLeaveLobby());
    check('press: the host leaves: the next one is told the planet and rules are theirs', await until(b, () => NET.seat === NET.host && /you're the host now, and the planet and rules are now yours/.test((document.getElementById('mp-left').offsetParent && document.getElementById('mp-left').textContent) || '')), await txt(b, '#mp-left'));
    await b.evaluate(() => netIn(JSON.stringify({ t: 'lobby', code: NET.code, host: NET.host, started: false, seats: NET.seats, pub: false, shut: true, settings: NET.settings })));
    check('press: ...with a relay that shuts it: two ways to let people in', await b.evaluate(() => /private again, and its code lets nobody new in/.test(document.getElementById('mp-left-t').textContent) && ['mp-left-pub', 'mp-left-code'].every((k) => document.getElementById(k).offsetParent))); await shot(b, 'left-shut-1600'); await b.setViewportSize({ width: 1280, height: 720 }); await shot(b, 'left-shut-1280'); await b.setViewportSize({ width: 1600, height: 900 });
    check('press: ...and a Ready said to the last one doesn\'t count', await until(b, () => NET.seats.some((s) => s.name === 'Cy' && !s.ready)) && await until(c, () => /has changed/.test(document.getElementById('mp-lmsg').textContent)), await txt(c, '#mp-lmsg'));
    // A click on a card, a colour or a name in the chat while the lobby is made again under it.
    const under = async (p, sel, stir, done) => {
      for (let k = 0; ; k++) {
        const r = await p.locator(sel).first().boundingBox(), t = Date.now(); await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
        await p.mouse.down(); await stir(); await p.waitForTimeout(700); await p.mouse.up();
        const ms = Date.now() - t, ok = await until(p, done, null, 8000); if (ok || ms < 3500 || k > 4) return ok; // (a press held for more than 4 s counts for nothing (PRESS_MAX, js/ui.js): a busy computer. Again)
      }
    };
    check('press: a click on Mute lasts through a redraw', await under(b, '#mp-players [data-mute]', () => c.evaluate(() => document.getElementById('mp-ready').click()), () => P3.muted.size === 1), await b.evaluate(() => [...P3.muted]));
    check('press: ...and the redraw isn\'t lost', await until(b, () => NET.seats.some((s) => s.name === 'Cy' && s.ready) && /Ready/.test([...document.querySelectorAll('#mp-players li[data-seat]')].find((x) => /Cy/.test(x.textContent)).textContent)));
    await b.evaluate(() => { for (const k of [...P3.muted.keys()]) onlineMute(k); }); await c.evaluate(() => chatSend('one')); await until(b, () => /one/.test(document.getElementById('mp-chatlog').textContent));
    check('press: a click on a name in the chat, as another line comes in', await under(b, '#mp-chatlog .chat-who[data-mute]', () => c.evaluate(() => chatSend('two')), () => P3.muted.size === 1), await txt(b, '#mp-chatlog'));
    await b.evaluate(() => { for (const k of [...P3.muted.keys()]) onlineMute(k); });
    check('press: ...and a colour, as someone presses Ready', await under(b, '#mp-colors button[data-c="2"]', () => c.evaluate(() => document.getElementById('mp-ready').click()), () => mpMe().color !== undefined && mpMe().color !== null && mpMe().color >= 0), await b.evaluate(() => mpMe()));
    // A host with a changed page leaves parts of the settings out: a guest's page has a usual one for each.
    const bad = await c.evaluate(() => {
      const st = NET.settings, L = (x) => netIn(JSON.stringify({ t: 'lobby', code: NET.code, host: NET.host, started: false, seats: NET.seats, pub: NET.pub, settings: x })), out = [];
      for (const k of [...Object.keys(st).map((k) => [k]), ['diff', 'size', 'rough', 'rich'], Object.keys(st)]) { const x = { ...st }; for (const q of k) delete x[q]; try { L(x); if (document.querySelectorAll('#mp-players li').length < 2 || /undefined|NaN/.test(document.getElementById('mp-lobby').innerText)) out.push([k.join(), document.getElementById('mp-lobby').innerText.match(/.{0,20}(undefined|NaN).{0,20}/)]); } catch (e) { out.push([k.join(), e.message]); } }
      L(st); return out;
    });
    check('press: settings with parts missing: the lobby stands', !bad.length, bad);
    for (const p of [a, b, c]) await p.close0();
  }

  if (want('line')) {
    fresh();
    const small = { w: 1280, h: 720 }, [a, b, c] = await Promise.all([page('Ada', small), page('Bo', small), page('Cy', small)]);
    const said = (p) => txt(p, '#mp-lmsg'), seat = (p) => p.evaluate(() => [NET.state, NET.seat, NET.host, NET.seats.length, document.getElementById('mp-msg').textContent]);
    // The Global War on the list, in the lobby's own words.
    const world = await a.evaluate(() => SHAPE_PRESETS.findIndex((s) => s.world)), code = await hostGame(a, true, { shape: world });
    await open(c); await until(c, () => document.querySelectorAll('#og-list .og-row').length === 1);
    const row = (await rows(c))[0] || '', facts = await a.evaluate(() => [document.getElementById('mp-pl-sub').textContent, document.getElementById('mp-facts').textContent]);
    check('line: the list says Global War, the whole planet, as the lobby does', /The whole planet/.test(row) && /Global War/.test(row) && !/The Rust|Versus/i.test(row) && /The whole planet/.test(facts[0]) && /Global War/.test(facts[1]), [row, facts]);
    await shot(c, 'list-globalwar-1280');
    // A message there, two lines long, and nothing half out of sight under it.
    const under = await c.evaluate(() => { mpMsg(MP_ERRORS.removed); const side = document.querySelector('.mp-side'), h = side.querySelector('.hint'), r = side.getBoundingClientRect(); const x = [h.offsetParent ? h.getBoundingClientRect().bottom - r.bottom : 0, side.scrollHeight - side.clientHeight]; mpMsg(''); return [...x, !!h.offsetParent]; });
    check('line: a message on the Multiplayer screen pushes nothing half out of view', under[0] < 1 && under[1] < 2, under);
    // Co-op picked with Titanium still on, and nobody else in yet: a co-op game has none.
    const titan = await a.evaluate(() => [0, 1].map((coop) => { Object.assign(UI.menu, { shape: 0, titan: 1, coop }); const st = mpMenuSettings(false); return [/Titanium/.test(st.sum), !!st.advanced]; }));
    check('line: Titanium is in the lobby\'s words, but not for a host who picked Co-op, alone or not', titan.join('|') === 'true,true|false,false', titan); await a.evaluate(() => { Object.assign(UI.menu, { titan: 0, coop: 0 }); });
    // Done pressed twice: the second one lands where Start is.
    await a.evaluate(() => { UI.menu.shape = 0; mpSendSettings(); renderLobby(); }); await open(b); await until(b, () => document.querySelectorAll('#og-list .og-row').length === 1); await b.click('#og-list .og-join');
    await until(b, () => NET.state === 'lobby' && NET.seats.length === 2); await b.click('#mp-ready'); await until(a, () => NET.seats.length === 2 && NET.seats[1].ready);
    const other = await a.evaluate(() => SHAPE_PRESETS.findIndex((s, k) => k !== UI.menu.shape && !s.world && maxPlayers(k) >= 2 && shapeLive(k)));
    await a.click('#mp-settings'); await until(a, () => document.getElementById('screen-mp').hidden); await a.evaluate((k) => { UI.menu.shape = k; }, other);
    await a.dblclick('#m-new'); await a.waitForTimeout(2500);
    check('line: Done pressed twice: back in the lobby, and nothing has started', await a.evaluate(() => NET.state === 'lobby' && !document.getElementById('mp-lobby').hidden && !LAUNCH.on) && !W.room(code).started, await seat(a));
    if (W.room(code).started) throw new Error('started: the rest of this part needs the lobby');
    await until(a, () => !NET.seats[1].ready); await b.click('#mp-ready'); await until(a, () => NET.seats[1].ready);
    await a.evaluate(() => { UI.menu.shape = 0; mpSendSettings(); renderLobby(); document.getElementById('mp-start').click(); }); await a.waitForTimeout(1500);
    check('line: Start straight after a change waits for the others, whose Ready was for the game before it', !W.room(code).started && /isn't ready yet|Waiting for Bo to be ready/.test(await said(a)), await said(a));
    if (W.room(code).started) throw new Error('started: the rest of this part needs the lobby');
    await b.click('#mp-ready'); check('line: ...and Ready again, it is as ever', await until(a, () => NET.seats[1].ready && /Everyone is ready/.test(document.getElementById('mp-lmsg').textContent)), await said(a));
    // Private again: the code lets nobody in, and Share doesn't give it out.
    await a.click('#mp-vis button[data-v="0"]'); await until(a, () => NET.shut);
    const cut = () => a.evaluate(() => { const s = document.getElementById('mp-scen'); return [s.scrollHeight - s.clientHeight, !!document.getElementById('mp-left').offsetParent]; }), under2 = await cut();
    check('line: with the banner up nothing in the scenario panel is cut off', under2[0] < 2 && under2[1], under2); await shot(a, 'shut-1280');
    await a.click('#mp-left-x'); await a.click('#mp-share'); await a.waitForTimeout(500);
    check('line: Share while the code lets nobody in says so, with the button that does', /lets nobody new in/.test(await said(a)) && !/Copied|link/.test(await said(a)) && await a.evaluate(() => !!document.getElementById('mp-left-code').offsetParent), await said(a)); await shot(a, 'share-shut-1280');
    await b.click('#mp-share'); await b.waitForTimeout(500);
    check('line: ...a guest\'s Share too, and who can change it', /lets nobody new in/.test(await said(b)) && /host/.test(await said(b)) && !/Copied|link/.test(await said(b)), await said(b));
    await a.click('#mp-left-code'); await until(a, () => !NET.shut); await a.click('#mp-share'); await a.waitForTimeout(500);
    check('line: let in, it gives the code and the link', /Copied|link/.test(await said(a)), await said(a));
    // A third one in by the code, and public again: Places shows three, and nobody's Ready is off for it.
    await c.fill('#mp-code', code); await c.click('#mp-join'); await until(a, () => NET.seats.length === 3); if (!(await b.evaluate(() => mpMe().ready))) await b.click('#mp-ready'); await until(a, () => NET.seats.some((s) => s.ready));
    await a.click('#mp-vis button[data-v="1"]'); await until(a, () => NET.pub); await a.evaluate(() => renderLobby()); await a.waitForTimeout(800);
    const three = await a.evaluate(() => [[...document.querySelectorAll('#mp-placeseg .on')].map((x) => x.dataset.v).join(), NET.seats.map((s) => !!s.ready).join(), document.querySelector('#mp-vis [data-v="1"] small').textContent]);
    check('line: private, a third one in by the code, and public again: Places says 3, with Ready as it was', three[0] === '3' && /true/.test(three[1]) && /^Full/.test(three[2]), three); await shot(a, 'three-1280');
    await c.click('#mp-leave'); await until(a, () => NET.seats.length === 2);
    // The guest's line drops.
    b.cut();
    check('line: a guest whose line drops is told, and Ready waits', await until(b, () => /^Reconnecting/.test(document.getElementById('mp-lmsg').textContent) && document.getElementById('mp-ready').disabled, null, 20000), await said(b)); await shot(b, 'reconnecting-1280');
    check('line: the host of a game for two, with nobody else to come in: waiting for them, and not "on the list"', await until(a, () => /Bo.*connection dropped/.test(document.getElementById('mp-lmsg').textContent) && !/list of open games|On the list/.test(document.getElementById('mp-lobby').innerText), null, 20000), await said(a));
    b.mend(); check('line: back, all as before', await until(b, () => NET.ws && !NET.downAt && !document.getElementById('mp-ready').disabled && !/Reconnecting/.test(document.getElementById('mp-lmsg').textContent)) && await until(a, () => NET.seats.every((s) => s.on)), [await said(b), await seat(a)]);
    if (!(await b.evaluate(() => mpMe().ready))) await b.click('#mp-ready');
    await until(a, () => NET.seats[1].ready && !document.getElementById('mp-start').disabled);
    // The host's, for longer than a seat is kept in a public game.
    a.cut();
    check('line: a host whose line drops is told, and Start waits', await until(a, () => /^Reconnecting/.test(document.getElementById('mp-lmsg').textContent) && document.getElementById('mp-start').disabled, null, 20000), [await said(a), await a.evaluate(() => document.getElementById('mp-start').disabled)]);
    check('line: the guest hears that, not that a game of his is on the list', await until(b, () => /The host's connection dropped: waiting for them to come back/.test(document.getElementById('mp-lmsg').textContent) && !/list of open games|On the list/.test(document.getElementById('mp-lobby').innerText), null, 20000), await said(b)); await shot(b, 'host-dropped-1280');
    check('line: half a minute later the game is his', await until(b, () => NET.host === NET.seat && NET.shut, null, 60000), await seat(b));
    check('line: ...and he is told that the host has left', await until(b, () => /^The host has left: you're the host now, and the planet/.test(document.getElementById('mp-left-t').textContent) && !!document.getElementById('mp-left').offsetParent, null, 20000), await txt(b, '#mp-left-t'));
    a.mend(); check('line: and she is let back into it', await until(a, () => NET.state === 'lobby' && NET.seat !== NET.host && NET.seats.length === 2 && !NET.downAt, null, 30000), await seat(a));
    check('line: ...and he is no longer told that she has left, only that the game is his', await until(b, () => /^You're the host now, and the planet/.test(document.getElementById('mp-left-t').textContent) && !!document.getElementById('mp-left').offsetParent, null, 20000), await txt(b, '#mp-left-t'));
    check('line: ...with her Ready to press', await a.evaluate(() => !document.getElementById('mp-ready').disabled && document.getElementById('mp-start').hidden));
    // The number and the list, after several drops in a row (the next try would be minutes away).
    c.cut(); await until(c, () => !ON.got, null, 30000); const far = () => c.evaluate(() => { ON.tries = 4; ON.next = Date.now() + 600e3; ON.since = Date.now() - 11e3; });
    await c.click('#mp-back'); await far(); c.mend(); await c.waitForTimeout(2500); const before = await c.evaluate(() => ON.got); await open(c);
    check('line: the list and the number are back when the Multiplayer screen is opened', !before && await until(c, () => ON.got && !document.getElementById('mp-open').hidden && !document.getElementById('mp-online').hidden, null, 15000), [before, await c.evaluate(() => [ON.got, ON.tries, ON.next - Date.now()])]);
    c.cut(); await until(c, () => !ON.got, null, 30000); await far(); await c.evaluate(() => { ON.since = Date.now(); }); c.mend(); await c.evaluate(() => { mpView('connect'); mpView('connect'); }); await c.waitForTimeout(2500);
    check('line: ...but not over and over', await c.evaluate(() => !ON.got && !ON.ws)); await far();
    await c.click('#mp-host'); check('line: ...and when a room is made', await until(c, () => NET.state === 'lobby' && ON.got, null, 20000), await c.evaluate(() => [NET.state, ON.got])); await c.evaluate(() => mpLeaveLobby());
    // Pause in the game: the menu's button says what it does now.
    await a.click('#mp-ready'); await until(b, () => NET.seats.every((s) => s.ready || s.seat === NET.host)); await b.waitForTimeout(1200); await b.click('#mp-start');
    const inGame = await Promise.all([a, b].map((p) => until(p, () => UI.inGame && MP.on && MP.turn > MP.t0 + 5, null, 300000))); check('line: they play', inGame.every(Boolean), inGame);
    await a.evaluate(() => { document.getElementById('screen-brief') && (document.getElementById('screen-brief').hidden = true); document.getElementById('btn-pause').click(); });
    const word = (p, on) => until(p, (on) => document.getElementById('p-mppause').textContent === (on ? 'Resume the game for everyone' : 'Pause the game for everyone') && MP.paused === on, on, 20000);
    await a.evaluate(() => document.getElementById('p-mppause').click()); check('line: paused: the open menu says Resume', await word(a, true), await txt(a, '#p-mppause'));
    await b.evaluate(() => mpPause(false)); check('line: the other one resumes: it says Pause again', await word(a, false), await txt(a, '#p-mppause'));
    // The end, and a new game of one's own, for the one who was player two.
    check('line: she is player two now', await a.evaluate(() => ME === 1 && MP.me === 1));
    await a.evaluate(() => { document.getElementById('screen-pause').hidden = true; act('surrender', []); });
    check('line: she gives up: the end screen', await until(a, () => S.winner >= 0 && !document.getElementById('screen-over').hidden, null, 120000));
    await a.evaluate(() => document.getElementById('o-new').click()); await until(a, () => !MP.on && UI.inGame && S.winner < 0 && S.tick > 0, null, 120000);
    const own = await a.evaluate(() => ({ ME, ai: S.players.map((P) => !!P.ai), mine: getE(S.players[ME].lander).owner })); check('line: New game there is hers to play: she has the colony nobody else runs', own.ME === 0 && !own.ai[own.ME] && own.ai[1] === true, own);
    for (const p of [a, b, c]) await p.close0();
  }

  if (want('twice')) {
    fresh();
    const small = { w: 1280, h: 720 }, [a, b] = await Promise.all([page('Ada', small), page('Bo', small)]);
    const said = (p) => txt(p, '#mp-lmsg'), code = await hostGame(a, true), room = () => W.room(code), seat = (p) => p.evaluate(() => [NET.state, NET.seat, NET.host, NET.seats.length]);
    const join = async (p) => { await open(p); await p.fill('#mp-code', code); await p.click('#mp-join'); return until(p, () => NET.state === 'lobby' && !!NET.settings); };
    await join(b); await b.click('#mp-ready'); await until(a, () => NET.seats.length === 2 && NET.seats[1].ready);
    await a.click('#mp-share'); await a.waitForTimeout(500);
    check('twice: Share in a public game with every place taken: no link that would be refused, and what to do', /^Not copied/.test(await said(a)) && /Places/.test(await said(a)), await said(a));
    await b.click('#mp-share'); await b.waitForTimeout(500); check('twice: ...nor for a guest', /^Not copied/.test(await said(b)), await said(b));
    // Two presses 120 ms apart, on a page that takes two seconds over the first one.
    await a.evaluate(() => { const was = openMulti; openMulti = () => { was(); for (const t = performance.now(); performance.now() - t < 2000;); }; });
    const cdp = await a.context().newCDPSession(a), twice = async (sel) => {
      const r = await a.locator(sel).boundingBox(), at = { x: r.x + r.width / 2, y: r.y + r.height / 2, button: 'left' }, sent = [];
      await a.mouse.move(at.x, at.y);
      for (const n of [1, 2]) { for (const type of ['mousePressed', 'mouseReleased']) sent.push(cdp.send('Input.dispatchMouseEvent', { type, ...at, clickCount: n })); await new Promise((r) => setTimeout(r, 120)); }
      await Promise.all(sent); await a.waitForTimeout(1500);
    };
    const setup = async () => { await a.click('#mp-settings'); await until(a, () => document.getElementById('screen-mp').hidden); };
    await setup(); await twice('#m-new');
    check('twice: Done pressed twice on a slow page: back in the lobby, nothing has started', await a.evaluate(() => NET.state === 'lobby' && !document.getElementById('mp-lobby').hidden && !LAUNCH.on) && !room().started, await seat(a));
    if (room().started) throw new Error('started: the rest of this part needs the lobby');
    await setup(); await twice('#m-back');
    check('twice: Back pressed twice there: still the host of the game', await a.evaluate(() => NET.state === 'lobby' && NET.seat === NET.host && !document.getElementById('mp-lobby').hidden && !document.getElementById('screen-mp').hidden) && room().seats.filter(Boolean).length === 2, await seat(a));
    if (await a.evaluate(() => NET.state !== 'lobby')) throw new Error('out of the lobby: the rest of this part needs it');
    // Ready, left, and in again: nothing has changed.
    if (!(await b.evaluate(() => mpMe().ready))) await b.click('#mp-ready'); await until(b, () => mpMe().ready); await b.click('#mp-leave'); await until(a, () => NET.seats.length === 1); await join(b); await b.waitForTimeout(700);
    check('twice: Ready, Leave and in again: not "the game has changed"', !/has changed/.test(await said(b)), await said(b));
    await b.click('#mp-ready'); await until(b, () => mpMe().ready); b.cut(); await until(a, () => NET.seats.length === 1, null, 90000); b.mend(); await until(b, () => NET.state === 'lobby' && !NET.downAt && !mpMe().ready, null, 40000); await b.waitForTimeout(700);
    check('twice: ...nor after a line that was down for longer than the seat is kept', !/has changed/.test(await said(b)) && !(await b.evaluate(() => mpMe().ready)), await said(b));
    await b.click('#mp-ready'); await until(b, () => mpMe().ready); b.cut(); await until(a, () => NET.seats.length === 1, null, 90000);
    await a.evaluate(() => { UI.menu.size[UI.menu.mode] = NET.settings.size === 2 ? 0 : 2; mpSendSettings(); renderLobby(); }); b.mend(); await until(b, () => NET.state === 'lobby' && !NET.downAt && !mpMe().ready, null, 40000);
    check('twice: ...but told if it has', await until(b, () => /has changed/.test(document.getElementById('mp-lmsg').textContent)), await said(b));
    // Off the list with nobody in it: how people get in now.
    await b.click('#mp-leave'); await until(a, () => NET.seats.length === 1); await a.click('#mp-vis button[data-v="0"]'); await until(a, () => NET.shut); await a.waitForTimeout(500);
    check('twice: private again, alone: the line names the button that lets people in', /Let people in with the code/.test(await said(a)) && !/press Private/.test(await said(a)) && await a.evaluate(() => !!document.getElementById('mp-left-code').offsetParent), await said(a));
    await a.click('#mp-left-x'); await a.waitForTimeout(500); const shut = await said(a); await a.click('#mp-vis button[data-v="0"]');
    check('twice: ...and Private, once the word with that button is closed', /press Private/.test(shut) && await a.evaluate(() => !!document.getElementById('mp-left-code').offsetParent), shut);
    await a.click('#mp-left-code'); await until(a, () => !NET.shut); await a.click('#mp-vis button[data-v="1"]'); await until(a, () => NET.pub); await join(b);
    // The host away for longer than the game waits for one.
    a.cut(); await until(b, () => NET.host === NET.seat, null, 60000); a.mend(); await until(a, () => NET.state === 'lobby' && NET.seat !== NET.host && NET.seats.length === 2 && !NET.downAt, null, 40000);
    const told = await until(a, () => { const e = document.getElementById('mp-left'); return e.offsetParent && /Bo is the host now/.test(e.textContent) && !document.getElementById('mp-left-pub').offsetParent && !document.getElementById('mp-left-code').offsetParent; }, null, 5000);
    check('twice: a host back too late is told whose game it is now', told, await txt(a, '#mp-left')); await shot(a, 'host-back-1280');
    if (told) { await a.click('#mp-left-x'); check('twice: ...and closes it', await a.evaluate(() => document.getElementById('mp-left').hidden)); }
    // A game, and its first restore point.
    const behind = await b.evaluate(() => { if (S) S.time = 400; return !!S; }); // (the world behind the menu has run for a while)
    await a.click('#mp-ready'); await until(b, () => NET.seats.every((s) => s.ready || s.seat === NET.host)); await b.waitForTimeout(1200); await b.click('#mp-start');
    const inGame = await Promise.all([a, b].map((p) => until(p, () => UI.inGame && MP.on && MP.turn > MP.t0 + 5, null, 300000))); check('twice: they play', inGame.every(Boolean), inGame);
    check('twice: the first restore point is due after a minute', behind && await b.evaluate(() => mpIsHost() && MPR.next === 60), [behind, await b.evaluate(() => [mpIsHost(), MPR.next])]);
    // The host asks to go back while the other one is at another tab, and the computer has their colony.
    await a.evaluate(() => { window.mpFrame0 = mpFrame; mpFrame = () => {}; }); // (no frames there: the game stands still, the line is fine)
    check('twice: she looks at another tab: the computer has her colony', await until(b, () => mpAINow(1 - MP.me), null, 240000), await b.evaluate(() => [MP.turn, MP.waitFor, MP.stalled]));
    await b.evaluate(() => { window.toasts = []; const was = toast; toast = (t, ...x) => { toasts.push(t); return was(t, ...x); }; mpRollAsk(serializeGame(), S.time); });
    check('twice: asking to go back says why it can\'t be just now', await until(b, () => toasts.some((t) => /can’t go back right now/.test(t)), null, 15000) && await b.evaluate(() => !MP.vote && MP.epoch === 0), await b.evaluate(() => [toasts, !!MP.vote, MP.epoch]));
    // The line to the list goes quiet, and nobody says so.
    const c = await page('Cy', small); await open(c); await until(c, () => ON.got); c.deaf = true; const t0 = Date.now();
    await c.evaluate(() => { ON.pingAt -= 20e3; });
    const gone = await until(c, () => !ON.got && document.getElementById('mp-online').offsetParent && /trying again/.test(document.getElementById('mp-online').textContent), null, 60000), t1 = Date.now();
    check('twice: a line that goes quiet: within the minute the screen says the list can\'t be reached', gone, [await txt(c, '#mp-online'), t1 - t0]); await shot(c, 'list-lost-1280');
    await c.waitForTimeout(20000); c.deaf = false; const t2 = Date.now();
    check('twice: ...and it is back within 45 seconds of the line', await until(c, () => ON.got && !document.getElementById('mp-open').hidden, null, 45000), [Date.now() - t2, await c.evaluate(() => [ON.tries, ON.next - Date.now(), ON.ws && ON.ws.readyState])]);
    for (const p of [a, b, c]) await p.close0();
  }

  if (want('rest')) {
    fresh();
    const [a, b] = await Promise.all([page('Ada'), page('Bo')]), code = await hostGame(a, false, { size: 0 });
    await open(b); await b.fill('#mp-code', code); await b.click('#mp-join'); await until(b, () => NET.state === 'lobby'); await b.click('#mp-ready'); await until(a, () => NET.seats.length === 2 && NET.seats[1].ready);
    await a.click('#mp-start');
    const begun = await Promise.all([a, b].map((p) => until(p, () => UI.inGame && MP.on && MP.turn > MP.t0 + 5, null, 300000)));
    check('rest: two in a game', begun.every(Boolean), begun);
    const still = (p, ms) => p.evaluate((ms) => { NET.heard -= ms; if (MP.paused) MP.pausedAt -= ms; if (NET.overAt) NET.overAt -= ms; }, ms), bare = (p) => p.evaluate(() => netPingText() === '{"t":"ping"}');
    // Bo's line goes; Ada pauses; it stands for two minutes and the room sleeps.
    await b.evaluate(() => { S.groups = { 1: [1] }; window.wasReconnect = netWait; netWait = () => 1e9; const w = NET.ws; w.close(); w.onclose({}); });
    await until(a, () => !NET.seats[1].on); await a.waitForTimeout(3000); await a.evaluate(() => mpPause(true)); await until(a, () => MP.paused);
    check('rest: paused with someone away: awake at first', !(await bare(a)));
    await still(a, 121e3); check('rest: ...then the room may sleep', await bare(a));
    await a.waitForTimeout(500); await W.sleepRoom(code);
    const turn = await a.evaluate(() => MP.turn);
    await b.evaluate(() => { NET.heard -= 200e3; netWait = window.wasReconnect; netOpen(); });
    check('rest: back, with the game as it stands, still paused', await until(b, (t) => MP.on && !MPJ.on && MP.paused && MP.turn === t, turn, 90000), await b.evaluate(() => [NET.state, MP.on, MPJ.on, MP.paused, MP.turn, NET.lost]));
    check('rest: ...and the one who waited knows; the other one\'s control groups are still theirs', await until(a, () => NET.seats.every((s) => s.on)) && await b.evaluate(() => !!S.groups && '1' in S.groups), await b.evaluate(() => S.groups));
    await b.evaluate(() => mpPause(false));
    const on = await Promise.all([a, b].map((p) => until(p, (t) => !MP.paused && MP.turn > t + 40 && !mpAINow(0) && !mpAINow(1), turn, 180000)));
    check('rest: on again, both their own, in step', on.every(Boolean) && (await Promise.all([a, b].map((p) => p.evaluate(() => MP.desyncs)))).every((n) => n === 0), [on, await a.evaluate(() => [MP.turn, MP.desyncs])]);
    // The end screen left open, on both.
    await b.evaluate(() => act('surrender', [ME]));
    check('rest: it ends', (await Promise.all([a, b].map((p) => until(p, () => S.winner >= 0, null, 120000)))).every(Boolean));
    for (const p of [a, b]) await p.evaluate(() => netPingText()); check('rest: the end screen: awake at first', !(await bare(a)));
    for (const p of [a, b]) await still(p, 121e3); check('rest: ...then the room may sleep, on both', await bare(a) && await bare(b));
    await b.close0(); await until(a, () => !NET.seats[1].on); check('rest: ...and with one page closed', await bare(a));
    await a.close0();
  }

  if (want('stop')) {
    fresh();
    const [a, b] = await Promise.all([page('Ada'), page('Bo', { w: 1280, h: 720 })]);
    await hostGame(a, true); await open(b); await until(b, () => document.querySelectorAll('#og-list .og-row').length === 1); await b.click('#og-list .og-join');
    await until(b, () => NET.state === 'lobby' && !!NET.settings); await b.click('#mp-ready'); await until(a, () => NET.seats.every((x) => x.ready || x.seat === NET.seat)); await a.click('#mp-start');
    const playing = (ps, n) => Promise.all(ps.map((p) => until(p, (n) => UI.inGame && MP.on && !MPJ.on && !mpBroken() && !mpAINow(0) && !mpAINow(1) && MP.turn > n, n, 300000))).then((r) => r.every(Boolean));
    check('stop: a game of two is under way', await playing([a, b], 30));
    await Promise.all([a, b].map((p) => p.evaluate(() => { window.said = []; const o = MP.onEvent; MP.onEvent = (k, x) => { said.push(k + ':' + (x && x.p)); return o(k, x); }; })));
    // (from tick T on, a step of the game this page has now throws)
    const breaks = (p, T) => p.evaluate((T) => { const bad = S, step = simStep; window.simStep = (dt) => { if (S === bad && S.tick >= T) throw new Error('a step that fails (this test)'); step(dt); }; }, T);
    const banner = (p) => p.evaluate(() => (document.getElementById('mp-banner').hidden ? '' : document.getElementById('mp-banner-text').textContent));
    await breaks(b, 0);
    check('stop: on one page only: it says that the others play on', await until(b, () => /^An error stopped the game here; the others play on\. Reload the page and choose Rejoin/.test(document.getElementById('mp-banner-text').textContent), null, 10000), await banner(b));
    const t0 = await a.evaluate(() => MP.turn);
    check('stop: ...and they do, the computer in charge of that colony', await until(a, (t) => mpAINow(1) && MP.turn > t + 150, t0, 60000), await a.evaluate(() => [MP.turn, MP.ai]));
    const heard = await Promise.all([a, b].map((p) => p.evaluate(() => said.join(' '))));
    check('stop: ...once: the page that stands still doesn\'t take it back', await a.evaluate(() => mpAINow(1)) && !/rejoin/.test(heard.join(' ')), heard); await shot(b, 'stop-here-1280');
    const back = async () => { await b.goto(base, { waitUntil: 'domcontentloaded', timeout: 300000 }); await b.waitForSelector('#m-rejoin:not([hidden])'); await b.click('#m-rejoin'); };
    await back();
    check('stop: ...reloaded, Rejoin brings it back', await playing([a, b], t0 + 150), await b.evaluate(() => [UI.inGame, MP.on, mpBroken(), MP.turn]));
    // On both, at the same step: a restore point first (one is due each game minute: asked for early here).
    await a.evaluate(() => { MPR.next = 0; }); await until(a, () => MPR.points.length > 0);
    const T = await a.evaluate(() => S.tick + 240); await Promise.all([a, b].map((p) => breaks(p, T)));
    const all = await Promise.all([a, b].map((p) => until(p, () => /^An error stopped the game for everyone/.test(document.getElementById('mp-banner-text').textContent) && !document.getElementById('mp-banner').hidden, null, 120000)));
    check('stop: on both: the banner says so on each, and the host has the button', all.every(Boolean) && await a.evaluate(() => document.getElementById('mp-banner-btn').textContent === 'Ask to go back' && !document.getElementById('mp-banner-btn').hidden), [all, await banner(a), await banner(b)]);
    await back();
    check('stop: ...reloaded meanwhile: given the game as it stopped, stopped too', await until(b, () => UI.inGame && MP.on && !MPJ.on && mpBroken() === 'all' && !mpAINow(1), null, 240000) && /for everyone/.test(await banner(b)), [await banner(b), await b.evaluate(() => [UI.inGame, MP.on, MPJ.on, mpBroken(), MP.ai, S.tick])]); await shot(b, 'stop-all-1280');
    await until(a, () => NET.seats.every((x) => x.on)); await a.click('#mp-banner-btn');
    check('stop: ...asked, they get the card', await until(b, () => !document.getElementById('mp-vote').hidden && !document.getElementById('mp-vote-yes').hidden), await a.evaluate(() => [!!MP.vote, [...document.querySelectorAll('.toast')].map((x) => x.textContent)]));
    await b.click('#mp-vote-yes');
    check('stop: ...agreed: both play on from the restore point', await until(a, () => MP.epoch === 1 && !mpBroken(), null, 60000) && await playing([a, b], 0) && await until(b, (t) => S.tick > t + 60, T, 240000), await Promise.all([a, b].map((p) => p.evaluate(() => [MP.epoch, mpBroken(), S.tick]))));
    check('stop: ...in step', (await Promise.all([a, b].map((p) => p.evaluate(() => MP.desyncs)))).every((x) => !x) && !(await banner(a)));
    // (the steps thrown on purpose are the only errors there may be)
    for (let k = errors.length; k--;) if (/a step that fails \(this test\)/.test(errors[k])) errors.splice(k, 1);
    await a.close0(); await b.close0();
  }

  if (want('away')) {
    fresh();
    const [a, b] = await Promise.all([page('Ada'), page('Bo')]), code = await hostGame(a, false);
    await open(b); await b.fill('#mp-code', code); await b.click('#mp-join'); await until(b, () => NET.state === 'lobby'); await b.click('#mp-ready'); await until(a, () => NET.seats.length === 2 && NET.seats[1].ready);
    await a.click('#mp-start');
    const begun = await Promise.all([a, b].map((p) => until(p, () => UI.inGame && MP.on && MP.turn > MP.t0 + 5, null, 300000)));
    check('away: two in a game', begun.every(Boolean), begun);
    for (const p of [a, b]) await p.evaluate(() => { IDLE.test = true; IDLE.MS = 6000; IDLE.at = Date.now(); });
    let k = 0; const paused = [];
    for (; k < 14; k++) { await b.mouse.move(400 + k * 5, 400); await b.waitForTimeout(800); paused.push(await a.evaluate(() => MP.paused)); }
    check('away: one moves the mouse, the other is gone: it runs on', !paused.includes(true) && await a.evaluate(() => MP.away) && !(await b.evaluate(() => MP.away)), paused);
    check('away: nobody touches it: paused on both screens', (await Promise.all([a, b].map((p) => until(p, () => MP.paused && MP.pausedIdle, null, 90000)))).every(Boolean));
    check('away: ...and it says so', await until(a, () => /nobody has touched the game for 1 minutes?\. Move the mouse/.test(document.getElementById('mp-banner-text').textContent) && !document.getElementById('mp-banner').hidden), await txt(a, '#mp-banner'));
    const turn = await a.evaluate(() => MP.turn); await a.waitForTimeout(4000);
    check('away: it stands still, for as long as nobody comes', await a.evaluate((t) => MP.paused && MP.turn === t, turn));
    for (const p of [a, b]) await p.evaluate(() => { MP.pausedAt -= 121e3; });
    check('away: the pings let the room sleep by then', (await Promise.all([a, b].map((p) => p.evaluate(() => netPingText())))).every((t) => t === '{"t":"ping"}'));
    await W.sleepRoom(code);
    // (from the moment it goes on nobody is idle: on a busy computer six seconds pass before the thirty turns do)
    for (const p of [a, b]) await p.evaluate(() => { const f = MP.onEvent; window.ons = 0; MP.onEvent = (k, x) => { if (k === 'pause' && !x.on) { IDLE.MS = 1e9; window.ons++; } return f(k, x); }; });
    check('away: nobody there, nobody goes on with it', await a.evaluate(() => MP.paused && window.ons === 0));
    await b.keyboard.press('Shift');
    check('away: a key goes on with it, on both', (await Promise.all([a, b].map((p) => until(p, (t) => !MP.paused && MP.turn > t + 30, turn, 120000)))).every(Boolean), await a.evaluate(() => [MP.paused, MP.turn]));
    const end = await Promise.all([a, b].map((p) => p.evaluate(() => [MP.desyncs, MP.snaps, MP.humans.some((q) => mpAINow(q)), NET.state])));
    check('away: in step, nobody dropped', end.every((e) => e[0] === 0 && e[1] === 0 && !e[2] && e[3] === 'game'), end);
    await a.evaluate(() => { IDLE.MS = 1e9; mpPause(true); }); await b.evaluate(() => { IDLE.MS = 1e9; });
    await until(b, () => MP.paused); await b.mouse.move(300, 300); await b.waitForTimeout(1500);
    check('away: a pause somebody made stays, whatever moves', await b.evaluate(() => MP.paused && /^Paused by Ada/.test(document.getElementById('mp-banner-text').textContent)), await txt(b, '#mp-banner'));
    for (const p of [a, b]) await p.close0();
  }

  if (want('rematch')) {
    fresh();
    const [a, b] = await Promise.all([page('Ada'), page('Bo')]);
    const btn = (p) => p.evaluate(() => { const e = document.getElementById('o-rematch'); return document.getElementById('screen-over').hidden || e.hidden ? null : [e.textContent, e.disabled]; });
    const play = async () => {
      await b.evaluate(() => { const r = document.getElementById('mp-ready'); if (r) r.click(); }); await until(a, () => NET.seats.length === 2 && NET.seats.every((s) => s.seat === NET.host || s.ready));
      await a.evaluate(() => mpHostStart()); const on = await until(a, () => MP.on && S && S.time > 1, null, 120000) && await until(b, () => MP.on && S && S.time > 1, null, 120000);
      const g = await a.evaluate(() => { const s = NET.startMsg.settings; return { code: NET.code, seed: S.seed, shape: s.shape, biome: s.biome, look: s.look, size: s.size }; }); await b.evaluate(() => act('surrender', [ME]));
      const over = await until(a, () => !document.getElementById('screen-over').hidden, null, 90000) && await until(b, () => !document.getElementById('screen-over').hidden, null, 90000); return { on, over, ...g };
    };
    const code = await hostGame(a, false, { shapeRnd: 1, biomeRnd: 1, size: { versus: 0, colony: 0 } }); await open(b); await b.fill('#mp-code', code); await b.click('#mp-join'); await until(b, () => NET.state === 'lobby' && NET.seats.length === 2);
    await b.evaluate(() => netLobbySend({ t: 'prefs', color: 3 })); await until(a, () => NET.seats.some((s) => s.color === 3));
    const one = await play(); check('rematch: the game starts and ends', one.on && one.over, one);
    check('rematch: the host has the button, the other one\'s waits', JSON.stringify(await btn(a)) === '["Rematch",false]' && /host starts it/.test((await btn(b))[0]) && (await btn(b))[1], [await btn(a), await btn(b)]);
    await shot(b, 'rematch-wait'); let held; W.gate = new Promise((r) => { held = r; }); await a.click('#o-rematch');
    check('rematch: the other one\'s lights up', await until(b, () => /^Join Ada's rematch$/.test(document.getElementById('o-rematch').textContent) && !document.getElementById('o-rematch').disabled), await btn(b)); await shot(b, 'rematch-offer');
    held(); W.gate = null; await b.click('#o-rematch');
    check('rematch: both are in one new lobby', await until(b, () => NET.state === 'lobby' && NET.seats.length === 2 && !document.getElementById('mp-lobby').hidden) && await a.evaluate(() => NET.state === 'lobby' && NET.seat === NET.host && !MP.on) && await a.evaluate(() => NET.code) !== one.code && await a.evaluate(() => NET.code) === await b.evaluate(() => NET.code));
    check('rematch: the color comes along', await until(a, () => NET.seats.some((s) => s.name === 'Bo' && s.color === 3))); await shot(a, 'rematch-lobby');
    const two = await play(); check('rematch: the same planet again', two.on && two.over && ['seed', 'shape', 'biome', 'size', 'look'].every((k) => String(one[k]) === String(two[k])), [one, two]);
    // (again, and this time the room is late: the other one is there first, and goes on trying)
    await a.evaluate(() => { const c = netConnect; netConnect = (...x) => { netConnect = c; NET.state = 'off'; setTimeout(() => c(...x), 2500); }; }); await a.click('#o-rematch'); await until(b, () => !document.getElementById('o-rematch').disabled); await b.click('#o-rematch');
    check('rematch: one there before the room is made gets in all the same', await until(b, () => NET.state === 'lobby' && NET.seats.length === 2, null, 30000), await b.evaluate(() => [NET.state, NET.error]));
    check('rematch: everyone back on their side, by name', await a.evaluate(() => { const bo = NET.seats.find((s) => s.name === 'Bo').seat; REM.team = new Map([['Ada', 1], ['Bo', 0]]); REM.coop = new Map([['Bo', true]]); remLobby(); return UI.mpTeamOf[NET.seat] === 1 && UI.mpTeamOf[bo] === 0 && UI.mpCoopOf[bo] === true; }));
    await b.click('#mp-leave'); await a.click('#mp-leave');
    await a.evaluate(() => { document.getElementById('screen-mp').hidden = true; UI.menu.seed = 5; Object.assign(UI.menu, { shape: 0, mode: 'versus' }); startNewGame(); }); await until(a, () => S && !MP.on && UI.inGame);
    await a.evaluate(() => { S.winner = 0; showGameOver(); }); check('rematch: single player\'s is as it was', JSON.stringify(await btn(a)) === '["Rematch",false]', await btn(a));
    await Promise.all([a, b].map((p) => p.close0()));
  }

  if (want('other')) {
    fresh();
    const a = await page('Ada');
    const H = await connect(W.room('OLDER'), { id: 'x', name: 'Rex', v: 'zzz', create: '1' }, { code: 'OLDER', ip: '10.9.9.9' });
    H.say({ t: 'settings', settings: { mode: 'versus', shape: 1, size: 2, places: 2 } }); H.say({ t: 'public', on: true });
    await open(a);
    check('other: a game of another version has no Join, and says why', await until(a, () => /Refresh the page/.test((document.querySelector('.og-row') || {}).textContent)) && await a.evaluate(() => !document.querySelector('.og-join')), await rows(a));
    await a.evaluate(() => { UI.mpResume = { players: [{ name: 'Ada' }, { name: 'Bo' }], me: 0, gid: 'g1', what: 'a game', time: 60, settings: { players: 2 } }; netConnect(netRandomCode(), { create: true, name: 'Ada', place: 0, gid: 'g1' }); });
    check('other: a resumed game has no switch', await until(a, () => NET.state === 'lobby' && NET.settings && NET.settings.resume) && await a.evaluate(() => document.getElementById('mp-vis').hidden));
    await a.close0();
    fresh({ old: true });
    const [b, c] = await Promise.all([page('Bo'), page('Cy')]);
    await b.waitForTimeout(2500); await open(b);
    check('other: today\'s relay: no number, no list, the screen as it was', await b.evaluate(() => ['m-online', 'mp-online', 'mp-open'].every((k) => document.getElementById(k).hidden) && !document.getElementById('mp-connect').classList.contains('live')));
    await b.click('#mp-host'); await until(b, () => NET.state === 'lobby' && !!NET.settings);
    check('other: ...no switch in the lobby', await b.evaluate(() => document.getElementById('mp-vis').hidden && document.getElementById('mp-places').hidden));
    await open(c); await c.fill('#mp-code', await b.evaluate(() => NET.code)); await c.click('#mp-join');
    check('other: ...and joining by code works', await until(b, () => NET.seats.length === 2));
    await b.close0(); await c.close0();
    fresh({ dead: true });
    const d = await page('Dee'); await d.waitForTimeout(3000); await open(d);
    check('other: no server: nothing shown, nothing said', await d.evaluate(() => document.getElementById('mp-online').hidden && !document.getElementById('mp-msg').textContent && ON.tries >= 1));
    fresh(); await d.evaluate(() => { ON.next = 0; });
    check('other: and it comes by itself when the server does', await until(d, () => !document.getElementById('mp-open').hidden && ON.got));
    fresh({ day: true });
    const says = () => until(d, () => /has reached its limit for today: it's back at 00:00 UTC\. Single player works as usual/.test(document.getElementById('mp-msg').textContent) && NET.state === 'off');
    await d.click('#mp-host'); check('other: the day\'s limit reached: Host says so', await says(), await txt(d, '#mp-msg'));
    await d.evaluate(() => mpMsg('')); await d.fill('#mp-code', 'ABCDE'); await d.click('#mp-join'); check('other: ...so does Join', await says(), await txt(d, '#mp-msg'));
    await d.evaluate(() => { const w = ON.ws; if (w) { w.close(); w.onclose({}); } closeMulti(); startNewGame(); }); // (the routed socket never says it has closed)
    check('other: ...and single player starts as ever', await until(d, () => UI.inGame && !MP.on && S.tick > 0, null, 120000), await d.evaluate(() => [UI.inGame, S && S.tick]));
    check('other: ...the number gone, and quietly tried for again', await until(d, () => !ON.got && ON.tries > 0 && document.getElementById('m-online').hidden), await d.evaluate(() => [ON.got, ON.tries]));
    await d.close0();
  }

  if (want('look')) {
    // Every game a different one, hosted without a page.
    const crowd = async (v) => {
      const G = [['Marlow', { shape: 0, biome: 'jungle', size: 2, players: 2, places: 2 }, 23], ['Ines', { shape: 1, biome: 'polar', size: 3, players: 2, places: 2 }, 11], ['Okoro', { shape: 4, biome: 'savanna', size: 2, players: 4, places: 4, teams: true }, 7], ['Wren', { mode: 'colony', shape: 2, biome: 'autumn', size: 1, players: 2, places: 3 }, 4], ['Halvorsen', { shapeRnd: true, shape: 0, biomeRnd: true, size: 3, players: 3, places: 3, victory: 'territories' }, 2], ['Juno', { mode: 'colony', horde: { level: 'hard' }, shape: 1, biome: 'volcanic', size: 2, places: 2 }, 0], ['Bram', { shape: 3, biome: 'swamp', size: 2, places: 2 }, 0]];
      for (const [k, [name, st, min]] of G.entries()) {
        const code = 'ROOM' + 'ABCDEFGH'[k], H = await connect(W.room(code), { id: 'h' + k, name, v: name === 'Bram' ? 'older' : v, create: '1' }, { code, ip: '10.4.0.' + k });
        H.say({ t: 'settings', settings: { mode: 'versus', diff: 'normal', ...st } }); if (st.teams) await connect(W.room(code), { id: 'g' + k, name: 'Guest', v }, { code, ip: '10.4.1.' + k });
        H.say({ t: 'public', on: true }); W.room(code).pubAt -= min * 60e3; W.room(code).presence();
      }
    };
    const fits = (p, sel) => p.evaluate((sel) => [...document.querySelectorAll(sel)].filter((e) => e.offsetParent).filter((e) => { const r = e.getBoundingClientRect(); return r.left < -1 || r.right > innerWidth + 1 || r.width < 1; }).map((e) => e.id || e.className), sel);
    for (const [w, h, phone] of [[1600, 900], [1280, 720], [1920, 1080], [390, 844, true]].filter(([w]) => !process.argv[4] || +process.argv[4] === w)) {
      const tag = phone ? 'phone' : w;
      fresh(); for (let k = 0; k < 11; k++) await W.page({ ip: '10.5.0.' + k, show: 0 });
      const a = await page('Ada', { w, h, phone }), b = await page('Bo', { w, h, phone });
      await until(a, () => ON.got); await a.waitForTimeout(w === 1600 ? 5000 : 1500);
      await open(b); await until(b, () => !document.getElementById('og-none').hidden); await shot(b, `empty-${tag}`);
      await crowd(await a.evaluate(() => gameVersion()));
      await until(b, () => document.querySelectorAll('.og-row').length === 7); await b.waitForTimeout(1200); await shot(b, `list-${tag}`);
      check(`look ${tag}: seven games, all inside the screen`, !(await fits(b, '#mp-connect *')).length, await fits(b, '#mp-connect *'));
      await until(a, () => /open games/.test(document.getElementById('m-online').textContent), null, 14000); await shot(a, `menu-${tag}`);
      check(`look ${tag}: the menu's number`, !!(await txt(a, phone ? '#m-online-ph' : '#m-online')) && !(await fits(a, '#m-online, #m-online-ph')).length, await txt(a, '#m-online'));
      const over = phone ? null : await a.evaluate(() => { const T = document.getElementById('m-multi').getBoundingClientRect(); return Math.max(...[...document.querySelectorAll('#m-multi span')].map((e) => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect().right; })) - T.right; });
      if (!phone) check(`look ${tag}: the menu's tile holds its words`, over <= 0, over);
      const code = await hostGame(a, false, { biome: 1 }); await shot(a, `lobby-private-${tag}`);
      await a.click('#mp-vis button[data-v="1"]'); await until(a, () => NET.pub); await a.waitForTimeout(400); await shot(a, `lobby-public-${tag}`);
      await b.evaluate((c) => onlineJoin(c), code); await until(b, () => NET.state === 'lobby'); await b.evaluate(() => chatSend('Hello! First game for me.')); await a.waitForTimeout(500);
      await shot(a, `lobby-host-${tag}`); await shot(b, `lobby-guest-${tag}`);
      check(`look ${tag}: the lobby fits, as host and as guest`, !(await fits(a, '#screen-mp .mp-head *, #mp-players *')).length && !(await fits(b, '#screen-mp .mp-head *')).length, [await fits(a, '#screen-mp .mp-head *, #mp-players *'), await fits(b, '#screen-mp .mp-head *')]);
      const tops = phone ? null : await a.evaluate(() => ['.mp-head h2', '#mp-vis', '#mp-codebox'].map((s) => { const q = document.querySelector('#screen-mp ' + s) || document.querySelector(s), r = q.getBoundingClientRect(); return Math.round(r.top + r.height / 2); }));
      if (!phone) {
        // (someone away, the biggest head a lobby has: every word can still be read)
        await b.evaluate(() => { netWait = () => 1e9; const w = NET.ws; w.close(); w.onclose({}); }); await until(a, () => !NET.seats[1].on); await a.waitForTimeout(500); await shot(a, `lobby-away-${tag}`);
        const cut = await a.evaluate(() => { const s = document.querySelector('.mp-scen'), i = document.getElementById('mp-chatin'), c = getComputedStyle(i), g = document.createElement('canvas').getContext('2d'); g.font = c.font; const room = i.getBoundingClientRect().width - ['paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth'].reduce((n, k) => n + parseFloat(c[k]), 0); return [!!s.offsetParent && s.scrollHeight - s.clientHeight, g.measureText(i.placeholder).width > room && room]; }); // (not clientWidth: for a text field the browser has already taken the padding off it)
        check(`look ${tag}: the scenario's text and the chat's hint aren't cut off`, cut[0] !== false && cut[0] < 2 && !cut[1], cut);
      }
      if (!phone) check(`look ${tag}: the lobby's head is one row`, Math.max(...tops) - Math.min(...tops) < 30, tops);
      await a.close0(); await b.close0();
    }
  }

  if (W) W.stop();
  check('no script errors', !errors.length, errors.slice(0, 5));
  await browser.close(); srv.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

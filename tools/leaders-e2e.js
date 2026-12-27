// Leaderboards in a browser, against the real Worker code on this computer (relay/test/objects.mjs: no Cloudflare, no
// Google, nothing live): a Daily is won quickly (its first minutes are really played, then the win is declared), the choice
// to join is put, the place shows on the end screen, the menu and the Leaderboards screen, and leaving deletes it. Also:
// the try's orders live in its save, Boosts and going back to an earlier save don't count, a win without the internet, one
// after the board has closed, a time that waits for the check, a signed-out player and one with no server, and that nothing
// at all shows or breaks with a server that has no boards. Every name is made up.
// Usage: node tools/leaders-e2e.js [outDir for a few pictures]   (Playwright; Node 22.13+; ports 8805 and 8806, or E2E_PORT=<base>)
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..'), OUT = process.argv[2], P0 = +process.env.E2E_PORT || 8805;
let fails = 0;
const check = (n, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : '  ' + JSON.stringify(x ?? ''))); if (!ok) fails++; };

(async () => {
  const R = await import('../relay/test/objects.mjs'), env = R.objects(), relay = await R.serve(env, P0);
  const real = globalThis.fetch; // (the Worker asks terrafall.app which version it serves: here it has none to say)
  globalThis.fetch = async (u, o) => (String(u).startsWith('https://terrafall.app/') ? new Response('', { status: 404 }) : real(u, o));
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg' };
  const web = http.createServer((q, r) => {
    let p = decodeURIComponent(q.url.split('?')[0]);
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, path.normalize(p));
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; r.end(); return; }
    r.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream');
    fs.createReadStream(f).pipe(r);
  }).listen(P0 + 1, '127.0.0.1');
  const URL = `http://localhost:${P0 + 1}/?relay=${relay.url}`, today = 'd:' + new Date().toISOString().slice(0, 10);

  // Five others are on today's board already.
  const call = async (p, body, token) => (await (await real(relay.url + '/leaders' + p, { method: body === undefined ? 'GET' : 'POST', headers: { origin: 'http://localhost', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body })).json());
  const names = ['Marlow', 'Ines', 'Okoro', 'Juno', 'Halvorsen'], clock = Date.now;
  const later = (ms) => { Date.now = ms ? () => clock() + ms : clock; }; // (the server's clock: the test plays faster than any player could)
  for (let i = 0; i < names.length; i++) {
    const t = await R.person(env, 900 + i);
    await call('/join', JSON.stringify({ name: names[i] }), t);
    const s = await call('/start', JSON.stringify({ board: today, build: 'dev' }));
    Date.now = () => clock() + 3600e3;
    const r = await call('/finish', R.packed(R.rec(today, s.stamp, 175.5 + 10 * i + (i ? 600 : 6), { build: 'dev' })), t);
    Date.now = clock;
    if (!r.ok) check('seeded ' + names[i], false, r);
  }

  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }), p = await ctx.newPage(), errs = [];
  p.setDefaultTimeout(240000);
  p.on('pageerror', (e) => errs.push(e.message));
  await p.addInitScript(() => { window.BOTFALL_NO_SW = true; window.BOTFALL_BRIEF = true; });
  await p.goto(URL, { timeout: 400000 });
  const until = (fn, arg, ms = 90000) => p.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);
  const shot = async (n) => { if (OUT) { await p.waitForTimeout(800); await p.screenshot({ path: path.join(OUT, n + '.png'), timeout: 240000 }); } };

  /* The menu, signed out. */
  check('the menu shows the way in and the fastest time', await until(() => !$('m-leaders').hidden && /^Fastest of 5: 3:01$/.test($('m-daily-board').textContent)), await p.evaluate(() => [$('m-leaders').hidden, $('m-daily-board').textContent]));
  check('...and an empty board for the week', await p.evaluate(() => $('m-weekly-board').textContent === 'No times on the board yet'));
  await p.click('#m-leaders');
  check('the screen: the first three, the rest in a list, and an offer to sign in', await until(() => document.querySelectorAll('#lb-pod li:not(.open)').length === 3 && document.querySelectorAll('#lb-list li').length === 2 && /Marlow/.test($('lb-pod').textContent) && /sign in with Google/i.test($('lb-me').textContent)));
  await p.click('#lb-tabs [data-k="week"]');
  check('this week: no times yet', await until(() => !$('lb-none').hidden && /No times yet/.test($('lb-none').textContent)));
  check('the arrow keys turn the tabs', await p.evaluate(() => { $('lb-tabs').querySelector('.on').focus(); return true; }) && (await p.keyboard.press('ArrowLeft'), await p.evaluate(() => LD.tab === 'yday' && document.activeElement.dataset.k === 'yday' && $('lb-tabs').querySelector('[data-k="lweek"]').hidden === (weekOf(Date.now() - 7 * 864e5) < WEEKLY_PLANS[0].from))));
  await p.keyboard.press('Escape');
  check('Esc closes it', await p.evaluate(() => $('screen-leaders').hidden && topScreen() === $('screen-menu')));

  /* A Daily, its first minutes played, saved and taken up again, then won. */
  /** Play on `secs` seconds of game at full tilt, an order every ten. */
  const play = (secs) => p.evaluate(async (secs) => {
    const to = S.tick + secs * 30, L = getE(S.players[0].lander);
    while (S.tick < to) {
      if (S.tick % 300 === 5) for (let d = 3, ok = false; d < 12 && !ok; d++) for (let x = -d; x <= d && !ok; x++) for (const y of [-d, d]) if (!ok) act('place', [['depot', 'charger', 'barracks'][(S.tick / 300 | 0) % 3], L.x + x, L.y + y], (r) => { ok = r.ok; });
      playStep();
      if (S.tick % 300 === 0) await new Promise((r) => setTimeout(r));
    }
    return { t: S.tick, run: S.run && { b: S.run.b, s: !!S.run.s, no: S.run.no, n: S.run.n, h: S.run.h.length, t: S.run.t } };
  }, secs);
  const begin = async (id = '#m-daily') => { later(0); await p.click(id); await p.evaluate(() => { if (UI.briefing) closeBriefing(); UI.paused = true; }); };
  const menu = () => p.evaluate(() => $('o-menu').click()); // (the end screen's Main menu)
  const win = () => { later(600e3); return p.evaluate(() => { S.winner = 0; showGameOver(); }); };
  const said = () => p.evaluate(() => $('o-board').textContent);
  await begin();
  check('the try is stamped by the server', await until(() => S.run && S.run.s.length > 60), await p.evaluate(() => S.run));
  let g = await play(100);
  check('its orders and fingerprints are kept with the game', g.run.b === today && g.run.n >= 9 && g.run.h === 1 && g.run.t === g.t && !g.run.no, g);
  // An army, given a name of the player's own: the name stays on this device, and the fingerprints are as if it had none.
  const army = await p.evaluate(async () => {
    const L = getE(S.players[0].lander), us = S.bots.filter((u) => !u.dead && u.owner === 0 && BOTS[u.type].worker).slice(0, 2).map((u) => u.id), id = act('agNew', [us]);
    act('agName', [(S.agroups || []).slice(-1)[0]?.id, 'Aunt Bea']); act('cmdSet', [0, us, 'adv', [[L.x + 9, L.y + 2], [L.x + 14, L.y + 6]], 0, 0]);
    const g = (S.agroups || [])[0], n = S.run.n, h = hashState() >>> 0, f = ldPrint(); g.name = agOrdinal(g.n); const bare = hashState() >>> 0; g.name = 'Aunt Bea';
    return { id, name: g.name, f: f === bare && f !== h, n, said: JSON.stringify(S.run.o).includes('Bea') };
  });
  check('an army\'s name isn\'t kept with the orders, nor in the fingerprint', army.name === 'Aunt Bea' && army.f && !army.said, army);
  const back = await p.evaluate(() => { const was = S.run.n, json = serializeGame(); deserializeGame(json); ldLoaded(); return { w: S.run.w, want: [[was, S.tick, ldBuild()]], no: S.run.no }; });
  check('...in its save too, and taken up from there it still counts, with where that was', JSON.stringify(back.w) === JSON.stringify(back.want) && !back.no, back);
  g = await play(130.5);
  await win();
  check('won and signed out: the time is told, with the choice', await until(() => /Put your times on the leaderboards\?/.test($('o-board').textContent) && /3:50 would be 2nd of 6 on today's board/.test($('o-board').textContent) && !!document.querySelector('#o-board [data-a="sign"]')), await p.evaluate(() => $('o-board').textContent));
  check('...and nothing was sent', env.LEADERS.objs.get('leaders').state.db.prepare('SELECT COUNT(*) AS n FROM entries').get().n === 5);
  await shot('e2e-signedout');

  /* Signed in (as after Google's button): the choice itself. */
  const token = await R.person(env, 1);
  await p.evaluate((t) => localStorage.setItem('terrafall.account', JSON.stringify({ token: t, name: 'Given', expires: Date.now() + 864e5 })), token);
  check('signed in: the choice says what others see, and asks for a name', await until(() => !!document.querySelector('#o-board #lb-in') && /not your Google name, not your email/.test($('o-board').textContent) && !!document.querySelector('#o-board .ob-terms a[href="privacy.html"]')));
  await shot('e2e-join');
  await p.fill('#lb-in', 'sh1thead'); await p.click('#o-board [data-a="join"]');
  check('a name with a bad word is refused', await until(() => /can't be used/.test($('ob-say').textContent)));
  await p.fill('#lb-in', 'marlow'); await p.click('#o-board [data-a="join"]');
  check('...and one that\'s taken', await until(() => /already/.test($('ob-say').textContent)));
  let joins = 0;
  p.on('request', (q) => { if (q.method() === 'POST' && q.url().endsWith('/leaders/join')) joins++; });
  const twice = (sel) => p.evaluate((sel) => { for (let i = 0; i < 2; i++) document.querySelector(sel).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); }, sel);
  await p.fill('#lb-in', 'Bram'); await twice('#lb-in');
  check('joined: the place on the end screen, among the others', await until(() => /2nd/.test($('o-board').querySelector('.ob-place') && $('o-board').querySelector('.ob-place').textContent) && /Bram/.test($('o-board').textContent) && /Marlow/.test($('o-board').textContent)), await p.evaluate(() => $('o-board').textContent));
  check('...Enter pressed twice asked once', joins === 1, joins);
  await shot('e2e-end');
  await p.click('#o-board [data-a="open"]');
  check('the board has them, marked, with their own row below', await until(() => /Bram/.test($('lb-pod').querySelector('.me') && $('lb-pod').querySelector('.me').textContent) && !$('lb-you').hidden && /Bram/.test($('lb-you').textContent) && /behind Marlow/.test($('lb-you').textContent)));
  await shot('e2e-board');
  await p.click('#lb-close');
  await menu();
  check('the menu says their place', await until(() => /^2nd of 6 · 1st 3:01$/.test($('m-daily-board').textContent)), await p.evaluate(() => $('m-daily-board').textContent));
  // The rail with its lines and the row in it: nothing cut off, nothing scrolls, at the sizes menu-test.js holds it to.
  for (const [w, h] of [[1280, 720], [1366, 650], [1680, 920], [1600, 900], [1440, 900]]) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(700);
    const fit = await p.evaluate(() => {
      const rail = $('m-rail'), R = rail.getBoundingClientRect(), seen = [...rail.querySelectorAll('button, a, .md-best')].filter((e) => e.offsetParent && e.textContent.trim());
      const out = seen.filter((e) => { const r = e.getBoundingClientRect(); return r.right > R.right + 1 || r.bottom > innerHeight + 1 || r.left < R.left - 1; }).map((e) => e.id || e.className);
      const cut = [...document.querySelectorAll('.md-best')].filter((e) => e.offsetParent && e.textContent && e.scrollWidth > e.clientWidth + 1).map((e) => e.id);
      return { out, cut, scrolls: rail.scrollHeight > rail.clientHeight + 1, row: !!$('m-leaders').offsetParent, line: !!$('m-daily-board').offsetParent };
    });
    check(`the menu at ${w} x ${h}: the boards' lines and row fit`, !fit.out.length && !fit.cut.length && !fit.scrolls && fit.row && fit.line, fit);
    // ...and on every day of the next half year, with a best of your own on both planets (their names are of any length).
    const days = await p.evaluate(() => {
      const rail = $('m-rail'), was = Date.now, keep = ['terrafall.daily', 'terrafall.weekly'].map((k) => [k, localStorage.getItem(k)]), m = ldMemo(), boards = m.boards, ok = m.ok, bad = [];
      for (let d = 0; d < 180; d++) {
        Date.now = () => was() + d * 864e5;
        const t = ldTabs(); m.ok = ldNow(); m.boards = {};
        for (const id of [t.day, t.week]) m.boards[id] = { at: ldNow(), n: 1234, best: { name: 'Marlow', t: 21180 }, me: { place: 1187, t: 98765, c: 1 } };
        keep.forEach(([k], i) => localStorage.setItem(k, JSON.stringify({ [[t.day, t.week][i].slice(2)]: { best: 1964, tries: 12, wins: 1 } })));
        syncDaily(); syncWeekly(); ldMenu();
        if (rail.scrollHeight > rail.clientHeight + 1) bad.push([t.day, rail.scrollHeight - rail.clientHeight]);
      }
      Date.now = was; m.boards = boards; m.ok = ok; for (const [k, v] of keep) if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v);
      syncDaily(); syncWeekly(); ldMenu();
      return bad;
    });
    check(`...on every day of the next half year`, !days.length, [days.length, days.slice(0, 3)]);
    await p.evaluate(() => openLeaders('day'));
    await until(() => /2nd/.test($('lb-me').textContent)); await p.waitForTimeout(300);
    const side = await p.evaluate(() => {
      const e = document.querySelector('.lb-side'), low = Math.max(...[...document.querySelectorAll('#lb-me button, #lb-you')].map((x) => x.getBoundingClientRect().bottom));
      const wide = [...document.querySelectorAll('#screen-leaders :is(b, strong, small, span, li, button)')].filter((x) => x.offsetParent && x.id !== 'lb-close' && x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline').map((x) => x.className + ':' + x.textContent.slice(0, 30));
      closeLeaders();
      return { over: e.scrollHeight - e.clientHeight, low: Math.round(low - innerHeight), wide };
    });
    check(`the Leaderboards at ${w} x ${h}: all of it in sight`, side.over <= 1 && side.low < 0 && !side.wide.length, side);
  }
  // The recording the server has is the game's own, whole.
  const kept = env.LEADERS.objs.get('leaders').state.db.prepare("SELECT r.b AS b, r.parts AS parts, e.t AS t FROM runs r JOIN entries e ON e.rid = r.rid JOIN members m ON m.who = e.who WHERE m.name = 'Bram'").get();
  const run = JSON.parse(require('zlib').gunzipSync(kept.b));
  check(`its recording is there (${kept.b.length} bytes): every order, to the winning tick`, run.end === kept.t && run.end === g.t && run.orders.length >= 22 && run.hashes.length === 3 && run.orders.every((o) => o[1] === 0) && !/Bea|agName|stamp|parts|mixed/.test(JSON.stringify(run)), { end: run.end, n: run.orders.length });
  check('...where it was taken up again is beside it, for the check alone', JSON.parse(kept.parts).length === 1, kept.parts);

  // ...and the check (tools/boards-check.js) finds the same game in it, here in Node: every fingerprint, to the last. (Won it isn't: that was declared.)
  const again = require('./boards-check.js').playRun(run, path.join(ROOT, 'js'));
  check('played again outside the browser: the same game, minute for minute', again.out === null && again.tick === run.end && again.hashes.length === 3, again);

  /* Watch: not while the board is open; once it's over, the game from its orders, and back to a place in it. */
  const rid = env.LEADERS.objs.get('leaders').state.db.prepare("SELECT e.rid AS r FROM entries e JOIN members m ON m.who = e.who WHERE m.name = 'Bram'").get().r;
  const watch = () => p.evaluate(async ([id, r]) => { await ldWatch(id, r, document.createElement('button')); return RP.on; }, [today, rid]);
  check('a game can\'t be watched while its board is open', !(await watch()));
  later(2 * 864e5);
  const on = await watch();
  later(0);
  check('...and can once it\'s over', on && await p.evaluate((d) => S.tick < 600 && !S.daily && !S.run && RP.r.meta.time0 === 0 && $('screen-leaders').hidden, today), await p.evaluate(() => [S.tick, S.daily, !!S.run]));
  await p.evaluate((t) => { UI.paused = false; rpSeek(t); }, run.end);
  check('watched to its end: the same game all the way', await until(() => RP.end && RP.seek < 0, null, 200000) && await p.evaluate((t) => S.tick === t && RP.desync < 0 && RP.r.cps.length === 1, run.end), await p.evaluate(() => [S.tick, RP.desync, RP.r && RP.r.cps.length]));
  await p.evaluate(() => rpSeek(3700));
  check('...and back to an earlier minute, from a checkpoint made on the way', await until(() => !RP.busy && RP.seek < 0 && S.tick >= 3700 && S.tick < 3900) && await p.evaluate(() => RP.desync < 0), await p.evaluate(() => [S.tick, RP.desync]));
  await p.evaluate(() => toMenu());

  /* What doesn't count. */
  await begin();
  await until(() => S.run && S.run.s);
  await play(15);
  await p.evaluate(() => recNote(ME, '~boost', [0, 'goods']));
  await win();
  check('Boosts: not on the board, and it says why', await until(() => /Not on today's board: Boosts were used/.test($('o-board').textContent)), await p.evaluate(() => $('o-board').textContent));
  await menu();
  await begin();
  await until(() => S.run && S.run.s);
  const old = await p.evaluate(() => { const json = serializeGame(), m = ldMemo(); m.far[S.run.i] = S.tick + LD_BACK + 1; deserializeGame(json); ldLoaded(); const far = S.run.no; m.far = {}; LD.far = null; deserializeGame(json); S.run.t--; ldLoaded(); const gap = S.run.no; deserializeGame(json.replace(/"run":\{"b":"d:/, '"run":{"b":"x:')); return { far, gap, bad: S.run === undefined, on: S.players.length > 1 }; });
  check('an earlier save, a gap in the orders: neither counts; a damaged one leaves the game whole', old.far === 'back' && old.gap === 'gap' && old.bad && old.on, old);
  await p.evaluate(() => toMenu());

  // Orders in the save that can't be read: the end screen says so, and doesn't wait for ever.
  await begin();
  await until(() => S.run && S.run.s);
  await play(31);
  await p.evaluate(() => { S.run.z.push('gz:not a recording'); });
  await win();
  check('a damaged recording: not on the board, and it says why', await until(() => /Not on today's board: the game's recording is damaged\./.test($('o-board').textContent)) && await p.evaluate((id) => !ldMemo().send[id], today), await p.evaluate(() => $('o-board').textContent));
  await menu();

  /* What the checks before the release found. */
  const admin = (o) => real(relay.url + '/leaders/admin', { method: 'POST', headers: { authorization: 'Bearer ' + env.BOARDS_KEY }, body: JSON.stringify(o) }).then((x) => x.json());
  const mine = async () => (await admin({ op: 'list', board: today, names: true })).rows.find((x) => x.name === 'Bram') || {};
  const told = (re) => until((q) => [...document.querySelectorAll('#toasts .toast')].some((e) => new RegExp(q).test(e.textContent)), re.source, 8000);
  // Going back: three minutes exactly are fine, a moment more isn't, and it's told at once.
  await begin();
  await until(() => S.run && S.run.s);
  await play(10);
  const far = await p.evaluate(() => {
    const json = serializeGame(), id = S.run.i, was = LD.far && LD.far.t === S.tick, go = (t) => { LD.tell = ''; LD.far = { i: id, t: S.tick + t }; ldMemo().far = {}; deserializeGame(json); ldLoaded(); return [S.run.no, !!LD.tell]; };
    return { was, just: go(LD_BACK), more: go(LD_BACK + 1) };
  });
  check('going back three minutes counts, a tick more doesn\'t', far.was && JSON.stringify([far.just, far.more]) === '[["",false],["back",true]]', far);
  check('...and the player is told at once', await told(/no longer counts for the leaderboards: you went back more than three minutes/));
  await p.evaluate(() => { ldMemo().far = {}; LD.far = null; toMenu(); });
  // A page older than the site: said when the briefing is gone, not under it.
  await p.route('**/leaders/start', (q) => q.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"ok":true,"old":true}' }));
  await p.click('#m-daily');
  await until(() => S.run && S.run.no === 'old');
  await p.evaluate(() => { document.querySelectorAll('#toasts .toast').forEach((e) => e.remove()); }); await p.waitForTimeout(1500);
  const under = await p.evaluate(() => [!!UI.briefing, document.querySelectorAll('#toasts .toast').length]);
  await p.evaluate(() => { if (UI.briefing) closeBriefing(); UI.paused = true; });
  check('a page older than the site: told after the briefing', under[0] && !under[1] && await told(/Refresh the page so your times count/), under);
  await p.unroute('**/leaders/start');
  await p.evaluate(() => toMenu());
  // Won after the board has closed.
  await begin();
  await until(() => S.run && S.run.s);
  await play(35);
  await p.evaluate(() => { const was = Date.now; window.__was = was; Date.now = () => was() + 2 * 864e5; }); await win();
  check('won after the board has closed: it says so', await until(() => /Not on that board: it had closed when you won\./.test($('o-board').textContent)), await said());
  await p.evaluate(() => { Date.now = window.__was; });
  await menu();
  // Won without the internet: kept, said, and sent when it's back; a slower win meanwhile doesn't take its place.
  await begin();
  await until(() => S.run && S.run.s);
  const quick = (await play(40)).t;
  await ctx.setOffline(true);
  await win();
  check('won without the internet: the time is kept, and it says so', await until(() => /kept on this device and sent to today's board later, if that is by 06:00 UTC on \w+ \d+/.test($('o-board').textContent)) && await p.evaluate(([id, t]) => ldMemo().send[id].t === t, [today, quick]), await said());
  await menu();
  await ctx.setOffline(false);
  await p.evaluate(() => { LD.wait = ldNow() + 9e5; }); // (not from the menu yet)
  await begin();
  await until(() => S.run && S.run.s);
  await play(50);
  await win();
  check('a slower win while a better time waits: the better one goes, and is said to stay', await until(() => /1st/.test($('o-board').textContent) && /Your best stays 0:40/.test($('o-board').textContent)) && (await mine()).t === quick && await p.evaluate((id) => !ldMemo().send[id], today), await said());
  await menu();
  // Set aside by the check: a new time waits for it.
  await admin({ op: 'aside', rid: (await mine()).rid });
  await begin();
  await until(() => S.run && S.run.s);
  await play(38);
  await win();
  check('after a time was set aside, a new one waits for the check, and it says so', await until(() => /Your time of 0:38 is sent\. It shows on today's board once the game has been checked/.test($('o-board').textContent)) && (await mine()).state === 3, await said());
  await shot('e2e-waits');
  await p.click('#o-board [data-a="open"]');
  check('...in their row and in the card too', await until(() => /0:38 shows here once the game has been checked/.test($('lb-you').textContent) && /being checked/.test($('lb-me').textContent) && !/Bram/.test($('lb-pod').textContent)), await p.evaluate(() => [$('lb-you').textContent, $('lb-me').textContent]));
  await shot('e2e-waits-board');
  await admin({ op: 'checked', rid: (await mine()).rid });
  await p.evaluate((id) => { LD.mine = ldNow(); return ldRead([id], false, true); }, today); // (as if a minute had passed)
  check('...and shows once it has been', await until(() => /Bram/.test($('lb-pod').textContent) && $('lb-you').querySelector('.lb-ok')), await p.evaluate(() => $('lb-you').textContent));
  await p.click('#lb-close'); await menu();

  /* Leaving. */
  await p.click('#m-leaders');
  await until(() => /You are on the boards/.test($('lb-me').textContent) && /Bram/.test($('lb-me').textContent));
  check('their place on every board is in the card, or that there is none', await until(() => { const l = [...document.querySelectorAll('.lb-places li')]; return l.length === Object.keys(ldTabs()).length && /1st/.test(l[0].textContent) && l.slice(1).every((e) => /no time/.test(e.textContent)); }), await p.evaluate(() => $('lb-me').textContent));
  // On a device that doesn't know them yet, and with the board's answer later than the one who they are: their place all the same, and soon.
  await p.click('#lb-close');
  await until(() => !LD.busy);
  await p.route(/\/leaders\?b=/, async (r) => { await new Promise((done) => setTimeout(done, 2500)); await r.continue(); }, { times: 1 });
  await p.evaluate(() => { const m = ldMemo(); for (const k of ['sub', 'on', 'name', 'pid', 'meAt']) delete m[k]; m.boards = {}; LD.full = {}; LD.fullAt = {}; openLeaders('day'); });
  check('on a device that doesn\'t know them yet: their place, not "no time"', await until(() => /1st/.test(($('lb-me').querySelector('.lb-places li') || {}).textContent || '') && !!$('lb-pod').querySelector('.me'), null, 15000), await p.evaluate(() => $('lb-me').textContent));
  await p.click('#lb-me [data-a="edit"]'); await p.fill('#lb-in', 'Bram V.'); joins = 0; await twice('#lb-me #lb-in');
  check('another name takes the old one\'s place on the board', await until(() => /Bram V\./.test($('lb-pod').textContent) && /Bram V\./.test($('lb-me').textContent)) && joins === 1, joins);
  // Names of every script the server takes get past the page's own look at them too.
  const shapes = await p.evaluate(async () => { const was = ldFetch, said = []; ldFetch = async (path, body) => { said.push(JSON.parse(body).name); return { ok: false, status: 409, why: 'taken' }; }; for (const n of ['\u0e2a\u0e21\u0e28\u0e23\u0e35', '\u0905\u092e\u093f\u0924', 'O\u2019Neill', '\u0301Bram', '.Bram']) await ldJoin(n); ldFetch = was; LD.say = ''; LD.bad = false; return said; });
  check('Thai and Hindi names and a curly apostrophe are sent; a stray sign isn\'t', JSON.stringify(shapes) === JSON.stringify(['\u0e2a\u0e21\u0e28\u0e23\u0e35', '\u0905\u092e\u093f\u0924', "O'Neill"]), shapes);
  await p.click('#lb-me [data-a="leave"]');
  check('leaving is asked about first', await until(() => /deleted for good/.test($('lb-me').textContent)));
  await p.click('#lb-me [data-a="gone"]');
  check('gone from the board, and told so', await until(() => /Your name and your times are deleted/.test($('lb-me').textContent) && !/Bram/.test($('lb-pod').textContent) && $('lb-you').hidden), await p.evaluate(() => [$('lb-me').textContent, $('lb-pod').textContent]));
  const left = env.LEADERS.objs.get('leaders').state.db.prepare("SELECT (SELECT COUNT(*) FROM members WHERE name LIKE 'Bram%') AS m, (SELECT COUNT(*) FROM entries) AS e").get();
  check('...and from the server', left.m === 0 && left.e === 5, left);
  await p.keyboard.press('Escape');

  /* Not on the boards: asked once, and nothing sent of who they are. */
  await p.evaluate(() => { delete ldMemo().no; ldKeep(); });
  await begin();
  await until(() => S.run && S.run.s);
  await play(31);
  await win();
  const asked = await until(() => !!document.querySelector('#o-board #lb-in'));
  await menu(); // (without an answer)
  await begin();
  await until(() => S.run && S.run.s);
  await play(32);
  await win();
  check('the question is put once: not again at the next win', asked && await until(() => /You are not on the leaderboards/.test($('o-board').textContent)) && await p.evaluate(() => !document.querySelector('#o-board #lb-in')), [asked, await said()]);
  await menu();
  let whos = 0;
  p.on('request', (q) => { if (q.url().endsWith('/leaders/me')) whos++; });
  await p.evaluate(() => { const m = ldMemo(); delete m.sub; delete m.on; delete m.meAt; ldKeep(); });
  await p.waitForTimeout(6000);
  const quiet = whos;
  await p.click('#m-leaders');
  check('the menu doesn\'t ask the boards who somebody is; their screen does', quiet === 0 && await until(() => /Join the leaderboards\?/.test($('lb-me').textContent)) && whos === 1, [quiet, whos]);
  await p.keyboard.press('Escape');
  await ctx.setOffline(true);
  await p.evaluate(() => openLeaders('day'));
  check('without the internet and not joined: the card promises nothing', await until(() => /Your best times are kept on this device\./.test($('lb-me').textContent)) && await p.evaluate(() => !/until the boards can be reached/.test($('lb-me').textContent)), await p.evaluate(() => $('lb-me').textContent));
  await p.evaluate(() => closeLeaders());
  await ctx.setOffline(false);

  /* A device whose date is wrong asks for a day there isn't: it's told, and the server isn't asked every second. */
  let reads = 0;
  p.on('request', (q) => { if (/\/leaders\?b=/.test(q.url())) reads++; });
  await until(() => !LD.busy);
  await p.evaluate(() => { window.__was = Date.now; Date.now = () => window.__was() + 3 * 864e5; LD.wait = 0; LD.fails = 0; openLeaders('day'); });
  check('a wrong date on the device: it says so', await until(() => /The date or time on this device looks wrong/.test($('lb-none').textContent), null, 20000), await p.evaluate(() => $('lb-none').textContent));
  await p.waitForTimeout(8000);
  check('...and asks once, not every second', reads === 1, reads);
  await p.evaluate(() => { Date.now = window.__was; });
  check('...set right, the boards are there again', await until(() => /Marlow/.test($('lb-pod').textContent) && $('lb-none').hidden, null, 20000), await p.evaluate(() => [LD.wait - Date.now(), $('lb-none').textContent, $('lb-pod').textContent]));
  await p.evaluate(() => closeLeaders());

  /* Somebody the owner keeps off the boards deletes their account: told what stays. */
  await call('/join', '{"name":"Bram"}', token);
  { const s2 = await call('/start', JSON.stringify({ board: today, build: 'dev' })); later(3600e3); await call('/finish', R.packed(R.rec(today, s2.stamp, 700, { build: 'dev' })), token); later(0); }
  await admin({ op: 'off', rid: (await mine()).rid });
  await p.evaluate(() => { $('ac-forget-yes').checked = true; return acctForget(); }); // (its dialog would load Google's sign-in)
  check('kept off the boards, and the account deleted: it says that a scrambled number stays', await p.evaluate(() => /nothing for your account now but a scrambled number, for a year/.test($('ac-msg').textContent)), await p.evaluate(() => $('ac-msg').textContent));

  /* The server away, and a server without boards: the game doesn't mind. */
  env.LEADERS.down = true; later(0);
  await begin();
  await play(5);
  await win();
  check('the server over its limit: the game is won all the same, its own best time kept', await until(() => /Daily Planet/.test($('o-meta').textContent)) && await p.evaluate(() => !$('screen-over').hidden));
  await menu();
  env.LEADERS.down = false;
  delete env.LEADERS;
  await (await ctx.newCDPSession(p)).send('Network.clearBrowserCache'); // (a board read less than a minute ago is still in the browser's)
  await p.evaluate(() => { localStorage.removeItem('terrafall.leaders'); LD.memo = null; LD.full = {}; LD.fullAt = {}; LD.wait = 0; ldPaint(); });
  const n0 = errs.length;
  await p.waitForTimeout(6000);
  check('a server without boards: no line, no button, nothing said', await p.evaluate(() => $('m-leaders').hidden && $('m-leaders-row').hidden && !$('m-daily-board').textContent && !$('m-weekly-board').textContent));
  await begin();
  await play(5);
  await win();
  await p.waitForTimeout(1500);
  check('...nor on the end screen', await p.evaluate(() => $('o-board').hidden && !$('screen-over').hidden));
  check('no errors on the page', !errs.length && n0 === 0, errs);

  await b.close(); web.close(); relay.close();
  console.log(fails ? `${fails} failed` : 'all passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

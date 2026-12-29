// The earned medals and Your account's list of them (js/medals.js, js/goals.js metaMulti), in a real page.
// Usage: node tools/medals-test.js   (serves itself)
const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const root = path.join(__dirname, '..'), MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
let fails = 0; const check = (n, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
(async () => {
  const srv = http.createServer((q, r) => fs.readFile(path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')), (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': MIME[path.extname(q.url.split('?')[0])] || 'text/html' }); r.end(d); }));
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1440, height: 900 } }), errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort());
  await p.addInitScript(() => { window.BOTFALL_NO_SW = true; if (localStorage.getItem('t')) return; localStorage.setItem('t', 1); localStorage.setItem('terrafall.graphics', 'saver'); localStorage.setItem('terrafall.medal', 'bison'); localStorage.setItem('terrafall.achievements', '{"win-warlord":1}'); });
  await p.goto(`http://127.0.0.1:${srv.address().port}/index.html?relay=ws://127.0.0.1:1`, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => typeof medalShow === 'function' && UI && $('ac-mgs').onclick, null, { timeout: 90000 });
  const T = await p.evaluate(async () => {
    const o = {}, wins = (n) => { localStorage.setItem('terrafall.stats', JSON.stringify({ v: 1, dev: { abcdefgh: { seq: n, at: 1, ep: 0, ms: 0, pm: {}, g: { mp: { w: n, l: 0, d: 0, q: 0 } }, maps: {} } } })); metaMulti(false); };
    o.old = medalsEarned(); o.oldNews = medalsNew();
    const first = MISSIONS.filter((m) => m.chapter === 'First Steps'), camp = (l) => localStorage.setItem('botfall.campaign', JSON.stringify({ lv: 5, unlocked: 30, done: Object.fromEntries(l.map((m) => [m.id, [false, true, false, false, false]])) }));
    camp(first.slice(1)); o.part = medalsEarned().includes('steps'); o.how = medalHow('steps');
    camp(first); o.whole = medalsEarned().includes('steps'); o.news = medalsNew(); o.again = medalsNew();
    wins(9); o.w9 = medalsEarned().filter((k) => /^mp/.test(k)); o.how10 = medalHow('mp10'); wins(50); o.w50 = medalsEarned().filter((k) => /^mp/.test(k));
    camp(MISSIONS); metaCampaign(); o.all = medalsEarned().filter((k) => MEDALS_EARNED[k].row === 'Missions').length;
    o.links = Object.entries(MEDALS_EARNED).filter(([, m]) => (m.ach ? !ACHIEVEMENTS.some((a) => a.id === m.ach) : !MISSIONS.some((x) => x.chapter === m.ch))).map(([k]) => k);
    o.chapters = [...new Set(MISSIONS.map((m) => m.chapter))].filter((c) => !Object.values(MEDALS_EARNED).some((m) => m.ch === c));
    // The end of a multiplayer game, played: a free-for-all of four people won, then a co-op game won.
    const was = { S, on: MP.on, inGame: UI.inGame, ME };
    MP.on = true; UI.inGame = true;
    const game = (x) => { S = Object.assign({ time: 900, seed: 9, mode: 'versus', settings: { shape: 0 }, buildings: [], bots: [], log: [], players: [0, 1, 2, 3].map((id) => ({ id, stats: {}, lander: 0 })) }, x); S.players[ME] = S.players[ME] || {}; };
    ME = 0;
    try { game({ winner: 0 }); metaMulti(true); o.ffa = !!metaAchieved()['mp-ffa']; o.notCoop = !metaAchieved()['coop-win']; game({ winner: 0, crew: true }); metaMulti(true); o.coop = !!metaAchieved()['coop-win']; } catch (e) { o.err = e.stack; }
    S = was.S; MP.on = was.on; UI.inGame = was.inGame; ME = was.ME; STATS.S = null;
    return o;
  });
  check('earned before: counted, with no news of it', T.old.join() === 'warlord' && !T.oldNews.length, T);
  check('a chapter not finished earns nothing, and says how far', !T.part && /3 of 4 done|\d+ of \d+ done/.test(T.how), T.how);
  check('a chapter finished: its medal, told once', T.whole && T.news.join() === 'steps' && !T.again.length, [T.news, T.again]);
  check('9 wins, then 50', T.w9.join() === 'mp1' && /9 of 10/.test(T.how10) && T.w50.join() === 'mp1,mp10,mp50', [T.w9, T.how10, T.w50]);
  check('every mission: all nine', T.all === 9, T.all);
  check('every medal has its achievement or chapter, and every chapter its medal', !T.links.length && !T.chapters.length, [T.links, T.chapters]);
  check('a free-for-all of four won, and a co-op game won', T.ffa && T.notCoop && T.coop, T);
  await p.evaluate(() => openAccount()); await p.waitForTimeout(400);
  const look = () => p.evaluate(() => ({ n: document.querySelectorAll('#ac-mgs button').length, off: document.querySelectorAll('#ac-mgs .off').length, info: $('ac-minfo').textContent, wear: !!$('ac-wear'), on: $('ac-wearing').textContent, pics: [...document.querySelectorAll('#ac-mgs img')].filter((i) => i.complete && !i.naturalWidth).map((i) => i.src), code: $('ac-code').hidden }));
  let v = await look(); check('Your account, signed out: 44 medals with their pictures, the worn one, no code to type', v.n === 44 && !v.pics.length && /Bison/.test(v.on) && v.code, v);
  await p.click('#ac-mgs [data-medal="maw"]'); v = await look(); check('one not earned: what earns it, no Wear', /Maw/.test(v.info) && /Not earned yet/.test(v.info) && !v.wear, v);
  await p.click('#ac-mgs [data-medal="mp50"]'); await p.click('#ac-wear'); v = await look(); check('an earned one is worn', /50 wins/.test(v.on) && await p.evaluate(() => medalMine() === 'mp50'), v);
  await p.evaluate(() => { localStorage.setItem('terrafall.medal', 'maw'); }); check('one not earned can\'t be worn by its name', await p.evaluate(() => medalMine() !== 'maw'));
  await p.keyboard.press('Escape'); check('Esc closes it', await p.evaluate(() => $('screen-account').hidden));
  // The Murmur: real kills in a real game, by each kind of weapon, credited to whose it was; then the end screen's cards.
  const K = await p.evaluate(async () => {
    const o = {}, step = (n) => { for (let i = 0; i < n; i++) simStep(SIM_STEP); };
    newGame({ seed: 5, mode: 'colony', size: 2, rough: 0, events: false, murmur: 'active' }); UI.inGame = true; META.for = null; META.t = 0; metaTick(1);
    const L = getE(S.players[ME].lander), at = { id: 0, x: L.x + 5, y: L.y + 5 }, A = metaAchieved(), slain = () => (META.slewFor === S ? [...META.slew].sort().join() : ''), out = {};
    const wild = (type) => { const u = spawnCritter(at, type, { type: 'guard' }); u.hp = 0.5; return u; };
    const sees = (k, fn) => { META.slew = new Set(); META.slewFor = S; const u = wild('scuttler'); fn(u); out[k] = [u.dead, slain()]; if (!u.dead) killBot(u, true); };
    sees('nobody', (u) => damageBot(u, 9, undefined, undefined, true));
    sees('theirs', (u) => damageFrom(1, u, 9));
    sees('shell', (u) => shellImpact({ owner: ME, x0: u.x - 5, y0: u.y, x1: u.x, y1: u.y }));
    const bot = addBot(ME, 'warbot', at.x + 2, at.y); bot.pow = 1;
    sees('warbot', (u) => { u.x = bot.x + 1; u.y = bot.y; for (let i = 0; i < 300 && !u.dead; i++) { u.hp = Math.min(u.hp, 0.5); u.x = bot.x + 1; u.y = bot.y; simStep(SIM_STEP); } });
    o.out = out;
    // One of each: earned at the next second's look, not inside the step; the state itself knows nothing of it.
    META.slew = new Set(); const h = hashState(); META.slew.add('leech'); o.hash = h === hashState(); META.slew.clear();
    for (const k of ['scuttler', 'brute', 'leech', 'spitter', 'sapper', 'harrow']) damageFrom(ME, wild(k), 999);
    o.before = !!A['slay-brute']; META.t = 0; metaTick(1);
    o.got = Object.keys(A).filter((k) => /^slay-/.test(k)).length; o.toast = UI.msgLog.some((m) => /New medal: Brute\./.test(m.text));
    medalLS(MEDAL_KEY, 'bison'); S.winner = 1; metaEarn('win'); showGameOver(); return o;
  });
  check('a kill counts for whoever fired: not the planet\'s, not another\'s', K.out.nobody.join() === 'true,' && K.out.theirs.join() === 'true,' && K.out.shell.join() === 'true,scuttler' && K.out.warbot.join() === 'true,scuttler', K.out);
  check('one of each kind: six medals, earned after the step, nothing in the game\'s state', K.hash && !K.before && K.got === 6 && K.toast, K);
  await p.waitForFunction(() => !$('screen-over').classList.contains('flaring'), null, { timeout: 20000 }); await p.waitForTimeout(1800);
  const E = () => p.evaluate(() => ({ hid: $('o-won').hidden, medals: [...document.querySelectorAll('#o-won [data-wear]')].map((b) => b.dataset.wear + ':' + b.textContent), cards: document.querySelectorAll('#o-won .ow').length, text: $('o-won').textContent }));
  if (process.argv[2]) await p.screenshot({ path: process.argv[2] });
  let e = await E(); check('the end screen: a card for each medal and achievement of this game, medals first', !e.hid && ['scuttler', 'brute', 'leech', 'spitter', 'sapper', 'harrow'].every((k) => e.medals.includes(k + ':Wear')) && e.cards > e.medals.length, e);
  await p.click('#o-won [data-wear="harrow"]'); e = await E(); check('Wear on a card', e.medals.includes('harrow:Worn') && await p.evaluate(() => medalMine() === 'harrow'), e);
  await p.evaluate(() => metaGameOver()); check('each shown once a game', (await E()).hid);
  check('no errors on the page', !errs.length, errs);
  await b.close(); srv.close(); console.log(fails ? `${fails} FAILED` : 'medals: all passed'); process.exit(fails ? 1 : 0);
})();

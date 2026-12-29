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
  check('a chapter finished: its medal, told once', T.whole && T.news.length === 1 && /First Steps/.test(T.news[0]) && !T.again.length, [T.news, T.again]);
  check('9 wins, then 50', T.w9.join() === 'mp1' && /9 of 10/.test(T.how10) && T.w50.join() === 'mp1,mp10,mp50', [T.w9, T.how10, T.w50]);
  check('every mission: all nine', T.all === 9, T.all);
  check('every medal has its achievement or chapter, and every chapter its medal', !T.links.length && !T.chapters.length, [T.links, T.chapters]);
  check('a free-for-all of four won, and a co-op game won', T.ffa && T.notCoop && T.coop, T);
  await p.evaluate(() => openAccount()); await p.waitForTimeout(400);
  const look = () => p.evaluate(() => ({ n: document.querySelectorAll('#ac-mgs button').length, off: document.querySelectorAll('#ac-mgs .off').length, info: $('ac-minfo').textContent, wear: !!$('ac-wear'), on: $('ac-wearing').textContent, pics: [...document.querySelectorAll('#ac-mgs img')].filter((i) => i.complete && !i.naturalWidth).map((i) => i.src), code: $('ac-code').hidden }));
  let v = await look(); check('Your account, signed out: 30 medals with their pictures, the worn one, no code to type', v.n === 30 && !v.pics.length && /Bison/.test(v.on) && v.code, v);
  await p.click('#ac-mgs [data-medal="maw"]'); v = await look(); check('one not earned: what earns it, no Wear', /Maw/.test(v.info) && /Not earned yet/.test(v.info) && !v.wear, v);
  await p.click('#ac-mgs [data-medal="mp50"]'); await p.click('#ac-wear'); v = await look(); check('an earned one is worn', /50 wins/.test(v.on) && await p.evaluate(() => medalMine() === 'mp50'), v);
  await p.evaluate(() => { localStorage.setItem('terrafall.medal', 'maw'); }); check('one not earned can\'t be worn by its name', await p.evaluate(() => medalMine() !== 'maw'));
  await p.keyboard.press('Escape'); check('Esc closes it', await p.evaluate(() => $('screen-account').hidden));
  check('no errors on the page', !errs.length, errs);
  await b.close(); srv.close(); console.log(fails ? `${fails} FAILED` : 'medals: all passed'); process.exit(fails ? 1 : 0);
})();

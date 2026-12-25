// Browser check for multiplayer restore points (js/mprestore.js), on index.html from file:// (no server, no relay): the
// page plays a multiplayer game against a stand-in for the relay and the other device (it numbers every message and
// sends the other player's empty turn packets).
//  - As the host: two restore points kept, the pause menu's Restore point lists them ("2 min ago · 1:00 in game"), and
//    Ask to go back puts the question out (the host's card says it's waiting).
//  - A step of the game that throws: the banner says so (stopped.png), and Ask to go back on it takes everyone on.
//  - As a guest: the host's question shows the vote card (Agree / Refuse, the seconds left): vote.png. The other one goes quiet:
//    the countdown to the computer taking over never goes up again; and my own orders not getting through is said as that.
//  - The main menu with a stored point: Resume multiplayer game from a restore point, with its line: resume.png.
// Usage: node tools/mp-restore-e2e.js [outDir]
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require('playwright');
const out = process.argv[2] || '.';
fs.mkdirSync(out, { recursive: true });
const url = 'file://' + path.join(__dirname, '..', 'index.html');
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

/** A multiplayer game in the page: me (0 host, 1 guest) and the other person's packets from the stand-in. */
async function mpGame(page, me) {
  await page.click('#m-new');
  await page.waitForTimeout(800);
  await page.evaluate((me) => {
    const b = document.getElementById('briefing'); if (b && !b.hidden) b.click();
    const other = 1 - me, log = [];
    let seq = 0;
    window.__relay = (m) => log.push({ ...JSON.parse(JSON.stringify(m)), seq: ++seq });
    // (the other device: its packet for every turn, as soon as ours for that turn goes out)
    window.__pump = () => {
      while (log.length) {
        const m = log.shift();
        if (m.t === 'turn' && m.p === me) mpIn({ t: 'turn', p: other, turn: m.turn, d: m.d, e: MP.epoch, o: [], seq: ++seq });
        mpIn(m);
      }
    };
    S.players.forEach((P, k) => { if (k < 2) P.name = ['Ada', 'Bo'][k]; });
    NET.code = 'KQ7WZ'; NET.me = me;
    NET.startMsg = { t: 'start', settings: { mode: 'versus', shape: S.shape || 0, gid: 'e2e1', players: 2 }, players: [{ seat: 0, name: 'Ada' }, { seat: 1, name: 'Bo' }] };
    mpStart({ me, humans: [0, 1], send: (m) => window.__relay(m) });
    mprReset();
    setInterval(() => window.__pump(), 20);
  }, me);
  await page.waitForTimeout(500);
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const newPage = async () => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    page.setDefaultTimeout(240000); // (a loaded machine is slow to open the page)
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    await page.addInitScript(() => { window.BOTFALL_NO_SW = true; });
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'), null, { timeout: 240000 });
    await page.evaluate(() => { UI.menu.seed = 21; }); // (the same planet every time: on some, what is set up below finds no room or no way)
    await page.waitForTimeout(1200);
    return page;
  };

  // The host: points kept as the minutes pass, and the pause menu's list.
  const host = await newPage();
  await mpGame(host, 0);
  // (two minutes on: the game is run along here rather than waited for)
  await host.evaluate(() => { for (let n = 0; n < 180 * 30 / 3 + 30 && S.time < 181; n++) { mpFrame(0.12); window.__pump(); } });
  const pts = await host.evaluate(() => MPR.points.map((e) => Math.round(e.time)));
  check('the host keeps a restore point each game minute', pts.join() === '180,120,60', pts);
  await host.click('#btn-pause');
  await host.waitForTimeout(300);
  const menu = await host.evaluate(() => ({ group: !document.getElementById('p-mpr-group').hidden, solo: !document.getElementById('p-checkpoint-group').hidden, opts: [...document.querySelectorAll('#p-mpr option')].map((o) => o.textContent), hint: document.getElementById('p-mpr-hint').textContent }));
  check('the pause menu lists the host\'s restore points (and not the solo ones)', menu.group && !menu.solo && menu.opts.length === 3 && /^just now · 3:00 in game$/.test(menu.opts[0]) && /^2 min ago · 1:00 in game$/.test(menu.opts[2]), menu);
  check('the hint names who votes', /Bo gets a card/.test(menu.hint), menu.hint);
  await host.selectOption('#p-mpr', '1');
  await host.click('#p-mpr-ask');
  await host.waitForTimeout(400);
  const asked = await host.evaluate(() => ({ vote: !!MP.vote, card: !document.getElementById('mp-vote').hidden, text: document.getElementById('mp-vote-text').textContent, cancel: !document.getElementById('mp-vote-cancel').hidden, yes: !document.getElementById('mp-vote-yes').hidden }));
  check('Ask to go back puts the question out; the host\'s card waits, with Call it off', asked.vote && asked.card && /^You asked to go back a minute, to 2:00 in game: /.test(asked.text) && /0 of 1 agreed/.test(asked.text) && asked.cancel && !asked.yes, asked);
  await host.screenshot({ path: path.join(out, 'pause.png') });
  // (the stand-in agrees: the game goes back for everyone)
  await host.evaluate(() => mpIn({ t: 'rv', p: 1, id: MP.vote.id, yes: true, seq: 99999 }));
  await host.waitForTimeout(600);
  const rolled = await host.evaluate(() => ({ t: Math.round(S.time), e: MP.epoch, card: !document.getElementById('mp-vote').hidden, pause: !document.getElementById('screen-pause').hidden }));
  check('with everyone agreed the game goes back, the card and the pause menu close', rolled.e === 1 && rolled.t >= 120 && rolled.t < 125 && !rolled.card && !rolled.pause, rolled);
  const stored = await host.evaluate(() => { const r = mprRead(); return r && { what: r.what, time: Math.round(r.time), places: r.players.map((P) => P && P.name).join() }; });
  check('the latest point is stored for a resume', stored && stored.time === 180 && stored.places === 'Ada,Bo', stored);

  // A step of the game that throws, on every device: the banner says so, and its button goes back to the last restore point.
  await host.evaluate(() => { const bad = S, step = simStep; window.simStep = (dt) => { if (S === bad) throw new Error('a step that fails (this test)'); step(dt); }; });
  await host.waitForTimeout(900);
  const banner = () => host.evaluate(() => ({ shown: !document.getElementById('mp-banner').hidden, text: document.getElementById('mp-banner-text').textContent, btn: document.getElementById('mp-banner-btn').hidden ? '' : document.getElementById('mp-banner-btn').textContent, tick: S.tick, fits: document.getElementById('mp-banner-text').scrollWidth <= document.getElementById('mp-banner-text').clientWidth }));
  const stop1 = await banner(); await host.waitForTimeout(700); const stop2 = await banner();
  check('a step that fails: the game stands still, and the banner says so', stop1.shown && /^An error stopped the game for everyone\. Your last restore point: /.test(stop1.text) && stop1.fits && stop1.btn === 'Ask to go back' && stop1.tick === stop2.tick, [stop1, stop2]);
  await host.screenshot({ path: path.join(out, 'stopped.png') });
  await host.click('#mp-banner-btn');
  await host.waitForTimeout(400);
  const again = await host.evaluate(() => ({ vote: !!MP.vote, card: !document.getElementById('mp-vote').hidden }));
  await host.evaluate(() => mpIn({ t: 'rv', p: 1, id: MP.vote.id, yes: true, seq: 999999 }));
  await host.waitForTimeout(1500);
  const on = await host.evaluate(() => ({ broken: mpBroken(), e: MP.epoch, t: S.time, text: document.getElementById('mp-banner').hidden ? '' : document.getElementById('mp-banner-text').textContent }));
  await host.waitForTimeout(700);
  check('its button asks to go back, and with everyone agreed the game goes on', again.vote && again.card && !on.broken && on.e === 2 && !/error/.test(on.text) && (await host.evaluate(() => S.time)) > on.t, [again, on]);

  // A guest: the host's question, and the vote card.
  const guest = await newPage();
  await mpGame(guest, 1);
  await guest.evaluate(() => mpIn({ t: 'rq', p: 0, id: '0.1.0', who: [1], time: S.time > 1 ? 0 : 0, ago: 3, seq: 99998 }));
  await guest.evaluate(() => { MP.vote.time = 720; });
  await guest.waitForTimeout(400);
  const card = await guest.evaluate(() => ({ card: !document.getElementById('mp-vote').hidden, text: document.getElementById('mp-vote-text').textContent, yes: !document.getElementById('mp-vote-yes').hidden, no: !document.getElementById('mp-vote-no').hidden, clock: document.getElementById('mp-vote-clock').textContent }));
  check('the guest gets the card: Host wants to go back, Agree / Refuse, the seconds left', card.card && /^Ada \(host\) wants to go back 3 minutes, to 12:00 in game\.$/.test(card.text) && card.yes && card.no && /^(30|29|28) s$/.test(card.clock), card);
  await guest.screenshot({ path: path.join(out, 'vote.png') });
  const now = await guest.evaluate(() => { MP.vote.ago = 0; mprTick(); const t = document.getElementById('mp-vote-text').textContent; MP.vote.ago = 3; return t; });
  check('a restore point of just now is said as a person would', /wants to go back less than a minute, to 12:00 in game\.$/.test(now), now);
  await guest.click('#mp-vote-no');
  await guest.waitForTimeout(400);
  const after = await guest.evaluate(() => ({ vote: !!MP.vote, card: !document.getElementById('mp-vote').hidden, toast: [...document.querySelectorAll('#toasts *')].map((e) => e.textContent).join(' | ') }));
  check('Refuse calls it off, with a line', !after.vote && !after.card && /refused to go back/.test(after.toast), after);

  // The other one goes quiet for as long as it takes, and longer (the word that lets them go doesn't come back). And only my own orders missing.
  const quiet = await guest.evaluate(() => {
    const pump = window.__pump, said = [], relay = window.__relay, el = document.getElementById('mp-banner'), run = (n) => { const all = []; for (let k = 0; k < n; k++) { mpFrame(0.1); mpBannerTick(); all.push(el.hidden ? '' : document.getElementById('mp-banner-text').textContent); } return all; };
    window.__pump = () => {}; const kept = []; window.__relay = (m) => kept.push(m);
    said.push(...run(260));
    const drops = kept.filter((m) => m.t === 'drop').map((m) => m.p);
    // (they are back, and mine are the ones that don't get through)
    for (let T = MP.turn, n = 0; n < 4; T++, n++) mpIn({ t: 'turn', p: 0, turn: T, d: MP.d, e: MP.epoch, o: [], seq: 1e6 + T });
    const own = run(20).at(-1);
    window.__relay = relay; window.__pump = pump; for (const m of kept) if (m.t !== 'drop') relay(m); pump(); mpFrame(0.1); mpBannerTick();
    return { said: said.filter((t, k) => t && t !== said[k - 1]), drops, own, after: el.hidden };
  });
  const secs = quiet.said.map((t) => +(/in (\d+) s\)$/.exec(t) || [])[1]).filter(Number.isFinite), last = quiet.said.at(-1);
  check('waiting for them: the seconds only ever go down, and then it says any moment now', /^Waiting for Ada…$/.test(quiet.said[0]) && secs.length > 8 && secs.every((s, k) => !k || s < secs[k - 1]) && last === 'Waiting for Ada (the computer takes over any moment now)' && quiet.drops.includes(0), quiet);
  check('my own orders not getting through: it says that, not "Waiting for You"', quiet.own === 'Your connection is holding the game up: still trying to get through…' && quiet.after, quiet.own);

  // The main menu with a stored point (the host's page after the game dropped).
  const menuPage = await newPage();
  await menuPage.evaluate(() => {
    const game = serializeGame();
    localStorage.setItem('terrafall.mpResume.v1.game', game);
    localStorage.setItem('terrafall.mpResume.v1', JSON.stringify({ v: 1, gid: 'e2e2', code: 'KQ7WZ', me: 0, settings: { mode: 'versus', teams: true, shape: 2, gid: 'e2e2', players: 4 }, players: [{ name: 'Ada' }, { name: 'Bo' }, { name: 'Cy' }, { name: 'Di' }], what: 'Teams 2v2 on Crossroads', time: 47 * 60 + 12, at: Date.now() - 65000, len: game.length }));
    syncRejoin();
  });
  await menuPage.waitForTimeout(400);
  const offer = await menuPage.evaluate(() => ({ shown: !document.getElementById('m-mpresume').hidden, btn: document.getElementById('m-mpresume-go').textContent, sum: document.getElementById('m-mpresume-sum').textContent }));
  check('the main menu offers Resume multiplayer game from a restore point, with its line', offer.shown && /Resume multiplayer game from a restore point/.test(offer.btn) && offer.sum === 'Teams 2v2 on Crossroads, minute 47, saved 1 min ago', offer);
  await menuPage.screenshot({ path: path.join(out, 'resume.png') });
  menuPage.on('dialog', (d) => d.accept());
  await menuPage.click('#m-mpresume-x');
  await menuPage.waitForTimeout(300);
  const gone = await menuPage.evaluate(() => ({ shown: !document.getElementById('m-mpresume').hidden, stored: localStorage.getItem('terrafall.mpResume.v1') }));
  check('Dismiss forgets it', !gone.shown && !gone.stored, gone);

  check('no page errors', !errors.length, errors);
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
  process.exitCode = fails ? 1 : 0;
})();

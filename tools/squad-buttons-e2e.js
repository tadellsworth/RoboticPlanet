// Browser check, on index.html from file:// (no server, no relay), of what a page shows for spacecraft and submarines, and of when
// Rejoin is offered:
//  - The Orbital platforms: with a Gunship selected the bar's tip is a Gunship's; a warbot's as ever. A Drop Outpost's panel has a Shuttle
//    land it (on Crossroads a Cargo Plane, as ever).
//  - A Dropship there and a Troop Sub on The Gray Sound: the Land buttons say how many can go, by themselves as warbots come and go, on the
//    panel, in the Army panel's tab and in the banner; a press with nobody to go says why; a real press and landing takes that many.
//  - A multiplayer game (a stand-in for the relay and the other device): Rejoin is remembered while it goes on, forgotten once its end is
//    shown, and stays forgotten when the line comes back (a shared campaign's only once the campaign is over); a restore point taken after all remembers it again.
// Usage: node tools/squad-buttons-e2e.js [outDir]
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require('playwright');
const out = process.argv[2] || '.';
fs.mkdirSync(out, { recursive: true });
const url = 'file://' + path.join(__dirname, '..', 'index.html');
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

(async () => {
  const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const errors = [];
  /** A page with a new game on the map whose settings have `key` (none: Crossroads). */
  const game = async (key) => {
    const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })).newPage();
    page.setDefaultTimeout(240000); // (a loaded machine is slow to open the page)
    page.on('pageerror', (e) => errors.push(`${key}: ${e.message}`));
    await page.addInitScript(() => { window.BOTFALL_NO_SW = true; });
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'));
    await page.evaluate((key) => { UI.menu.seed = 9; if (key) UI.menu.shape = SHAPE_PRESETS.findIndex((s) => s[key]); UI.menu.size = 1; }, key);
    await page.waitForTimeout(500);
    await page.click('#m-new');
    await page.waitForTimeout(1500);
    await page.evaluate(() => { const g = document.getElementById('briefing'); if (g && !g.hidden) g.click(); for (const P of S.players) P.ai = false; });
    return page;
  };
  const tip = (page) => page.evaluate(() => { refreshSelection(); return document.querySelector('.sel-mouse').textContent; });
  const text = (page, sel) => page.evaluate((sel) => [...document.querySelectorAll(sel)].map((e) => e.textContent), sel);
  /** The text of `sel` once it says `want`, or what it says after 30 s (the panel follows four times a second: on a loaded machine, later). */
  const comes = async (page, sel, want) => { await page.waitForFunction(([sel, want]) => { const e = document.querySelector(sel); return e && e.textContent.includes(want); }, [sel, want], { timeout: 30000 }).catch(() => {}); return (await text(page, sel))[0]; };
  const lastToast = (page) => page.evaluate(() => { const L = UI.msgLog; return L.length ? L[L.length - 1].text : ''; });

  // ---- the craft: a Dropship and a Troop Sub
  const craft = async (key, padType, craftType, name) => {
    const page = await game(key);
    await page.evaluate(([padType, craftType]) => {
      const L = getE(S.players[ME].lander), z = S.zone[tIdx(L.x, L.y)], free = (i, j) => { const t = tIdx(i, j); return inMap(i, j) && S.terrain[t] === T_GROUND && !S.bAt[t] && !S.res[t] && !S.road[t] && S.zone[t] === z; };
      let at = null;
      for (let r = 4; r < 16 && !at; r++) for (let j = L.y - r; j <= L.y + r && !at; j++) for (let i = L.x - r; i <= L.x + r; i++) if (Math.max(Math.abs(i - L.x), Math.abs(j - L.y)) === r && [0, 1].every((a) => [0, 1].every((b) => free(i + a, j + b)))) { at = [i, j]; break; }
      const b = addBuilding(ME, padType, at[0], at[1], true); b.stock.fuel = 20;
      const D = addBot(ME, craftType, b.x, b.y); D.bat = 100; parkCraft(D, b);
      L.keepW = 0;
      window.__men = (n) => { // (n warbots in the Command Base, all with Ammo)
        for (const u of S.bots) if (u.owner === ME && u.type === 'warbot' && u.inside === L.id) u.dead = true;
        L.garrison = L.garrison.filter((id) => { const u = getE(id); return u && !u.dead; }); S.bots = S.bots.filter((u) => !u.dead);
        for (let k = 0; k < n; k++) { const u = addBot(ME, 'warbot', L.x, L.y); u.inside = L.id; u.ammo = botMag('warbot', ME); u.bat = 100; L.garrison.push(u.id); }
      };
      window.__D = D.id; __men(3);
      openBotSheet(D);
    }, [padType, craftType]);
    await page.waitForTimeout(500);
    const says = (n, want) => page.evaluate((n) => __men(n), n).then(() => comes(page, '#sh-sp-sq-w', want)), three = await says(3, 'Land 3 Warbots');
    await page.screenshot({ path: path.join(out, `${craftType}.png`) });
    const one = await says(1, 'Land 1 Warbot'), six = await says(9, 'Land 6 Warbots'), none = await says(0, 'Land Warbots');
    check(`${name}: the Land button says how many can go, by itself as they come and go`, three === 'Land 3 Warbots' && one === 'Land 1 Warbot' && six === 'Land 6 Warbots' && none === 'Land Warbots', [three, one, six, none]);
    await page.click('#sh-sp-sq-w'); await page.waitForTimeout(300);
    const no = await page.evaluate(() => ({ mode: R.mode, sheet: !!document.getElementById('sh-sp-sq-w') })), why = await lastToast(page);
    check(`${name}: a press with nobody to go says why and picks nothing`, no.mode !== 'space' && no.sheet && why === `No free armed warbots can reach its ${key === 'ocean' ? 'Sub Pen' : 'Launch Pad'}.`, [no, why]);
    await page.evaluate(() => { __men(2); openArmySheet('air'); });
    const row = await comes(page, '[data-act="spsquad"][data-k="warbot"]', '2 Warbots');
    check(`${name}: the Army panel's row says it too`, row === '2 Warbots', row);
    await page.evaluate(() => { __men(3); openBotSheet(getE(__D)); });
    await comes(page, '#sh-sp-sq-w', 'Land 3 Warbots');
    await page.click('#sh-sp-sq-w'); await page.waitForTimeout(400);
    const picks = (n) => page.evaluate((n) => __men(n), n).then(() => comes(page, '#banner-text', `lands ${n} Warbots`)), ask0 = await picks(3), ask5 = await picks(5), ask = await picks(3);
    const went = await page.evaluate(async () => { // (a landing spot picked as a tap does, then the banner's own button)
      const D = getE(__D), L = getE(S.players[ME].lander), t = craftLandSpot(D, L.x, L.y, 14); spaceTap(t % S.W, (t / S.W) | 0); await new Promise((r) => setTimeout(r, 300));
      const say = document.getElementById('banner-text').textContent; document.getElementById('banner-ok').click(); await new Promise((r) => setTimeout(r, 300)); return { say, n: D.mission ? D.mission.n : 0 };
    });
    check(`${name}: the banner names the same number, and that many are sent`, /lands 3 Warbots: /.test(ask0) && /lands 5 Warbots: /.test(ask5) && /lands 3 Warbots: /.test(ask) && /Land 3 Warbots here\?/.test(went.say) && went.n === 3, [ask0, ask5, ask, went]);
    await page.evaluate(() => { __men(9); openBotSheet(getE(__D)); });
    const out1 = await comes(page, '#sh-sp-sq-w', 'Land Warbots'); await page.click('#sh-sp-sq-w'); await page.waitForTimeout(300);
    const out2 = [await page.evaluate(() => R.mode), await lastToast(page)];
    check(`${name}: while they board, no number, and a press says it is on its way`, out1 === 'Land Warbots' && out2[0] !== 'space' && /already on a (flight|run)|must be (parked|in)/.test(out2[1]), [out1, out2]);
    if (key === 'orbital') {
      const t = await page.evaluate(() => { const L = getE(S.players[ME].lander), g = addBot(ME, 'gunship', L.x, L.y), w = addBot(ME, 'warbot', L.x, L.y); window.__g = g.id; window.__w = w.id; closeSheet(); setMode('normal'); selectBots([g.id]); return 1; }) && await tip(page);
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(out, 'gunship.png') });
      const fit = await page.evaluate(() => { const r = document.querySelector('.sel-mouse').getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; });
      const both = await page.evaluate(() => { selectBots([__g, __w]); }) || await tip(page), w = await page.evaluate(() => { selectBots([__w]); }) || await tip(page), usual = await page.evaluate(() => SEL_MOUSE_HINT);
      check('A Gunship selected: the tip says how it attacks, holds over space and goes home, and it fits', /Gunships attack it\. Right-click open space or ground and they hold there\. Right-click a Launch Pad of yours/.test(t) && !/Barracks/.test(t) && fit, [t, fit]);
      check('Warbots selected, with a Gunship or without: the usual tip', both === usual && w === usual, [both, w]);
      const desc = await page.evaluate(() => { const L = getE(S.players[ME].lander); selectBots([]); const D = addBuilding(ME, 'dropost', L.x + 5, L.y + 5, true); D.airSupply = true; D.keep = { fuel: 3 }; openBuildingSheet(D); refreshSheet(); return [document.querySelector('#sheet .desc').textContent, document.getElementById('sh-keep-hint').textContent]; });
      await page.screenshot({ path: path.join(out, 'drop-outpost.png') });
      check('A Drop Outpost\'s panel out in space: a Shuttle lands it', /a Shuttle lands/.test(desc[0]) && !/plane|parachute/i.test(desc[0]), desc);
      check('...and its supply orders come by Shuttle, 10 goods a flight', /A Shuttle flies them in, 10 goods a flight/.test(desc[1]), desc[1]);
    }
    await page.context().close();
  };
  const rejoin = async () => {
    const page = await game('');
    const desc = await page.evaluate(() => { const L = getE(S.players[ME].lander), D = addBuilding(ME, 'dropost', L.x + 5, L.y + 5, true); openBuildingSheet(D); return document.querySelector('#sheet .desc').textContent; });
    check('...and on a planet a Cargo Plane drops it, as ever', /Cargo Plane/.test(desc) && !/Shuttle/.test(desc), desc);

    // ---- Rejoin: a multiplayer game against a stand-in
    const start = () => page.evaluate(() => {
      let seq = 0;
      const log = []; window.__relay = (m) => log.push({ ...JSON.parse(JSON.stringify(m)), seq: ++seq });
      window.__pump = () => { while (log.length) { const m = log.shift(); if (m.t === 'turn' && m.p === 0) mpIn({ t: 'turn', p: 1, turn: m.turn, d: m.d, e: MP.epoch, o: [], seq: ++seq }); mpIn(m); } };
      NET.code = 'KQ7WZ'; NET.id = 'e2e'; NET.seat = 0; NET.onStart = null; // (the game is the one on this page)
      window.__start = () => netIn(JSON.stringify({ t: 'start', settings: { mode: 'versus', shape: S.settings ? S.settings.shape || 0 : 0, gid: 'e2e1', players: 2 }, players: [{ seat: 0, name: 'Ada' }, { seat: 1, name: 'Bo' }] }));
      __start();
      mpStart({ me: 0, humans: [0, 1], send: (m) => window.__relay(m) });
      setInterval(() => window.__pump(), 20);
    });
    const remembered = () => page.evaluate(() => { const i = netRejoinInfo(); return i && i.code; });
    await start(); await page.waitForTimeout(500);
    const during = await remembered();
    await page.evaluate(() => __start());
    check('A multiplayer game going on is remembered for Rejoin, also when the line comes back', during === 'KQ7WZ' && await remembered() === 'KQ7WZ', during);
    // (a campaign's battle that ends: its year goes on, so it stays remembered)
    const camp = await page.evaluate(() => { const c = S.contingency, w = S.winner; S.contingency = { k: 1 }; S.winner = 0; netRemember(false); __start(); const r = !!netRejoinInfo(); S.contingency = c; S.winner = w; return r; });
    check('...and a shared campaign\'s battle that has been won too (its year goes on)', camp, camp);
    // (a shared campaign on the globe, no battle on: over, it has nothing to rejoin; still going, or not here yet (a page come back), it has)
    const globe = await page.evaluate(() => { const was = CGP.G, on = MP.on, r = {}; MP.on = false; for (const [k, C] of [['over', { stage: 'over' }], ['going', { stage: 'plan' }], ['waiting', null]]) { CGP.G = { C }; __start(); cgmOnStart(NET.startMsg); r[k] = !!netRejoinInfo(); } CGP.G = was; MP.on = on; __start(); return r; });
    check('...a campaign on the globe while it goes on or is still being fetched, not once it is over', !globe.over && globe.going && globe.waiting, globe);
    await page.evaluate(() => { S.winner = 1; S.endHow = 'capture'; S.players[0].out = true; });
    await page.waitForFunction(() => UI.overShown && !document.getElementById('screen-over').hidden);
    const after = await remembered();
    await page.evaluate(() => __start());
    const back = await remembered();
    check('Its end shown: forgotten, and still so when the line comes back', !after && !back, [after, back]);
    const rolled = await page.evaluate(() => { startSpaceMode('squad', S.bots.find((u) => u.owner === ME).id, { sub: 'warbot' }); S.winner = -1; S.endHow = null; S.players[0].out = false; mprVote('rolled', null, { time: S.time, e: 1 }); return { r: !!netRejoinInfo(), over: !document.getElementById('screen-over').hidden, shown: UI.overShown, mode: R.mode, act: UI.spaceAct, banner: !document.getElementById('banner').hidden }; });
    check('Everyone back at a restore point after all: the end screen goes, a landing being picked is called off, and it is remembered again', rolled.r && !rolled.over && !rolled.shown && rolled.mode === 'normal' && !rolled.act && !rolled.banner, rolled);
    await page.evaluate(() => { S.winner = 1; S.endHow = 'capture'; S.players[0].out = true; });
    await page.waitForFunction(() => UI.overShown && !document.getElementById('screen-over').hidden);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'));
    await page.waitForTimeout(800);
    const menu = await page.evaluate(() => { const b = document.getElementById('m-rejoin'); return { hidden: b.hidden, info: netRejoinInfo() }; });
    check('The page reloaded from the end screen: the main menu has no Rejoin button', menu.hidden && !menu.info, menu);
  };
  await Promise.all([craft('orbital', 'launchpad', 'dropship', 'Orbital platforms, Dropship'), craft('ocean', 'subpen', 'troopsub', 'The Gray Sound, Troop Sub'), rejoin()]); // (three pages side by side)
  check('no page errors', !errors.length, errors);
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
  process.exitCode = fails ? 1 : 0;
})().catch((e) => { console.log('FAIL ' + e.message.slice(0, 900)); process.exit(1); });

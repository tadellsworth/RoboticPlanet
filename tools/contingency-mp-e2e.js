// Browser check for a Contingency campaign with several people (js/contingency-mp-ui.js), on index.html served from here:
// two pages, each a person's device, and the real relay's room (relay/src/index.js) run in this script on the stand-in
// runtime of relay/test, the pages' sockets led to it by Playwright. Nothing leaves this computer.
//  - The room: the host opens it from Campaigns, the guest joins by the code; callsigns, ready, the host's settings.
//  - A year: both plan, nobody is told what the other did, Ready taken back, the reveal, the battles, the report.
//  - A page reloaded in the middle of a year comes back to its own orders; a person who leaves is covered, and is back.
// Usage: node tools/contingency-mp-e2e.js [outDir]   (outDir: screenshots; about a minute)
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
  const rooms = new Map(), log = [];
  let opening = Promise.resolve(); // (one socket at a time: the stand-in's WebSocketPair is a global)
  const route = async (page) => page.routeWebSocket(/relay\.test\/room\//, (ws) => {
    const u = new URL(ws.url()), code = u.pathname.split('/')[2], q = Object.fromEntries(u.searchParams);
    if (!rooms.has(code)) rooms.set(code, new Room(roomState(), {}));
    const held = []; let D = null, gone = false;
    opening = opening.then(async () => {
      D = await connect(rooms.get(code), q, { code, out: { push: (t) => { if (!gone) ws.send(t); } } });
      for (const t of held) await D.sayText(t);
    });
    ws.onMessage((t) => { if (!/"ping"/.test(t)) log.push(t); if (D) D.sayText(t); else held.push(t); });
    ws.onClose(() => { gone = true; if (D) D.drop(); });
  });
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const errors = [];
  const device = async (name, gl) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: out ? 2 : 1 });
    await ctx.addInitScript(([name, gl]) => {
      window.BOTFALL_NO_SW = true;
      try { if (!localStorage.getItem('terrafall.name')) localStorage.setItem('terrafall.name', name); localStorage.setItem('terrafall.contingency.coach', '1'); } catch (e) { /* none */ }
      if (!gl) { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return /webgl/.test(k) ? null : g.call(this, k, ...a); }; }
    }, [name, gl]);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`${name}: ${e.message} ${(e.stack || '').split('\n')[1] || ''}`));
    await route(page);
    await open(page);
    return page;
  };
  const open = async (page) => {
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof cgmLobby === 'function' && typeof NET === 'object' && !!NET.onLobby && !!document.getElementById('m-contingency'), null, { timeout: 60000 });
    await page.evaluate(() => { const s = document.getElementById('splash'); if (s) s.hidden = true; });
  };
  const shot = async (page, name) => { if (out) { await page.waitForTimeout(700); await page.screenshot({ path: path.join(out, name + '.png') }); } };
  const txt = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); return e && !e.hidden ? e.textContent.replace(/\s+/g, ' ').trim() : null; }, sel);
  const until = (page, f, x, ms = 15000) => page.waitForFunction(f, x, { timeout: ms }).then(() => true, () => false);

  /* the room */
  const A = await device('Tess', true), B = await device('Riley', false);
  await A.evaluate(() => openContingency());
  await A.evaluate(() => cgSheet('slots'));
  await A.click('[data-x="m-room"]');
  check('Play with others opens a room with a code', await until(A, () => CG.sheet === 'room' && !!document.querySelector('.cgm-code b')), await A.evaluate(() => [CG.sheet, NET.state, NET.error]));
  const code = await A.evaluate(() => NET.code);
  check('alone in it, it can\'t start', await A.evaluate(() => { const b = document.querySelector('.cg-start'); return b.getAttribute('aria-disabled') === 'true' && /two to four/.test(b.textContent); }));
  await B.evaluate((c) => openMulti(c), code);
  await B.click('#mp-join');
  check('the guest\'s Join goes to the campaign\'s room', await until(B, () => CG.on && CG.sheet === 'room' && NET.seats.length === 2 && document.getElementById('screen-mp').hidden), await B.evaluate(() => [CG.on, CG.sheet, NET.seats]));
  await until(A, () => NET.seats.filter((s) => s.on).length === 2 && NET.seats.every((s) => s.color >= 0));
  await B.click('[data-x="m-cs"][data-k="2"]');
  check('the guest takes a callsign, and both see it', await until(A, () => [...document.querySelectorAll('.cgm-who')].map((e) => e.textContent).join() === 'You · host,Computer,Riley,Computer') && await until(B, () => CGN.cs === 2), await txt(A, '.cgs-picks'));
  check('a callsign that\'s taken can\'t be picked', await A.evaluate(() => document.querySelector('[data-x="m-cs"][data-k="2"]').disabled));
  await A.click('[data-x="m-set"][data-o="clock"][data-k="0"]');
  await A.selectOption('select[data-o="diff"]', 'medium');
  check('the host\'s settings show on the guest\'s, and only the host can change them', await until(B, () => { const on = (o) => { const e = document.querySelector(`[data-o="${o}"].on`); return e && e.dataset.k; }; return on('clock') === '0' && document.querySelector('select[data-o="diff"]').value === 'medium' && document.querySelector('[data-o="clock"]').disabled; }));
  await A.click('#cgs-advb'); await A.fill('#cg-o-seed', '77'); await A.waitForTimeout(200);
  check('the host\'s Advanced: a doctrine for each computer\'s vanguard, and the seed', await A.evaluate(() => document.querySelectorAll('#cgs-adv [data-doc]').length === 2 && NET.settings && true) && await until(B, () => NET.settings.cg.seed === '77'));
  await A.click('#cgs-advx');
  await shot(A, 'room-host'); await shot(B, 'room-guest');
  await B.click('[data-x="m-ready"]');
  check('Ready shows to the host', await until(A, () => /Everyone is ready/.test(document.querySelector('.cg-start').textContent)));

  /* the start */
  await A.click('[data-x="m-start"]');
  const on = () => cgmOn() && CG.run && CGP.G.C.stage === 'plan' && !CGA.show;
  check('the campaign starts on both', await until(A, on) && await until(B, on), [await A.evaluate(() => [NET.state, !!CGP.G]), await B.evaluate(() => [NET.state, !!CGP.G])]);
  const same = async () => { const [a, b] = [await A.evaluate(() => [CGP.G.base.mp.n | 0, cgmSum(CGP.G.base)]), await B.evaluate(() => [CGP.G.base.mp.n | 0, cgmSum(CGP.G.base)])]; return a.join() === b.join(); };
  check('the same campaign on both, each on its own side', await same() && await A.evaluate(() => contMe(CG.run) === 0 && CG.run.sides[0].cs === 0) && await B.evaluate(() => contMe(CG.run) === 1 && CG.run.sides[1].cs === 2 && CG.run.mp.names.join() === 'Tess,Riley'));
  check('the bar of names', /You.*Planning.*Riley.*Planning.*Computer/.test(await txt(A, '#cg-people')), await txt(A, '#cg-people'));
  const order = (page) => page.evaluate(() => { const me = contMe(CG.run), gr = contGroups(CG.run, me)[0]; CG.group = gr.id; const t = [...cgTargets()][0]; cgTap(t); cgSheetAct('fort', { t: CG.run.sides[me].home }); return Object.keys(CG.run.orders).length; });
  log.length = 0;
  check('both give orders', await order(A) === 1 && await order(B) === 1);
  await A.waitForTimeout(400);
  check('and nothing of them has gone round', !log.some((t) => /"k":"acts"/.test(t)), log.slice(0, 3));
  await shot(A, 'plan');
  await A.click('#cg-end');
  check('Ready: the button turns to Not ready, and the other sees it', await until(A, () => document.getElementById('cg-end').textContent === 'Not ready' && !cgmMayPlan()) && await until(B, () => /Tess Ready/.test(document.getElementById('cg-people').textContent.replace(/\s+/g, ' ').replace(', COBALT', ' '))), [await txt(A, '#cg-end'), await txt(B, '#cg-people')]);
  check('it says who it waits for', /Waiting for Riley/.test(await txt(A, '#cg-orders')), await txt(A, '#cg-orders'));
  await A.click('#cg-end');
  check('Not ready takes it back', await until(A, () => cgmMayPlan() && document.getElementById('cg-end').textContent === 'Ready'));

  /* a page reloaded in the middle of a year */
  await B.evaluate(() => cgSave());
  await open(B);
  check('the main menu offers the way back', await until(B, () => !document.getElementById('m-rejoin').hidden));
  await B.evaluate(() => document.getElementById('m-rejoin').click());
  check('a reloaded page is back in the campaign, its orders kept', await until(B, () => cgmOn() && CGP.G.C.stage === 'plan') && await B.evaluate(() => Object.keys(CG.run.orders).length === 1 && CGP.G.mine.length >= 1), await B.evaluate(() => [CG.on, CG.sheet, NET.state, CG.run && Object.keys(CG.run.orders)]));

  /* years */
  const year = async (who = [A, B]) => {
    const y = await A.evaluate(() => CG.run.turn);
    for (const P of who) await P.evaluate(() => { if (cgmMayPlan()) { if (CG.sheet === 'offer') cgSheetAct('no', {}); cgEndTurn(); } });
    let board = false;
    for (let k = 0; k < 240; k++) {
      const st = await Promise.all(who.map((P) => P.evaluate(() => ({ s: CGP.G.C.stage, y: CGP.G.base.turn, sheet: CG.sheet, mine: cgmMyChoices(CGP.G).length }))));
      if (st.some((x) => x.s === 'over') || st.every((x) => x.y > y && x.s === 'plan')) return board;
      if (st[0].s === 'battles' && !board) { board = true; check(`T+${y}: the battles are listed on both`, await until(A, () => CG.sheet === 'board' || CGP.G.C.stage !== 'battles') && (who.length < 2 || await until(B, () => CG.sheet === 'board' || CGP.G.C.stage !== 'battles'))); await shot(A, `battles-T${y}`); }
      for (const [k, P] of who.entries()) if (st[k].mine) await P.evaluate(() => { const b = document.querySelector('[data-x="m-auto"]'); if (b) b.click(); });
      await wait(120);
    }
    check(`T+${y} came to its end`, false, await Promise.all(who.map((P) => P.evaluate(() => ({ C: CGP.G.C, up: CGP.G.up })))));
    return board;
  };
  let boards = 0;
  for (let k = 0; k < 7; k++) {
    boards += await year();
    if (!k) { check('the year\'s report opens on both', await until(A, () => CG.sheet === 'report') && await until(B, () => CG.sheet === 'report')); await shot(A, 'report'); }
    if (k < 3) for (const P of [A, B]) await P.evaluate(() => { CG.sheet && cgSheet(null); const me = contMe(CG.run); for (const g of contGroups(CG.run, me)) { CG.group = g.id; const T = [...cgTargets()]; const t = T.find((x) => CG.run.t[x].owner >= 0 && CG.run.t[x].owner !== me) ?? T.find((x) => CG.run.t[x].owner < 0) ?? T[0]; if (t !== undefined) cgTap(t); } });
  }
  check('seven years on, the same campaign on both, with battles on the way', await same() && boards > 0, boards);
  check('it\'s kept on both devices', await A.evaluate(() => contSlotRun(CGP.slot).turn === CGP.G.base.turn) && await B.evaluate(() => !!contSlotRun(CGP.slot).mp));

  /* leaving, and coming back */
  await B.click('#cg-exit');
  check('leaving asks once', await B.evaluate(() => CG.on && !!CGP.G) && /Leave the room/.test(await txt(B, '#cg-orders')), await txt(B, '#cg-orders'));
  await B.click('#cg-exit');
  check('the second press leaves; the computer holds the ground', await until(B, () => !CG.on && !CGP.G) && await until(A, () => /Riley.*Away: ground held/.test(document.getElementById('cg-people').textContent)), await txt(A, '#cg-people'));
  await year([A]);
  await B.evaluate(() => document.getElementById('m-rejoin').click());
  check('back again, a year later', await until(B, () => cgmOn()) && await until(A, () => /Riley, VIRIDIANPlanning/.test(document.getElementById('cg-people').textContent)) && await same(), [await txt(A, '#cg-people'), await B.evaluate(() => [CG.sheet, NET.state])]);

  /* two against two: four people, the host picks the pairs */
  await A.click('#cg-exit'); await A.click('#cg-exit'); await A.waitForTimeout(500);
  await A.evaluate(() => openContingency()); await A.click('[data-x="m-room"]');
  await until(A, () => CG.sheet === 'room' && !!document.querySelector('.cgm-code b'));
  const code2 = await A.evaluate(() => NET.code), bots = [];
  for (const n of ['Ann', 'Ben', 'Cy']) bots.push(await connect(rooms.get(code2), { id: 'bot' + n, name: n }, { code: code2 }));
  await until(A, () => NET.seats.length === 4);
  await A.click('[data-x="m-set"][data-k="pairs"]');
  check('two against two says who is with whom', await until(A, () => /You and Ann against Ben and Cy/.test(document.querySelector('.cgm-rules').textContent)), await txt(A, '.cgm-rules'));
  await A.click('[data-x="m-mate"]');
  check('Swap teams gives the host another ally', await until(A, () => /You and Ben against Ann and Cy/.test(document.querySelector('.cgm-rules').textContent)), await txt(A, '.cgm-rules'));
  for (const b of bots) await b.say({ t: 'prefs', ready: true });
  await until(A, () => /Everyone is ready/.test(document.querySelector('.cg-start').textContent));
  await A.click('[data-x="m-start"]');
  check('the teams are the campaign\'s, your ally beside you', await until(A, () => cgmOn() && contAllies(CG.run, 0).join() === '2' && /You.*Ben ally.*Ann/.test(document.getElementById('cg-people').textContent.replace(/, [A-Z]+/g, ''))), [await txt(A, '#cg-people'), await A.evaluate(() => CG.run && CG.run.mp.teams)]);
  await shot(A, 'pairs');

  check('no page errors', !errors.length, errors);
  await browser.close(); srv.close();
  console.log(fails ? `${fails} FAILED` : 'All passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

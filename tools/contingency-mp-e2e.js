// Browser check for a Contingency campaign with several people (js/contingency-mp-ui.js), on index.html served from here:
// two pages, each a person's device, and the real relay's room (relay/src/index.js) run in this script on the stand-in
// runtime of relay/test, the pages' sockets led to it by Playwright. Nothing leaves this computer.
//  - The room: the host opens it from Campaigns, the guest joins by the code; callsigns, ready, the host's settings.
//  - pairs: two against two, the host's pick of who is with whom.
//  - A year: both plan, nobody is told what the other did, Ready taken back, the reveal, the battles, the report.
//  - A page reloaded in the middle of a year comes back to its own orders; a person who leaves is covered, and is back.
//  - against: a battle between the two, played: in step, the pause menu, a page reloaded in the middle, Withdraw.
//  - stopped: a step of such a battle throws on both devices: each says so and what to do; one of them reloads the page and presses Rejoin,
//    and the battle begins again by itself, for both.
//  - alone: a battle one of them plays against the computer, on their own device: reloaded, left and gone back to, won.
//  - kept: everyone stops while one plays such a battle: it waits aside, and goes on where it was when they're back.
//  - beside: an ally asked, joining, sharing the base, out to the globe and back in.
//  - three: a battle three people fight, one of them out of it early. murmur: a stand against the Murmur, two allies beside.
//  - again: everyone stops; another day one of them brings the campaign back from Campaigns, one comes by the code before the
//    start and one after it; one leaves for good. soon: back within minutes, in the same room.
//  - chat: in the room, on the globe and in a battle, whoever is where; to an ally alone; Mute; a half-typed line that goes along.
//  - deals: a truce offered, seen, taken; one declined; an alliance in its last year; the Spend sheet and the card say the same.
// Usage: node tools/contingency-mp-e2e.js [room|pairs|against|stopped|alone|kept|beside|three|murmur|again|soon|deals|chat|all] [outDir]   (outDir: screenshots; DPR=2 for sharp ones; each part takes about a minute: run two side by side, more only slow each other down)
const path = require('node:path'), fs = require('node:fs'), http = require('node:http');
const { chromium } = require('playwright');
const PARTS = ['room', 'pairs', 'against', 'stopped', 'alone', 'kept', 'beside', 'three', 'murmur', 'again', 'soon', 'deals', 'chat'], part = PARTS.includes(process.argv[2]) ? process.argv[2] : 'all', want = (k) => part === 'all' || part === k;
const root = path.join(__dirname, '..'), out = [...PARTS, 'all'].includes(process.argv[2]) ? process.argv[3] || '' : process.argv[2] || '';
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
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: +process.env.DPR || 1 });
    await ctx.addInitScript(([name, gl]) => {
      window.BOTFALL_NO_SW = true;
      try { if (!localStorage.getItem('terrafall.name')) localStorage.setItem('terrafall.name', name); localStorage.setItem('terrafall.contingency.coach', '1'); localStorage.setItem('terrafall.graphics', 'saver'); } catch (e) { /* none */ }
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

  /* battles played: a campaign laid out so that this year's orders make the battles wanted */
  async function playPart() {
    // Both devices are given the same small change to the campaign: groups side by side, so one order each makes a battle.
    //  against: the two both walk into empty ground (a battle between people), and Riley's other group into a computer's
    //  beside:  Tess's group walks into a computer's ground, Riley's (an ally) stands next door
    //  three:   all three walk into the same empty ground; murmur: as beside, on ground the Murmur holds, two allies next door
    const lay = (page, kind) => page.evaluate((kind) => {
      const G = CGP.G, R = G.base, L = (t) => CONT_MAP.links[t].filter((x) => x.kind !== 'orbit' && x.kind !== 'below' && !contIsArgos(x.to)).map((x) => x.to), used = new Set(R.sides.map((s) => s.home));
      const free = (t) => !used.has(t) && !contIsArgos(t) && t !== CONT_MAP.hollow && R.t[t].home < 0, near = (t) => R.sides.some((s, i) => !contHere(R, i) && CONT_MAP.links[t].some((x) => x.to === s.home)), pick = (n, far) => { for (let t = 0; t < CONT_MAP.n; t++) if (free(t) && !(far && near(t)) && L(t).filter(free).length >= n) { const N = L(t).filter(free).slice(0, n); used.add(t); N.forEach((x) => used.add(x)); return [t, ...N]; } return null; };
      const put = (id, t) => { const g = contGroup(R, id); g.at = t; R.t[t].owner = g.side; R.t[t].murmur = 0; }, clear = (t) => { R.t[t].owner = -1; R.t[t].murmur = 0; R.t[t].fort = 0; R.t[t].mega = null; };
      const [a, a2] = contGroups(R, 0).map((g) => g.id), [b, b2] = contGroups(R, 1).map((g) => g.id), P = pick(2, true), Q = pick(2), O = {}; // (far: no computer's home next door, or it might walk in as well)
      R.orders = {}; R.opts.events = false; R.event = R.nextEvent = null; R.offers = [];
      for (const s of [2, 3]) for (const g of contGroups(R, s)) g.at = R.sides[s].home;
      if (kind === 'against') { clear(P[0]); put(a, P[1]); put(b, P[2]); O[0] = [a, P[0]]; O[1] = [[b, P[0]]]; O[0] = [[a, P[0]]]; }
      const foe = Q[0]; clear(foe); R.t[foe].owner = 2; R.t[foe].fort = 1;
      if (kind === 'against') { put(b2, Q[1]); O[1].push([b2, foe]); }
      else { put(a, Q[1]); put(b, Q[2]); O[0] = [[a, foe]]; O[1] = []; }
      if (kind === 'three' || kind === 'murmur') {
        const c = contGroups(R, 2)[0].id, W = pick(3, true); clear(W[0]); R.t[foe].owner = -1; R.t[foe].fort = 0;
        put(a, W[1]); put(b, W[2]); put(c, W[3]); O[0] = [[a, W[0]]]; O[1] = kind === 'three' ? [[b, W[0]]] : []; O[2] = kind === 'three' ? [[c, W[0]]] : [];
        if (kind === 'murmur') R.t[W[0]].murmur = 2;
      }
      cgmView(G); CG.run = G.run; cgSync();
      window.LAID = { O: O[G.me], foe, at: P[0] };
    }, kind);
    const go = (page) => page.evaluate(() => { if (CG.sheet) cgSheet(null); for (const [id, t] of LAID.O) cgDo('order', id, [t]); cgEndTurn(); return LAID.O.every(([id]) => CGP.G.mine.some((x) => x[0] === 'order' && x[1] === id)); });
    const start = async (A, B, set, C, inRoom) => {
      const more = C ? [B, C] : [B];
      await A.evaluate(() => { openContingency(); cgSheet('slots'); }); await A.click('[data-x="m-room"]');
      await until(A, () => CG.sheet === 'room' && !!document.querySelector('.cgm-code b'));
      const code = await A.evaluate(() => NET.code);
      for (const [k, P] of more.entries()) {
        await P.evaluate((c) => openMulti(c), code); await P.click('#mp-join');
        await until(A, (n) => NET.seats.filter((s) => s.on).length === n && NET.seats.every((s) => s.color >= 0), k + 2);
      }
      for (const s of set) await A.click(s);
      if (inRoom) await inRoom();
      for (const P of more) if (await P.evaluate(() => !NET.seats.find((s) => s.seat === NET.seat).ready)) await P.click('[data-x="m-ready"]');
      await until(A, () => /Everyone is ready/.test(document.querySelector('.cg-start').textContent));
      await A.click('[data-x="m-start"]');
      const on = () => cgmOn() && CG.run && CGP.G.C.stage === 'plan' && !CGA.show;
      return (await Promise.all([A, ...more].map((P) => until(P, on, null, 30000)))).every(Boolean);
    };
    const same = async (A, B) => { const f = () => [CGP.G.base.mp.n | 0, cgmSum(CGP.G.base)].join(); for (let k = 0; k < 40; k++) { if (await A.evaluate(f) === await B.evaluate(f)) return true; await wait(100); } return false; };
    const say = (page, w) => page.click(`[data-x="m-say"][data-w="${w}"]`), board = (page) => txt(page, '#cg-sheet-box');
    const playing = () => UI.inGame && MP.on && S.contingency && S.contingency.mp && !document.getElementById('screen-contingency').offsetParent;
    const where = (page) => page.evaluate(() => ({ game: UI.inGame, mp: MP.on, join: MPJ.on, tick: S && S.tick, cg: CG.on, sheet: CG.sheet, C: CGP.G && CGP.G.C, w: { ...CGW }, told: CGP.told }));
    const clear = (page) => page.evaluate(() => { const [a, b] = ['btn-chat', 'cg-bar-time'].map((i) => document.getElementById(i).getBoundingClientRect()); return a.width > 0 && b.width > 0 && (a.right <= b.left || a.top >= b.bottom || a.bottom <= b.top); });
    const reload = async (page) => { await open(page); await until(page, () => !document.getElementById('m-rejoin').hidden); await page.evaluate(() => document.getElementById('m-rejoin').click()); };

    /* against each other, one battle a year each */
    const against = async () => {
      const A = await device('Tess', false), B = await device('Riley', false);
      check('against: the campaign starts', await start(A, B, ['[data-x="m-set"][data-o="clock"][data-k="0"]']));
      await lay(A, 'against'); await lay(B, 'against');
      check('against: both send their groups', await go(A) && await go(B));
      check('against: the battles are listed', await until(A, () => CG.sheet === 'board' && CGP.G.C.stage === 'battles') && await until(B, () => CG.sheet === 'board'), [await where(A), await where(B)]);
      check('Riley\'s own battle waits: the one against Tess comes first', /comes first: it's against a person/.test(await board(B)), await board(B));
      await shot(B, 'board-choose');
      await A.click('[data-x="m-say"][data-w="auto"]');
      check('one says auto-resolve: it waits for the other', await until(B, () => /Tess has\./.test(document.getElementById('cg-sheet-box').textContent)) && /Riley has yet to choose/.test(await board(A)), await board(A));
      await say(B, 'play');
      check('the other plays it: both are in the same match', await until(A, playing) && await until(B, playing), [await where(A), await where(B)]);
      check('each on their own side, under their own names', await A.evaluate(() => ME === 0 && S.players[0].name === 'Tess' && S.players[1].name === 'Riley' && !S.players[0].ai && !S.players[1].ai) && await B.evaluate(() => ME === 1 && S.contingency.sides[ME] === 1), await A.evaluate(() => [ME, S.players.map((P) => [P.name, P.ai])]));
      await A.evaluate(() => closeBriefing && closeBriefing()).catch(() => 0); await shot(A, 'against-play');
      check('it runs on both, in step', await until(A, () => S.tick > 60, null, 40000) && await until(B, () => S.tick > 60, null, 40000) && await A.evaluate(() => MP.desyncs) === 0, [await where(A), await where(B)]);
      await B.evaluate(() => document.getElementById('btn-pause').click()); await wait(200);
      check('the pause menu offers Withdraw, and no way to leave the room', await B.evaluate(() => !document.getElementById('p-withdraw').hidden && document.getElementById('p-withdraw').textContent === 'Withdraw' && document.getElementById('p-quit').hidden && document.getElementById('p-surrender').hidden), await B.evaluate(() => ['p-withdraw', 'p-quit', 'p-surrender'].map((i) => [i, document.getElementById(i).hidden, document.getElementById(i).textContent])));
      await shot(B, 'against-pause'); await B.evaluate(() => { document.getElementById('screen-pause').hidden = true; });
      // a page reloaded in the middle: the game comes from the other
      await reload(B);
      check('a page reloaded in the middle of it is back in the battle', await until(B, playing, null, 40000) && await until(B, () => !MPJ.on && S.tick > 90 && !S.players[1].ai, null, 40000), [await where(A), await where(B)]);
      await wait(1500); const [ta, tb] = [await A.evaluate(() => S.tick), await B.evaluate(() => S.tick)];
      check('...and in step again', Math.abs(ta - tb) < 60 && await A.evaluate(() => MP.desyncs) === 0, [ta, tb]);
      // Withdraw
      await B.evaluate(() => { document.getElementById('btn-pause').click(); document.getElementById('p-withdraw').click(); document.getElementById('p-withdraw').click(); });
      check('Withdraw ends it for both, back on the globe', await until(A, () => CG.on && !UI.inGame && !MP.on, null, 30000) && await until(B, () => CG.on && !UI.inGame && !MP.on, null, 30000), [await where(A), await where(B)]);
      check('Tess has won it, on both', await A.evaluate(() => CGP.G.base.reports.length ? true : CGP.G.base.battles.some((b) => b.result && b.result.played && b.result.winner === 0)) && await same(A, B), await A.evaluate(() => CGP.G.base.battles.map((b) => b.result)));
      check('the campaign goes on: a year later', await (async () => { for (let k = 0; k < 40; k++) { for (const P of [A, B]) await P.evaluate(() => { const b = document.querySelector('[data-x="m-say"][data-w="auto"]'); if (b) b.click(); }); if (await A.evaluate(() => CGP.G.C.stage === 'plan')) return true; await wait(150); } return false; })(), [await where(A), await where(B)]);
      check('Riley\'s other battle was auto-resolved: one a year', await A.evaluate(() => { const R = CGP.G.base; return R.turn === 2 && R.mp.used.who.join() === '0,1'; }), await A.evaluate(() => [CGP.G.base.turn, CGP.G.base.mp.used]));
    };

    /* a battle between them that an error stops */
    const stopped = async () => {
      const A = await device('Tess', false), B = await device('Riley', false);
      check('stopped: the campaign starts', await start(A, B, ['[data-x="m-set"][data-o="clock"][data-k="0"]']));
      await lay(A, 'against'); await lay(B, 'against'); await go(A); await go(B);
      await until(A, () => CG.sheet === 'board' && CGP.G.C.stage === 'battles'); await until(B, () => CG.sheet === 'board');
      await say(A, 'auto'); await until(B, () => /Tess has\./.test(document.getElementById('cg-sheet-box').textContent)); await say(B, 'play');
      check('stopped: they are in the same match', await until(A, playing) && await until(B, playing) && await until(A, () => S.tick > 30) && await until(B, () => S.tick > 30), [await where(A), await where(B)]);
      // (from the same tick on, a step of this match throws, on both. The match that comes after it is well)
      const T = Math.max(await A.evaluate(() => S.tick), await B.evaluate(() => S.tick)) + 150, banner = (P) => txt(P, '#mp-banner');
      for (const P of [A, B]) await P.evaluate((T) => { const step = simStep; window.simStep = (dt) => { if (CGW.e === 0 && S.tick >= T) throw new Error('a step that fails (this test)'); step(dt); }; }, T);
      const both = await Promise.all([A, B].map((P) => until(P, () => /^An error stopped the battle for everyone\. One of you: reload the page and choose Rejoin/.test(document.getElementById('mp-banner-text').textContent) && !document.getElementById('mp-banner').hidden, null, 240000)));
      check('stopped: both are told, and what to do (there is no restore point in a campaign)', both.every(Boolean) && await A.evaluate(() => document.getElementById('mp-banner-btn').hidden), [await banner(A), await banner(B)]);
      await shot(A, 'stopped');
      await reload(B);
      const again = () => UI.inGame && MP.on && !MPJ.on && CGW.e === 1 && !mpBroken() && S.tick > 60 && !MP.humans.some(mpAINow);
      check('one reloads the page and presses Rejoin: the battle begins again by itself, for both', await until(B, again, null, 240000) && await until(A, again, null, 60000), [await where(A), await where(B), await banner(A)]);
      await wait(1500); check('...in step, with no word of the error left', await A.evaluate(() => MP.desyncs) === 0 && await B.evaluate(() => MP.desyncs) === 0 && !/error/.test(await banner(A) + await banner(B)), [await banner(A), await banner(B)]);
      for (let k = errors.length; k--;) if (/a step that fails \(this test\)/.test(errors[k])) errors.splice(k, 1); // (thrown on purpose)
    };

    /* what they say to each other, all the way */
    const chat = async () => {
      const A = await device('Tess', false), B = await device('Riley', false), C = await device('Quinn', false);
      const lines = (page, id = 'cg-chatlog') => page.evaluate((id) => { const e = document.getElementById(id); return e.offsetParent ? [...e.children].map((x) => x.textContent) : null; }, id);
      const sees = (page, t, ...ids) => until(page, ([t, ids]) => ids.some((id) => { const e = document.getElementById(id); return !!e.offsetParent && e.textContent.includes(t); }), [t, ids.length ? ids : ['cg-chatlog']], 6000);
      const colour = (page, who) => page.evaluate((who) => { const b = [...document.querySelectorAll('#cg-chatlog li b')].filter((x) => x.textContent.startsWith(who)).pop(); return b && b.style.color; }, who);
      const ok = await start(A, B, ['[data-x="m-set"][data-o="clock"][data-k="0"]'], C, async () => {
        check('chat: the room has it, open beside the deck', await A.evaluate(() => document.getElementById('cg-chat').matches('.side.open') && !!document.getElementById('cg-chatin').offsetParent && document.getElementById('cg-chat-b').hidden) && /everyone in the room/.test(await txt(A, '#cg-chat')), await txt(A, '#cg-chat'));
        await B.click('#cg-chatin'); await B.keyboard.type('Hello Tess'); await B.keyboard.press('Enter');
        check('a line said in the room is there for all, in the callsign\'s colour', await sees(A, 'Riley: Hello Tess') && await sees(C, 'Riley: Hello Tess') && await sees(B, 'You: Hello Tess') && await colour(A, 'Riley') === await A.evaluate(() => { const d = document.createElement('i'); d.style.color = CONT_CS_COLORS[NET.seats.find((s) => s.name === 'Riley').color]; return d.style.color; }), [await lines(A), await colour(A, 'Riley')]);
        await A.click('#cg-chatin'); await A.keyboard.type('I am still ty');
        await B.evaluate(() => cgmSheetAct('m-ready', {})); await until(A, () => NET.seats.some((s) => s.ready)); await wait(200);
        await A.keyboard.type('ping');
        check('the room redrawn, what\'s being typed stays', await A.evaluate(() => document.activeElement.id === 'cg-chatin' && document.getElementById('cg-chatin').value === 'I am still typing'), await A.evaluate(() => [document.activeElement.id, document.getElementById('cg-chatin').value]));
        await A.keyboard.press('Escape'); await A.keyboard.press('Escape');
        check('Esc empties the line, and doesn\'t leave the room', await A.evaluate(() => CG.sheet === 'room' && NET.state === 'lobby' && !document.getElementById('cg-chatin').value));
        await C.click('#cg-chat-mute'); await A.evaluate(() => chatSend('Can you hear me, Quinn?')); await sees(B, 'Can you hear me');
        check('Mute hides the others\' lines, and counts them', await until(C, () => /1 so far/.test(document.getElementById('cg-chat').textContent)) && !(await lines(C)).join().includes('Can you hear me') && await txt(C, '#cg-chat-mute') === 'Unmute', await txt(C, '#cg-chat'));
        await C.click('#cg-chat-mute');
        await shot(A, 'chat-room');
        await C.click('#cg-chatin'); await C.keyboard.type('Ready when y'); // (and the campaign starts)
      });
      check('chat: the campaign starts', ok);
      check('a line half typed as the campaign starts is still there on the globe', await until(C, () => document.activeElement.id === 'cg-chatin' && document.getElementById('cg-chatin').value === 'Ready when y'), await C.evaluate(() => [document.activeElement.id, document.getElementById('cg-chatin').value]));
      await C.keyboard.type('ou are'); await C.keyboard.press('Enter');
      check('...and said from there', await sees(A, 'Quinn: Ready when you are') && await C.evaluate(() => !document.getElementById('cg-chatform').offsetParent), await lines(A));
      for (const P of [A, B, C]) await P.evaluate(() => { CGP.G.base.mp.teams = [0, 1, 0, 1]; cgmView(CGP.G); CG.run = CGP.G.run; cgSync(); }); // (Tess and Quinn a team)
      // Enter on the globe; Team
      await A.mouse.click(720, 480); await A.keyboard.press('Enter');
      check('Enter opens it on the globe, over the foot', await until(A, () => document.activeElement.id === 'cg-chatin' && document.getElementById('cg-chat').matches('.open:not(.side)')) && await A.evaluate(() => document.getElementById('cg-chat').getBoundingClientRect().bottom <= document.getElementById('cg-foot').getBoundingClientRect().top + 1), await A.evaluate(() => [document.activeElement.id, document.getElementById('cg-chat').className]));
      await A.keyboard.press('Tab'); await A.keyboard.type('Only for you, Quinn');
      check('Tab: to the ally only, by name', await txt(A, '#cg-chat-to') === 'Team' && /to Quinn only/.test(await txt(A, '#cg-chat')), await txt(A, '#cg-chat'));
      await shot(A, 'chat-globe');
      await A.keyboard.press('Enter');
      check('a team\'s line reaches the ally', await sees(C, '[Team] Tess: Only for you, Quinn'), await lines(C));
      await wait(300);
      check('...and nobody else', !(await B.evaluate(() => P3.chat.map((l) => l.text).join())).includes('Only for you') && await B.evaluate(() => P3.missed | 0) === 0);
      check('Escape or Enter on it didn\'t touch the turn', await A.evaluate(() => CG.on && !cgmReadyNow(CGP.G)));
      // the Chat button; Ready clicked with the mouse doesn't take the next Enter
      await B.click('#cg-chat-b'); check('the Chat button in the foot opens it', await until(B, () => document.activeElement.id === 'cg-chatin')); await B.keyboard.press('Escape');
      check('...Esc closes it, and stays on the globe', await B.evaluate(() => CG.on && !document.getElementById('cg-chatform').offsetParent && !CG.sheet));
      // a battle between Tess and Riley, Quinn on the globe
      for (const P of [A, B, C]) await lay(P, 'against'); await C.evaluate(() => { LAID.O = []; }); await B.evaluate(() => { LAID.O = LAID.O.slice(0, 1); }); // (Riley's other group stays home: with three people it would march on Quinn's ground, a second battle, and Riley can be in one)
      await A.evaluate(() => { P3.team = false; });
      for (const P of [A, B]) await go(P); await C.click('#cg-end'); await C.keyboard.press('Enter');
      check('Enter after a click on Ready opens the chat, and Ready stands', await until(C, () => CGP.G.C.stage !== 'plan', null, 8000), await C.evaluate(() => [CGP.G.C.stage, document.activeElement.id]));
      if (await C.evaluate(() => P3.chatOpen)) await C.keyboard.press('Escape');
      await until(A, () => CG.sheet === 'board' && CGP.G.C.stage === 'battles'); await until(B, () => CG.sheet === 'board');
      await A.keyboard.press('Enter').catch(() => 0); if (!await A.evaluate(() => P3.chatOpen)) await A.evaluate(() => chatOpen());
      await until(A, () => document.activeElement.id === 'cg-chatin'); await A.keyboard.type('Good luck');
      await until(B, () => !!document.querySelector('[data-x="m-say"][data-w="play"]')); await say(B, 'play'); // (one of them saying so is enough)
      if (await until(A, () => !!document.querySelector('[data-x="m-say"][data-w="play"]'), null, 500)) await A.evaluate(() => document.querySelector('[data-x="m-say"][data-w="play"]').click());
      if (await until(A, () => !!document.querySelector('[data-x="m-say"][data-w="go"]'), null, 1500)) await A.evaluate(() => document.querySelector('[data-x="m-say"][data-w="go"]').click()); // (Quinn's group happens to stand next door on this map: not waited for)
      check('chat: the battle begins', await until(A, playing, null, 40000) && await until(B, playing, null, 40000), [await where(A), await where(B)]);
      check('a line half typed on the globe goes into the battle', await until(A, () => document.activeElement.id === 'chat-in' && document.getElementById('chat-in').value === 'Good luck'), await A.evaluate(() => [document.activeElement.id, document.getElementById('chat-in').value, P3.at]));
      await A.keyboard.press('Enter');
      check('said in a battle: heard in it, and on the globe', (await Promise.all([sees(B, 'Tess: Good luck', 'chat-log'), sees(C, 'Tess: Good luck', 'cg-chatlog', 'chat-log')])).every(Boolean), [await lines(B, 'chat-log'), await lines(C), await lines(C, 'chat-log')]); // (a line fades after twelve seconds: looked for on both at once; and Quinn may be in the battle next door by now)
      await C.evaluate(() => chatSend('I am watching the globe'));
      check('said on the globe: heard in the battle', await sees(A, 'Quinn: I am watching the globe', 'chat-log') && await sees(B, 'Quinn: I am watching the globe', 'chat-log'), [await lines(A, 'chat-log'), await lines(B, 'chat-log')]);
      await A.evaluate(() => { P3.team = true; chatSend('He is weak in the north'); });
      check('to an ally on the globe, from a battle', await sees(C, '[Team] Tess: He is weak in the north', 'cg-chatlog', 'chat-log'), [await lines(C), await lines(C, 'chat-log')]);
      await wait(300); check('...unheard by the other side', !(await B.evaluate(() => P3.chat.map((l) => l.text).join())).includes('weak'));
      await shot(A, 'chat-battle');
      check('the Chat button and the battle\'s clock each have their place', await clear(A), await clear(A));
      // no ally any more: a line meant for one goes to nobody unseen
      await A.evaluate(() => { CGP.G.base.mp.teams = null; }); 
      check('an alliance over is said, and Team is gone', await until(A, () => !P3.team && document.getElementById('chat-to').hidden && P3.chat.some((l) => l.sys && /no ally/.test(l.text))), await A.evaluate(() => [P3.team, P3.chat.slice(-2)]));
      await B.evaluate(() => { document.getElementById('btn-pause').click(); document.getElementById('p-withdraw').click(); document.getElementById('p-withdraw').click(); });
      check('back on the globe, the lines are all there', await until(B, () => CG.on && !UI.inGame && !MP.on, null, 30000) && await B.evaluate(() => chatOpen()) && await sees(B, 'Hello Tess') && await sees(B, 'watching the globe'), await lines(B));
      check('no person\'s chat was ever part of the campaign (nothing numbered)', !log.some((t) => /"t":"cg"/.test(t) && /Good luck|Hello Tess/.test(t)));
    };

    /* one of them in a battle against the computer, on a device of their own */
    const alone = async () => {
      const A = await device('Tess', false), B = await device('Riley', false);
      check('alone: the campaign starts', await start(A, B, ['[data-x="m-set"][data-o="clock"][data-k="0"]']));
      for (const P of [A, B]) await lay(P, 'against'); await A.evaluate(() => { LAID.O = []; }); await B.evaluate(() => { LAID.O = LAID.O.slice(1); });
      await B.evaluate(() => localStorage.setItem(SAVE_KEY, '{"mine":1}')); // (a game of Riley's own, waiting on Continue)
      await go(A); await go(B); await until(B, () => CG.sheet === 'board' && cgmMyChoices(CGP.G).length > 0);
      await say(B, 'play');
      const mine = () => UI.inGame && !MP.on && S.contingency && S.contingency.mp === 1;
      check('alone: a battle against the computer is played on their own device', await until(B, mine), await where(B));
      check('...while the other sees it\'s under way, and can look round the globe', await until(A, () => /In battle/.test(document.getElementById('cg-people').textContent)) && await A.evaluate(() => CG.on && !UI.inGame), await txt(A, '#cg-people'));
      await A.evaluate(() => chatSend('How is it going?'));
      check('...and can talk to them', await until(B, () => /Tess: How is it going/.test(document.getElementById('chat-log').textContent) && !document.getElementById('btn-chat').hidden) && await clear(B) && await B.evaluate(() => chatSend('Well enough')) && await until(A, () => /Riley: Well enough/.test(document.getElementById('cg-chatlog').textContent)), await B.evaluate(() => [chatAt(), P3.chat.map((l) => l.text)]));
      await until(B, () => S.tick > 40, null, 30000); await B.evaluate(() => saveGame());
      await reload(B);
      check('reloaded, it carries on from the save', await until(B, mine, null, 20000) && await B.evaluate(() => S.tick >= 40), await where(B));
      await B.evaluate(() => { document.getElementById('btn-pause').click(); }); await wait(150);
      check('its pause menu goes back to the globe', await txt(B, '#p-quit') === 'Back to the globe', await txt(B, '#p-quit'));
      await B.evaluate(() => document.getElementById('p-quit').click());
      check('...where Back to the battle returns', await until(B, () => CG.on && !UI.inGame && (CG.sheet === 'board' || (cgSheet('board'), true)) && !!document.querySelector('[data-x="m-back"]')), await board(B));
      await shot(B, 'alone-board');
      await B.click('[data-x="m-back"]'); await until(B, mine);
      await B.evaluate(() => { S.winner = 0; S.endHow = 'capture'; if (!UI.overShown) showGameOver(); });
      check('won: it counts for everyone', await until(A, () => CGP.G.C.stage === 'plan' || CGP.G.base.battles.some((b) => b.result && b.result.played && b.result.winner === 1), null, 20000) && await until(B, () => CG.on && !UI.inGame) && await same(A, B), [await where(A), await where(B)]);
      check('their own saved game is back on Continue', await B.evaluate(() => localStorage.getItem(SAVE_KEY) === '{"mine":1}' && !localStorage.getItem(CGW_SAVE)), await B.evaluate(() => [String(localStorage.getItem(SAVE_KEY)).slice(0, 60), !!localStorage.getItem(CGW_SAVE)]));
    };

    /* everyone stops while one is in a battle of their own */
    const kept = async () => {
      const A = await device('Tess', false), B = await device('Riley', false);
      check('kept: the campaign starts', await start(A, B, ['[data-x="m-set"][data-o="clock"][data-k="0"]']));
      for (const P of [A, B]) await lay(P, 'against'); await A.evaluate(() => { LAID.O = []; }); await B.evaluate(() => { LAID.O = LAID.O.slice(1); });
      await B.evaluate(() => localStorage.setItem(SAVE_KEY, '{"mine":1}'));
      await go(A); await go(B); await until(B, () => CG.sheet === 'board' && cgmMyChoices(CGP.G).length > 0);
      await say(B, 'play');
      const mine = () => UI.inGame && !MP.on && S.contingency && S.contingency.mp === 1;
      await until(B, mine); await until(B, () => S.tick > 40, null, 30000);
      await B.evaluate(() => { document.getElementById('btn-pause').click(); }); await wait(150); await B.evaluate(() => document.getElementById('p-quit').click()); await until(B, () => CG.on && !UI.inGame);
      const id = await B.evaluate(() => +Object.keys(CGP.G.C.play)[0]);
      for (const P of [B, A]) { await P.evaluate(() => { if (CG.sheet) cgSheet(null); document.getElementById('cg-camps').click(); }); await P.click('[data-x="m-leave"]'); await until(P, () => CG.sheet === 'slots' && !CGP.G); }
      check('Continue has their own game again, and the battle is aside', await B.evaluate(() => localStorage.getItem(SAVE_KEY) === '{"mine":1}' && !!localStorage.getItem(CGW_KEPT)));
      // the copy with the battle still to play is Riley's: as if both had gone at once
      await wait(300); rooms.clear(); await A.evaluate(() => contSlotDelete(contSlots().list[0].id));
      await B.click('[data-x="slot-go"]'); await until(B, () => NET.state === 'lobby' && !!CGP.back);
      const code = await B.evaluate(() => NET.code);
      await A.evaluate((c) => { closeContingency(); openMulti(c); }, code); await A.click('#mp-join');
      check('someone whose copy is gone gets their vanguard by name', await until(A, () => CG.sheet === 'room' && cgmPicks().get(NET.seat) === 0), await A.evaluate(() => [NET.seats, [...cgmPicks()]]));
      await A.click('[data-x="m-ready"]'); await until(B, () => /Everyone is ready/.test(document.querySelector('.cg-start').textContent)); await B.click('[data-x="m-start"]');
      check('back: the battle is still theirs to play', await until(B, (id) => cgmOn() && CGP.G.C.stage === 'battles' && cgmMyChoices(CGP.G).some((b) => b.id === id), id) && await until(A, () => cgmOn() && CGP.G.C.stage === 'battles'), [await where(A), await where(B)]);
      await until(B, () => CG.sheet === 'board' || (cgSheet('board'), true)); await say(B, 'play');
      check('and goes on where it was', await until(B, mine, null, 20000) && await B.evaluate((id) => S.tick >= 40 && S.contingency.battle === id && !localStorage.getItem(CGW_KEPT), id), [await where(B), await B.evaluate(() => S && S.tick)]);
      await B.evaluate(() => { S.winner = 0; S.endHow = 'capture'; if (!UI.overShown) showGameOver(); });
      check('won, it counts for both', await until(A, () => CGP.G.C.stage === 'plan', null, 20000) && await until(B, () => CG.on && !UI.inGame) && await same(A, B), [await where(A), await where(B)]);
    };

    /* an ally beside */
    const beside = async () => {
      const A = await device('Ada', false), B = await device('Bo', false);
      check('beside: the campaign starts, both on one side', await start(A, B, ['[data-x="m-set"][data-o="clock"][data-k="0"]', '[data-x="m-set"][data-k="all"][data-o="way"]']) && await A.evaluate(() => contAllies(CG.run, 0).join() === '1'), await A.evaluate(() => CG.run && CG.run.mp));
      await lay(A, 'beside'); await lay(B, 'beside'); await go(A); await go(B);
      await until(A, () => CG.sheet === 'board' && cgmMyChoices(CGP.G).length > 0);
      check('beside: the ally next door is asked', /Bo could fight beside you/.test(await board(A)) && await until(B, () => CG.sheet === 'board' && !!document.querySelector('[data-w="join"]')), [await board(A), await board(B)]);
      await say(A, 'play');
      check('...and it waits for their answer', await until(A, () => /can still say whether/.test(document.getElementById('cg-sheet-box').textContent) && !!document.querySelector('[data-w="go"]')), await board(A));
      await shot(B, 'board-beside');
      await say(B, 'join');
      check('they share one base in one match', await until(A, playing) && await until(B, playing) && await B.evaluate(() => ME === 0 && !!S.crew && S.crew.filter(Boolean).length === 2) && await A.evaluate(() => ME === 0 && MP.me === 0), [await where(A), await where(B)]);
      const bots = await A.evaluate(() => { const b = CGP.G.base.battles.find((x) => x.with), s = contBattleSetup(CGP.G.base, b).seat[0].warbots; const w = b.with; delete b.with; const n = contBattleSetup(CGP.G.base, b).seat[0].warbots; b.with = w; return [n, s]; });
      check('the ally brings warbots of their own', bots[1] > bots[0], bots);
      check('it runs on both, in step', await until(A, () => S.tick > 60, null, 40000) && await until(B, () => S.tick > 60, null, 40000) && await A.evaluate(() => MP.desyncs) === 0, [await where(A), await where(B)]);
      await shot(B, 'beside-play');
      await B.evaluate(() => { document.getElementById('btn-pause').click(); }); await wait(200);
      check('the ally can go back to the globe while the battle goes on', await txt(B, '#p-withdraw') === 'Back to the globe', await txt(B, '#p-withdraw'));
      await B.evaluate(() => { document.getElementById('p-withdraw').click(); document.getElementById('p-withdraw').click(); });
      check('...and does', await until(B, () => CG.on && !UI.inGame) && await A.evaluate(() => UI.inGame && MP.on), [await where(A), await where(B)]);
      const t0 = await A.evaluate(() => S.tick);
      check('...the match running on without them', await until(A, (t) => S.tick > t + 60, t0, 30000), await where(A));
      await B.evaluate(() => { if (CG.sheet !== 'board') cgSheet('board'); }); await B.click('[data-x="m-back"]');
      check('...and Back to the battle takes them in again', await until(B, playing, null, 40000), [await where(A), await where(B)]);
      await wait(1000);
      await A.evaluate(() => { document.getElementById('btn-pause').click(); document.getElementById('p-withdraw').click(); document.getElementById('p-withdraw').click(); });
      check('the one whose battle it is withdraws: over for both', await until(A, () => CG.on && !UI.inGame, null, 30000) && await until(B, () => CG.on && !UI.inGame, null, 30000) && await same(A, B), [await where(A), await where(B)]);
      check('nobody has another battle this year', await A.evaluate(() => CGP.G.base.mp.used.who.join() === '0,1'), await A.evaluate(() => CGP.G.base.mp.used));
    };
    /* three people in one battle: one withdraws, the two others go on */
    const three = async () => {
      const D = [await device('Tess', false), await device('Riley', false), await device('Cy', false)], [A, B, C] = D, all = async (f, x, ms) => (await Promise.all(D.map((P) => until(P, f, x, ms)))).every(Boolean), at = () => Promise.all(D.map(where));
      check('three: the campaign starts', await start(A, B, ['[data-x="m-set"][data-o="clock"][data-k="0"]'], C));
      for (const P of D) await lay(P, 'three'); for (const P of D) await go(P);
      await all(() => CG.sheet === 'board' && cgmMyChoices(CGP.G).length > 0);
      await say(C, 'play'); await say(A, 'auto'); check('three: one of them hasn\'t answered yet', await A.evaluate(() => !UI.inGame));
      await say(B, 'auto');
      check('one plays it: all three are in the match', await all(playing, null, 30000) && (await Promise.all(D.map((P) => P.evaluate(() => ME)))).join() === '0,1,2', await at());
      await all(() => S.tick > 40, null, 40000);
      await C.evaluate(() => { document.getElementById('btn-pause').click(); document.getElementById('p-withdraw').click(); document.getElementById('p-withdraw').click(); });
      check('one withdraws: back on the globe, the others fight on', await until(C, () => CG.on && !UI.inGame, null, 30000) && await until(A, () => MP.on && S.players[2].out && S.winner < 0), await at());
      const t = await A.evaluate(() => S.tick);
      check('...in step', await until(A, (t) => S.tick > t + 60, t, 30000) && await until(B, (t) => S.tick > t + 60, t, 30000) && await A.evaluate(() => MP.desyncs) === 0, await at());
      check('Withdraw while the computer holds your base (you fell behind) says so', await B.evaluate(() => { const f = mpAINow; mpAINow = () => true; contWithdraw(); mpAINow = f; return UI.inGame && !S.players[ME].out && [...document.querySelectorAll('.toast')].some((t) => /holding your base/.test(t.textContent)); }));
      await B.evaluate(() => { document.getElementById('btn-pause').click(); document.getElementById('p-withdraw').click(); document.getElementById('p-withdraw').click(); });
      check('the next one does: the last has won it', await all(() => CG.on && !UI.inGame && Object.keys(CGP.G.C.play).length === 0, null, 30000) && await same(A, B) && await same(A, C), await at());
      check('...by everybody\'s count', await C.evaluate(() => { const R = CGP.G.base, L = R.battles.concat(...R.reports.map((r) => r.battles || [])); return R.turn > 1 ? R.t[LAID.at] !== undefined : L.some((b) => b.result && b.result.winner === 0); }));
    };

    /* the Murmur: a stand (no rival base) that allies can join */
    const murmur = async () => {
      const D = [await device('Tess', false), await device('Riley', false), await device('Cy', false)], [A, B, C] = D, all = async (f, x, ms) => (await Promise.all(D.map((P) => until(P, f, x, ms)))).every(Boolean), at = () => Promise.all(D.map(where));
      check('murmur: the campaign starts, all on one side', await start(A, B, ['[data-x="m-set"][data-o="clock"][data-k="0"]', '[data-x="m-set"][data-k="all"][data-o="way"]'], C) && await A.evaluate(() => contAllies(CG.run, 0).join() === '1,2'));
      for (const P of D) await lay(P, 'murmur'); for (const P of D) await go(P);
      await until(A, () => CG.sheet === 'board' && cgmMyChoices(CGP.G).length > 0);
      await say(A, 'play'); await until(B, () => !!document.querySelector('[data-w="join"]')); await until(C, () => !!document.querySelector('[data-w="join"]'));
      await say(B, 'join'); await say(C, 'join');
      check('both allies are in it, one base for the three', await all(playing, null, 30000) && await C.evaluate(() => S.mode === 'colony' && ME === 0 && S.crew.length === 3 && S.players[0].name === 'Tess & Riley & Cy'), [await at(), await C.evaluate(() => S && [S.mode, S.crew, S.players.map((P) => P.name)])]);
      check('it runs on all three, in step', await all(() => S.tick > 60, null, 40000) && await A.evaluate(() => MP.desyncs) === 0, await at());
      await shot(C, 'murmur-play');
      await reload(C);
      check('an ally\'s page reloaded is back in it', await until(C, playing, null, 40000), await at());
      await wait(1000);
      await A.evaluate(() => { document.getElementById('btn-pause').click(); document.getElementById('p-withdraw').click(); document.getElementById('p-withdraw').click(); });
      check('withdrawn: over for all three, the same on each', await all(() => CG.on && !UI.inGame, null, 30000) && await same(A, B) && await same(A, C), await at());
    };
    /* stopping, and coming back */
    const again = async () => {
      const [A, B, C] = await Promise.all(['Tess', 'Riley', 'Cy'].map((n) => device(n, false))), D = [A, B, C], all = async (f, x, ms) => (await Promise.all(D.map((P) => until(P, f, x, ms)))).every(Boolean), at = (L = D) => Promise.all(L.map((P) => P.evaluate(() => ({ st: NET.state, err: NET.error, sheet: CG.sheet, on: CG.on, note: CG.note, G: !!CGP.G, held: CGP.G && !!CGP.G.held, turn: CG.run && CG.run.turn, room: CGP.room, back: !!CGP.back }))));
      const planning = () => cgmOn() && CGP.G.C.stage === 'plan' && !CGA.show;
      check('again: the campaign starts', await start(A, B, ['[data-x="m-set"][data-o="clock"][data-k="0"]'], C));
      const year = async (L) => { const y = await L[0].evaluate(() => CGP.G.base.turn); for (const P of L) await P.evaluate(() => { if (CG.sheet) cgSheet(null); cgEndTurn(); }); for (let k = 0; k < 80; k++) { for (const P of L) await P.evaluate(() => { const b = document.querySelector('[data-x="m-say"][data-w="auto"]'); if (b) b.click(); }); if ((await Promise.all(L.map((P) => P.evaluate((y) => CGP.G.base.turn > y && CGP.G.C.stage === 'plan', y)))).every(Boolean)) return true; await wait(100); } return false; };
      check('a year goes by', await year(D), await at());
      const was = await A.evaluate(() => [CGP.G.base.turn, CGP.G.base.sides.map((x) => x.cs).join()].join('|'));
      // everyone stops
      await A.evaluate(() => { if (CG.sheet) cgSheet(null); }); await A.click('#cg-exit');
      check('Menu asks: leave for now, or for good', await until(A, () => CG.sheet === 'leave' && /Leave for now.*Stay.*Leave for good/.test(document.getElementById('cg-sheet-box').textContent)), await txt(A, '#cg-sheet-box'));
      await shot(A, 'leave');
      await A.click('[data-x="m-stay"]'); check('Stay stays', await A.evaluate(() => cgmOn() && !CG.sheet));
      for (const P of D) { await P.evaluate(() => { if (CG.sheet) cgSheet(null); document.getElementById('cg-exit').click(); }); await P.click('[data-x="m-leave"]'); await until(P, () => !CG.on && !CGP.G); }
      await wait(500); rooms.clear(); // (that evening's room is gone)
      // Riley, a guest that evening, brings it back
      await B.evaluate(() => openContingency());
      check('it\'s in Campaigns, with whom', /With Tess, Cy/.test(await txt(B, '.cg-slot') || ''), await txt(B, '.cg-slot'));
      await shot(B, 'campaigns');
      await B.click('[data-x="slot-go"]');
      check('Continue opens a room for it: the year, and who isn\'t here', await until(B, () => NET.state === 'lobby' && /Year T\+2.*Tess isn't here.*Cy isn't here/.test((document.querySelector('.cgm-rules') || {}).textContent || '')) && await B.evaluate(() => cgmPicks().get(NET.seat) === 1 && document.querySelector('.cg-start').getAttribute('aria-disabled') === 'true'), [await txt(B, '.cgm-rules'), await at([B])]);
      const code = await B.evaluate(() => NET.code);
      // someone who was never in it comes first, then Tess
      const N = await device('Nia', false);
      await N.evaluate((c) => openMulti(c), code); await N.click('#mp-join');
      check('someone new is offered a vanguard nobody has come for', await until(N, () => CG.sheet === 'room' && NET.seats.length === 2 && cgmPicks().get(NET.seat) === 0), await N.evaluate(() => [CG.sheet, NET.seats, [...cgmPicks()]]));
      await A.evaluate((c) => openMulti(c), code); await A.click('#mp-join');
      check('Tess gets her own back, and the newcomer another', await until(A, () => CG.sheet === 'room' && cgmPicks().get(NET.seat) === 0) && await until(N, () => cgmPicks().get(NET.seat) === 2), await B.evaluate(() => [NET.seats, [...cgmPicks()]]));
      await shot(B, 'room-back'); await shot(N, 'room-new');
      await N.click('[data-x="back"]'); await until(B, () => NET.seats.length === 2);
      await A.click('[data-x="m-ready"]'); await until(B, () => /Everyone is ready/.test(document.querySelector('.cg-start').textContent));
      await B.click('[data-x="m-start"]');
      check('it goes on where it stopped, each at their own', await until(A, planning) && await until(B, planning) && await A.evaluate(() => [CGP.G.base.turn, CGP.G.base.sides.map((x) => x.cs).join()].join('|')) === was && await A.evaluate(() => contMe(CG.run) === 0) && await B.evaluate(() => contMe(CG.run) === 1), await at());
      check('the one who isn\'t here is covered', await until(B, () => /Cy.*Away: computer plays/.test(document.getElementById('cg-people').textContent)), await txt(B, '#cg-people'));
      check('and the year turns without them', await year([A, B]) && await same(A, B), await at());
      // Cy comes late, by the code
      await C.evaluate((c) => openMulti(c), code); await C.click('#mp-join');
      check('someone late gets in by the code, and has their ground back', await until(C, planning, null, 20000) && await C.evaluate(() => contMe(CG.run) === 2 && CGP.G.base.turn === 3) && await until(A, () => /Cy.*Planning/.test(document.getElementById('cg-people').textContent)) && await same(A, C), [await at(), await txt(A, '#cg-people')]);
      check('kept once on each device', (await Promise.all(D.map((P) => P.evaluate(() => contSlots().list.length)))).join() === '1,1,1');
      // and leaves for good
      await C.evaluate(() => { if (CG.sheet) cgSheet(null); document.getElementById('cg-exit').click(); }); await C.click('[data-x="m-quit"]');
      check('Leave for good asks twice', await C.evaluate(() => cgmOn() && /Press again/.test(document.querySelector('[data-x="m-quit"]').textContent)));
      const told = until(A, () => !CGP.G.base.sides[2].human && /is played by the computer from now on/.test(document.getElementById('cg-orders').textContent), null, 40000); // (said for five seconds: watched for from before the press)
      await C.click('[data-x="m-quit"]');
      check('gone for good: the computer plays it, and it\'s off their list', await until(C, () => !CG.on && contSlots().list.length === 0) && await told, [await at(), await txt(A, '#cg-orders')]);
      check('the year goes on', await year([A, B]) && await same(A, B), await at());
    };
    /* everyone gone, and back within minutes */
    const soon = async () => {
      const [A, B] = await Promise.all(['Tess', 'Riley'].map((n) => device(n, false))), at = () => Promise.all([A, B].map((P) => P.evaluate(() => [NET.state, NET.error, CG.sheet, CG.note, !!CGP.G, CGP.room])));
      const planning = () => cgmOn() && CGP.G.C.stage === 'plan' && !CGA.show;
      check('soon: the campaign starts', await start(A, B, ['[data-x="m-set"][data-o="clock"][data-k="0"]']));
      const code = await A.evaluate(() => NET.code);
      for (const P of [A, B]) { await P.evaluate(() => { if (CG.sheet) cgSheet(null); document.getElementById('cg-camps').click(); }); await P.click('[data-x="m-leave"]'); await until(P, () => CG.sheet === 'slots' && !CGP.G); }
      await wait(400); await A.click('[data-x="slot-go"]');
      check('back within minutes: the room\'s still there', await until(A, planning, null, 25000) && await A.evaluate((c) => NET.code === c, code), await at());
      await B.click('[data-x="slot-go"]');
      check('and the other one too', await until(B, planning, null, 25000) && await same(A, B) && await until(A, () => /Riley.*Planning/.test(document.getElementById('cg-people').textContent)), await at());
      // no free slot: the room says so
      for (const P of [A]) { await P.evaluate(() => { if (CG.sheet) cgSheet(null); document.getElementById('cg-camps').click(); }); await P.click('[data-x="m-leave"]'); await until(P, () => CG.sheet === 'slots'); }
      await A.evaluate(() => { while (!contSlotsFull()) { contSlotNew(); contStore(contNewRun({ seed: 90 + contSlots().list.length })); } cgSheet('slots'); });
      await A.click('[data-x="m-room"]');
      check('a device with no free slot is told', await until(A, () => /won't be kept here/.test((document.querySelector('.cgm-rules') || {}).textContent || '')), await txt(A, '.cgm-rules'));
    };
    /* deals between people */
    const deals = async () => {
      const [A, B] = await Promise.all(['Tess', 'Riley'].map((n) => device(n, false))), at = () => Promise.all([A, B].map((P) => P.evaluate(() => [CG.sheet, CGP.told, CGP.G.C.asks, CGP.G.base.truces, CGP.G.base.pacts])));
      const planning = () => cgmOn() && CGP.G.C.stage === 'plan' && !CGA.show, bar = (P) => txt(P, '#cg-people'), foot = (P) => txt(P, '#cg-orders');
      check('deals: the campaign starts', await start(A, B, ['[data-x="m-set"][data-o="clock"][data-k="0"]']));
      for (const P of [A, B]) await lay(P, 'against');
      // Riley has the ground Tess has ordered a group into
      for (const P of [A, B]) await P.evaluate(() => { const t = LAID.O[0][1]; for (const R of new Set([CGP.G.base, CGP.G.run])) { R.t[t].owner = 1; R.t[t].fort = 1; } });
      await A.evaluate(() => { const [g, t] = LAID.O[0]; cgDo('order', g, [t]); if (CG.sheet) cgSheet(null); CG.sel = t; cgSync(); });
      const ordered = await A.evaluate(() => Object.keys(CG.run.orders).length);
      check('their territory\'s card offers a truce', await until(A, () => /Offer a truce/.test((document.querySelector('.cg-truce') || {}).textContent || '')), await txt(A, '#cg-card'));
      await A.click('.cg-truce [data-x="m-ask"]');
      check('offered: it can be taken back', await until(A, () => /Offered: take it back/.test(document.querySelector('.cg-truce').textContent)), await txt(A, '.cg-truce'));
      check('the other one sees it by the name, at once', await until(B, () => /Offers a truce/.test(document.getElementById('cg-people').textContent) && /COBALT offers you a truce/.test(document.getElementById('cg-orders').textContent)), [await bar(B), await foot(B)]);
      await shot(B, 'offered'); await B.click('.cgm-ask');
      check('it opens', await until(B, () => CG.sheet === 'deal' && /COBALT offers a truce.*Tess offers a truce for 5 years.*Accept.*Decline.*Later/.test(document.getElementById('cg-sheet-box').textContent.replace(/\s+/g, ' '))), await txt(B, '#cg-sheet-box'));
      await shot(B, 'offer');
      await B.click('[data-x="m-no"]');
      check('declined: they hear it', await until(A, () => /RUBICON says no to a truce/.test(document.getElementById('cg-orders').textContent) && /Offer a truce/.test(document.querySelector('.cg-truce').textContent)), [await foot(A), await txt(A, '.cg-truce')]);
      await A.evaluate(() => cgSheet('spend'));
      await A.click('#cg-sheet-box [data-x="m-ask"]'); await until(B, () => !!document.querySelector('.cgm-ask')); await B.click('.cgm-ask'); await B.click('[data-x="m-yes"]');
      check('taken: in force for both, and the order into their ground is called off', ordered === 1 && await until(A, () => contTruce(CG.run, 0, 1) && !Object.keys(CG.run.orders).length && /Truce with RUBICON for 5 years. An order of yours is called off/.test(document.getElementById('cg-orders').textContent)) && await until(B, () => !!contTruce(CG.run, 0, 1) && CG.sheet !== 'deal'), [ordered, await at(), await foot(A)]);
      await shot(A, 'spend');
      check('...and it says so in Spend and on the card', /truce, 5 years left/.test(await txt(A, '#cg-sheet-box')) && await A.evaluate(() => { cgSheet(null); return /Truce: 5 years left/.test(document.querySelector('.cg-truce').textContent); }), await txt(A, '.cg-truce'));
      // its last year: an alliance
      for (const P of [A, B]) await P.evaluate(() => { for (const R of new Set([CGP.G.base, CGP.G.run])) R.truces[0].left = 1; cgSync(); });
      await A.click('.cg-truce [data-x="m-ask"]'); await until(B, () => /Offers an alliance/.test(document.getElementById('cg-people').textContent)); await B.click('.cgm-ask'); await shot(B, 'alliance'); await B.click('[data-x="m-yes"]');
      check('an alliance in the truce\'s last year', await until(A, () => contAllies(CG.run, 0).join() === '1' && /Riley ally/.test(document.getElementById('cg-people').textContent)) && await until(B, () => contAllies(CG.run, 1).join() === '0'), await at());
      for (const P of [A, B]) await P.evaluate(() => cgEndTurn());
      check('the year turns, the same for both', await until(A, () => CGP.G.C.stage !== 'plan' || CGP.G.base.turn > 1) && (await wait(1500), await same(A, B)) && await A.evaluate(() => contAllies(CGP.G.base, 0).join() === '1'), await at());
    };
    await Promise.all([['deals', deals], ['soon', soon], ['three', three], ['again', again], ['murmur', murmur], ['against', against], ['stopped', stopped], ['alone', alone], ['kept', kept], ['beside', beside], ['chat', chat]].filter(([k]) => want(k)).map(([, f]) => f()));
  }

  /* two against two: four people, the host picks the pairs */
  async function pairs() {
    const A = await device('Tess', false);
    await A.evaluate(() => { openContingency(); cgSheet('slots'); }); await A.click('[data-x="m-room"]');
    await until(A, () => CG.sheet === 'room' && !!document.querySelector('.cgm-code b'));
    const code = await A.evaluate(() => NET.code), bots = [];
    for (const n of ['Ann', 'Ben', 'Cy']) bots.push(await connect(rooms.get(code), { id: 'bot' + n, name: n }, { code: code }));
    await until(A, () => NET.seats.length === 4);
    await A.click('[data-x="m-set"][data-k="pairs"]');
    check('two against two says who is with whom', await until(A, () => /You and Ann against Ben and Cy/.test(document.querySelector('.cgm-rules').textContent)), await txt(A, '.cgm-rules'));
    await A.click('[data-x="m-set"][data-o="len"][data-k="short"]');
    check('Length: a short campaign, with its orders\' dates', await until(A, () => /Three years a turn/.test(document.querySelector('.cgm-says').textContent) && /T\+7 · T\+13 · T\+19/.test(document.getElementById('cgs-dosb').textContent)), await txt(A, '.cgm-rules'));
    await shot(A, 'room-short');
    await A.click('[data-x="m-mate"]');
    check('Swap teams gives the host another ally', await until(A, () => /You and Ben against Ann and Cy/.test(document.querySelector('.cgm-rules').textContent)), await txt(A, '.cgm-rules'));
    for (const b of bots) await b.say({ t: 'prefs', ready: true });
    await until(A, () => /Everyone is ready/.test(document.querySelector('.cg-start').textContent));
    await A.click('[data-x="m-start"]');
    check('the teams are the campaign\'s, your ally beside you', await until(A, () => cgmOn() && contAllies(CG.run, 0).join() === '2' && /You.*Ben ally.*Ann/.test(document.getElementById('cg-people').textContent.replace(/, [A-Z]+/g, ''))), [await txt(A, '#cg-people'), await A.evaluate(() => CG.run && CG.run.mp.teams)]);
    check('a short campaign counts turns: four Command Groups to start with, the Uplinks for two turns', await A.evaluate(() => CG.run.opts.short && contGroups(CG.run, 0).length === 4 && /hold 3 for 2 turns/.test(document.getElementById('cg-upcount').textContent) && /\/ turn/.test(document.getElementById('cg-reserve-inc').textContent)), [await txt(A, '#cg-upcount'), await txt(A, '#cg-reserve-inc')]);
    await shot(A, 'pairs');
  }

  async function done() {
    check('no page errors', !errors.length, errors);
    await browser.close(); srv.close();
    console.log(fails ? `${fails} FAILED` : 'All passed');
    process.exit(fails ? 1 : 0);
  }

  if (PARTS.slice(2).some(want)) await playPart();
  if (want('pairs')) await pairs();
  if (!want('room')) return done();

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
      for (const [k, P] of who.entries()) if (st[k].mine) await P.evaluate(() => { const b = document.querySelector('[data-x="m-say"][data-w="auto"]'); if (b) b.click(); });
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
  await B.evaluate(() => { if (CG.sheet) cgSheet(null); }); await B.click('#cg-exit');
  check('leaving asks once', await B.evaluate(() => CG.on && !!CGP.G && CG.sheet === 'leave'), await txt(B, '#cg-sheet-box'));
  await B.click('[data-x="m-leave"]');
  check('Leave for now leaves; the computer holds the ground', await until(B, () => !CG.on && !CGP.G) && await until(A, () => /Riley.*Away: computer plays/.test(document.getElementById('cg-people').textContent)), await txt(A, '#cg-people'));
  await year([A]);
  await B.evaluate(() => document.getElementById('m-rejoin').click());
  check('back again, a year later', await until(B, () => cgmOn()) && await until(A, () => /Riley, VIRIDIANPlanning/.test(document.getElementById('cg-people').textContent)) && await same(), [await txt(A, '#cg-people'), await B.evaluate(() => [CG.sheet, NET.state, NET.code, netRejoinInfo(), CGP.note, [...document.querySelectorAll('.screen')].filter((e) => !e.hidden).map((e) => e.id), ['mp-msg', 'mp-joinmsg', 'm-msg'].map((i) => (document.getElementById(i) || {}).textContent)])]);

  await done();
})().catch((e) => { console.error(e); process.exit(1); });

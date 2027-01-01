#!/usr/bin/env node
/*
 * The scenes behind the main menu (js/menuscenes.js, art/menu/*.gz).
 *
 *   node tools/menu-scenes-test.js [port]   all of it, in about a quarter of an hour; the second part needs playwright (NODE_PATH) and serves the game itself on `port` (8691)
 *   node tools/menu-scenes-test.js --files  only the list, the files and the order: no browser;   --page  only the menu (--page=change,leave: these parts of it; scenes, change, leave, mine, lost, light, words)
 *   --scenes=siege,blackrock   of the checks made for every scene, only these scenes' (to run them in several parts at once, each with its own port)
 *
 * In Node: the list makes sense; every scene has a file, which opens and plays on without a winner; its path lies on its map; the order (none twice until all
 * were seen, the first of a visit another than the last). In the page: every scene opens behind the menu, and its view is filled by the map on a phone, a 16:9 and a very wide
 * screen; one picture at a time; the change from one to the next; a scene that can't be had or read; the menu left at every moment of a change, and Continue;
 * nothing of the player's touched; reduced motion; the data saver, Graphics on Saver; a full screen over the menu, and another background; the text over a white scene.
 */
const fs = require('fs'), path = require('path'), http = require('http'), vm = require('vm');
const T = require('./menu-scenes.js'), ROOT = path.join(__dirname, '..');
const some = (process.argv.find((a) => a.startsWith('--scenes=')) || '').slice(9).split(',').filter(Boolean), named = (id) => !some.length || some.includes(id);
let fails = 0; const check = (n, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : '  ' + JSON.stringify(x ?? ''))); if (!ok) fails++; };

function files() {
  const { MENU_SCENES, MSCENE } = T.scenes(), G0 = T.sim(), ids = MENU_SCENES.map((e) => e.id);
  check('ids: all different, small letters, digits and dashes', new Set(ids).size === ids.length && ids.every((id) => /^[a-z0-9-]+$/.test(id)), ids);
  for (const e of MENU_SCENES.filter((q) => named(q.id))) {
    let why = ''; try { T.options(G0, e.make); } catch (err) { why = err.message; }
    if (!(e.make.minutes >= 5)) why = 'make.minutes'; if (!e.name) why = 'name'; if (e.time && !(e.time in MSCENE.times)) why = 'time ' + e.time; if (e.weather != null && !(e.weather >= 0 && e.weather <= 1)) why = 'weather';
    if (!(e.path.length >= 2 && e.path.length <= 4 && e.path.every((q) => q.length === 3 && q[2] >= 20 && q[2] <= 70))) why = 'path: two to four points [x, y, zoom 20 to 70]';
    check(`${e.id}: its line`, !why, why);
    try {
      const G = T.sim(), size = fs.statSync(T.file(e.id)).size; G.deserializeGame(T.read(e.id)); const S = G.S, t = S.time;
      check(`${e.id}: its file opens (${(size / 1024).toFixed(1)} KB)`, S.players[0].ai && S.winner < 0 && size < 100e3, { ai: !!S.players[0].ai, winner: S.winner, size });
      check(`${e.id}: made as its line says`, Math.abs(t - e.make.minutes * 60) < 1 && (!e.make.biome || S.settings.biome === e.make.biome) && G.SHAPE_PRESETS[S.settings.shape || 0].name === (e.make.shape || G.SHAPE_PRESETS[0].name), { minutes: t / 60, biome: S.settings.biome, shape: S.settings.shape });
      check(`${e.id}: its path is on its map`, e.path.every(([x, y]) => x >= 0 && y >= 0 && x < S.W && (S.brock ? y >= S.ug.k && y < S.ug.k + S.H : y < S.H)), [S.W, S.H]); // (Blackrock's is in the caves' rows)
      while (S.time < t + 45 && S.winner < 0) G.simStep(G.SIM_STEP); check(`${e.id}: it plays on`, S.winner < 0 && S.bots.some((u) => !u.dead));
    } catch (err) { check(`${e.id}: its file opens`, false, err.message); }
  }
  const more = fs.readdirSync(path.dirname(T.file('x'))).filter((f) => f.endsWith('.gz') && !ids.includes(f.slice(0, -3))); check('no file without a scene', !more.length, more);
  order();
}
/** The order, on lists of several lengths, with a device of its own. */
function order() {
  const store = {}, c = { localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } } }; vm.createContext(c);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'menuscenes.js'), 'utf8') + '\n;globalThis.G = { mscPick, mscMark, mscEasy, MSC, MSCENE };', c); const G = c.G, key = G.MSCENE.key;
  const list = (n) => Array.from({ length: n }, (_, k) => ({ id: 's' + k, make: k % 3 ? { biome: 'desert' } : { shape: 'X' }, time: k % 2 ? 'day' : 'night' }));
  for (const n of [2, 3, 7, 20]) {
    delete store[key]; const L = list(n), seen = []; for (let k = 0; k < n * 12; k++) { const e = G.mscPick(L); G.mscMark(e, L); seen.push(e.id); }
    let ok = new Set(seen.slice(0, n)).size === n; for (let k = n; k + n - 1 <= seen.length; k += n - 1) if (new Set(seen.slice(k - 1, k + n - 1)).size < n) ok = false; // (a round begins with the last one's last)
    check(`order of ${n}: all of them before any comes twice`, ok, seen.slice(0, 3 * n));

  }
  const L = list(8); const firsts = new Set(); for (let k = 0; k < 60; k++) { delete store[key]; firsts.add(G.mscPick(L).id); } check('order: shuffled', firsts.size > 5, [...firsts]);
  store[key] = JSON.stringify(L.map((e) => e.id)); for (let k = 0, ok = true; k < 40; k++) { if (G.mscPick(L).id === 's7') ok = false; if (k === 39) check('order: a visit does not begin with the last one seen', ok); }
  store[key] = JSON.stringify(['s1', 's2']); const M = [...L.slice(0, 3), { id: 'new', make: {} }]; G.mscMark(L[0], M); check('order: a scene that is new to the game comes before any is seen again', G.mscPick(M).id === 'new');
  for (const bad of ['{', '5', 'null', '[1,{}]', '["gone"]']) { store[key] = bad; let ok = false; try { ok = !!G.mscPick(L); G.mscMark(L[1], L); ok = ok && JSON.parse(store[key]).at(-1) === 's1'; } catch (e) { /* no */ } check(`order: with ${bad} in the store`, ok); }
  delete store[key]; let easy = true; for (let k = 0; k < 40; k++) if (!G.mscEasy(G.mscPick(L, [], true))) easy = false; check('order: a first visit begins with the Rust by day', easy);
  c.localStorage = { getItem() { throw new Error('refused'); }, setItem() { throw new Error('refused'); } }; const got = []; for (let k = 0; k < 8; k++) { const e = G.mscPick(L); G.mscMark(e, L); got.push(e.id); } check('order: where the device keeps nothing, none twice in one visit', new Set(got).size === 8, got); G.MSC.seen = null;
  G.MSC.bad.add('s0'); let ok = true; for (let k = 0; k < 40; k++) if (G.mscPick(L, []).id === 's0') ok = false; check('order: one that could not be opened is left out', ok);
}

const MIME = { html: 'text/html', js: 'application/javascript', css: 'text/css', webp: 'image/webp', png: 'image/png', json: 'application/json', svg: 'image/svg+xml', woff2: 'font/woff2' };
async function page() {
  const PORT = +process.argv.slice(2).find((a) => /^\d+$/.test(a)) || 8691, net = { log: [], bad: null, now: new Set(), most: [] };
  const srv = http.createServer((q, r) => {
    const u = decodeURIComponent(q.url.split('?')[0]), f = path.normalize(path.join(ROOT, u === '/' ? 'index.html' : u)); net.log.push(u);
    if (/\.gz$/.test(u) && net.bad && (net.times == null || net.times-- > 0)) { if (net.bad === 'gone') { r.writeHead(404); r.end(); } else if (net.bad === 'never') { /* no answer */ } else { r.writeHead(200); r.end(net.bad); } return; }
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
    if (!/sea\/suit-/.test(u)) net.now.add(u); if (net.now.size > net.most.length) net.most = [...net.now]; r.on('close', () => net.now.delete(u));
    r.writeHead(200, { 'content-type': MIME[f.split('.').pop()] || 'application/octet-stream', 'cache-control': 'max-age=600' }); fs.createReadStream(f).pipe(r);
  });
  await new Promise((ok) => srv.listen(PORT, '127.0.0.1', ok));
  const { chromium } = require('playwright'), b = await chromium.launch(), URL = `http://127.0.0.1:${PORT}/`; let p = null, errs = [];
  /** A menu just opened: o.seen (ids this device has seen), o.set (its store), o.init (a script before the game's own), o.stay (seconds a scene stays). */
  const open = async (o = {}) => {
    if (p) await p.context().close(); const c = await b.newContext({ viewport: { width: o.w || 1366, height: o.h || 768 }, reducedMotion: o.calm ? 'reduce' : 'no-preference' }); p = await c.newPage(); p.setDefaultTimeout(240000); errs = [];
    p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (/a frame failed|carried on/.test(m.text())) errs.push(m.text()); }); await c.route(/workers\.dev/, (r) => r.abort());
    await p.addInitScript(({ seen, set }) => { window.BOTFALL_NO_SW = true; if (sessionStorage.getItem('x')) return; sessionStorage.setItem('x', 1); localStorage.setItem('terrafall.welcomed', '1'); if (seen) localStorage.setItem('terrafall.menuscenes', JSON.stringify(seen)); for (const k in set || {}) localStorage.setItem(k, set[k]); }, { seen: o.seen, set: o.set });
    if (o.init) await p.addInitScript(o.init); net.log.length = 0; await p.goto(URL, { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => typeof MSC === 'object' && typeof S === 'object' && !!S);
    await p.evaluate(() => { window.fast = () => { MSCENE.stay = 4; MSCENE.settle = 0.5; }; });
  };
  const until = (fn, arg, ms) => p.waitForFunction(fn, arg, { polling: 50, timeout: ms || 240000 }).then(() => true, () => false), at = (ph) => until((ph) => MSC.phase === ph, ph);
  const clean = (n) => check(`${n}: no error in the page`, !errs.length, errs), ids = T.scenes().MENU_SCENES.map((e) => e.id), but = (id) => ids.filter((q) => q !== id);
  const look = () => p.evaluate(() => ({ phase: MSC.phase, show: MSC.show && MSC.show.id, ai: !!S.players[0].ai, map: !!R.map, opacity: +getComputedStyle(document.getElementById('game')).opacity, cls: document.getElementById('game').className, clean: R.clean || 0, terr: !!R.terrOff, over: TOD.over, wx: !!WEATHER.over, q: ARTQ.q.length, dirs: ARTQ.dirs.length }));

  const only = (process.argv.find((a) => a.startsWith('--page=')) || '').slice(7), want = (n) => !only || only.split(',').includes(n);

  // Every scene, on screens of every shape.
  if (want('scenes')) {
    for (const id of ids.filter(named)) {
      await open({ seen: but(id) }); const ok = await at('on'), v = await look(); check(`${id}: opens behind the menu`, ok && v.show === id && v.ai && v.opacity === 1 && v.clean === 2, v);
      const out = await p.evaluate(() => { // (R.w and R.h for each screen, the whole path)
        const w = R.w, h = R.h, bad = []; for (const [a, b] of [[390, 844], [844, 390], [768, 1024], [1366, 768], [1920, 1080], [2560, 1080], [3440, 1440]]) { R.w = a; R.h = b; for (let u = 0; u <= 1; u += 0.05) { const c = mscView(MSC.show, u), x = a / 2 / c.z, y = b / 2 / c.z, top = S.brock ? S.ug.k : 0; if (!S.orb && (c.x - x < 0 || c.y - y < top || c.x + x > S.W || c.y + y > top + S.H) || !(c.z >= 8 && c.z <= 80)) { bad.push([a, b, u, c]); break; } } } R.w = w; R.h = h; return bad;
      }); check(`${id}: its view stays inside the map on every screen (over Orbital platforms it may look past the edge)`, !out.length, out);
      const pan = await p.evaluate(() => { // (how far the picture moves, in pixels, in every second it shows)
        const c0 = { ...R.cam }, at = (t) => { mscCam(MSC.show, t); return [R.cam.x * R.cam.z, R.cam.y * R.cam.z, R.cam.x, R.cam.y, R.cam.z]; }; let p = at(0), most = 0, far = 0;
        for (let t = 1; t <= 183; t++) { const q = at(t), d = Math.hypot(q[2] - p[2], q[3] - p[3]) * q[4]; most = Math.max(most, d); far += d; p = q; } Object.assign(R.cam, c0); return { most: +most.toFixed(1), mean: +(far / 183).toFixed(1) };
      }); check(`${id}: the camera drifts, slowly`, pan.mean > 0.3 && pan.most < 12, pan); if (process.argv.includes('--pan')) console.log(id, JSON.stringify(pan)); clean(id);
    }
  }

  // Blackrock is seen below ground; the scene after it, and a game begun from it, from above.
  if (want('scenes') && named('blackrock')) {
    await open({ seen: but('blackrock') }); await at('on'); const below = await p.evaluate(() => R.ug); await p.evaluate(() => fast());
    await until(() => MSC.phase === 'on' && MSC.show && MSC.show.id !== 'blackrock'); const above = await p.evaluate(() => [MSC.show.id, R.ug || 0, R.cam.y < S.H]);
    check('blackrock: its view is in the caves, and the next scene is seen from above', below === 1 && above[1] === 0 && above[2], [below, above]);
    await open({ seen: but('blackrock') }); await at('on'); await p.evaluate(() => startNewGame()); await until(() => UI.inGame && !!R.map); const game = await p.evaluate(() => [!!S.brock, R.ug || 0, R.cam.y < S.H]);
    check('blackrock: a game begun from it is seen from above', !game[0] && !game[1] && game[2], game); clean('after blackrock');
  }

  // From one to the next.
  if (want('change')) {
    await open({ seen: [ids[0]] }); await at('on'); const quiet = await p.evaluate(() => new Promise((ok) => { const f = () => (artPending() ? setTimeout(f, 200) : ok(true)); f(); })); net.log.length = 0; net.most = [];
    await p.evaluate(() => { window.track = []; const was = mscPhase; mscPhase = (ph) => { was(ph); track.push([ph, MSC.show && MSC.show.id, +(+getComputedStyle(document.getElementById('game')).opacity).toFixed(2)]); }; const draw = render; render = (dt) => { if (!menuSceneDraws() && R.ctx.canvas === R.canvas) track.push(['DRAWN', MSC.phase]); return draw(dt); }; fast(); });
    const crates = () => p.evaluate(() => { const g = document.createElement('canvas').getContext('2d'); try { for (const k in GOOD) drawCrate(g, 9, 9, 9, k); return !!ART['loot-crate']; } catch (e) { return e.message; } }), box = await crates();
    const was = (await look()).show; await until(() => track.filter((t) => t[0] === 'on').length > 0); const v2 = await look(), tr = await p.evaluate(() => track);
    check('change: another scene, faded out and in', quiet && v2.show !== was && tr.map((t) => t[0]).join().startsWith('bake,paint,warm,out,seat,in,on') && tr[0][2] > 0.9 && tr[4][2] < 0.1 && v2.opacity > 0.99, { was, v2, tr });
    const box2 = await crates(); check('change: a picture that was made for the last scene and is still used stays', box === true && box2 === true, [box, box2]);
    const pics = net.log.filter((u) => /\.(webp|png)$/.test(u)); check('change: its pictures came one at a time (but for a new robot\'s suit in the scene that shows)', net.most.length <= 2, { most: net.most, n: pics.length }); check('change: nothing drawn that is not painted', !tr.some((t) => t[0] === 'DRAWN'), tr); clean('change');
  }

  // The menu left at every moment of it, and entered again.
  if (want('leave')) {
    for (const ph of ['wait', 'bake', 'paint', 'warm', 'out', 'seat', 'in', 'ready']) {
      if (ph === 'wait') net.bad = 'never'; await open({ seen: [ids[0]] }); // (its file hangs: the menu is left while it waits)
      if (ph !== 'wait') { await at('on'); await p.evaluate(() => fast()); }
      await p.evaluate((ph) => new Promise((ok) => { const go = () => { document.getElementById('m-new').click(); ok(); }, f = () => { if (ph === 'ready' ? MSC.job && MSC.job.S : MSC.phase === ph) go(); else requestAnimationFrame(f); }; f(); }), ph);
      net.bad = null; const g = await p.evaluate(() => ({ inGame: UI.inGame, mine: !S.players[0].ai, phase: MSC.phase, job: !!MSC.job, bake: !!MSC.bake, clean: R.clean || 0, terr: !!R.terrOff, over: TOD.over, wx: WEATHER.over, q: ARTQ.q.filter((x) => mscWanted(true)(x[0], x[3])).length, cls: document.getElementById('game').className, sets: Object.values(TOD.sets).some((s) => s.asked) }));
      check(`left at "${ph}": the player's own game, as always`, g.inGame && g.mine && !g.phase && !g.job && !g.bake && !g.clean && !g.terr && g.over == null && !g.wx && !g.q && !g.cls && !g.sets, g);
      const plays = await until(() => S.time > 1 && !landHolds() && R.map && getComputedStyle(document.getElementById('game')).opacity === '1'); const mine = await p.evaluate(() => { window.my = S; return S.W; });
      await p.evaluate(() => toMenu()); const back = await until(() => MSC.phase === 'on' && !!MSC.show && S !== window.my); check(`left at "${ph}": it plays, and the menu has a scene again`, plays && !!mine && back, await look());
      if (ph === 'out') { const t = await p.evaluate(() => { const o = JSON.parse(localStorage.getItem(SAVE_KEY)); document.getElementById('m-continue').click(); return [o.seed, S.seed, UI.inGame, !!S.players[0].ai, MSC.phase]; }); check('Continue: the saved game, not a scene', t[0] === t[1] && t[2] && !t[3] && !t[4], t); }
      clean(`left at "${ph}"`);
    }
  }

  // Nothing of the player's.
  if (want('mine')) {
    await open({ seen: [ids[0]] }); await at('on'); const kept = () => p.evaluate(() => JSON.stringify(Object.keys(localStorage).filter((k) => k !== MSCENE.key).sort().map((k) => [k, localStorage.getItem(k)]))), k0 = await kept(); await p.evaluate(() => fast()); await until(() => MSC.phase === 'bake'); await at('on'); await p.waitForTimeout(2500);
    const k1 = await kept(); check('nothing but the order is kept on the device', k0 === k1, [k0.length, k1.length]); check('no message, toast or sound', await p.evaluate(() => !document.querySelector('#toasts').children.length && AUDIO.suppress === true));
  }

  // A file that can't be had, or read: the old way, a game from its start.
  if (want('lost')) {
    for (const [n, bad] of [['is not there', 'gone'], ['is damaged', Buffer.from([0x1f, 0x8b, 8, 0, 1, 2, 3])], ['is not a save', Buffer.from('<html>no</html>')], ['is a save of something unknown', Buffer.from('{"v":1,"W":4,"H":4}')], ['never comes', 'never']]) {
      net.bad = bad; await open({}); if (bad === 'never') await p.evaluate(() => { MSCENE.wait = 1; }); const ok = await until(() => MSC.phase === 'on' && MSC.cur && !MSC.cur.e && R.map && !LANDR.back && getComputedStyle(document.getElementById('game')).opacity === '1');
      const t = await p.evaluate(() => [S.time, !!S.players[0].ai, R.clean || 0, _demoWarm]); await p.waitForTimeout(1500); check(`a file that ${n}: a new game plays instead`, ok && t[1] && !t[2] && await p.evaluate((t) => S.time > t, t[0]), t); clean(`a file that ${n}`); net.bad = null;
    }
  }

  if (want('lost')) {
    net.bad = 'gone'; net.times = 1; await open({ seen: [ids[0]] }); check('the first file is lost: another scene opens', await at('on') && !!(await look()).show, await look()); clean('the first file is lost');
    net.times = null; await p.evaluate(() => { fast(); MSCENE.again = 2; }); const show = (await look()).show; const held = await until(() => MSC.fails > 1), still = (await look()).show; net.bad = null;
    check('the line drops while a scene shows: it stays, and the next one comes when the line is back', held && still === show && await until((q) => MSC.phase === 'on' && MSC.show && MSC.show.id !== q, show), await look()); clean('the line drops');
    net.bad = 'gone'; await open({}); await until(() => MSC.phase === 'on' && !MSC.show); net.bad = null; await p.evaluate(() => { fast(); MSCENE.again = 2; MSC.hold = 0; }); check('after the old way\'s game a scene comes, once one can be had', await until(() => MSC.phase === 'on' && !!MSC.show), await look()); clean('after the old way');
  }

  // Reduced motion; the savers; what covers the menu.
  if (want('light')) {
    await open({ calm: true, init: "window.part = 0; (function f() { const c = document.getElementById('game'), o = c ? +getComputedStyle(c).opacity : 0; if (o > 0.01 && o < 0.99) part++; requestAnimationFrame(f); })();" }); await at('on'); await p.evaluate(() => { fast(); window.cam0 = [R.cam.x, R.cam.y, R.cam.z].join(); window.show0 = MSC.show; }); await p.waitForTimeout(9000);
    check('reduced motion: one still view, cut in, and nothing fetched for another', await p.evaluate(() => MSC.show === show0 && cam0 === [R.cam.x, R.cam.y, R.cam.z].join() && !MSC.job && !part) && net.log.filter((u) => /\.gz$/.test(u)).length === 1, await look()); clean('reduced motion');
    for (const [n, o] of [['data saver', { init: "Object.defineProperty(navigator, 'connection', { value: { saveData: true, effectiveType: '4g' } });" }], ['a slow line', { init: "Object.defineProperty(navigator, 'connection', { value: { saveData: false, effectiveType: '3g' } });" }], ['Graphics on Saver', { set: { 'terrafall.graphics': 'saver' } }]]) {
      await open({ ...o, seen: [ids[0]] }); await at('on'); await p.evaluate(() => fast()); await until(() => !artPending()); const k = net.log.length, first = await p.evaluate(() => mscEasy(MSC.show)); await p.waitForTimeout(8000);
      check(`${n}: a light scene, and nothing more is fetched`, first && net.log.length === k && net.log.filter((u) => /\.gz$/.test(u)).length === 1, [first, net.log.slice(k)]);
    }
    await open({}); await at('on'); await until(() => !artPending()); await p.evaluate(() => { fast(); showHelp(); }); await p.waitForTimeout(300); const h0 = await p.evaluate(() => [S.time, R.cam.x, MSC.cur.t]), n0 = net.log.length; await p.waitForTimeout(6000); const h1 = await p.evaluate(() => [S.time, R.cam.x, MSC.cur.t]);
    check('behind How to play: all stands still, no scene is fetched', h0.join() === h1.join() && !net.log.slice(n0).some((u) => /\.gz$|biomes/.test(u)), [h0, h1, net.log.slice(n0)]); await p.evaluate(() => { document.getElementById('screen-help').hidden = true; }); check('...and goes on after it', await until((t) => S.time > t, h1[0]));
    await open({ set: { 'terrafall.menubg': 'planet' } }); await p.waitForTimeout(5000); check('Planet: no scene is fetched', !net.log.some((u) => /\.gz$/.test(u)) && await p.evaluate(() => MSC.phase === 'wait' && S.time < 0.1)); await p.evaluate(() => setMenuBg('classic')); check('...and one opens when Classic is picked', await at('on')); clean('Planet');
  }

  // The words of the menu over a scene as bright as can be (white all over): how far they stand out from what is behind them (their own soft shade counted).
  if (want('words')) {
    for (const [w, h] of [[1366, 768], [1920, 1080], [2560, 1080], [390, 844]]) {
      await open({ w, h }); await at('on'); const L = await p.evaluate(() => {
        window.mscNext = mscNext = () => {}; render = () => { const c = R.canvas, g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#f2f0ea'; g.fillRect(0, 0, c.width, c.height); };
        const L = [], hid = (el) => { for (let q = el; q && q.id !== 'menu-card'; q = q.parentElement) { const s = getComputedStyle(q); if (s.visibility === 'hidden' || +s.opacity === 0 || s.clipPath.includes('inset(50%')) return true; } return !!el.closest('[hidden], .wnew'); };
      const W = document.createTreeWalker(document.getElementById('menu-card'), NodeFilter.SHOW_TEXT); while (W.nextNode()) {
        const n = W.currentNode, el = n.parentElement; if (!n.data.trim() || hid(el)) continue; const r = document.createRange(); r.selectNodeContents(n); const t = r.getBoundingClientRect(), s = getComputedStyle(el), px = parseFloat(s.fontSize); if (!t.width) continue;
        L.push({ t: n.data.trim().slice(0, 30), c: s.color, big: px >= 24 || px >= 18.6 && +s.fontWeight >= 700, x: t.left, y: t.top, w: t.width, h: t.height, logo: !el.closest('.logo') ? '' : n.data.trim() });
      }
      const st = document.createElement('style'); st.textContent = '#menu-card * { color: transparent !important; -webkit-text-fill-color: transparent !important; } #menu-card .logo { background: none !important; } #menu-card svg { visibility: hidden !important; }'; document.head.appendChild(st); return L;
      }); await p.waitForTimeout(1200); const png = (await p.screenshot()).toString('base64');
      const low = await p.evaluate(async ({ png, L }) => {
        const im = new Image(); im.src = 'data:image/png;base64,' + png; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }, lum = (r, G, b) => 0.2126 * lin(r) + 0.7152 * lin(G) + 0.0722 * lin(b), out = [];
        for (const e of L) {
          const x = Math.max(0, e.x | 0), y = Math.max(0, e.y | 0), w = Math.min(im.width - x, Math.ceil(e.w)), h = Math.min(im.height - y, Math.ceil(e.h)); if (w < 2 || h < 2) continue; const d = g.getImageData(x, y, w, h).data, v = []; for (let k = 0; k < d.length; k += 4) v.push(lum(d[k], d[k + 1], d[k + 2])); v.sort((a, b) => a - b);
          const [r, G, b] = e.logo ? (e.logo === 'TERRA' && im.width > im.height ? [255, 190, 165] : [255, 128, 96]) : e.c.match(/[\d.]+/g).map(Number), T = lum(r, G, b), B = v[Math.floor(v.length * 0.9)], k = (Math.max(T, B) + 0.05) / (Math.min(T, B) + 0.05); out.push([+k.toFixed(2), e.t, e.big || e.logo ? 3 : 4.5]);
        } return out.sort((a, b) => a[0] - b[0]);
      }, { png, L }); check(`${w} x ${h}: every word reads over a white scene (the least: ${low.slice(0, 2).map((q) => q[0] + ' "' + q[1] + '"').join(', ')})`, low.length > 8 && low.every((q) => q[0] >= q[2]), low.filter((q) => q[0] < q[2]));
    }
  }

  await b.close(); srv.close();
}

(async () => { if (!process.argv.some((a) => a.startsWith('--page'))) files(); if (!process.argv.includes('--files')) await page(); console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0); })();

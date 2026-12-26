/*
 * node tools/deep-scene.js [outdir] [name ...]: pictures of the deep cavern (js/deep-look.js, js/deep-ui.js), drawn by the game itself in a running game on an
 * Immense map. The rules of js/deep.js dig down to it, in one go (tools/deep-setup.js), so it needs no hour of play.
 *   wide      the whole cavern, no interface            middle    the mound, a chasm, pillars, hanging Crystal and the ruled rows, at playing zoom
 *   foothold  the colony's first post by the way in, with the interface
 *   hush      the same view of the middle in the silence before they come        rocks     no Murmur: where rock will fall
 *   way       the way down, in the cave it was dug from                          minimap   the minimap, close
 *   found, find, dig, card, panel, warning                                           the panels and cards of js/deep-ui.js
 *   time      no picture: what a frame costs over the cavern against the same zoom over an ordinary cave, in turns (only when asked for; best with DPR=1)
 * 1600 x 900 at device scale 2. Without names: all of them. For a closer look: X=48 Y=27 Z=90 NAME=close node tools/deep-scene.js out middle (layout tiles, css pixels a
 * tile). SEED (21), SIZE (4 Immense), PIECES=1 (paint the ground through the game's own frames, a few ms each, as a player sees it, and say how long it took), PAGE (another page to
 * open: dist/terrafall.html, the one-file build).
 */
const fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const wt = path.join(__dirname, '..'), out = path.resolve(process.argv[2] || '.');
const E = process.env;
const CAM = {}; // (where each picture looks, in layout tiles: worked out from the cavern the seed gives, below)
const names = process.argv.slice(3).length ? process.argv.slice(3) : ['wide', 'middle', 'foothold', 'hush', 'rocks', 'way', 'minimap', 'find', 'dig', 'card', 'panel', 'warning'];
const LONG = 240000, T0 = Date.now(), say = (...a) => console.log(((Date.now() - T0) / 1000).toFixed(1) + 's', ...a);

(async () => {
  fs.mkdirSync(out, { recursive: true });
  // (the processor time this browser has used, in ms: what a frame costs, whatever else the computer is busy with)
  const cpu = () => { const kids = {}, t = {}; for (const d of fs.readdirSync('/proc')) if (/^\d+$/.test(d)) try { const s = fs.readFileSync(`/proc/${d}/stat`, 'utf8'), a = s.slice(s.lastIndexOf(')') + 2).split(' '); (kids[a[1]] = kids[a[1]] || []).push(d); t[d] = (+a[11] + +a[12]) * 10; } catch (e) { /* (gone already) */ } let sum = 0; const add = (p) => { for (const k of kids[p] || []) { sum += t[k]; add(k); } }; add(String(process.pid)); return sum; };
  const br = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files', '--disable-dev-shm-usage'], timeout: LONG });
  let bad = 0;
  try {
    const cx = await br.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: +(E.DPR || 2) });
    cx.setDefaultTimeout(LONG);
    await cx.route(/^https?:/, (r) => r.abort());
    const pg = await cx.newPage();
    pg.on('pageerror', (e) => { bad++; say('PAGE ERROR', e.message, (e.stack || '').split('\n').slice(1, 4).join(' | ')); });
    pg.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|net::/.test(m.text())) say('console:', m.text().slice(0, 400)); });
    await pg.addInitScript(() => {
      window.BOTFALL_NO_SW = true;
      document.addEventListener('DOMContentLoaded', () => { startDemo = () => {}; }); // (no game behind the menu)
      try { localStorage.setItem('terrafall.graphics', 'high'); localStorage.setItem('terrafall.welcomed', '1'); localStorage.setItem('botfall.audio', JSON.stringify({ master: 0, music: 0, sfx: 0 })); } catch (e) { /* none */ }
      const raf = window.requestAnimationFrame.bind(window); window.__q = []; window.__hold = true; // (the page's own frames are held from the start: every frame is ours)
      window.requestAnimationFrame = (f) => (window.__hold ? (window.__q.push(f), 1) : raf(f));
    });
    await pg.goto('file://' + (E.PAGE ? path.resolve(E.PAGE) : path.join(wt, 'index.html')), { waitUntil: 'domcontentloaded', timeout: LONG });
    await pg.waitForFunction('typeof startNewGame === "function" && typeof dlSet === "function" && window.TERRAFALL_UP === true', null, { timeout: LONG, polling: 500 });
    await pg.addScriptTag({ path: path.join(__dirname, 'deep-setup.js') });
    say('page up');
    const set = await pg.evaluate(({ seed, size }) => {
      watchFrameRate = () => {}; window.__bake = bakeMap; bakeMap = () => { R.map = R.map || document.createElement('canvas'); applyBiome(); R.ugS = null; hdReset(); if (R.terr) { R.terr.width = S.W; R.terr.height = mapRows(); R.terrVer = -1; } }; // (the surface is baked once, when all the art is in)
      startNewGame({ seed, difficulty: 'normal', mode: 'versus', size, rough: DEFAULT_ROUGH, rich: DEFAULT_RICH, shape: 0, nuke: true, mega: true, biome: 'desert', players: 2, style: 'balanced', murmur: 'active', victory: 'capture', scars: 'full', caves: true });
      closeBriefing(); UI.paused = true; UI.ucQ = null;
      const L = getE(S.players[0].lander), A = UCSET.cave(); window.CAVE_A = A.id; for (const g in L.stock) L.stock[g] = 300;
      const u = addBot(0, 'tunneler', A.x + 0.5, A.y + S.ug.k + 0.5); u.hold = 1; window.TUNNELER = u.id;
      return { W: S.W, H: S.H, rows: S.ug.rows, cave: [A.id, A.x, A.y], looks: ugLookOf(A).key };
    }, { seed: +(E.SEED || 21), size: +(E.SIZE || 4) });
    say('game', JSON.stringify(set));
    await pg.addStyleTag({ content: '*{animation:none!important;transition:none!important} body.bare *:not(#game){visibility:hidden!important} #splash{display:none!important}' });
    const frames = (n, dt) => pg.evaluate(([n, dt]) => { for (let k = 0; k < n; k++) { const q = window.__q; window.__q = []; for (const f of q) f((window.__now = (window.__now || performance.now()) + (dt || 33))); } }, [n || 1, dt]);
    // every picture in (the night's set too)
    const art = async () => { for (let n = 0, still = 0; still < 2 && n < 600; n++) { const left = await pg.evaluate((n) => { R.time += 0.05; if (n % 8 === 7) todFrame(); return Math.max(0, artPending()); }, n); still = left ? 0 : still + 1; if (n % 40 === 0) say('art left', left); await pg.waitForTimeout(200); } };
    // the ground's pieces, painted straight in (or, with PIECES, by the game's own frames)
    // (the painting done, as after a while of play: the first look's dark is over too)
    const ground = async () => { for (let n = 0, ok = 0; n < 900 && ok < 2; n++) { const left = await pg.evaluate((slow) => { render(0.033); if (!slow) for (let t0 = performance.now(); performance.now() - t0 < 1500;) dlWork(200); else { window.PF = (window.PF || 0) + 1; } return (DK.ready(DL.D) ? 0 : 1000) + DP.want.filter((w) => !DP.all.has(dpKey(w.lv, w.a, w.b))).length + DP.fix.size; }, !!E.PIECES); if (n % 10 === 0) say('ground pieces left', left); ok = left ? 0 : ok + 1; } await pg.evaluate(() => { if (DL.veil) DL.veil.k = 1; }); };
    const look = (c, bare) => pg.evaluate(({ c, bare, cam }) => { document.body.classList.toggle('bare', bare); R.clean = bare ? 2 : 0; ugLevel(1); const A = UCSET.at(); R.cam.x = A.x0 + c.x; R.cam.y = A.y0 + c.y; R.cam.z = c.z; clampCam(); R.budget = 0; resizeRender(); render(0.03); }, { c, bare });
    const shot = async (name, clip) => { const f = path.join(out, (E.NAME || name) + '.png'); await pg.screenshot({ path: f, timeout: LONG, ...(clip ? { clip } : {}) }); say(f, bad ? `(${bad} page errors)` : ''); };
    // before it is open: what a Survey found, and the dig
    const early = names.filter((n) => n === 'found' || n === 'find' || n === 'dig');
    if (early.length) {
      await pg.evaluate(() => { const A = S.ug.c[CAVE_A - 1]; document.body.classList.remove('bare'); R.clean = 0; ugLevel(1); R.cam.x = A.x + 4; R.cam.y = A.y + S.ug.k; R.cam.z = 44; clampCam(); R.budget = 0; resizeRender(); ucHeard(getE(TUNNELER)); render(0.03); });
      await art(); await pg.evaluate(() => { bakeMap = window.__bake; bakeMap(); });
      for (const name of early) {
        await pg.evaluate((name) => { if (name === 'dig') { ORDERS.ucDig(0, TUNNELER); const d = ucDigBy(0); d.w = 0.4 * UC.digSecs; d.pd = Math.ceil(d.w / UC.digStep); } if (name === 'found') return; selectBots([TUNNELER], false); openBotSheet(getE(TUNNELER)); }, name);
        await frames(14, 300); await shot(name); say(name, JSON.stringify(await pg.evaluate(() => ['uc-card', 'sh-uc'].map((q) => (document.getElementById(q) || {}).innerText || '').join(' || '))));
      }
      await pg.evaluate(() => { closeSheet(); selectBots([], false); const u = getE(TUNNELER); u.task = null; });
    }
    const late = names.filter((n) => !early.includes(n)); if (!late.length) return;
    const setup = await pg.evaluate((taps) => { UI.ucBeen = S.ug; S.time = 1900; const r = UCSET.open(TUNNELER); ucCave().kn[0] = 3; r.post = UCSET.post(taps); UCSET.phase('calm'); r.L = { w: ucLay().w, h: ucLay().h, m: ucLay().mound }; return r; }, +(E.TAPS || 4));
    { const { w, h, m } = setup.L, [fx, fy] = setup.post.mid, foot = { x: fx, y: fy, z: 36 }, mid = { x: m.cx + 7, y: m.cy, z: 40 };
      Object.assign(CAM, { wide: { x: w / 2, y: h / 2, z: Math.min(1500 / w, 850 / h) }, middle: mid, hush: { ...mid, z: 30 }, warning: { x: mid.x + 6, y: mid.y + 6, z: 28 }, foothold: foot, rocks: foot, card: foot, panel: foot, minimap: foot }); }
    say('cavern', JSON.stringify(setup));
    await look(CAM.foothold, false); await art();
    if (E.SURFACE !== '0') { await pg.evaluate(() => { bakeMap = window.__bake; bakeMap(); }); say('surface baked'); }
    await pg.evaluate(() => { R.time = 100; });
    if (late.includes('time')) {
      const views = { 'cave close': [0, 60], 'cavern close': [1, 60], 'cave near': [0, 36], 'cavern near': [1, 36], 'cave far': [0, 15], 'cavern far': [1, 15], 'cavern middle': [2, 36], 'cavern middle close': [2, 60] }, got = {}; for (const k in views) got[k] = [];
      const go = (v) => pg.evaluate(([low, z, foot, mid]) => { const A = S.ug.c[CAVE_A - 1], D = UCSET.at(), c = low === 2 ? mid : foot; document.body.classList.remove('bare'); R.clean = 0; closeSheet(); if (low) { R.cam.x = D.x0 + c.x; R.cam.y = D.y0 + c.y; } else { R.cam.x = A.x + 0.5; R.cam.y = A.y + S.ug.k + 0.5; } R.cam.z = z; clampCam(); }, [...v, CAM.foothold, CAM.middle]);
      await pg.evaluate(() => { for (let n = 0, A = S.ug.c[CAVE_A - 1], y = A.y + S.ug.k; n < 6; n++) { const u = addBot(0, n % 2 ? 'hauler' : 'warbot', A.x - 2 + n + 0.5, y + 0.5); u.hold = 1; } window.__px = document.createElement('canvas'); __px.width = __px.height = 1; });
      for (const k in views) { await go(views[k]); await ground(); await frames(4, 40); }
      for (let r = 0; r < +(E.ROUNDS || 6); r++) for (const k in views) {
        await go(views[k]); await pg.evaluate(() => { window.__one = (n) => { const c = __px.getContext('2d', { willReadFrequently: true }), l = []; for (let k = 0; k < n; k++) { const t = performance.now(); R.time += 0.033; render(0.033); const js = performance.now() - t; c.drawImage(R.canvas, 0, 0, 1, 1, 0, 0, 1, 1); c.getImageData(0, 0, 1, 1); l.push([js, performance.now() - t]); } return l; }; __one(2); });
        const a = cpu(), l = await pg.evaluate(() => __one(8)), used = (cpu() - a) / 8; got[k].push(...l.map((q) => [...q, used]));
      }
      const mid = (l) => l.sort((a, b) => a - b)[l.length >> 1], T = {}; for (const k in got) T[k] = [0, 1, 2].map((n) => mid(got[k].map((q) => q[n])));
      for (const k in T) { const o = T[k.replace('cavern middle close', 'cave close').replace('cavern middle', 'cave near').replace('cavern', 'cave')]; say(`${k.padEnd(20)} processor ${T[k][2].toFixed(1)} ms${o === T[k] ? '' : ` (x ${(T[k][2] / o[2]).toFixed(2)})`}, script ${T[k][0].toFixed(1)} ms, drawn ${T[k][1].toFixed(1)} ms${o === T[k] ? '' : ` (x ${(T[k][1] / o[1]).toFixed(2)})`}`); }
      late.splice(late.indexOf('time'), 1);
    }
    for (const name of late) {
      const c = { ...(CAM[name] || CAM.foothold) }; for (const k of ['x', 'y', 'z']) if (E[k.toUpperCase()]) c[k] = +E[k.toUpperCase()];
      const bare = name === 'wide' || name === 'middle' || name === 'hush' || name === 'rocks' || name === 'way';
      await pg.evaluate(({ name, taps }) => {
        closeSheet();
        if (name === 'card') UCSET.phase('calm', { stir: 41 }); else if (name === 'hush' || name === 'warning') UCSET.phase('hush'); else if (name === 'panel') { UCSET.phase('loud'); openCaveSheet(ucCave()); }
        else if (name === 'rocks') { S.murmur = undefined; S.wildlife = null; wildOn = () => false; UCSET.phase('hush', { rocks: taps.map((q, k) => [...q, [14, 7, 1.2, 10][k % 4]]) }); } else UCSET.phase('calm');
        DL.hush = name === 'hush' || name === 'warning' ? 1 : 0;
      }, { name, taps: await pg.evaluate(() => S.buildings.filter((b) => b.type === 'tap' && ucAt(tIdx(b.x, b.y))).map((b) => [b.x - S.uc.x0, b.y - S.uc.y0])) });
      await look(c, bare);
      if (name === 'way') await pg.evaluate(() => { const A = S.ug.c[CAVE_A - 1]; R.cam.x = A.x + 0.5; R.cam.y = A.y + S.ug.k + 0.5; R.cam.z = 48; clampCam(); });
      await ground();
      await pg.evaluate(() => { R.time += 5; });
      if (!bare) { await frames(8, 300); await ground(); }
      await pg.evaluate(() => { R.time += 0.4; render(0.02); });
      say(name, JSON.stringify(await pg.evaluate(() => ({ w: R.canvas.width, h: R.canvas.height, dpr: R.dpr, cam: [R.cam.x - S.uc.x0, R.cam.y - S.uc.y0, R.cam.z].map((q) => +q.toFixed(2)), px: [...DP.all.values()].reduce((a, p) => a + p.c.width * p.c.height, 0) }))));
      await shot(name, name === 'minimap' ? await pg.evaluate(() => { const r = document.getElementById('minimap').getBoundingClientRect(); return { x: r.x - 8, y: r.y - 8, width: r.width + 16, height: r.height + 40 }; }) : null);
    }
  } finally { await br.close(); }
  if (bad) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });

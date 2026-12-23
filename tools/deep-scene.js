/*
 * node tools/deep-scene.js [outdir] [name ...]: pictures of the deep cavern (js/deep-look.js, js/deep-ui.js), drawn by the game itself in a running game on an
 * Immense map, with the cavern put there by tools/deep-stub.js (so it needs no hour of play, nor the rules).
 *   wide      the whole cavern, no interface            middle    the mound, a chasm, pillars, hanging Crystal and the ruled rows, at playing zoom
 *   foothold  the colony's first post by the way in, with the interface
 *   hush      the same view of the middle in the silence before they come        rocks     no Murmur: where rock will fall
 *   way       the way down, in the cave it was dug from                          minimap   the minimap, close
 *   found, find, dig, card, panel, warning                                           the panels and cards of js/deep-ui.js
 *   time      no picture: what a frame costs over the cavern against the same zoom over an ordinary cave, in turns (only when asked for; best with DPR=1)
 * 1600 x 900 at device scale 2. Without names: all of them. For a closer look: X=48 Y=27 Z=90 NAME=close node tools/deep-scene.js out middle (layout tiles, css pixels a
 * tile). SIZE (4 Immense), PIECES=1 (paint the ground through the game's own frames, a few ms each, as a player sees it, and say how long it took).
 */
const fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const wt = path.join(__dirname, '..'), out = path.resolve(process.argv[2] || '.');
const layout = JSON.parse(fs.readFileSync(path.join(__dirname, 'deep-layout.json'), 'utf8')), E = process.env;
const CAM = { ...layout.cameras, hush: { x: 34, y: 27, z: 34 }, rocks: { x: 23.4, y: 40.4, z: 40 }, minimap: { x: 40, y: 30, z: 30 }, card: { x: 23.4, y: 40.4, z: 36 }, panel: { x: 23.4, y: 40.4, z: 36 }, warning: { x: 34, y: 34, z: 30 } };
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
    await pg.goto('file://' + path.join(wt, 'index.html'), { waitUntil: 'domcontentloaded', timeout: LONG });
    await pg.waitForFunction('typeof startNewGame === "function" && typeof dlSet === "function" && window.TERRAFALL_UP === true', null, { timeout: LONG, polling: 500 });
    await pg.addScriptTag({ path: path.join(__dirname, 'deep-stub.js') });
    say('page up');
    const set = await pg.evaluate(({ layout, size }) => {
      watchFrameRate = () => {}; window.__bake = bakeMap; bakeMap = () => { R.map = R.map || document.createElement('canvas'); applyBiome(); R.ugS = null; hdReset(); if (R.terr) { R.terr.width = S.W; R.terr.height = mapRows(); R.terrVer = -1; } }; // (the surface is baked once, when all the art is in)
      startNewGame({ seed: 21, difficulty: 'normal', mode: 'versus', size, rough: DEFAULT_ROUGH, rich: DEFAULT_RICH, shape: 0, nuke: true, mega: true, biome: 'desert', players: 2, style: 'balanced', murmur: 'active', victory: 'capture', scars: 'full', caves: true });
      closeBriefing(); UI.paused = true; DEEP_STUB.layout = layout; UI.ucQ = null;
      const L = getE(S.players[0].lander), cx = clamp(L.x, 14, S.W - 14), A = S.ug.c.filter((c) => dist2(c.x, c.y, L.x, L.y) < 1600).sort((a, b) => dist2(a.x, a.y, L.x, L.y) - dist2(b.x, b.y, L.x, L.y))[0] || DEEP_STUB.cave(cx, clamp(L.y, 14, S.H - 14), 6);
      A.kn[0] = 3; A.op = 1; window.CAVE_A = A.id; for (const g in L.stock) L.stock[g] = 300;
      const u = addBot(0, 'tunneler', A.x + 0.5, A.y + S.ug.k + 0.5); u.hold = 1; window.TUNNELER = u.id;
      return { W: S.W, H: S.H, rows: S.ug.rows, cave: [A.id, A.x, A.y], looks: ugLookOf(A).key };
    }, { layout, size: +(E.SIZE || 4) });
    say('game', JSON.stringify(set));
    await pg.addStyleTag({ content: '*{animation:none!important;transition:none!important} body.bare *:not(#game){visibility:hidden!important} #splash{display:none!important}' });
    const frames = (n, dt) => pg.evaluate(([n, dt]) => { for (let k = 0; k < n; k++) { const q = window.__q; window.__q = []; for (const f of q) f((window.__now = (window.__now || performance.now()) + (dt || 33))); } }, [n || 1, dt]);
    // every picture in (the night's set too)
    const art = async () => { for (let n = 0, still = 0; still < 2 && n < 600; n++) { const left = await pg.evaluate((n) => { R.time += 0.05; if (n % 8 === 7) todFrame(); return Math.max(0, artPending()); }, n); still = left ? 0 : still + 1; if (n % 40 === 0) say('art left', left); await pg.waitForTimeout(200); } };
    // the ground's pieces, painted straight in (or, with PIECES, by the game's own frames)
    const ground = async () => { for (let n = 0, ok = 0; n < 900 && ok < 2; n++) { const left = await pg.evaluate((slow) => { render(0.033); if (!slow) for (let t0 = performance.now(); performance.now() - t0 < 1500;) dlWork(200); else { window.PF = (window.PF || 0) + 1; } return (DK.ready(DL.D) ? 0 : 1000) + DP.want.filter((w) => !DP.all.has(dpKey(w.lv, w.a, w.b))).length + DP.fix.size; }, !!E.PIECES); if (n % 10 === 0) say('ground pieces left', left); ok = left ? 0 : ok + 1; } };
    const look = (c, bare) => pg.evaluate(({ c, bare, cam }) => { document.body.classList.toggle('bare', bare); R.clean = bare ? 2 : 0; ugLevel(1); const A = DEEP_STUB.AT; R.cam.x = A.x0 + c.x; R.cam.y = A.y0 + c.y; R.cam.z = c.z; clampCam(); R.budget = 0; resizeRender(); render(0.03); }, { c, bare });
    const shot = async (name, clip) => { const f = path.join(out, (E.NAME || name) + '.png'); await pg.screenshot({ path: f, timeout: LONG, ...(clip ? { clip } : {}) }); say(f, bad ? `(${bad} page errors)` : ''); };
    // before it is open: what a Survey found, and the dig
    const early = names.filter((n) => n === 'found' || n === 'find' || n === 'dig');
    if (early.length) {
      await pg.evaluate(() => { const A = S.ug.c[CAVE_A - 1]; document.body.classList.remove('bare'); R.clean = 0; ugLevel(1); R.cam.x = A.x + 4; R.cam.y = A.y + S.ug.k; R.cam.z = 44; clampCam(); R.budget = 0; resizeRender(); DEEP_STUB.heard(0); DEEP_STUB.stock = { fuel: 131, cement: 84 }; render(0.03); });
      await art(); await pg.evaluate(() => { bakeMap = window.__bake; bakeMap(); });
      for (const name of early) {
        await pg.evaluate((name) => { if (name === 'dig') { DEEP_STUB.dig(0.4, TUNNELER); } if (name === 'found') return; selectBots([TUNNELER], false); openBotSheet(getE(TUNNELER)); }, name);
        await frames(14, 300); await shot(name); say(name, JSON.stringify(await pg.evaluate(() => ['uc-card', 'sh-uc'].map((q) => (document.getElementById(q) || {}).innerText || '').join(' || '))));
      }
      await pg.evaluate(() => { closeSheet(); selectBots([], false); const u = getE(TUNNELER); u.task = null; });
    }
    const late = names.filter((n) => !early.includes(n)); if (!late.length) return;
    const setup = await pg.evaluate(() => { UI.ucBeen = S.ug; UI.ucQ = null; const r = DEEP_STUB.open({}); r.post = DEEP_STUB.foothold(); DEEP_STUB.state('calm'); S.time = 1900; if (r.real) { const L = DEEP_STUB.layout; r.cam = { wide: { x: L.w / 2, y: L.h / 2, z: Math.min(1500 / L.w, 850 / L.h) }, middle: { x: L.mound.cx + 7, y: L.mound.cy, z: 40 }, foot: { x: r.post.mid[0], y: r.post.mid[1], z: 36 } }; } return r; });
    if (setup.cam) { const M = setup.cam; Object.assign(CAM, { wide: M.wide, middle: M.middle, hush: { ...M.middle, z: 30 }, warning: { ...M.middle, x: M.middle.x + 6, y: M.middle.y + 6, z: 28 }, foothold: M.foot, rocks: M.foot, card: M.foot, panel: M.foot, minimap: M.foot }); }
    say('cavern', JSON.stringify(setup));
    await look(CAM.foothold, false); await art();
    if (E.SURFACE !== '0') { await pg.evaluate(() => { bakeMap = window.__bake; bakeMap(); }); say('surface baked'); }
    await pg.evaluate(() => { R.time = 100; });
    if (late.includes('time')) {
      const views = { 'cave close': [0, 60], 'cavern close': [1, 60], 'cave near': [0, 36], 'cavern near': [1, 36], 'cave far': [0, 15], 'cavern far': [1, 15], 'cavern middle': [2, 36], 'cavern middle close': [2, 60] }, got = {}; for (const k in views) got[k] = [];
      const go = (v) => pg.evaluate(([low, z, foot, mid]) => { const A = S.ug.c[CAVE_A - 1], D = DEEP_STUB.AT, c = low === 2 ? mid : foot; document.body.classList.remove('bare'); R.clean = 0; closeSheet(); if (low) { R.cam.x = D.x0 + c.x; R.cam.y = D.y0 + c.y; } else { R.cam.x = A.x + 0.5; R.cam.y = A.y + S.ug.k + 0.5; } R.cam.z = z; clampCam(); }, [...v, CAM.foothold, CAM.middle]);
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
      await pg.evaluate(({ name }) => { closeSheet(); UI.ucQ = null; if (name === 'card') DEEP_STUB.state('calm', { stir: 41, drills: 6 }); else if (name === 'warning') DEEP_STUB.state('hush', { drills: 6 }); else if (name === 'panel') { DEEP_STUB.state('loud', { drills: 6 }); openCaveSheet(ucCave()); } else DEEP_STUB.state(name === 'hush' ? 'hush' : 'calm', name === 'rocks' ? { off: 1, rocks: [[19.5, 41.2, 14], [25.4, 41.4, 7], [28.6, 45.6, 1.2], [22, 39, -0.35]] } : {}); if (name === 'rocks') S.wildlife = null; if (name === 'hush' || name === 'warning') DL.hush = 1; else DL.hush = 0; }, { name });
      await look(c, bare);
      if (name === 'way') await pg.evaluate(() => { const A = S.ug.c[CAVE_A - 1]; R.cam.x = A.x + 0.5; R.cam.y = A.y + S.ug.k + 0.5; R.cam.z = 48; clampCam(); });
      await ground();
      await pg.evaluate(() => { R.time += 5; });
      if (!bare) { await frames(8, 300); await ground(); }
      await pg.evaluate(() => { R.time += 0.4; render(0.02); });
      say(name, JSON.stringify(await pg.evaluate(() => ({ w: R.canvas.width, h: R.canvas.height, dpr: R.dpr, cam: [R.cam.x - DEEP_STUB.AT.x0, R.cam.y - DEEP_STUB.AT.y0, R.cam.z].map((q) => +q.toFixed(2)), px: [...DP.all.values()].reduce((a, p) => a + p.c.width * p.c.height, 0) }))));
      await shot(name, name === 'minimap' ? await pg.evaluate(() => { const r = document.getElementById('minimap').getBoundingClientRect(); return { x: r.x - 8, y: r.y - 8, width: r.width + 16, height: r.height + 40 }; }) : null);
    }
  } finally { await br.close(); }
  if (bad) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });

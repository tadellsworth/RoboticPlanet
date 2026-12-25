// Browser check for the Paused bar (planning while paused, Shift+Space: syncPlanBanner and placeToasts in js/ui.js), on
// index.html loaded from file:// (no server). At nine window sizes from 960 to 2560 wide, in every step of the top bar
// (fitTopbar), with one to three cards at the top left (a storm's, a cave link's, an event's), one to four messages, the
// armies' cards, the minimap open or shut, a unit followed, Paths and each kind of panel open: the bar, the messages and the
// Following chip lie over neither each other nor any of those; the bar's buttons take a click; a counter's label in the
// top bar lies over the bar. A plan that ran short says so where it can be read with Paths open. With a mission's long goal
// card and three or four cards more the messages may lie over a card, but whole on the screen; beside a panel over the whole
// width (the Command Base's at 1280 and 1366) the newest can be read. At seven sizes, paused and not, they stand still: one place for
// one scene, whatever they looked like before.
// Usage: node tools/paused-bar-e2e.js [index.html] [outDir for pictures]
const path = require('node:path');
const { chromium } = require('playwright');
const url = 'file://' + path.resolve(process.argv[2] || path.join(__dirname, '..', 'index.html')), out = process.argv[3];
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage', '--allow-file-access-from-files'] });
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(), errors = [];
  page.setDefaultTimeout(240000);
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => { window.BOTFALL_NO_SW = true; try { localStorage.setItem('botfall.daynight', '0'); localStorage.setItem('terrafall.graphics', 'saver'); } catch (e) { /* none */ } });
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 240000 });
  await page.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'));
  await page.waitForTimeout(1200);
  await page.evaluate(() => { UI.menu.murmur = 'off'; UI.menu.events = 0; UI.menu.players = 2; UI.menu.seed = 21; });
  await page.click('#m-new');
  await page.waitForFunction(() => UI.inGame && S && S.players.length === 2);
  await page.evaluate(() => { const b = document.getElementById('briefing'); if (b && !b.hidden) b.click(); });
  await page.addStyleTag({ content: '*, *::before { animation: none !important; transition: none !important; }' });
  await page.evaluate((pics) => {
    const $q = (i) => document.getElementById(i), B = getE(S.players[0].lander);
    for (let k = 0; k < 15; k++) { const u = addBot(0, 'warbot', B.x + 1 + (k % 5), B.y + 5 + ((k / 5) | 0)); u.ammo = 10; }
    const robots = S.bots.filter((u) => u.owner === 0 && u.type === 'warbot').map((u) => u.id);
    for (let k = 0; k < 5; k++) agNew(0, robots.splice(0, 3));
    planPause();
    window.updateHubCard = () => {}; window.updateEventCard = () => {}; window.fitTopbar = () => {}; // (shown and set by hand here)
    if (!pics) window.render = () => {}; // (the map isn't looked at: a big window draws slowly without a graphics card)
    const later = window.setTimeout; window.toastsStay = false;
    window.setTimeout = (f, ms, ...a) => window.toastsStay && ms > 3000 ? 0 : later(f, ms, ...a); // (the messages stay up)
    const WORDS = [['The rival has built a Nuclear Silo. Find it before it fires.', 'bad', 1], ['Your Mine has run out of ground to dig: move it to another field, or send its Workers elsewhere.', 'warn', 1], ['Your Outpost to the north-east was destroyed.', 'lost', 1], ['The dust comes down on the ridge again. Nobody has walked there since the landing.', 'narr', 0]];
    const goalWas = window.objectiveText, LONG = '<b>Goal:</b> Feed the Smelter.<br>Build an Ore Mine on a rich field and a road from it to the Smelter, then a second Smelter beside the first.<br>☐ Ore Mine on a rich field ☐ road to the Smelter ☐ 20 Metal in store<br>Hint: <b>Build</b> (B) → <b>Gather</b> (1) → <b>Ore Mine</b> (O), and then Paths (R) from its door to the Smelter; the Haulers find it by themselves.';
    window.scene = (o) => {
      window.objectiveText = o.goal ? () => LONG : goalWas;
      const ev = $q('event-card'); ev.hidden = !o.ev;
      ev.innerHTML = '<div class="ev-head"><span class="ev-dot"></span><b>Meteor shower</b><span class="ev-time">1:20</span></div><div class="ev-desc">Rocks fall on open ground. Robots under them are hurt; Ore is left where they land.</div>';
      const storm = (id, dx) => ({ id, k: 'dust', x: B.x + dx, y: B.y - 12, vx: 0, vy: 0, r: 6, t0: S.time - 10, t1: S.time + 95 });
      S.ls = { list: o.storms ? [storm(1, 20), storm(2, -20)].slice(0, o.storms) : [] };
      const hub = $q('hub-card'); hub.hidden = !o.hub;
      hub.innerHTML = '<div class="ev-head"><b>Linking the northern cave and your Command Base</b><span class="ev-time">42%</span></div><div class="ev-desc">Digging: 31 tiles of tunnel to go, then the track.</div><div class="ev-deal"><button class="btn small">Call off</button></div>';
      for (let q = 1; q <= 5; q++) $q('topbar').classList.toggle('fit' + q, q <= (o.fit || 0));
      if (MM.on === !!o.noMap) setMinimap(!o.noMap);
      if (o.sheet !== UI.sheetKind || !o.sheet) { closeSheet(); if (R.mode !== 'normal') setMode('normal'); }
      if (o.sheet) ({ build: () => openBuildMenu(), army: () => openArmySheet(), econ: () => openEconomy(), wf: () => openWorkforce(), base: () => openBuildingSheet(B), upg: () => openUpgrades() })[o.sheet]();
      if (o.road) setMode('road');
      followStop(); if (o.follow) followToggle(S.bots.find((w) => w.owner === 0 && w.type === 'warbot'));
      window.toastsStay = true; $q('toasts').innerHTML = '';
      for (const [t, k, at] of WORDS.slice(0, o.msgs == null ? 2 : o.msgs)) toast(t, k, ...(at ? [B.x, B.y] : []));
      window.toastsStay = false;
      updateHUD(); placeMinimap(); refreshAgCards(); placeMinimap(); if (o.follow) followChip();
    };
    window.lies = (o) => {
      const seen = (e) => { if (!e || e.closest('[hidden]') || getComputedStyle(e).visibility === 'hidden') return null; const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 ? r : null; };
      const own = [], other = [];
      const add = (list, name, e) => { const r = seen(e); if (r) list.push([name, r]); };
      add(own, 'bar', $q('plan-banner')); add(own, 'chip', $q('follow-chip'));
      [...$q('toasts').children].forEach((e, k) => add(own, 'message ' + (k + 1), e));
      for (const [n, q] of Object.entries({ goal: '#objective', 'messages button': '#btn-msgs', goods: '#goods', counts: '#topbar .toprow', minimap: '#minimap', armies: '#agcards', panel: '#sheet', tools: '#bottombar', paths: 'body.mode-road #banner' })) add(other, n, document.querySelector(q));
      document.querySelectorAll('#topbar > .event-card').forEach((e) => add(other, e.id, e));
      // (a panel over the whole width covers the goal, the cards and, in a narrow window, the messages: they wait under it. The bar stands beside the tools, and so does the newest message)
      const P = other.find((o) => o[0] === 'panel'), full = P && (P[1].left < 212 || innerWidth < 1000), one = $q('toasts').classList.contains('one');
      const bad = [], hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
      own.forEach(([n, r], i) => {
        const waits = (x) => full && (/chip/.test(x) || (!one && /message/.test(x)));
        if (waits(n)) return;
        for (const [m, q] of own.slice(i + 1).concat(other)) if (!waits(m) && !(o.goal && /message|chip/.test(n) && /goal|messages button|-card/.test(m)) && !(full && /goal|-card/.test(m)) && hit(r, q)) bad.push(`${n} over ${m}`);
        if (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight) bad.push(`${n} off the screen`);
      });
      if (full && innerWidth >= 1280 && own.filter((x) => /message/.test(x[0])).length !== 1) bad.push('not just the newest message beside the panel');
      const bar = own.find((o) => o[0] === 'bar');
      if (!bar && P && innerWidth < 1000) { /* (a panel across the bottom has come up over it: it waits) */ } else if (!bar) bad.push('no bar');
      else for (const id of ['plan-resume', 'plan-menu']) { const e = $q(id), r = e.getBoundingClientRect(); if (id === 'plan-menu' && !r.width && bar[1].width < 250) continue; const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (t !== e || r.right > bar[1].right) bad.push(`${id} can't be clicked`); }
      return { bad, w: bar && Math.round(bar[1].width), at: bar && [bar[1].left, bar[1].top].map(Math.round) };
    };
  }, !!out);
  const SIZES = [[960, 1000], [1000, 700], [1100, 720], [1280, 720], [1366, 768], [1440, 900], [1600, 900], [1920, 1080], [2560, 1440]];
  const scenes = { 'goal only': {}, 'a storm': { storms: 1 }, 'two storms, a cave link, four messages': { storms: 2, hub: 1, msgs: 4 }, 'a cave link, no minimap': { hub: 1, noMap: 1 }, 'following': { storms: 1, follow: 1 },
    Paths: { road: 1, msgs: 1 }, 'Paths, a storm, four messages': { road: 1, storms: 1, msgs: 4 }, Build: { sheet: 'build', storms: 1 }, Army: { sheet: 'army', storms: 1, msgs: 4 }, 'Command Base': { sheet: 'base' }, Economy: { sheet: 'econ', storms: 1 }, Workforce: { sheet: 'wf' }, Upgrades: { sheet: 'upg' }, 'Upgrades, a storm, four messages': { sheet: 'upg', storms: 1, msgs: 4 } };
  for (const [name, sheet] of [['Army', 'army'], ['Command Base', 'base'], ['Economy', 'econ'], ['Workforce', 'wf']]) scenes[`${name}, a long goal and three cards, three messages`] = { sheet, goal: 1, ev: 1, storms: 1, hub: 1, msgs: 3 };
  scenes['Workforce, a long goal and four cards, following'] = { sheet: 'wf', goal: 1, ev: 1, storms: 2, hub: 1, msgs: 3, follow: 1 };
  for (const [w, h] of SIZES) {
    await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(700);
    const bad = [];
    for (const [name, o] of Object.entries(scenes)) for (const fit of w < 1000 ? [0] : [0, 3, 5]) {
      await page.evaluate((q) => scene(q), { ...o, fit }); await page.waitForTimeout(o.sheet ? 260 : 30);
      await page.evaluate(() => { placeMinimap(); refreshAgCards(); placeMinimap(); if (FOLLOW.id) followChip(); });
      const r = await page.evaluate((q) => lies(q), o);
      if (r.bad.length) bad.push(`${name}, top bar step ${fit}: ${r.bad.join(', ')} (bar ${r.w} wide at ${r.at})`);
      if (out && !fit) await page.screenshot({ path: `${out}/paused-${w}-${name.replace(/\W+/g, '-')}.png` });
    }
    check(`${w}x${h}: the bar and the messages lie clear of each other, the cards and the panels`, !bad.length, bad);
  }
  // They stand still, paused or not: the same place each time it's worked out, whatever width they had before (the messages
  // are taller where the column is narrow: beside a panel they once went to and fro between two places four times a second), and
  // not behind the armies' cards or the panel, nor off the screen.
  for (const [w, h] of [[1180, 700], [1280, 720], [1440, 789], [1440, 900], [1536, 730], [1680, 950], [1920, 1080]]) {
    await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(500);
    const bad = []; let n = 0;
    for (const sheet of ['', 'build', 'army', 'upg', 'msgs', 'base']) {
      await page.evaluate((q) => { scene({ msgs: 0, sheet: q === 'msgs' ? '' : q }); if (q === 'msgs') openMsgSheet(); placeMinimap(); refreshAgCards(); }, sheet); await page.waitForTimeout(280);
      const r = await page.evaluate(() => {
        const M = [['Enemy Graders have dug out one of your Ramps: the cliff there is a wall again. Plan a new Ramp in Paths (Ramps) to climb it.', 'bad'], ['An enemy tunnel broke out near your base! Shoot the exit down, or cave it in with a Grader (Build, 6, Cave in).', 'bad'],
          ['Enemy fire is burning your groves. Reclaim the scorched ground (Build → Terraform) and the Nursery plants it again.', 'lost'], ['Your Smelter has had no Ore for a minute.', 'warn'], ['Your Outpost to the north-east was destroyed.', 'lost'], ['The dust comes down on the ridge again. Nobody has walked there since the landing.', 'narr']];
        const box = document.getElementById('toasts'), bar = document.getElementById('plan-banner'), B = getE(S.players[0].lander), bad = [], sets = []; let n = 0;
        for (let k = 1; k < 1 << M.length; k++) { const L = M.filter((m, q) => k >> q & 1); if (L.length < 4) sets.push(L); }
        const at = () => [box, bar].map((e) => { const q = e.getBoundingClientRect(); return [q.left, q.top, q.width].map(Math.round).join(); }).join(' bar ');
        for (const run of [0, 1]) {
          UI.paused = UI.plan = !run; syncPlanBanner();
          for (const L of sets) {
            box.innerHTML = ''; placeToasts(); window.toastsStay = true;
            for (const [t, k] of L) { UI.toastBatch++; toast(t, k, ...(k === 'narr' ? [] : [B.x, B.y])); }
            window.toastsStay = false; n++; UI.hudT = 1; uiTick(0);
            const seen = [at()]; // (the frame they come in, not the next look at the numbers)
            for (const was of [0, 0, 440, 320, 200]) { if (was) { box.style.width = was + 'px'; box.classList.toggle('slim', was < 300); } placeToasts(); seen.push(at()); }
            const name = `${run ? 'running' : 'paused'}, ${L.map((m) => M.indexOf(m) + 1).join('+')}`, places = [...new Set(seen)];
            if (places.length > 1) bad.push(`${name}: ${places.join(' | ')}`);
            const hit = (box.classList.contains('one') ? [] : ['agcards', 'sheet']).filter((id) => { const e = document.getElementById(id), a = e.getBoundingClientRect(); return !e.hidden && a.width && getComputedStyle(e).visibility !== 'hidden' && [...box.children].some((c) => { const q = c.getBoundingClientRect(); return q.left < a.right - 1 && a.left < q.right - 1 && q.top < a.bottom - 1 && a.top < q.bottom - 1; }); });
            if (hit.length) bad.push(`${name}: behind ${hit}`);
            if ([...box.children].some((c) => c.getBoundingClientRect().bottom > innerHeight)) bad.push(`${name}: off the screen`);
          }
        }
        UI.paused = UI.plan = true; syncPlanBanner(); box.innerHTML = '';
        return { bad, n };
      });
      n += r.n; bad.push(...r.bad.map((x) => `${sheet || 'no panel'}, ${x}`));
    }
    check(`${w}x${h}: the messages stand still, in ${n} scenes`, !bad.length, [bad.length, ...bad.slice(0, 8)]);
  }
  // A counter's label over the bar (put where the label comes down, as on a screen with a short goal card).
  await page.setViewportSize({ width: 1280, height: 720 }); await page.waitForTimeout(300);
  const tip = await page.evaluate(() => {
    scene({}); const g = GOODS.find((q) => !UI.goodEls[q].hidden && q !== GOODS[0]); showGoodTip(g, UI.goodEls[g]);
    const t = document.getElementById('good-tip'), b = document.getElementById('plan-banner'), r = t.getBoundingClientRect();
    b.style.left = r.left + r.width / 2 + 'px'; b.style.top = r.top + 4 + 'px'; t.style.pointerEvents = 'auto';
    const e = document.elementFromPoint(r.left + r.width / 2, r.top + 12), ok = t.contains(e); t.style.pointerEvents = ''; hideGoodTip(); placeToasts(); return { ok, got: e && (e.id || e.className) };
  });
  check('a counter\'s label in the top bar lies over the bar', tip.ok, tip);
  // "Planned N tiles before running short", with Paths still open: not behind its panel.
  for (const [w, h] of [[1280, 720], [1920, 1080]]) {
    await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(300);
    const r = await page.evaluate(() => {
      scene({ road: 1, msgs: 0 }); window.toastsStay = true; draftDone({ removed: 0, laid: 40, ramps: 0, walls: 0, gates: 0, why: 'You need more Cement.', rails: 0, railsUp: 0, pipes: 0, pipesUp: 0, lanes: 0 }); window.toastsStay = false;
      placeMinimap();
      const e = [...document.querySelectorAll('.toast')].find((x) => /before running short/.test(x.textContent)); if (!e) return 'no message';
      const q = e.getBoundingClientRect(); e.style.pointerEvents = 'auto'; const pts = [[0.05, 0.2], [0.5, 0.5], [0.95, 0.8]].map(([a, b]) => { const t = document.elementFromPoint(q.left + q.width * a, q.top + q.height * b); return !!t && e.contains(t); }); e.style.pointerEvents = '';
      return { pts, open: R.mode };
    });
    if (out) await page.screenshot({ path: `${out}/paused-short-${w}.png` });
    check(`${w}x${h}: a plan that ran short says so clear of Paths' panel`, r.pts && r.pts.every(Boolean) && r.open === 'road', r);
  }
  check('no page errors', !errors.length, errors);
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();

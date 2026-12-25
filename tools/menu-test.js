// The main menu's destinations: each opens from Home in at most two taps, and Esc (or Back) returns where it came from.
// Usage: node tools/menu-test.js [url]   (a static server on the repository, e.g. python3 -m http.server 8765)
const { chromium } = require('playwright');
const URL = process.argv[2] || 'http://localhost:8765/';
let fails = 0;
const check = (n, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : '  ' + JSON.stringify(x ?? ''))); if (!ok) fails++; };
(async () => {
  const b = await chromium.launch();
  for (const [tag, opt] of [['desktop', { viewport: { width: 1440, height: 900 } }], ['phone', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }]]) {
    const ctx = await b.newContext(opt), p = await ctx.newPage(), errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    await p.addInitScript(() => { window.BOTFALL_NO_SW = true; if (!sessionStorage.getItem('x')) { localStorage.clear(); sessionStorage.setItem('x', 1); } });
    p.setDefaultTimeout(240000);
    await p.goto(URL, { timeout: 240000 }); await p.waitForTimeout(1500); // (a busy computer takes its time over the art)
    const view = () => p.evaluate(() => UI.menuView);
    const shown = (id) => p.evaluate((id) => !document.getElementById(id).hidden, id);
    const focus = () => p.evaluate(() => document.activeElement && document.activeElement.id);
    const esc = async () => { await p.keyboard.press('Escape'); await p.waitForTimeout(250); };
    const click = async (sel) => { await p.click(sel); await p.waitForTimeout(350); };
    const onHome = async () => (await view()) === 'home' && (await shown('screen-menu'));

    check(tag + ': Home on load, no sideways scroll', await onHome() && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const homeIds = await p.evaluate(() => [...document.querySelectorAll('#menu-card button')].filter((x) => x.offsetParent).map((x) => x.id));
    check(tag + ': Home shows Play, the four tiles and the five small buttons', ['m-new', 'm-campaigns', 'm-customise', 'm-multi', 'm-daily', 'm-weekly', 'm-help', 'm-lore', 'm-settings', 'm-feedback', 'm-extras'].every((i) => homeIds.includes(i)), homeIds);
    // A save, a multiplayer game to rejoin and one to resume from a restore point, all at once: every button clear of Play's bar.
    if (tag === 'desktop') {
      const ids = ['m-continue', 'm-saves', 'm-checkpoint-row', 'm-rejoin', 'm-mpresume'], bad = [];
      for (const [width, height] of [[1024, 700], [1280, 720], [1366, 768], [1440, 900], [1920, 1080]]) {
        await p.setViewportSize({ width, height });
        for (const on of [ids, ids.slice(0, 2).concat(ids.slice(3)), ids.slice(3), ids.slice(0, 3)]) bad.push(...await p.evaluate(([ids, on]) => {
          const was = ids.map((i) => $(i).hidden), dock = $('m-dock').getBoundingClientRect(), rail = $('m-rail').getBoundingClientRect(), out = [];
          for (const i of ids) $(i).hidden = !on.includes(i);
          $('m-rejoin').textContent = 'Rejoin multiplayer game K7QXM'; $('m-mpresume-sum').textContent = 'Free-for-all, 3 players, minute 24, saved 10 minutes ago';
          const r = on.map((i) => [i, $(i).getBoundingClientRect()]);
          r.forEach(([i, q], k) => { if (!q.width || q.bottom > dock.top || q.right > rail.left) out.push(`${innerWidth}x${innerHeight}: ${i} of ${on.length}`); for (const [j, o] of r.slice(k + 1)) if (q.left < o.right && o.left < q.right && q.top < o.bottom && o.top < q.bottom) out.push(`${innerWidth}x${innerHeight}: ${i} over ${j}`); });
          ids.forEach((i, k) => { $(i).hidden = was[k]; });
          return out;
        }, [ids, on]));
      }
      await p.setViewportSize(opt.viewport);
      check(tag + ': Continue, Rejoin and Resume together lie clear of Play and of each other', !bad.length, bad);
    }
    // The Daily and the Weekly Planet: one card, two buttons, both inside the rail with everything under them, whatever they say.
    const railFits = () => p.evaluate(() => {
      const say = (id, t) => { $(id).textContent = t; }, was = ['m-daily-line', 'm-daily-best', 'm-weekly-line', 'm-weekly-best'].map((i) => [i, $(i).innerHTML]);
      const R = $('m-rail').getBoundingClientRect(), wk = weeklySetup(weekOf());
      const bad = () => [...$('m-rail').querySelectorAll('button, p')].filter((b) => b.offsetParent).filter((b) => { const q = b.getBoundingClientRect(); return q.left < R.left || q.right > R.right + 0.5 || q.bottom > Math.min(R.bottom, innerHeight) + 0.5; }).map((b) => b.id || b.className);
      const o = { week: $('m-weekly').dataset.week === weekOf(), says: $('m-weekly-line').textContent.startsWith(weeklyMap(wk) + ' · ' + weeklyRivals(wk)), left: / left$/.test($('m-weekly-left').textContent), out: bad() };
      say('m-daily-line', 'The Walking Factory · The Polar Caps · 2 rivals: Industrialist and Balanced'); say('m-daily-best', 'Not won yet · 12 tries'); say('m-weekly-line', 'The Hard Crossing · Warlord · Local storms · Sparse resources'); say('m-weekly-best', 'Best 128:12 · 12 tries');
      o.longest = bad(); o.scrolls = $('m-rail').scrollHeight > $('m-rail').clientHeight + 1;
      for (const [i, h] of was) $(i).innerHTML = h;
      return o;
    });
    const rail = await railFits();
    check(tag + ': the Daily and the Weekly Planet fit the rail, and the Weekly names its planet and what is left', rail.week && rail.says && rail.left && !rail.out.length && !rail.longest.length && !rail.scrolls, rail);
    if (tag === 'desktop') {
      for (const [width, height] of [[1280, 720], [1366, 650], [1600, 900], [1920, 1080], [844, 390]]) {
        await p.setViewportSize({ width, height }); await p.waitForTimeout(400);
        const q = await railFits();
        check(`${width}x${height}: everything on the rail is in it and on the screen, with the longest texts too`, !q.out.length && !q.longest.length && !q.scrolls, q);
      }
      await p.setViewportSize(opt.viewport); await p.waitForTimeout(400);
    }

    // Campaigns
    await click('#m-campaigns');
    check(tag + ': Campaigns opens its view, the focus on Missions', (await view()) === 'camps' && (await focus()) === 'm-missions');
    const hub = await p.evaluate(() => ({ prog: $('m-missions-prog').textContent, main: $('m-campaign').getAttribute('aria-disabled'), cont: $('m-contingency').classList.contains('is-soon'), tag: !$('m-contingency-tag').hidden }));
    check(tag + ': the hub: Missions progress, the Main Campaign in preparation, Contingency live', /0 of \d+ done · Next up/.test(hub.prog) && hub.main === 'true' && !hub.cont && !hub.tag, hub);
    await click('#m-missions');
    check(tag + ': Missions opens from the hub', await shown('screen-missions'));
    await p.click('#ms-body .ms-item'); await p.waitForTimeout(200);
    await esc();
    check(tag + ': Esc from a mission brief goes back to the list', await shown('screen-missions') && await p.evaluate(() => UI.msSel == null));
    await esc();
    check(tag + ': Esc again closes the Missions, back to the hub', !(await shown('screen-missions')) && (await view()) === 'camps');
    await p.click('#m-contingency'); await p.waitForTimeout(400);
    check(tag + ': Contingency opens its screen from the hub', await shown('screen-contingency'));
    await esc(); await p.waitForTimeout(300);
    if (await shown('screen-contingency')) await p.evaluate(() => { const b = document.querySelector('#screen-contingency [data-back], #screen-contingency .cg-back, #cg-back'); if (b) b.click(); });
    if (!(await shown('screen-menu'))) await p.evaluate(() => { if (typeof closeContingency === 'function') closeContingency(); });
    if ((await view()) !== 'camps') await click('#m-campaigns');
    await esc();
    check(tag + ': Esc from Campaigns returns Home, the focus on its tile', await onHome() && (await focus()) === 'm-campaigns');
    await click('#m-campaigns'); await click('#m-camps-back');
    check(tag + ': Back from Campaigns returns Home', await onHome());

    // Custom Game
    await click('#m-customise');
    if (tag === 'desktop') { // Every map type offered, picked in turn: its rows and its preview are drawn, and no error on the way
      const bad = await p.evaluate(async () => {
        const out = [], was = JSON.stringify(UI.menu);
        for (const [k, P] of SHAPE_PRESETS.entries()) {
          if (!shapeLive(k)) continue;
          try { choosePicked('shape', k); } catch (e) { out.push(`${P.name}: ${e.message}`); continue; }
          if (!P.world && !$('m-shape').textContent.includes(P.name)) out.push(`${P.name}: the row says ${$('m-shape').querySelector('.m-pick-name').textContent}`);
          await new Promise((r) => setTimeout(r, 30));
        }
        Object.assign(UI.menu, JSON.parse(was)); setMenuMode(JSON.parse(was).mode); syncMenu(); saveSettings();
        return out;
      });
      check('desktop: every map type can be picked in Custom Game', !bad.length, bad);
    }
    check(tag + ': Custom Game opens', (await view()) === 'setup');
    await esc();
    check(tag + ': Esc from Custom Game returns Home, the focus on its tile', await onHome() && (await focus()) === 'm-customise');

    // Screens over the menu: open, then Esc closes them.
    for (const [btn, scr, via] of [['#m-multi', 'screen-mp'], ['#m-help', 'screen-help'], ['#m-lore', 'screen-lore'], ['#m-settings', 'screen-pause'], ['#m-feedback', 'screen-feedback'],
      ['#m-watch', 'screen-watch', '#m-extras'], ['#m-records', 'screen-records', '#m-extras'], ['#m-life', 'screen-life', '#m-extras'], ['#m-cloud', 'screen-cloud', '#m-extras']]) {
      if (via) await click(via);
      if (btn === '#m-cloud' && !(await p.evaluate(() => !!$('m-cloud').offsetParent))) { check(tag + ': Load from a code (no relay here: hidden)', true); await esc(); continue; }
      await click(btn);
      check(tag + `: ${btn} opens #${scr}`, await shown(scr));
      await esc(); await p.waitForTimeout(150);
      check(tag + `: Esc closes #${scr}`, !(await shown(scr)) && await shown('screen-menu'));
      if (via) { check(tag + ': ...back on More', (await view()) === 'extra'); await esc(); check(tag + ': Esc from More returns Home, the focus on More', await onHome() && (await focus()) === 'm-extras'); }
    }
    await click('#m-extras'); 
    const [chooser] = await Promise.all([p.waitForEvent('filechooser', { timeout: 20000 }).catch(() => null), p.click('#m-import')]);
    check(tag + ': More → Load a save file opens the file picker', !!chooser);
    await click('#m-extra-back');
    check(tag + ': Back from More returns Home', await onHome());

    // About · Credits: the small link at the foot of the rail (on a phone, More's About row); Esc closes it; the tip
    // jar's button only with ABOUT.tipUrl set.
    const aboutVia = tag === 'phone';
    const tipSet = await p.evaluate(() => ABOUT.tipUrl);
    check(tag + ': the tip jar points at the Ko-fi page', tipSet === 'https://ko-fi.com/terrafallgame', tipSet);
    await p.evaluate(() => { ABOUT.tipUrl = ''; });
    if (aboutVia) await click('#m-extras');
    await click(aboutVia ? '#m-about-row' : '#m-about');
    check(tag + ': About opens #screen-about, credits and the build', await shown('screen-about') && await p.evaluate(() => /Chakra Petch/.test($('screen-about').textContent) && $('ab-creator').textContent.length > 0 && $('ab-build').textContent.length > 0));
    check(tag + ': with no tip URL, no Support the game button', await p.evaluate(() => !$('ab-tip') && $('ab-tip-wrap').hidden && !/Support the game/.test($('screen-about').innerText)));
    check(tag + ': About fits, no sideways scroll', await p.evaluate(() => { const r = document.querySelector('.about-card').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && document.documentElement.scrollWidth <= innerWidth; }));
    await esc();
    check(tag + ': Esc closes About', !(await shown('screen-about')) && await shown('screen-menu'));
    if (aboutVia) { await esc(); } else check(tag + ': the focus back on the About link', (await focus()) === 'm-about');
    await p.evaluate(() => { ABOUT.tipUrl = 'https://example.com/tip'; });
    if (aboutVia) await click('#m-extras');
    await click(aboutVia ? '#m-about-row' : '#m-about');
    const tip = await p.evaluate(() => { const a = $('ab-tip'); return a && { vis: !!a.offsetParent, href: a.href, t: a.target, rel: a.rel, txt: a.textContent }; });
    check(tag + ': with a tip URL set, Support the game opens it in a new tab', tip && tip.vis && tip.href === 'https://example.com/tip' && tip.t === '_blank' && /noopener/.test(tip.rel) && tip.txt === 'Support the game', tip);
    await click('#ab-close');
    check(tag + ': Back closes About', !(await shown('screen-about')));
    if (aboutVia) await esc();
    await p.evaluate((u) => { ABOUT.tipUrl = u; }, tipSet);
    check(tag + ': ...back Home', await onHome());

    // Recent updates (js/news.js): the link beside About, its dot until it has been looked at, the tab on a phone.
    await p.evaluate(() => { try { localStorage.setItem('terrafall.news', '2026-12-01'); } catch (e) { /* blocked */ } newsMark(); });
    if (aboutVia) { await click('#m-extras'); await click('#m-about-row'); await click('#ab-t-news'); }
    else { check(tag + ': something new: the dot on Recent updates', await p.evaluate(() => !!$('m-newdot').offsetParent)); await click('#m-news'); }
    const nw = await p.evaluate(() => ({ list: !$('ab-news').hidden, credits: $('ab-credits').hidden, n: document.querySelectorAll('#ab-news .nw').length, all: NEWS.length, marks: document.querySelectorAll('#ab-news .nw-new').length, dot: !$('m-newdot').hidden, wide: document.documentElement.scrollWidth <= innerWidth && $('ab-news').scrollWidth <= $('ab-news').clientWidth + 1 }));
    check(tag + ': Recent updates lists every entry, marks what is new, and the dot goes', nw.list && nw.credits && nw.n === nw.all && nw.marks > 0 && nw.marks < nw.n && !nw.dot && nw.wide, nw);
    await p.focus('#ab-t-news'); await p.keyboard.press('ArrowRight');
    check(tag + ': the arrow keys turn to the Credits tab', await p.evaluate(() => $('ab-news').hidden && !$('ab-credits').hidden && document.activeElement.id === 'ab-t-credits'));
    await click('#ab-close'); if (aboutVia) await esc();
    check(tag + ': ...and Back is Home again', await onHome());

    // Keyboard: arrows move between Home's buttons (the dock along the bottom, the rail on the right).
    if (tag === 'desktop') {
      const k = async (key) => { await p.keyboard.press(key); return focus(); };
      await p.focus('#m-campaigns');
      const r = await k('ArrowRight'), r2 = await k('ArrowRight'), r3 = await k('ArrowRight');
      await p.focus('#m-campaigns'); const l = await k('ArrowLeft');
      await p.focus('#m-daily'); const w = await k('ArrowDown'), d = await k('ArrowDown'), d2 = await k('ArrowDown'), u = await k('ArrowUp'), u2 = await k('ArrowUp');
      check('desktop: the arrows walk the dock, out to the rail, down the rail and back to Play', r === 'm-customise' && r2 === 'm-multi' && /^m-(help|lore|settings|feedback|extras)$/.test(r3) && l === 'm-new' && w === 'm-weekly' && d === 'm-help' && d2 === 'm-lore' && u === 'm-help' && u2 === 'm-weekly', { r, r2, r3, l, w, d, d2, u, u2 });
    }

    // The Daily Planet and Play start games; back to the menu Home.
    await click('#m-daily');
    check(tag + ': the Daily Planet tile starts a game', await p.evaluate(() => UI.inGame && !!UI.daily));
    await p.evaluate(() => { if (UI.briefing) closeBriefing(); toMenu(); }); await p.waitForTimeout(400);
    check(tag + ': back on the menu, Home', await onHome());
    await click('#m-weekly');
    const wk = await p.evaluate(() => ({ on: UI.inGame, week: S.weekly === weekOf(), daily: !!UI.lastGame.opts.weekly, seed: S.seed === weeklySetup(weekOf()).seed, title: $('br-title').textContent, level: S.difficulty }));
    check(tag + ': the Weekly Planet starts the week\'s game, which knows its week', wk.on && wk.week && wk.daily && wk.seed && wk.title === 'The Weekly Planet' && /^(warlord|sovereign)$/.test(wk.level), wk);
    // A win counts once and says so; the card has it, and a save of the game kept the week.
    const won = await p.evaluate(() => {
      if (UI.briefing) closeBriefing();
      saveGame(); const kept = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}').weekly;
      S.time = 2892; S.winner = 0; showGameOver();
      const r = { kept, says: $('o-meta').textContent, rec: weeklyRecords()[weekOf()] };
      $('o-menu').click(); syncWeekly(); r.card = $('m-weekly-best').textContent; localStorage.removeItem('terrafall.weekly'); clearSave(); syncWeekly(); return r;
    });
    check(tag + ': a win is on the end screen, in the record and on the card', won.rec && won.rec.best === 2892 && won.rec.tries === 1 && /Weekly Planet won in 48:12: your time this week\. .* left\./.test(won.says) && won.card === 'Best 48:12 · 1 try', won);
    await p.waitForTimeout(400);
    await click('#m-new');
    check(tag + ': Play starts a game', await p.evaluate(() => UI.inGame));
    await p.evaluate(() => { if (UI.briefing) closeBriefing(); saveGame(); toMenu(); }); await p.waitForTimeout(500);
    check(tag + ': with a save, Continue and Saved games show on Home', await p.evaluate(() => !$('m-continue').hidden && !$('m-saves').hidden));
    await click('#m-saves');
    check(tag + ': Saved games opens', await shown('screen-saves'));
    await esc();
    check(tag + ': Esc closes Saved games', !(await shown('screen-saves')) && await onHome());

    // Contingency, once built: the card calls openContingency().
    await p.evaluate(() => { window.openContingency = () => { window.__cont = (window.__cont || 0) + 1; }; window.contingencyMenuLine = () => 'Year T+7 · 11 of 28 territories'; });
    await click('#m-campaigns');
    const c = await p.evaluate(() => ({ soon: $('m-contingency').classList.contains('is-soon'), tag: $('m-contingency-tag').hidden, line: $('m-contingency-prog').textContent }));
    await click('#m-contingency');
    check(tag + ': with openContingency(), the card is live, shows its line and opens it', !c.soon && c.tag && /T\+7/.test(c.line) && await p.evaluate(() => window.__cont === 1), c);
    check(tag + ': no page errors', !errs.length, errs);
    await ctx.close();
  }
  await b.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();

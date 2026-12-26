// Browser check for Custom Game's two steps (#m-first and #m-adv-body in index.html; advTweaks, syncAdvanced, showSetupView
// in js/ui.js), on index.html from file:// (no server). In five kinds of game (Versus, 2 vs 2, Colony, Horde, Global War):
//  - every tweak in Advanced is in view without scrolling and not covered; each choice of it takes the click, and what is
//    greyed says why and takes none; what the bar at the foot says of each fits in it (at 1366 by 768 too);
//  - what is set there is named on the first screen, and the settings that reach the game (startNewGame's) are what the
//    same choices gave before there were two steps (WAS below, taken from that page).
// Then: a name on the first screen goes to its tweak; Reset, and Undo; Esc and Back, a step at a time; Tab, arrows and
// Enter; the bar's line for each button and between them; the map cards after the Global War; a Victory the map can't
// have; Titanium; small laptops' windows; a click through a redraw under the press; the settings kept over a reload; START from both steps.
// Usage: node tools/custom-game-e2e.js [outDir]   (outDir: screenshots; about a minute)
const path = require('node:path'), fs = require('node:fs');
const { chromium } = require('playwright');
const out = process.argv[2] || '';
if (out) fs.mkdirSync(out, { recursive: true });
const url = 'file://' + path.join(__dirname, '..', 'index.html');
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x ?? ''))); if (!ok) fails++; };

// What a game that is all as it comes is started with; each game under it says what differs.
const PLAIN = { difficulty: 'normal', mode: 'versus', size: 1, rough: 2, rich: 2, shape: 0, nuke: true, mega: true, upWin: false, supply: false, biome: 'desert', biome2: null, players: 2, style: 'balanced', styles: ['balanced', 'balanced', 'balanced'], events: false, bloomTide: true, carrierDrop: true, eclipse: true, floodSeason: true, movingNight: false, localStorms: false, caves: true, murmur: 'active', unlimited: false, upgrades: 'off', victory: 'capture', teams: false, mods: [], scars: 'full', greenWin: false };
// A choice: [the control, the value of its button (true or false: a switch; a map type or biome: its card)]. `adv`: made in
// Advanced. `chips`: what the first screen then names. `WAS`: the settings the same choices gave before.
const GAMES = [
  { name: 'Versus', mode: 'versus', first: [['m-shape', 0], ['m-biome', 1], ['m-size', 3], ['m-diff', 'warlord']],
    adv: [['m-victory', 'domination'], ['m-upwin', true], ['m-style', 2], ['m-rough', 4], ['m-rich', 1], ['m-unlimited', true], ['m-caves', false], ['m-upg', 'full'], ['m-nuke', false], ['m-events', true], ['m-carrier', false], ['m-flood', false], ['m-murmur', 'quiet'], ['m-moving', true], ['m-storms', true], ['m-mod-fuel', true], ['m-mod-fragile', true]],
    chips: ['Domination', 'Great Uplink win', 'Warden rival', 'Mountainous terrain', 'Sparse resources', '+12 more', 'Reset'], WAS: { difficulty: 'warlord', size: 3, rough: 4, rich: 1, nuke: false, upWin: true, biome: 'jungle', style: 'turtle', styles: ['turtle', 'turtle', 'turtle'], events: true, carrierDrop: false, floodSeason: false, movingNight: true, localStorms: true, caves: false, murmur: 'quiet', unlimited: true, upgrades: 'full', victory: 'domination', mods: ['fuel', 'fragile'] } },
  { name: '2 vs 2', mode: 'versus', first: [['m-shape', 10], ['m-teams', 1], ['m-size', 2], ['m-diff', 'hard']],
    adv: [['m-victory', 'territories'], ['seat', 1, 2], ['seat', 2, 3], ['seat', 3, 5], ['m-rich', 4]],
    chips: ['Territories', 'Mixed doctrines', 'Abundant resources', 'Reset'], WAS: { difficulty: 'hard', size: 2, rich: 4, shape: 10, supply: true, players: 4, styles: ['turtle', 'raider', 'tycoon'], victory: 'territories', teams: true } },
  { name: 'Colony', mode: 'colony', first: [['m-cgoal', 'free'], ['m-biome', 8], ['m-size', 4]],
    adv: [['m-biome2', 'jungle'], ['m-rough', 0], ['m-rich', 3], ['m-upg', 'off'], ['m-events', true], ['m-bloomtide', false], ['m-murmur', 'off'], ['m-mod-crystal', true]],
    chips: ['Flat terrain', 'Rich resources', 'Greenreach too', 'No upgrades', 'Planetary events', '+3 more', 'Reset'], WAS: { mode: 'colony', size: 4, rough: 0, rich: 3, biome: 'alien', biome2: 'jungle', events: true, bloomTide: false, murmur: 'off', mods: ['crystal'] } },
  { name: 'Horde', mode: 'horde', first: [['m-diff', 'hard'], ['m-hgoal', 'endless'], ['m-size', 3], ['m-biome', 3]],
    adv: [['m-nuke', false], ['m-mod-noturret', true]],
    chips: ['No nuclear race', 'No turrets', 'Reset'], WAS: { difficulty: 'hard', mode: 'colony', size: 3, shape: 1, nuke: false, biome: 'autumn', caves: false, upgrades: 'lab', mods: ['noturret'], horde: {level: 'hard', goal: 'endless'} } },
  { name: 'Global War', mode: 'gwar', first: [['m-diff', 'hard'], ['m-start', 3], ['m-end', -1]],
    adv: [['m-storms', false], ['m-eclipse', false], ['m-caves', false], ['m-style', 4]],
    chips: ['Herald rival', 'No caves', 'No Ring eclipse', 'No local storms', 'Reset'], WAS: { difficulty: 'hard', size: 5, shape: 38, supply: true, style: 'rusher', styles: ['rusher', 'rusher', 'rusher'], events: true, eclipse: false, movingNight: true, caves: false, victory: 'territories', landing: -3 } },
];

(async () => {
  const browser = await chromium.launch({ args: ['--disable-dev-shm-usage', '--allow-file-access-from-files'] });
  const p = await (await browser.newContext({ viewport: { width: 1600, height: 900 } })).newPage(), errors = [];
  p.setDefaultTimeout(240000);
  p.on('pageerror', (e) => errors.push(e.message));
  await p.addInitScript(() => { window.BOTFALL_NO_SW = true; });
  const load = async () => {
    await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 240000 });
    await p.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'), null, { timeout: 240000 });
    await p.waitForTimeout(800);
    await p.evaluate(() => {
      mplFrame = () => { MPL.raf = 0; }; // (the planet turning behind the menu stands still: drawn without a graphics card it takes most of a busy computer)
      // Pressed as a person would: only what is in view, and on top at its middle, takes it.
      window.press = (el) => {
        const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, at = r.width ? document.elementFromPoint(x, y) : null;
        if (!at || !(el.contains(at) || at.contains(el))) return `${el.id || el.textContent.trim() || el.className}: not in view`;
        el.click(); return '';
      };
      // What the bar at the foot says about each thing in view: all of it fits (a tweak that is greyed, with its reason).
      window.cut = () => {
        const box = document.getElementById('m-tell'), bad = [];
        for (const el of document.querySelectorAll('#m-more [data-info]')) {
          if (!el.getClientRects().length) continue;
          UI.tell = el; syncTell();
          const p = box.querySelector('p'), B = box.getBoundingClientRect(), q = p.getBoundingClientRect();
          if (!p.textContent || q.top < B.top || q.bottom > B.bottom || p.scrollHeight > p.clientHeight + 1 || [...box.querySelectorAll('b, em')].some((x) => x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline')) bad.push(p.textContent.slice(0, 60));
        }
        UI.tell = null; syncTell();
        return bad;
      };
      // A tweak whose parts stand out past its row, or a word cut short in it.
      window.past = () => {
        const bad = [];
        for (const t of advTweaks()) {
          const row = document.getElementById(t.row), q = row.getBoundingClientRect();
          for (const k of row.querySelectorAll('input, select, button, .m-why, .m-rl, span')) { const r = k.getBoundingClientRect(); if (r.width && (r.right > q.right + 1 || r.left < q.left - 1 || (k.matches('button') && k.scrollWidth > k.clientWidth + 1))) { bad.push(`${t.row}: ${k.textContent || k.id}`); break; } }
        }
        return bad;
      };
      window.tall = () => { const B = document.getElementById('m-body'), V = document.getElementById('m-pv'); return B.scrollHeight - B.clientHeight > 1 || (V.clientHeight && V.scrollHeight - V.clientHeight > 1) ? [`${showing()}: more than fits at ${innerWidth} by ${innerHeight}`] : []; };
      window.showing = () => (document.getElementById('m-first').getClientRects().length ? 'first' : 'advanced');
      window.control = (id, v, w) => {
        if (id === 'seat') { const s = document.querySelector(`#m-seats [data-k="${v - 1}"] select`); if (s.disabled || !s.getClientRects().length) return 'seat ' + v; s.value = String(w); s.dispatchEvent(new Event('change')); return ''; }
        const el = document.getElementById(id === 'm-start' ? 'm-start-list' : id);
        if (el.tagName === 'SELECT') { if (el.disabled || !el.getClientRects().length) return id; el.value = String(v); el.dispatchEvent(new Event('change')); return ''; }
        if (el.type === 'checkbox') return el.checked === v ? '' : press(el.closest('label'));
        if (el.classList.contains('m-pick')) { const no = press(el), card = document.querySelector(`#m-picker-body [data-v="${v}"]`), page = card && card.closest('.mk-page'); if (no) return no; if (page && page.hidden) { const t = press(document.getElementById(page.getAttribute('aria-labelledby'))); if (t) return t; } card.scrollIntoView({ block: 'center' }); return press(card); }
        return press(el.querySelector(`[data-v="${v}"]`));
      };
    });
  };
  const get = (f, a) => p.evaluate(f, a), vis = (s) => p.isVisible(s), shot = async (n) => { if (out) { await p.mouse.move(4, 4); await p.waitForTimeout(500); await p.screenshot({ path: path.join(out, n + '.png') }); } };
  const line = () => get(() => [...document.querySelectorAll('#m-tell > *')].map((e) => e.textContent).join(' '));
  const chips = () => get(() => (document.getElementById('m-adv-chg').hidden ? [] : [...document.querySelectorAll('#m-adv-chg button')].map((b) => b.textContent)));
  const focus = () => get(() => { const a = document.activeElement; return (a.id || (a.closest('[id]') || {}).id) + (a.dataset.v !== undefined ? ':' + a.dataset.v : ''); });
  const step = async () => (await vis('#m-first') ? 'first' : await vis('#m-adv-body') ? 'advanced' : await vis('#m-customise') ? 'home' : '?');

  await load();
  await get(() => { window.fresh = JSON.stringify(UI.menu); });
  await p.click('#m-customise');
  check('Custom Game opens on its first screen: what most pick, the planet, Advanced and START', await step() === 'first' && await vis('#m-preview') && await vis('#m-adv-toggle') && await vis('#m-new') && !(await vis('#m-adv-chg')), await step());

  for (const g of GAMES) {
    await get(([mode]) => { UI.menu = JSON.parse(window.fresh); UI.menu.seed = 804149; showSetupView('first'); syncMenu(); return control('m-mode', mode); }, [g.mode]);
    let bad = await get((L) => L.map((c) => control(...c)).filter(Boolean), g.first);
    const cut = await get(() => cut());
    const one = await get(() => { const B = document.getElementById('m-body'); return { over: B.scrollHeight - B.clientHeight, chips: !document.getElementById('m-adv-chg').hidden }; });
    check(`${g.name}: the first screen's own choices take their clicks, without a scroll, and none is named as Advanced's`, !bad.length && one.over <= 1 && !one.chips, { bad, one });
    await p.click('#m-adv-toggle');

    // Every tweak: in view; each of its choices taken, and put back; the greyed ones say why and stay.
    const r = await get(() => {
      const bad = [], val = (id) => { const t = advTweaks().find((x) => x.row === id); return JSON.stringify(t.raw === undefined ? t.v : t.raw); }, B = document.getElementById('m-body').getBoundingClientRect(), L = advTweaks();
      let na = 0, on = 0;
      for (const t of L) {
        const row = document.getElementById(t.row), q = row.getBoundingClientRect(), keep = advSnap();
        if (!q.width || q.top < B.top - 1 || q.bottom > B.bottom + 1) bad.push(t.row + ': out of view');
        const btns = [...row.querySelectorAll('[role="radio"]')].filter((b) => !b.hidden), sw = row.querySelector('input'), sels = [...row.querySelectorAll('select')];
        if (t.why) {
          na++;
          const said = row.querySelector('.m-why');
          if (!row.classList.contains('na') || said.textContent !== t.why || !said.getClientRects().length || sels.some((s) => !s.disabled) || btns.concat(sw || []).some((b) => b.getAttribute('aria-disabled') !== 'true')) bad.push(t.row + ': greyed without its reason');
          for (const b of sw ? [row] : btns) b.click();
          if (advSnap() !== keep) bad.push(t.row + ': greyed, and yet it changed');
          if (!sels.length && !document.getElementById('m-tell').textContent.includes(t.why)) bad.push(t.row + ': the bar does not say why');
          continue;
        }
        on++;
        if (t.row === 'm-seats-row') continue; // (part of the doctrines: chosen by hand below)
        const was = val(t.row);
        if (sw) { const no = press(row); if (no || val(t.row) === was || sw.checked !== row.classList.contains('on')) bad.push(`${t.row}: ${no || 'did not switch'}`); press(row); } else if (sels.length) {
          const s = sels[0]; for (const o of [...s.options].reverse()) { s.value = o.value; s.dispatchEvent(new Event('change')); if (JSON.stringify(o.value || null) !== val(t.row)) bad.push(t.row + ': ' + o.value); }
        } else {
          for (const b of btns) {
            const no = press(b), ok = b.classList.contains('on') && b.getAttribute('aria-checked') === 'true' && btns.filter((x) => x.classList.contains('on')).length === 1;
            if (b.classList.contains('na') ? ok && !b.dataset.why : no || !ok) bad.push(`${t.row} ${b.dataset.v}: ${no || 'not taken'}`);
          }
          const back = btns.find((b) => JSON.stringify(b.dataset.v) === was || b.dataset.v === was); if (back) press(back);
        }
        if (val(t.row) !== was) bad.push(t.row + ': did not go back');
      }
      return { bad, na, on, all: L.length };
    });
    check(`${g.name}: all ${r.all} tweaks in view at once; ${r.on} take their clicks, ${r.na} are greyed and say why`, !r.bad.length && r.all === 30, r.bad);

    cut.push(...await get(() => cut()));
    if (g.mode === 'versus') { // (and on a small laptop's screen, where everything is still in view at once)
      await p.setViewportSize({ width: 1366, height: 768 }); await p.waitForTimeout(150);
      cut.push(...await get(() => { const l = cut().concat(tall(), past()); showSetupView('first'); l.push(...cut(), ...tall()); showSetupView('adv'); return l; }));
      await p.setViewportSize({ width: 1600, height: 900 });
    }
    check(`${g.name}: what the bar says of each fits in it`, !cut.length, cut);
    bad = await get((L) => L.map((c) => control(...c)).filter(Boolean), g.adv);
    await p.keyboard.press('Escape');
    const c = await chips();
    check(`${g.name}: the first screen names what was changed (${c.join(', ')})`, !bad.length && await step() === 'first' && JSON.stringify(c) === JSON.stringify(g.chips), { bad, c });
    const got = await get(() => {
      const was = newGame; let o = null;
      newGame = (x) => { o = JSON.parse(JSON.stringify(x)); throw new Error('stop'); };
      try { startNewGame(); } catch (e) { if (e.message !== 'stop') o = { error: e.message }; } finally { newGame = was; }
      return o;
    });
    const want = { seed: 804149, ...PLAIN, ...g.WAS }, off = [...new Set([...Object.keys(want), ...Object.keys(got)])].filter((k) => JSON.stringify(want[k]) !== JSON.stringify(got[k])).map((k) => `${k}: ${JSON.stringify(got[k])}, not ${JSON.stringify(want[k])}`);
    check(`${g.name}: the game is started with the settings the same choices always gave`, !off.length, off);
    if (process.env.DUMP) console.log(JSON.stringify(got));
    await shot(g.name.toLowerCase().replace(/ /g, '-'));
  }

  // Titanium (js/titanium.js): off unless it is picked, and only then is the game told of it; where it can't be, greyed with why.
  const ti = await get(() => {
    UI.menu = JSON.parse(window.fresh); showSetupView('adv'); syncMenu();
    const opts = () => { const was = newGame; let o = null; newGame = (x) => { o = x; throw new Error('stop'); }; try { startNewGame(); } catch (e) { if (e.message !== 'stop') throw e; } finally { newGame = was; } return 'advanced' in o ? o.advanced : 'none'; };
    const row = document.getElementById('m-titan-row'), l = [opts(), press(row), opts(), advTweaks().filter((t) => t.say && t.v !== t.def).length];
    for (const m of ['gwar', 'horde', 'colony']) { showSetupView('first'); control('m-mode', m); showSetupView('adv'); l.push(row.querySelector('.m-why').textContent, opts()); }
    UI.menu.mode = 'versus'; UI.menu.shape = SHAPE_PRESETS.findIndex((p) => p.ocean); syncMenu(); l.push(row.querySelector('.m-why').textContent, opts());
    return l;
  });
  check('Titanium: off unless picked, and then in the game, the Global War too; not in Horde or The Gray Sound, and it says so', JSON.stringify(ti) === JSON.stringify(['none', '', true, 1, '', true, 'Not in Horde', 'none', '', true, 'Not on this map', 'none']), ti);
  // By hand, with the mouse and the keys: names, Reset and Undo, Esc and Back.
  await get(() => { UI.menu = JSON.parse(window.fresh); showSetupView('first'); syncMenu(); });
  await p.click('#m-adv-toggle');
  check('Advanced opens with the focus on its first tweak', /^m-victory/.test(await focus()), await focus());
  await p.click('#m-caves-row'); await p.click('#m-mod-fragile-row'); await p.click('#m-daynight [data-v="night"]'); await p.click('#m-weather-row'); await p.click('#m-gfx [data-v="high"]'); await p.click('#m-victory [data-v="domination"]');
  const set = await get(() => advSnap());
  await p.click('#m-back');
  let c = await chips();
  check('Back returns to the first screen, the changed ones named, this device\'s looks too', await step() === 'first' && JSON.stringify(c) === JSON.stringify(['Domination', 'No caves', 'Fragile robots', 'Always night', 'High graphics', 'No weather', 'Reset']), c);
  await shot('changed');
  await p.click('#m-adv-chg button:nth-of-type(2)');
  check('a name goes to its tweak in Advanced, and the bar tells of it', (await line()).startsWith('Caves') && await step() === 'advanced' && await focus() === 'm-caves' && await get(() => document.getElementById('m-caves-row').classList.contains('flash')), await focus());
  await p.keyboard.press('Enter');
  const e1 = await get(() => UI.menu.caves); await p.keyboard.press('Space');
  check('Enter and Space switch it', e1 && !(await get(() => UI.menu.caves)), e1);
  await get(() => document.querySelector('#m-rough .on').focus()); await p.keyboard.press('Tab');
  const t1 = await focus(); await p.keyboard.press('ArrowRight'); const t2 = await focus(); await p.keyboard.press('Enter'); const t3 = await get(() => UI.menu.rich);
  check('Tab goes on to the next row, an arrow along it, and Enter picks', t1 === 'm-rich:2' && t2 === 'm-rich:3' && t3 === 3, [t1, t2, t3]);
  await p.click('#m-rich [data-v="2"]');
  await p.click('#m-adv-reset');
  let s = await get(() => ({ now: advSnap(), left: advTweaks().filter((t) => t.say && (t.raw === undefined ? t.v : t.raw) !== t.def).length, text: document.getElementById('m-adv-reset').textContent, n: document.getElementById('m-adv-n').textContent }));
  check('Reset puts all of it back, looks too, and turns to Undo', !s.left && s.text === 'Undo' && s.n === 'All at their defaults', s);
  await p.click('#m-adv-reset');
  check('Undo brings it all back', await get(() => advSnap()) === set, set);
  await p.keyboard.press('Escape'); await p.click('#m-adv-chg .reset');
  s = await get(() => advTweaks().filter((t) => t.say && t.v !== t.def).length); c = await chips();
  await p.click('#m-adv-chg .reset');
  check('the first screen\'s own Reset and Undo do the same', !s && c.join() === 'Undo' && await get(() => advSnap()) === set, { s, c });
  await p.click('#m-adv-chg .reset');

  // The bar: what each button does, the ones round the options too; between them, the game's own line again.
  const said = {}; for (const s of ['#m-size [data-v="3"]', '#m-adv-toggle', '#m-reroll', '#m-saveplanet', '#m-coophost']) { await p.hover(s); said[s] = await line(); }
  await p.hover('.m-head h2'); await p.waitForTimeout(500); said.gap = await line();
  check('the bar says what each button does, and between them what the game is', /^Huge/.test(said['#m-size [data-v="3"]']) && /^Advanced/.test(said['#m-adv-toggle']) && /^New planet/.test(said['#m-reroll']) && /^Save/.test(said['#m-saveplanet']) && /^Co-op/i.test(said['#m-coophost']) && /^Versus/.test(said.gap), said);
  // The map's and biome's cards are drawn anew after the Global War, whose own they were.
  const cards = await get(() => { const l = ['m-shape', 'm-biome'], was = l.map((id) => document.querySelector(`#${id} canvas`).toDataURL()), bad = []; for (const m of ['versus', 'colony']) { control('m-mode', 'gwar'); control('m-mode', m); l.forEach((id, i) => { if (document.querySelector(`#${id} canvas`).toDataURL() !== was[i]) bad.push(`${id} in ${m}`); }); } control('m-mode', 'versus'); return bad; });
  check('the Map and Biome cards show their own pictures after the Global War', !cards.length, cards);
  // A Victory that the map can't have is said by name; Reset takes it back, and both modes' Upgrades.
  s = await get(() => { UI.menu.victory = 'territories'; UI.menu.shapeRnd = false; UI.menu.shape = SHAPE_PRESETS.findIndex((q) => q.name === 'The Hollow'); UI.menu.upgrades = { versus: 'full', colony: 'off' }; syncMenu(); const say = document.querySelector('#m-adv-chg .lost'), o = { say: say && say.textContent, n: document.getElementById('m-adv-sum').textContent }; document.querySelector('#m-adv-chg .reset').click(); o.after = [UI.menu.victory, UI.menu.upgrades.versus, UI.menu.upgrades.colony, !!document.querySelector('#m-adv-chg .lost')]; return o; });
  check('a Victory the map can\'t have is said beside Advanced; Reset sets it and both modes\' Upgrades back', s.say === 'Capture, not Territories' && s.n === '1 changed' && s.after.join() === 'capture,off,lab,false', s);
  await get(() => { UI.menu = JSON.parse(window.fresh); UI.advUndo = null; syncMenu(); });
  // Small laptops' windows, both steps, with as many names as there are and after Reset: no scroll, nothing cut or past its row.
  const small = [];
  for (const [w, h] of [[1366, 650], [1280, 720], [1536, 730]]) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(150);
    small.push(...await get(() => {
      const l = [], both = () => { showSetupView('first'); const t = document.getElementById('m-adv-toggle'), g = t.querySelector('svg').getBoundingClientRect(); l.push(...tall()); if (g.width < 23 || document.getElementById('m-adv-sum').getClientRects().length > 1 || document.getElementById('m-adv-sum').offsetHeight > 22) l.push('the Advanced button, squeezed'); showSetupView('adv'); l.push(...tall(), ...past()); };
      both(); for (const m of ['colony', 'gwar', 'horde', 'versus']) { control('m-mode', m); both(); showSetupView('first'); }
      showSetupView('adv'); for (const c of [['m-victory', 'domination'], ['m-rough', 4], ['m-rich', 4], ['m-caves', false], ['m-nuke', false], ['m-events', true], ['m-mod-fuel', true], ['m-mod-fragile', true]]) l.push(...[control(...c)].filter(Boolean)); both();
      showSetupView('first'); resetAdvanced(); both(); UI.advUndo = null; showSetupView('first'); syncMenu(); return l.map((x) => `${innerWidth}: ${x}`);
    }));
  }
  await p.setViewportSize({ width: 1600, height: 900 });
  check('small laptops\' windows: both steps without a scroll, nothing cut or past its row', !small.length, small);

  await p.keyboard.press('Escape');
  check('Esc on the first screen: the main menu', await step() === 'home', await step());

  // Players: 2, 3, 4 and 2 vs 2 are one row, to the keys too; and a press held through a redraw still counts.
  await p.click('#m-customise'); await get(() => document.querySelector('#m-players .on').focus());
  const row = []; for (let i = 0; i < 3; i++) { await p.keyboard.press('ArrowRight'); row.push(await focus()); }
  await p.keyboard.press('Enter');
  const tw = await get(() => [menuTeams(), menuPlayers(), document.querySelectorAll('#m-players-field [tabindex="0"]').length]);
  check('2, 3, 4 and 2 vs 2: one row for the arrows, one stop for Tab', row.join() === 'm-players:3,m-players:4,m-teams:1' && tw.join() === 'true,4,1', { row, tw });
  await p.click('#m-players [data-v="2"]');
  const b = await p.locator('#m-diff [data-v="hard"]').boundingBox();
  await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await get(() => syncMenu()); await p.mouse.up();
  check('a click counts though the menu was redrawn under it', await get(() => UI.menu.diff) === 'hard' && !(await get(() => menuTeams())));

  // Kept over a reload; START from Advanced, then from the first screen.
  await p.click('#m-adv-toggle'); await p.click('#m-rough [data-v="4"]'); await p.click('#m-mod-fuel-row');
  await load(); await p.click('#m-customise'); c = await chips();
  check('a reload keeps the settings', c.length === 3 && /Fuel|fuel/.test(c[1]) && await get(() => UI.menu.diff) === 'hard', c);
  await p.click('#m-adv-toggle'); await p.click('#m-new');
  await p.waitForFunction(() => UI.inGame, null, { timeout: 240000 });
  check('START in Advanced starts the game with them', await get(() => S.settings.rough === 4 && S.difficulty === 'hard' && S.mode === 'versus'), await get(() => S.settings));
  await load(); await p.click('#m-customise'); await p.click('#m-mode [data-v="colony"]'); await p.click('#m-new');
  await p.waitForFunction(() => UI.inGame, null, { timeout: 240000 });
  check('START on the first screen, too', await get(() => S.mode === 'colony' && S.settings.rough === 4), await get(() => S.settings));

  check('no page errors', !errors.length, errors);
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('STOPPED ' + e.message); process.exit(1); });

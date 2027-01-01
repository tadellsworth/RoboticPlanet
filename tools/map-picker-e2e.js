// Browser check for the map picker (openPicker, mapPages in js/ui.js) on index.html from file:// (no server): the two tabs, every
// map in one of them once, both pages seen whole in a desktop's window, words that fit; the tab it opens on; players that don't fit
// last in their group and in full color, and what a pick changes; New by the date; Random (any, a Classic, a Special) and where it is named;
// keys and focus; Ithaca I; Observer's; a phone; what the game says Random drew.
// Usage: node tools/map-picker-e2e.js [outDir]   (outDir: screenshots; about a minute)
const path = require('node:path'), fs = require('node:fs');
const { chromium } = require('playwright');
const out = process.argv[2] || '', url = 'file://' + path.join(__dirname, '..', 'index.html');
if (out) fs.mkdirSync(out, { recursive: true });
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x ?? ''))); if (!ok) fails++; };

(async () => {
  const browser = await chromium.launch({ args: ['--disable-dev-shm-usage', '--allow-file-access-from-files'] });
  const p = await (await browser.newContext({ viewport: { width: 1600, height: 900 } })).newPage(), errors = [];
  p.setDefaultTimeout(120000);
  p.on('pageerror', (e) => errors.push(e.message));
  await p.addInitScript(() => { window.BOTFALL_NO_SW = true; });
  const load = async () => {
    await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 240000 });
    await p.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'), null, { timeout: 240000 });
    await p.waitForTimeout(600);
    await p.evaluate(() => { mplFrame = () => { MPL.raf = 0; }; showMenuView('setup'); }); // (the planet behind the menu stands still)
  };
  const get = (f, a) => p.evaluate(f, a), shot = async (n) => { if (out) { await p.waitForTimeout(600); await p.screenshot({ path: path.join(out, n + '.png') }); } };
  const open = async (set) => { await get((q) => { if (UI.picker) closePicker(); Object.assign(UI.menu, { mode: 'versus', players: 2, shape: 0, shapeRnd: 0, biomeRnd: 0 }, q); syncMenu(); }, set || {}); await p.click('#m-shape'); };
  const tab = () => get(() => document.querySelector('.mk-tab[aria-selected="true"]').dataset.k);
  const at = () => get(() => { const a = document.activeElement; return a.id || (a.querySelector('.pc-name') || a).textContent.trim(); });
  // What is on the page shown: how far it scrolls, words cut short or standing out of their card, and pictures that never came.
  const page = () => get(() => {
    const b = document.getElementById('m-picker-body'), bad = [];
    for (const c of pickerCards()) { const q = c.getBoundingClientRect(); for (const e of c.querySelectorAll('.pc-name, .mk-line, .mk-who, .mk-new')) { const r = e.getBoundingClientRect(); if (r.left < q.left || r.right > q.right || r.top < q.top || r.bottom > q.bottom || (e.matches('.mk-line') && e.scrollHeight > e.clientHeight + 2)) bad.push(c.querySelector('.pc-name').textContent + ': ' + e.textContent); } }
    return { over: b.scrollHeight - b.clientHeight, bad, n: pickerCards().length };
  });

  await load();
  await open();
  const all = await get(() => { const live = SHAPE_PRESETS.map((P, i) => i).filter(shapeLive), v = [...document.querySelectorAll('#m-picker-body .pcard')].map((b) => +b.dataset.v), long = live.filter((i) => !SHAPE_PRESETS[i].line || SHAPE_PRESETS[i].line.length > 60 || !MAP_GROUPS.some((g) => g.key === SHAPE_PRESETS[i].group && g.kind === SHAPE_PRESETS[i].kind)); return { once: v.length === live.length && new Set(v).size === v.length && live.every((i) => v.includes(i)), long: long.map((i) => SHAPE_PRESETS[i].name) }; });
  check('every map is there once, in a group of its own kind, with a line of 60 characters or less', all.once && !all.long.length, all);
  const said = await get(() => Object.keys(MAP_KINDS).map((k) => [+document.querySelector(`#mk-t-${k} i`).firstChild.data, SHAPE_PRESETS.filter((P, i) => shapeLive(i) && P.kind === k).length, document.querySelectorAll(`#mk-p-${k} .pcard`).length]));
  check('each tab says how many maps it has', said.every(([n, a, b]) => n > 0 && n === a && n === b), said);
  const late = await get(() => [...document.querySelectorAll('.mk-special .pgroup')].flatMap((g) => { const l = [...g.querySelectorAll('.pcard:not(.off)')].map((c) => SHAPE_PRESETS[+c.dataset.v]); return l.filter((P, k) => k && (P.added || '') > (l[k - 1].added || '')).map((P) => P.name); }));
  check('the newest Special maps come first in their group', !late.length, late);
  check('the picker opens on Classic at first, and on the map picked now', await tab() === 'classic' && await at() === 'Standard', [await tab(), await at()]);
  for (const [w, h] of [[1366, 641], [1280, 720], [1366, 768], [1600, 900], [1920, 1080]]) {
    await p.setViewportSize({ width: w, height: h });
    for (const k of ['classic', 'special']) {
      await p.click('#mk-t-' + k); await p.waitForTimeout(150);
      const r = await page();
      check(`${k} at ${w} by ${h}: nothing cut off, all in one view`, !r.bad.length && r.over <= 0, r);
      await shot(`${k}-${w}x${h}`);
    }
  }
  await p.setViewportSize({ width: 1600, height: 900 });
  await p.waitForFunction(() => [...document.querySelectorAll('.mk-pic')].every((i) => i.complete && i.naturalWidth === 800), null, { timeout: 30000 }).then(() => check('every special map has its picture', true), async () => check('every special map has its picture', false, await get(() => [...document.querySelectorAll('.mk-pic')].filter((i) => !i.naturalWidth).map((i) => i.dataset.pic))));

  // Picking: one click, the picker gone, the index kept; the picker opens on the map's own tab, whatever tab was looked at last.
  await p.click('#m-picker-body .mk-special [data-v="' + await get(() => SHAPE_PRESETS.findIndex((P) => P.name === 'Volcano')) + '"]');
  let s = await get(() => ({ shut: document.getElementById('m-picker').hidden, name: SHAPE_PRESETS[UI.menu.shape].name, row: document.querySelector('#m-shape .m-pick-meta').textContent, focus: document.activeElement.id, kept: JSON.parse(localStorage.getItem('botfall.settings')).shape === UI.menu.shape }));
  check('a click picks the map and goes back to Custom Game', s.shut && s.name === 'Volcano' && s.row === 'Special · On the surface' && s.focus === 'm-shape' && s.kept, s);
  await load(); await p.click('#m-shape');
  check('the picker opens on the map picked, on its own tab', await tab() === 'special' && await at() === 'Volcano', [await tab(), await at()]);
  await p.click('#mk-t-classic'); await p.keyboard.press('Escape'); await p.click('#m-shape');
  check("...also when the other tab was looked at last", await tab() === 'special' && await at() === 'Volcano', [await tab(), await at()]);
  await p.click('#m-picker-back'); s = [];
  for (const [t, v] of [['special', 'rnd'], ['classic', 'rnd'], ['classic', 'rnd2'], ['special', 'rnd3']]) { await open(); await p.click('#mk-t-' + t); await p.click(`#mk-rnd [data-v="${v}"]`); if (v === 'rnd2') await get(() => localStorage.setItem('botfall.maptab', 'special')); await p.click('#m-shape'); s.push(await tab() === t && await get(() => document.querySelector('#mk-rnd [aria-current]').offsetWidth > 0)); await p.click('#m-picker-back'); }
  check('with Random: Any map it opens on the tab looked at last, with Random: Classic or Special on theirs', s.every(Boolean), s);

  // Players that don't fit: dimmed, last in their group, saying who the map is for; still to be picked.
  for (const n of [2, 3, 4]) {
    await open({ players: n });
    const r = await get((n) => [...document.querySelectorAll('#m-picker-body .pgroup')].flatMap((g) => { const l = [...g.querySelectorAll('.pcard')], off = l.map((c) => c.classList.contains('off')), bad = l.filter((c, k) => off[k] === playersFit(+c.dataset.v, n) || (off[k] && !/ only$/.test(c.querySelector('.mk-who').textContent))).map((c) => c.textContent); return off.some((o, k) => o && k + 1 < off.length && !off[k + 1]) ? bad.concat(g.getAttribute('aria-label')) : bad; }), n);
    check(`${n} players: the maps that don't take them are last and say who they are for`, !r.length, r);
    check(`${n} players: and they are in full color (the owner)`, await get(() => [...document.querySelectorAll('#m-picker-body .off :is(img, .pc-thumb, .pc-name, .mk-line)')].every((e) => { const c = getComputedStyle(e); return c.filter === 'none' && (c.opacity === '1' || !e.classList.contains('in') && e.tagName === 'IMG'); })));
    await shot(`players-${n}`);
  }
  await open({ players: 2 }); await p.click('#mk-t-classic');
  await p.click('#m-picker-body [data-v="' + await get(() => SHAPE_PRESETS.findIndex((P) => P.name === 'Three Mesas')) + '"]');
  check('one of them can be picked, and Players follows', await get(() => SHAPE_PRESETS[UI.menu.shape].name === 'Three Mesas' && menuPlayers() === 3));
  // The setup keeps the players asked for: the picker goes by what the page shows, and says what a pick changes.
  const name = (n) => get((n) => SHAPE_PRESETS.findIndex((P) => P.name === n), n), pick = async (n) => { const v = await name(n); await p.click('#mk-t-' + await get((v) => SHAPE_PRESETS[v].kind, v)); await p.click(`#m-picker-body [data-v="${v}"]`); };
  const card = (n) => get((n) => { const c = document.querySelector(`.pcard[data-v="${n}"]`); return { off: c.classList.contains('off'), tip: c.title, on: c.hasAttribute('aria-current') }; }, n);
  const cards = async (...l) => { const r = []; for (const n of l) r.push(await card(n.startsWith('rnd') ? n : String(await name(n)))); return r; };
  await open({ players: 4, teams: 0 }); await pick('Volcano'); await p.click('#m-shape');
  s = await cards('Volcano', 'The Spine', 'Standard', 'Four Isles', 'rnd');
  check('a map for fewer players: it and the others for as many are bright, and a pick that goes back to four says so', await get(() => menuPlayers()) === 2 && s[0].on && !s[0].off && !s[1].off && !/^Picking|changes/.test(s[0].tip + s[1].tip) && !s[2].off && /^Picking it changes Players to 4\. /.test(s[2].tip) && s[3].off && /^3 or 4 players only: picking it changes Players to 4\. /.test(s[3].tip) && /^Picking it changes Players to 4\. Any map with room for four, /.test(s[4].tip), s);
  await open({ players: 2 }); await pick('Three Mesas'); await p.click('#m-shape');
  s = await cards('Three Mesas', 'The Wheel', 'Volcano');
  check('...and a map for more', s[0].on && !s[0].off && !s[1].off && s[2].off && /changes Players to 2/.test(s[2].tip), s);
  await open({ players: 4, teams: 0 }); s = await cards('Long Haul 2v2', 'The Redoubt', 'Hollowgate');
  await open({ players: 4, teams: 1 }); s.push(...await cards('The Redoubt', 'Long Haul 2v2')); await pick('The Redoubt'); await p.click('#m-shape'); s.push(...await cards('The Redoubt', 'Standard'));
  check('a pick that makes the game 2 vs 2, or a free-for-all, says so', /^Picking it makes the game 2 vs 2\. /.test(s[0].tip) && !/icking/.test(s[1].tip + s[2].tip) && s[3].off && /^No 2 vs 2: picking it makes the game a free-for-all\. /.test(s[3].tip) && !/icking/.test(s[4].tip) && s[5].on && !s[5].off && /^Picking it makes the game 2 vs 2\. /.test(s[6].tip), s);
  await open({ players: 3, teams: 0 }); await pick('Hollowgate');
  s = await get(() => { const n = document.getElementById('m-players-note'); return !n.hidden && n.textContent; });
  check('Hollowgate with three says that it is a game for two', s === 'Hollowgate takes two or four players, not three: this game has 2.', s);
  await open({ mode: 'colony' });
  check('a Colony has any map: none is marked', await get(() => !document.querySelector('#m-picker-body .off')));

  s = await get(() => { const k = SHAPE_PRESETS.findIndex((P) => P.added), d = Date.parse(SHAPE_PRESETS[k].added); return [mapNew(k, d + 864e5), mapNew(k, d + 13.9 * 864e5), mapNew(k, d + 14 * 864e5), mapNew(0)]; });
  check('New for two weeks from the day it went live', s.join() === 'true,true,false,false', s);

  // Random.
  s = await get(() => { const of = (r, n) => { const s = new Set(); for (let k = 0; k < 900; k++) s.add(randomShape(n, r)); return [...s]; }, kinds = (l) => [...new Set(l.map((i) => SHAPE_PRESETS[i].kind))].sort().join(); return { any: kinds(of(1, 2)), classic: kinds(of(2, 2)), special: kinds(of(3, 2)), odd: of(1, 2).filter((i) => SHAPE_PRESETS[i].noRandom).length, alone: [1, 2, 3].map((r) => of(r, 0).length - SHAPE_PRESETS.filter((P, i) => shapeLive(i) && !P.world && (r > 1 ? P.kind === RND_MAPS[r].kind : !P.noRandom)).length), geode: of(3, 2).some((i) => SHAPE_PRESETS[i].geode), world: of(3, 2).some((i) => SHAPE_PRESETS[i].world), four: of(3, 4).every((i) => playersFit(i, 4)) }; });
  check('Random picks from any, the Classic maps or the Special ones, with room for the players', s.any === 'classic,special' && s.classic === 'classic' && s.special === 'special' && !s.odd && !s.alone.some(Boolean) && s.geode && !s.world && s.four, s);
  await open(); s = [(await card('rnd')).tip, (await card('rnd2')).tip, (await card('rnd3')).tip, await get(() => SHAPE_PRESETS.filter((P, i) => shapeLive(i) && (P.noRandom || P.world)).map((P) => P.name))];
  check('Random says which maps it never picks', s[3].every((n) => s[0].split('Never ')[1].includes(n)) && !/Never/.test(s[1]) && / Never Ithaca I\.$/.test(s[2]), s);
  for (const [t, v, meta, say] of [['classic', 'rnd2', 'A Classic map', 'Random Classic map'], ['special', 'rnd3', 'A Special map', 'Random Special map'], ['special', 'rnd', 'Any map', 'Random map']]) {
    await open(); await p.click('#mk-t-' + t); await p.click(`#mk-rnd [data-v="${v}"]`);
    s = await get(() => ({ sums: [menuSummary().main, mpSummary(), watchSummary({ ...watchSetup(), shapeRnd: UI.menu.shapeRnd }).main], sent: mpMenuSettings(false).shapeRnd, name: document.querySelector('#m-shape .m-pick-name').textContent, meta: document.querySelector('#m-shape .m-pick-meta').textContent, kept: JSON.parse(localStorage.getItem('botfall.settings')).shapeRnd, r: UI.menu.shapeRnd }));
    check(`Random: ${meta}, and the summaries and the lobby say so`, s.name === 'Random' && s.meta === meta && s.kept === s.r && s.r === (+v.slice(3) || 1) && s.sent === s.r && s.sums.every((l) => l.includes(say)), s);
  }

  // Keys: Esc; the arrows between the tabs, down into the cards and up again; Tab stays inside.
  await open(); await p.click('#mk-t-classic'); await get(() => document.querySelector('#m-picker-body .pcard').focus());
  const keys = async (...l) => { for (const k of l) await p.keyboard.press(k); return at(); };
  s = [await keys('ArrowRight'), await keys('ArrowDown'), await keys('ArrowUp', 'ArrowUp'), await keys('ArrowRight'), await tab(), await keys('ArrowDown')];
  check('the arrows go between cards, tabs and Random', s[0] === 'Long haul' && s[1] === 'Rift' && s[2] === 'mk-t-classic' && s[3] === 'mk-t-special' && s[4] === 'special' && !!s[5], s);
  s = await get(() => { const all = [document.getElementById('m-picker-back'), ...pickerCards()]; all[all.length - 1].focus(); return true; }) && [await keys('Tab'), await keys('Tab'), await keys('Shift+Tab', 'Shift+Tab')];
  check('Tab stays in the picker', s[0] === 'm-picker-back' && s[1] === 'mk-t-special' && s[2] !== 'm-picker-back', s);
  await keys('Escape');
  check('Esc goes back to Custom Game, the focus on its Map button', await get(() => document.getElementById('m-picker').hidden && document.activeElement.id === 'm-shape' && !document.getElementById('m-more').hidden));

  await open(); await p.click('#mk-t-special'); await p.click('#m-picker-body [data-v="' + await get(() => SHAPE_PRESETS.findIndex((P) => P.world)) + '"]');
  check('Ithaca I against a rival is the Global War, the focus on it in Mode', await get(() => gwarOn() && document.activeElement.dataset.v === 'gwar'));
  await get(() => { setMenuMode('versus'); syncMenu(); openWatch(); });
  await p.click('#w-shape'); await p.click('#mk-t-special'); await p.click('#m-picker-body [data-v="' + await get(() => SHAPE_PRESETS.findIndex((P) => P.name === 'High Relay')) + '"]');
  s = await get(() => ({ m: SHAPE_PRESETS[WATCH.setup.shape].name, v: WATCH.setup.victory, r: WATCH.setup.shapeRnd }));
  check("Observer's picker picks for Observer, with what the map sets", s.m === 'High Relay' && s.v === 'uplinks' && !s.r, s);
  await p.click('#w-shape'); await p.click('#mk-rnd [data-v="rnd3"]');
  check('...and Random', await get(() => WATCH.setup.shapeRnd === 3 && watchSetup().shapeRnd === 3));
  await p.click('#w-biome'); await shot('biome');
  check('the biome picker is as it was', await get(() => !document.getElementById('m-picker-close').hidden && document.getElementById('mk-tabs').hidden && pickerCards().length > 8 && document.getElementById('m-picker').getAttribute('aria-labelledby') === 'm-picker-title'));
  await p.click('#m-picker-close'); await get(() => { document.getElementById('screen-watch').hidden = true; showMenuView('setup'); });

  for (const [w, h, n] of [[390, 844, 'phone'], [844, 390, 'phone on its side'], [900, 700, 'a small window']]) {
    await p.setViewportSize({ width: w, height: h });
    await open();
    for (const k of ['special', 'classic']) { await p.click('#mk-t-' + k); await p.waitForTimeout(150); const r = await page(), wide = await get(() => [...document.querySelectorAll('.m-picker-head *, #m-picker-body')].filter((e) => { const q = e.getBoundingClientRect(); return q.width > 1 && (q.right > innerWidth + 1 || q.left < -1); }).length); check(`${n}, ${k}: nothing cut off or past the edge`, !r.bad.length && !wide, { r, wide }); await shot(`${k}-${w}`); }
  }
  // By keyboard on a page that scrolls: the ring round a card at the edge is whole, and the first row shows its group's name.
  await open(); await p.click('#mk-t-special'); await get(() => pickerCards()[0].focus());
  const edge = () => get(() => { const b = document.getElementById('m-picker-body').getBoundingClientRect(), c = document.activeElement.getBoundingClientRect(), h = document.activeElement.closest('.pgroup').querySelector('h3').getBoundingClientRect(); return { below: b.bottom - c.bottom, above: c.top - b.top, head: h.top - b.top }; });
  await keys('End'); s = [await edge()]; await keys('Home'); s.push(await edge());
  check('a card at the edge is seen whole, with its ring and its heading', s[0].below >= 4 && s[1].above >= 4 && s[1].head >= 0, s);
  await p.setViewportSize({ width: 390, height: 844 });
  check('Back has its name where its word is hidden', await get(() => { const b = document.getElementById('m-picker-back'); return !b.querySelector('span').offsetWidth && b.getAttribute('aria-label') === 'Back'; }));
  await p.emulateMedia({ reducedMotion: 'reduce' });
  check('with reduced motion no picture zooms', await get(() => { const c = pickerCards()[1]; c.focus(); return getComputedStyle(c.querySelector('.mk-pic')).transform === 'none'; }));
  // The game says what Random drew: the biome too, but on a map with a look of its own.
  s = await get(() => ['The Geode', 'Volcano'].map((n) => { const was = randomShape, i = SHAPE_PRESETS.findIndex((P) => P.name === n); randomShape = () => i; Object.assign(UI.menu, { mode: 'versus', players: 2, shapeRnd: 3, biomeRnd: 1 }); startNewGame(); randomShape = was; return [SHAPE_PRESETS[S.settings.shape].name, biomeName(BIOME_ORDER.indexOf(S.settings.biome)), (S.msgs.find((m) => /^Random pick/.test(m.text)) || {}).text]; }));
  check('the game says which map Random drew, and a biome only where it was drawn', s[0][2] === 'Random pick: The Geode.' && s[1][2] === `Random pick: Volcano, ${s[1][1]}.`, s);
  check('no errors on the page', !errors.length, errors);
  await browser.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();

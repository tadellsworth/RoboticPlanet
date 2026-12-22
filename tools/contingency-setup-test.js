// Contingency's setup screens (js/contingency-setup.js) in a browser: every callsign, difficulty and Advanced option reaches
// the run, each callsign's dossier, the same choices give the same run, the start's show and its skip, Back and Escape, the Campaigns screen with
// none, one and five, Continue, Delete (asked first), Replace, a file saved and loaded, and nothing cut off or overlapping
// at 1280 x 720, 1600 x 900, 1920 x 1080 and on a phone. About a minute.
// Usage: node tools/contingency-setup-test.js [url]   (no url: it serves the repository itself on a free port)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
let fails = 0;
const check = (n, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : '  ' + JSON.stringify(x ?? '').slice(0, 700))); if (!ok) fails++; };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
function serve() {
  const s = http.createServer((q, r) => {
    const f = path.normalize(path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')));
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
  });
  return new Promise((ok) => s.listen(0, '127.0.0.1', () => ok(s)));
}

/** In the page: what's wrong with the setup screen as it is laid out: text cut off, boxes overlapping, off the screen, the deck over the globe. */
function layout() {
  for (const a of document.getAnimations()) { try { a.finish(); } catch (e) { /* the chevrons' has no end */ } }
  const bad = [], deck = document.getElementById('cgs-deck'), box = document.getElementById('cg-sheet-box'), W = innerWidth, H = innerHeight, wide = document.getElementById('screen-contingency').classList.contains('cgs-wide');
  const vis = (e) => e.offsetParent !== null && getComputedStyle(e).visibility !== 'hidden', name = (e) => (e.className && String(e.className).slice(0, 40)) + ' "' + e.textContent.trim().slice(0, 30) + '"';
  // text: never wider than its box, never smaller than 11 px
  for (const e of deck.querySelectorAll('*')) {
    if (!vis(e) || e.classList.contains('vh') || e.closest('.vh, svg, .cgs-adv[hidden]')) continue;
    if (![...e.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim())) continue;
    const r = document.createRange(); r.selectNodeContents(e); const t = r.getBoundingClientRect(), c = getComputedStyle(e);
    if (parseFloat(c.fontSize) < 10) bad.push('tiny ' + c.fontSize + ' ' + name(e));
    if (t.right > W + 1 || t.left < -1) bad.push('off the side: ' + name(e));
    const p = e.closest('button, .cgs-plate, .cg-slot, .cgs-banner, .cgs-diff') || deck, q = p.getBoundingClientRect();
    const tight = parseFloat(c.lineHeight) < 1.15 * parseFloat(c.fontSize); // (a big name's line is shorter than its font's box)
    if (t.right > q.right + 1.5 || t.left < q.left - 1.5 || (!tight && (t.bottom > q.bottom + 1.5 || t.top < q.top - 1.5))) bad.push('cut off: ' + name(e));
  }
  // boxes that stand side by side never overlap
  for (const sel of ['#cgs-deck > *', '.cgs-pick', '.cgs-plate', '.cgs-step b', '.cgs-step small', '.cg-slot', '.cgs-go > button', '.cg-slot-btns > *', '.cgs-gauge', '.cgs-nm, .cgs-id, .cgs-gs, .cg-slot-btns, .cgs-em', '.cgs-adv .cg-row', '.cgs-adv .cg-row > *']) {
    const L = [...deck.querySelectorAll(sel)].filter((e) => vis(e) && !(sel === '#cgs-deck > *' && !wide && e.classList.contains('cgs-go'))).map((e) => [e, e.getBoundingClientRect()]);
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i][1], b = L[j][1]; if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1.5) bad.push(`overlap: ${name(L[i][0])} / ${name(L[j][0])}`); }
  }
  if (wide) {
    if (box.scrollHeight > box.clientHeight + 1) bad.push(`scrolls ${box.scrollHeight - box.clientHeight}`);
    if (deck.getBoundingClientRect().right > CG.v.cx - CG.v.r + 1) bad.push('the deck is over the globe');
    if (CG.v.cx + CG.v.r > W || CG.v.cy + CG.v.r > H || CG.v.cy < CG.v.r) bad.push('the globe is cut off');
  }
  const s = deck.querySelector('.cg-start'); if (s) { const q = s.getBoundingClientRect(), hit = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); if (q.bottom > H + 1 || q.top < 0 || !hit || !s.contains(hit)) bad.push('the start is out of reach'); }
  if (document.documentElement.scrollWidth > W + 1 || box.scrollWidth > box.clientWidth + 1) bad.push('scrolls sideways');
  return bad;
}
/** In the page: n campaigns, each a few years in, the last one played first. */
function fill(n) {
  for (const x of contSlots().list) contSlotDelete(x.id);
  const S = [[1, 'hard', 3, false], [0, 'normal', 6, true], [2, 'easy', 9, false], [3, 'warlord', 2, false], [0, 'medium', 4, false]];
  for (let i = 0; i < n; i++) { const [callsign, difficulty, turns, ironman] = S[i]; contSlotNew(); const run = contNewRun({ seed: 100 + i, callsign, difficulty, ironman }); for (let t = 1; t < turns; t++) { contAiPlan(run, 0); contAutoTurn(run); } if (run.phase === 'over') throw new Error('the test needs a campaign that goes on: seed ' + run.seed); contStore(run); }
  const ix = contSlots(); ix.list.forEach((x, i) => { x.at = Date.now() - i * 36e5; }); if (ix.list[1]) ix.list[1].playing = true; ix.active = n ? ix.list[0].id : 0; contSlotsPut(ix);
}

(async () => {
  const srv = process.argv[2] ? null : await serve(), URL = process.argv[2] || `http://127.0.0.1:${srv.address().port}/`;
  const b = await chromium.launch(), errs = [];
  const open = async (opt) => {
    const ctx = await b.newContext({ viewport: { width: 1600, height: 900 }, acceptDownloads: true, ...opt }), p = await ctx.newPage();
    p.on('pageerror', (e) => errs.push(e.message));
    await p.addInitScript(() => { window.BOTFALL_NO_SW = true; try { localStorage.setItem('terrafall.contingency.coach', '1'); } catch (e) { /* none */ } });
    await p.goto(URL, { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => typeof openContingency === 'function' && typeof cgsPick === 'function' && document.getElementById('m-new'), null, { timeout: 90000 });
    await p.evaluate(() => { CGL.flatMax = 220; CGL.flatMove = 160; }); // (no GPU here: the globe drawn small, so this takes a minute and not four)
    return p;
  };
  const p = await open({});
  const E = (f, a) => p.evaluate(f, a), sheet = () => E(() => (CG.on ? CG.sheet || (CG.run ? 'run' : '') : 'closed'));
  const reopen = async (n) => { await E(() => { if (CG.on) closeContingency(); }); await E(fill, n); await E(() => openContingency()); await p.waitForTimeout(120); };

  /* ---- New campaign: the callsigns */
  await reopen(0);
  check('with no campaigns it opens on New campaign, the focus on the picked callsign', (await sheet()) === 'new' && await E(() => document.activeElement.dataset.x === 'cs' && document.activeElement.getAttribute('aria-checked') === 'true'));
  const words = await E(() => CONT_CALLSIGNS.map((c, k) => [c.who, ...CONT_FACTIONS[k].battle, CONT_FACTIONS[k].weak]));
  for (let k = 0; k < 4; k++) {
    if (k) await p.keyboard.press('ArrowRight');
    const v = await E(() => ({ cs: CGN.cs, txt: document.getElementById('cgs-banner').textContent, c: getComputedStyle(document.getElementById('screen-contingency')).getPropertyValue('--c').trim(), foc: document.activeElement.dataset.k, tabs: [...document.querySelectorAll('.cgs-pick')].filter((b) => b.tabIndex === 0).length, em: document.querySelector('.cgs-emblem img').getAttribute('src'), lon: CGA.ty, moon: CGA.tm, dn: [...document.querySelectorAll('.cgs-dn')].map((n) => n.textContent).join(), col: CONT_CS_COLORS[CGN.cs], name: CONT_CS_NAMES[CGN.cs] }));
    const others = ['COBALT', 'VERMILION', 'VIRIDIAN', 'TYRIAN'].filter((c) => c !== v.name).join();
    check(`${v.name}: arrows pick it; the banner says who, the strength in battle and the weakness; its colour, emblem, view and rivals`, v.cs === k && v.foc === String(k) && v.tabs === 1 && words[k].every((w) => v.txt.includes(w)) && v.c === v.col && v.em.includes(v.name.toLowerCase()) && v.dn === others && v.moon === (k === 3 ? 1 : 0), v);
  }
  check('every emblem loads, large and small', await E(async () => (await Promise.all([0, 1, 2, 3].flatMap((k) => [0, 1].map((s) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i.naturalWidth === (s ? 128 : 512)); i.onerror = () => ok(false); i.src = cgsEmblem(k, s); }))))).every(Boolean)));
  await p.click('.cgs-pick[data-k="1"]');
  check('a click picks one too', await E(() => CGN.cs === 1 && document.querySelector('.cgs-pick[data-k="1"]').getAttribute('aria-checked') === 'true'));

  /* ---- the dossier: the drawer with the picked callsign's globe strength, card, milestone and orders */
  await p.click('#cgs-dosb');
  const dos = () => E(() => { const D = document.getElementById('cgs-dos'); D.getAnimations().forEach((a) => a.finish()); const k = CGN.cs, F = CONT_FACTIONS[k], t = D.textContent, C = CONT_CARDS[CONT_CALLSIGNS[k].card]; return { open: !D.hidden, k, all: [...F.globe, C.name, F.mile, ...F.orders.flat().flatMap((o) => [CONT_ORDERS[o].name, CONT_ORDERS[o].desc])].every((w) => t.includes(w)), years: CONT_ORDER_AT.every((y) => t.includes(`T+${y}`)), exp: document.getElementById('cgs-dosb').getAttribute('aria-expanded'), foc: document.activeElement.id || document.activeElement.className, inert: document.querySelector('.cgs-who').inert, y: Math.round(D.getBoundingClientRect().top) }; });
  let d0 = await dos(); check('Sealed orders opens the dossier of the callsign picked by a click, all of it, the focus in it', d0.open && d0.k === 1 && d0.all && d0.years && d0.exp === 'true' && d0.foc === 'cgs-dosx' && d0.inert, d0);
  for (const k of [3, 0, 2]) { await p.click(`.cgs-mini[data-k="${k}"]`); const d = await dos(); check(`the dossier's emblems turn to callsign ${k}, picked on the screen too, nothing moving`, d.open && d.k === k && d.all && d.exp === 'true' && /cgs-mini.*on/.test(d.foc) && d.y === d0.y && await E((k) => document.querySelector(`.cgs-pick[data-k="${k}"]`).getAttribute('aria-checked') === 'true' && document.querySelector('.cgs-name').textContent === CONT_CS_NAMES[k], k), d); }
  await p.keyboard.press('ArrowLeft'); d0 = await dos(); check('arrows turn them too', d0.open && d0.k === 1 && /cgs-mini.*on/.test(d0.foc), d0);
  await p.keyboard.press('Escape'); d0 = await dos(); check('Escape puts it away, the focus back on its button', !d0.open && d0.exp === 'false' && d0.foc === 'cgs-dosb' && !d0.inert && (await sheet()) === 'new', d0);
  await p.click('#cgs-dosb'); await p.click('#cgs-advb'); check('Advanced takes its place', await E(() => document.getElementById('cgs-dos').hidden && !document.getElementById('cgs-adv').hidden && document.getElementById('cgs-dosb').getAttribute('aria-expanded') === 'false'));
  await p.click('#cgs-advx'); await p.click('#cgs-dosb'); await p.click('#cgs-dosx'); d0 = await dos(); check('Done puts the dossier away', !d0.open && !d0.inert && d0.k === 1, d0);

  /* ---- the difficulty */
  await p.focus('.cgs-step[aria-checked="true"]');
  await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowLeft');
  const seen = [];
  for (let k = 0; k < 5; k++) { if (k) await p.keyboard.press('ArrowRight'); seen.push(await E(() => [CGN.diff, document.getElementById('cgs-inc').textContent, document.querySelectorAll('.cgs-step.lit').length, document.querySelector('.cgs-step.on small').textContent.length > 5])); }
  check('five difficulties, each with its line, its income and the steps lit up to it', JSON.stringify(seen) === JSON.stringify([['easy', '×0.8', 1, true], ['medium', '×0.9', 2, true], ['normal', '×1', 3, true], ['hard', '×1.15', 4, true], ['warlord', '×1.3', 5, true]]), seen);
  const rise = await E(() => [...document.querySelectorAll('.cgs-step i')].map((i) => i.getBoundingClientRect().height)); check('the steps rise', rise.every((h, i) => !i || h > rise[i - 1] + 4), rise);

  /* ---- Advanced: every option reaches contNewRun */
  await p.click('#cgs-advb');
  check('Advanced opens as a drawer, the focus in it, the deck under it out of reach', await E(() => !document.getElementById('cgs-adv').hidden && document.getElementById('cgs-adv').contains(document.activeElement) && document.querySelector('.cgs-who').inert));
  await p.keyboard.press('Escape');
  check('Escape closes the drawer first, the focus back on its button', (await sheet()) === 'new' && await E(() => document.getElementById('cgs-adv').hidden && document.activeElement.id === 'cgs-advb' && !document.querySelector('.cgs-who').inert));
  await p.click('#cgs-advb');
  const docs = await E(() => CONT_DOCTRINES.slice(0, 3));
  for (let i = 0; i < 3; i++) await p.selectOption(`[data-doc="${i}"]`, docs[i]);
  await p.click('[data-x="murmur"][data-k="rampant"]'); await p.uncheck('#cg-o-events'); await p.uncheck('#cg-o-cap'); await p.check('#cg-o-iron'); await p.fill('#cg-o-seed', '4242');
  check('the button counts what differs from the usual', (await p.textContent('#cgs-advn')) === '8 changed', await p.textContent('#cgs-advn'));
  await p.click('#cgs-advx');
  await E(() => { const real = contNewRun; window.CALLS = []; window.contNewRun = (o) => { CALLS.push(JSON.parse(JSON.stringify(o))); return real(o); }; });
  await p.click('.cgs-pick[data-k="2"]'); await p.click('.cgs-step[data-k="hard"]');

  /* ---- the start */
  await p.click('.cg-start');
  const st = await E(() => ({ call: CALLS[0], show: !!CGA.show, sheet: CG.sheet, saved: contSlots().list.length, run: CG.run && contSave(CG.run), kept: contSave(contRestore()), again: contSave(contNewRun(CALLS[0])) }));
  check('every choice reaches the run', JSON.stringify(st.call) === JSON.stringify({ seed: 4242, callsign: 2, difficulty: 'hard', doctrines: docs, murmur: 'rampant', events: false, turnCap: false, ironman: true }), st.call);
  check('the run is made and saved before the show, which plays over it', st.show && !st.sheet && st.saved === 1 && st.run === st.kept);
  check('the same choices give the same run', st.run === st.again);
  await p.keyboard.press('Enter');
  const sk = await E(() => ({ show: !!CGA.show, el: !!document.getElementById('cg-show'), fly: !!CGA.fly, save: contSave(CG.run), sheet: CG.sheet, sel: CG.sel === CG.run.sides[0].home, tr: document.getElementById('cg-gl').style.transform, turn: CG.run.turn }));
  check('any key skips it, and does nothing else', !sk.show && !sk.el && !sk.fly && sk.save === st.run && !sk.sheet && sk.sel && !sk.tr && sk.turn === 1, { ...sk, save: 0 });
  check('the top bar wears the callsign and its emblem', await E(() => document.getElementById('cg-cs').textContent === 'VIRIDIAN' && document.getElementById('cg-cs-em').src.includes('viridian-s') && !document.getElementById('screen-contingency').classList.contains('cg-setup')));
  await reopen(0);
  await p.focus('.cg-start'); await p.keyboard.press('Enter'); await p.waitForFunction(() => !CGA.show, null, { timeout: 15000 });
  check('left alone, the show ends by itself on the globe, the bars in, the home picked', await E(() => CG.on && !!CG.run && !CG.sheet && !document.getElementById('cg-show') && !CGA.fly && CGA.lines === 1 && CG.sel === CG.run.sides[0].home && document.querySelector('.cg-top').getBoundingClientRect().top >= 0));
  await reopen(0); await p.click('.cg-start'); await p.mouse.click(1200, 450);
  check('a click skips it too', await E(() => !CGA.show && !document.getElementById('cg-show') && !!CG.run));

  /* ---- Back and Escape */
  await reopen(1);
  check('with a campaign it opens on Campaigns, the focus on Continue', (await sheet()) === 'slots' && await E(() => document.activeElement.dataset.x === 'slot-go'));
  await p.click('[data-x="new-camp"]'); check('New campaign opens from there', (await sheet()) === 'new');
  await p.keyboard.press('Escape'); check('Escape goes back to Campaigns', (await sheet()) === 'slots');
  await p.click('[data-x="new-camp"]'); await p.click('.cgs-back'); check('so does its button', (await sheet()) === 'slots');
  await p.keyboard.press('Escape'); check('Escape from Campaigns leaves', (await sheet()) === 'closed');

  /* ---- the Campaigns screen: 1 and 5, continue, delete, save to file */
  for (const n of [1, 5]) {
    await reopen(n);
    const v = await E(() => { const L = contSlots().list, c = [...document.querySelectorAll('.cg-slot')]; return { n: c.length, ok: c.every((li) => { const x = L.find((y) => y.id === +li.dataset.id), t = li.textContent, g = [...li.querySelectorAll('.cgs-gauge')].map((e) => e.getAttribute('aria-label')); return t.includes(CONT_CS_NAMES[x.cs]) && t.includes(DIFFICULTY[x.diff].label) && t.includes('Ironman') === x.iron && t.includes('Battle under way') === x.playing && t.includes('Last played today') | t.includes('Last played yesterday') && g[0] === `Year T+${x.turn}, of T+31` && g[1] === `${x.held} of 28 territories held` && !!li.querySelector('[data-x="slot-file"]') !== x.iron; }), peek: !!CG.peek, col: CGA.col === CONT_CS_COLORS[contSlots().list[0].cs] }; });
    check(`${n} campaign${n > 1 ? 's' : ''}: a card each, with everything on it; the globe shows the last one's war`, v.n === n && v.ok && v.peek && v.col, v);
  }
  const before = await E(() => contSlots().list.map((x) => localStorage.getItem(contSlotKey(x.id))).join());
  await p.hover('.cg-slot:nth-child(3)');
  check('pointing at a card shows its war and colour, and changes nothing', await E(() => CGA.peekId === contSlots().list[2].id && CG.peek.seed === contSlots().list[2].seed && CGA.col === CONT_CS_COLORS[contSlots().list[2].cs]) && before === await E(() => contSlots().list.map((x) => localStorage.getItem(contSlotKey(x.id))).join()));
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('.cg-slot:nth-child(3) [data-x="slot-file"]')]);
  const file = path.join(require('os').tmpdir(), `terrafall-setup-test-${process.pid}.json`); await dl.saveAs(file);
  check('Save to file saves that campaign', await p.evaluate((t) => { const r = contFromFile(t), run = r && (r.run || r); return !!run && run.seed === 102; }, fs.readFileSync(file, 'utf8')));
  await p.click('.cg-slot:nth-child(2) [data-x="del"]');
  check('Delete asks first, and nothing is gone', await E(() => contSlots().list.length === 5 && /Delete COBALT, T\+6\? It can't be undone/.test(document.querySelector('.cg-slot-ask').textContent) && document.activeElement.dataset.x === 'del-no'));
  await p.click('[data-x="del-no"]'); check('Keep it keeps it', await E(() => contSlots().list.length === 5 && !document.querySelector('.cg-slot-ask')));
  await p.click('.cg-slot:nth-child(3) [data-x="del"]'); await p.click('[data-x="del-yes"]');
  check('Delete deletes that one', await E(() => contSlots().list.length === 4 && !contSlots().list.some((x) => x.seed === 102) && document.querySelectorAll('.cg-slot').length === 4));

  /* ---- the file back in, then Replace */
  const load = async () => { const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('[data-x="load-file"]')]); await fc.setFiles(file); await p.waitForTimeout(400); };
  await load();
  check('Load from file brings it back', await E(() => contSlots().list.length === 5 && contSlots().list.some((x) => x.seed === 102)), await sheet());
  await reopen(5); await p.click('[data-x="new-camp"]');
  check('with every slot taken, New campaign asks which to replace', (await sheet()) === 'replace' && await E(() => document.querySelectorAll('.cg-slot [data-x="replace"]').length === 5));
  await p.keyboard.press('Escape'); check('Escape from there changes nothing', (await sheet()) === 'slots' && await E(() => contSlots().list.length === 5));
  await p.click('[data-x="new-camp"]'); await p.click('.cg-slot:nth-child(4) [data-x="replace"]');
  check('the start says which it replaces, and it is still there till then', (await sheet()) === 'new' && await E(() => /Replaces TYRIAN, T\+2/.test(document.querySelector('.cg-start').textContent) && contSlots().list.some((x) => x.seed === 103)));
  await p.click('.cg-start'); await p.keyboard.press('Escape');
  check('starting replaces that one alone', await E(() => { const L = contSlots().list; return L.length === 5 && !L.some((x) => x.seed === 103) && [100, 101, 102, 104].every((s) => L.some((x) => x.seed === s)) && !!CG.run; }));
  await reopen(5); await p.click('.cg-slot:nth-child(3) [data-x="slot-go"]');
  check('Continue opens that campaign as it was', await E(() => CG.run && CG.run.seed === 102 && CG.run.turn === contSlots().list.find((x) => x.seed === 102).turn && !CGS_SETUP[CG.sheet] && !CG.peek && contSlotActive() === contSlots().list.find((x) => x.seed === 102).id));
  await reopen(1); await p.click('[data-x="del"]'); await p.click('[data-x="del-yes"]');
  check('the last one deleted: on to a new campaign', (await sheet()) === 'new' && await E(() => !contSlots().list.length));
  await E(() => cgSheet('slots'));
  check('Campaigns with none: it says so, with New campaign', await E(() => /No campaigns yet/.test(document.getElementById('cgs-deck').textContent) && !!document.querySelector('[data-x="new-camp"]')));

  /* ---- the layout, screen by screen */
  const sizes = async (q, tag) => {
    const X = (f, a) => q.evaluate(f, a), out = [];
    for (const n of [0, 1, 2, 5]) {
      await X(fill, n); await X(() => { if (CG.on) closeContingency(); openContingency(); if (CG.sheet !== 'slots') cgSheet('slots'); }); await q.waitForTimeout(60); out.push(...(await X(layout)).map((s) => `${n} campaigns: ${s}`));
      if (n === 5) { await q.click('.cg-slot:nth-child(2) [data-x="del"]'); out.push(...(await X(layout)).map((s) => `delete: ${s}`)); await X(() => cgSheet('replace')); await q.waitForTimeout(60); out.push(...(await X(layout)).map((s) => `replace: ${s}`)); }
    }
    await X(fill, 0); await X(() => { closeContingency(); openContingency(); });
    for (let k = 0; k < 4; k++) { await X((k) => cgsPick('cs', k), k); await q.waitForTimeout(60); out.push(...(await X(layout)).map((s) => `${k}: ${s}`)); }
    await X(() => { cgsDrawer(true); for (const a of document.getAnimations()) { try { a.finish(); } catch (e) { /* no end */ } } }); out.push(...(await X(() => { const d = document.getElementById('cgs-adv'), r = d.getBoundingClientRect(), bad = []; if (r.top < 0 || r.bottom > innerHeight || r.right > innerWidth) bad.push('the drawer is off the screen'); if (document.getElementById('screen-contingency').classList.contains('cgs-wide') && d.scrollHeight > d.clientHeight + 1) bad.push('the drawer scrolls'); for (const e of d.querySelectorAll('.cg-row')) if (e.scrollWidth > e.clientWidth + 1) bad.push('a row is cut off: ' + e.textContent.slice(0, 30)); return bad; })).map((s) => 'Advanced: ' + s));
    await X(() => cgsDrawer(false));
    for (let k = 0; k < 4; k++) out.push(...(await X((k) => {
      cgsPick('cs', k); cgsDrawer(true, 'cgs-dos'); for (const a of document.getAnimations()) { try { a.finish(); } catch (e) { /* no end */ } }
      const d = document.getElementById('cgs-dos'), r = d.getBoundingClientRect(), wide = document.getElementById('screen-contingency').classList.contains('cgs-wide'), bad = [];
      if (r.top < 0 || r.bottom > innerHeight || r.right > innerWidth) bad.push('off the screen');
      if (d.scrollWidth > d.clientWidth + 1 || (wide && d.scrollHeight > d.clientHeight + 1)) bad.push('it scrolls');
      if (wide && r.top < document.querySelector('.cgs-head').getBoundingClientRect().bottom - 1) bad.push('over the title');
      for (const e of d.querySelectorAll('.cgs-order, .cgs-plate, .cgs-when, .cgs-mile, h3')) if (e.scrollWidth > e.clientWidth + 1) bad.push('cut off: ' + e.textContent.slice(0, 30));
      cgsDrawer(false); return bad;
    }, k)).map((s) => `dossier ${k}: ${s}`));
    check(`${tag}: nothing cut off, overlapping or out of reach`, !out.length, [...new Set(out)]);
  };
  for (const [w, h] of [[1280, 720], [1600, 900], [1920, 1080]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(150); await sizes(p, `${w} x ${h}`); }
  await p.context().close();

  /* ---- a phone, and motion kept down */
  const ph = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  await sizes(ph, 'a phone');
  await ph.evaluate(fill, 0); await ph.evaluate(() => { closeContingency(); openContingency(); });
  await ph.tap('.cgs-pick[data-k="3"]');
  check('motion kept down: the globe is there at once and stays', await ph.evaluate(async () => { const at = () => [CG.yaw, CG.pitch, CGA.moon].join(), a = at(); await new Promise((r) => setTimeout(r, 400)); return Math.abs(CG.yaw - CGS_VIEW[3].lon * Math.PI / 180) < 1e-6 && CGA.moon === 1 && a === at() && !cgsTurns(); }));
  await ph.tap('.cg-start');
  check('motion kept down: no show, straight to the run', await ph.evaluate(() => !CGA.show && !document.getElementById('cg-show') && !!CG.run && !CG.sheet && CGA.lines === 1));
  check('no page errors', !errs.length, errs);
  fs.rmSync(file, { force: true });
  await b.close(); if (srv) srv.close();
  console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

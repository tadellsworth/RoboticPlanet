#!/usr/bin/env node
// Whatever a host can choose must reach the others: the relay refuses settings that can't be a game's (sane, relay/src/index.js),
// and a guest's page puts what it doesn't know on the usual (mpKnown, js/mpui.js). So nothing of the game's own may be
// caught by either. This walks the host's menu in a browser, as the page has it today: every choice there is under every mode,
// every map type with every Victory and number of colonies, every region, every pair of landing sites, every co-op scenario.
// What the page sends for each, in the lobby and at the start, then goes to the relay's own rooms, run here in Node on the
// stand-in runtime of relay/test, and what comes back to a guest's page. Nothing leaves this computer.
//  - The room takes all of it as it was sent, starts the game with it, and a public game is on the list.
//  - The guest's page has it as it was sent.
//  - The line on the list of open games says what the lobby says: the map, its region, the size, the mode; and both have the
//    Victory, the Teams and the number of colonies the host's own menu shows. Its picture is there.
// A new map, mode or switch in Custom Game is walked through with the rest: nothing to add here.
// Usage: node tools/host-settings-e2e.js [-v]   (about a minute, three on a busy computer; -v: a line for each map on the list)
'use strict';
const path = require('node:path'), fs = require('node:fs');
const { chromium } = require('playwright');
const root = path.join(__dirname, '..');
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

/** In the page: walk the host's menu. Returns every different thing it sent: { t: the message's text, menu: what the menu itself shows (Versus), how }. */
function walk() {
  const M = UI.menu, sent = new Map(), first = JSON.stringify(M), people = (n) => { NET.seats = Array.from({ length: n }, (_, k) => ({ seat: k, name: 'P' + k, on: true, ready: true, v: gameVersion() })); };
  Object.assign(NET, { state: 'lobby', seat: 0, host: 0, code: 'TESTS', caps: ['chat', 'prefs', 'resume', 'kick', 'open'], joined: true, started: false });
  let how = '';
  netRaw = (t) => { if (/^\{"t":"(settings|start)"/.test(t)) { const key = t.replace(/"gid":"[^"]*"/, '').replace(/"seed":\d+/, ''); if (!sent.has(key)) sent.set(key, { t, menu: M.mode === 'versus' && !mpScenOn() ? { vic: menuVictory(), teams: menuTeams(), n: menuPlayers() } : null, how }); } return true; };
  const say = (h, some = [1, 2]) => { how = h; for (const n of some) { people(n); UI.mpCoopOf = {}; UI.mpTeamOf = {}; mpSendSettings(); if (n > 1) mpHostStart(); } people(1); };
  const back = () => { for (const k of Object.keys(M)) delete M[k]; Object.assign(M, JSON.parse(first)); checkMenuSettings(); };
  const off = (b) => b.disabled || b.getAttribute('aria-disabled') === 'true' || !!b.closest('#m-more [hidden]:not(#m-first):not(#m-adv-body)'); // (either step of the page)
  mpOpenSetup(); // (Change settings, in the lobby)
  const modes = [...$('m-mode').children].map((b) => b.dataset.v), n = { controls: 0, maps: 0, scens: 0, sites: 0 };
  const shapes = SHAPE_PRESETS.map((_, k) => k).filter(shapeLive);
  // Every choice of the menu's own, pressed one after another as it stands, under every mode. (What is greyed can't be pressed.)
  for (const mode of modes) {
    back(); showSetupView('first'); syncMenu(); $('m-mode').querySelector(`[data-v="${mode}"]`).click(); say(mode, [1, 2, 3, 4]);
    showSetupView('adv');
    for (const b of document.querySelectorAll('#m-more [id^="m-"] button[role="radio"][data-v]')) {
      if (b.closest('#m-mode') || off(b)) continue;
      const row = b.closest('[id^="m-"]').id;
      b.click(); n.controls++; say(`${mode}, ${row} ${b.dataset.v}`);
    }
    for (const b of document.querySelectorAll('#m-more input[type="checkbox"]')) for (let k = 0; k < 2; k++) if (!off(b)) { b.click(); n.controls++; say(`${mode}, ${b.id} ${b.checked}`); }
    for (const s of document.querySelectorAll('#m-more select')) if (!off(s)) for (const o of [...s.options]) { s.value = o.value; s.onchange && s.onchange(); n.controls++; say(`${mode}, ${s.id || 'a rival'} ${o.value}`); }
  }
  // Every map type (and Random) in Versus and Colony, with every Victory, two to four colonies, Teams and co-op: each as it is
  // left when a map is changed for another, too (a Victory or a number of players this one can't have).
  for (const mode of ['versus', 'colony']) for (const k of ['rnd', ...shapes]) {
    if (k !== 'rnd' && mode === 'versus' && SHAPE_PRESETS[k].world) continue; // (the Global War: above, and below)
    back(); setMenuMode(mode); choosePicked('shape', k); n.maps++;
    const name = `${mode}, ${k === 'rnd' ? 'Random' : SHAPE_PRESETS[k].name}`;
    say(name, [1, 2, 3, 4]);
    if (mode === 'colony') continue;
    for (const v of VICTORY_ORDER) for (const p of [2, 3, 4]) for (const x of ['', 'teams', 'coop']) { if (x === 'teams' && p < 4) continue; Object.assign(M, { victory: v, players: p, teams: x === 'teams' ? 1 : 0, coop: x === 'coop' ? 1 : 0 }); say(`${name}, ${v}, ${p} ${x}`, p === 4 ? [1, 2, 4] : [1, 2]); }
  }
  // Every region, the second one with every first, on the biggest map; every size.
  back(); setMenuMode('versus');
  for (const b of ['rnd', ...BIOME_ORDER.keys()]) {
    choosePicked('biome', b); say('region ' + b);
    for (let s = 0; s < SIZE_PRESETS.length; s++) { M.size.versus = s; for (const q of [null, ...BIOME_ORDER]) { M.biome2 = q; say(`region ${b} and ${q}, size ${s}`, [2]); } }
    M.biome2 = null; M.size.versus = 1;
  }
  // The Global War's landing sites, each end.
  back(); setMenuMode('gwar');
  for (let s = 0; s <= WORLD_STARTS.length; s++) for (const e of [0, 1, -1]) { M.start = s; M.end = e; n.sites++; for (const v of VICTORY_ORDER) { M.victory = v; say(`Global War, sites ${s} end ${e}, ${v}`, [1, 2]); } }
  // Every co-op scenario, either way round, at every level; Horde at every level.
  for (const id of SCEN_ORDER) for (const swap of [false, true]) for (const d of Object.keys(DIFFICULTY)) { back(); Object.assign(M, { scen: id, scenSwap: swap, diff: d }); n.scens++; say(`${SCENARIOS[id].name}, ${d}`); }
  for (const d of Object.keys(DIFFICULTY)) for (const g of ['fixed', 'endless']) { back(); setMenuMode('horde'); Object.assign(M, { diff: d, hgoal: g }); say(`Horde, ${d}, ${g}`, [1, 2, 3, 4]); }
  back(); syncMenu();
  return { sent: [...sent.values()], n, modes, shapes: shapes.map((k) => SHAPE_PRESETS[k].name) };
}

/** In a guest's page: each { text of the settings as the relay sends them, card } as this page has and shows it. */
function guest(list) {
  Object.assign(NET, { state: 'lobby', seat: 1, host: 0, code: 'TESTS', seats: [0, 1].map((k) => ({ seat: k, name: 'P' + k, on: true })) });
  return list.map(({ text, card }) => {
    const st = netSettings(JSON.parse(text)), out = { same: JSON.stringify(st) === text, teams: !!st.teams, n: st.players };
    if (!out.same) { const o = JSON.parse(text); out.diff = Object.keys(o).filter((k) => JSON.stringify(o[k]) !== JSON.stringify(st[k])).map((k) => [k, o[k], st[k]]); }
    if (!card) return out;
    try {
      mpPlanet(st, LOOK_BASE.colors.slice(0, 4)); clearTimeout(UI.mpPvT);
      const w = onlineWords(card), facts = Object.fromEntries([...$('mp-facts').children].map((d) => [d.firstChild.textContent, d.lastChild.textContent]));
      Object.assign(out, { map: w.map, sub: w.sub, mode: w.mode, pic: regionPic(w.biome), thumb: !!w.P || !!card.any, name: $('mp-pl-name').textContent, region: $('mp-pl-sub').textContent, facts });
    } catch (e) { out.error = e.message; }
    return out;
  });
}

(async () => {
  const { roomState, connect } = await import('../relay/test/stand-in.mjs'), { Room } = await import('../relay/src/index.js');
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), errors = [];
  const page = async () => {
    const p = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    p.setDefaultTimeout(240000); p.on('pageerror', (e) => errors.push(e.message));
    await p.addInitScript(() => { window.BOTFALL_NO_SW = true; try { localStorage.setItem('terrafall.graphics', 'saver'); } catch (e) { /* none */ } });
    await p.goto('file://' + path.join(root, 'index.html') + '?relay=ws://127.0.0.1:9', { waitUntil: 'domcontentloaded', timeout: 240000 });
    await p.waitForFunction(() => typeof NET === 'object' && !!NET.onLobby && typeof ON === 'object', null, { timeout: 240000 });
    return p;
  };
  const p = await page(), { sent, n, modes, shapes } = await p.evaluate(walk);
  console.log(`     ${sent.length} different settings: ${modes.join(', ')}; ${n.controls} presses in the menu, ${shapes.length} map types, ${n.sites} landings, ${n.scens} scenarios with their levels`);
  check('the walk saw the whole menu', modes.length >= 4 && n.controls > 200 && shapes.length > 25 && shapes.includes('The Grey Sound') && sent.length > 1000, [modes, n, shapes.length, sent.length]);

  // The relay: a room for each, public, somebody else in it.
  const env = { BOARD: { idFromName: (c) => c, get: () => ({ fetch: async () => ({ json: async () => ({ ok: true }) }) }) } }, refused = [], changed = [], unlisted = [], seen = new Map();
  let made = 0, most = 0;
  const room = async () => { const r = new Room(roomState(), env), q = { v: 'v1' }; const H = await connect(r, { ...q, id: 'h', name: 'Ada', create: '1' }); await connect(r, { ...q, id: 'g', name: 'Bo' }, { ip: '10.0.0.2' }); made++; return [r, H]; };
  for (const s of sent) {
    const m = JSON.parse(s.t), text = JSON.stringify(m.settings), [r, H] = await room();
    most = Math.max(most, text.length);
    if (m.t === 'settings') {
      H.say({ t: 'public', on: true }); H.sayText(s.t);
      if (!r.settings) { refused.push(s.how); continue; }
      const card = { ...r.listing() }; // (as it is when a place is free: two are here)
      if (!card.code) { r.seats[1] = null; Object.assign(card, r.listing()); }
      if (JSON.stringify(H.last('lobby').settings) !== text) changed.push(s.how);
      if (!card.code) unlisted.push(s.how);
      seen.set(text, { ...s, text, card: card.code ? card : null });
    } else {
      // (a game of three or four: the others are there too)
      for (let k = 2; k < Math.max(...m.slots) + 1; k++) await connect(r, { v: 'v1', id: 'g' + k, name: 'P' + k }, { ip: '10.0.0.' + (k + 1) });
      H.sayText(s.t);
      if (!r.started) { refused.push(s.how + ' (start)'); continue; }
      if (JSON.stringify(H.last('start').settings) !== text) changed.push(s.how + ' (start)');
      if (JSON.stringify(m.slots.map((k) => (k >= 0 ? k : null))) !== JSON.stringify(H.last('start').players.map((P) => (P ? P.seat : null)))) changed.push(s.how + ' (places)');
      seen.set(text, { ...s, text, card: null });
    }
  }
  console.log(`     ${made} rooms; the longest settings are ${most} characters`);
  const some = (l) => [l.length, ...l.slice(0, 6)];
  check('the relay refuses none of them', !refused.length, some(refused));
  check('...and passes them on as they were sent', !changed.length, some(changed));
  check('...and each can be a public game, on the list', !unlisted.length, some(unlisted));

  const all = [...seen.values()], g = await page(), got = [];
  for (let k = 0; k < all.length; k += 400) got.push(...await g.evaluate(guest, all.slice(k, k + 400).map(({ text, card }) => ({ text, card }))));
  const bad = (f) => all.map((s, k) => [s, got[k]]).filter(([s, o]) => s.card && !o.error && f(s, o)).map(([s, o]) => [s.how, o.map, o.sub, o.mode, o.name, o.region, (o.facts || {}).Mode, (o.facts || {}).Victory, s.menu]);
  check('a guest\'s page has them as they were sent', got.every((o) => o.same), some(all.map((s, k) => [s.how, got[k].diff]).filter((x) => x[1])));
  check('...and shows each without an error', got.every((o) => !o.error), some(got.filter((o) => o.error).map((o) => o.error)));
  const lists = all.filter((s) => s.card).length;
  check('the list names each map as the lobby does', lists > 500 && !bad((s, o) => o.map !== o.name).length, [lists, ...some(bad((s, o) => o.map !== o.name))]);
  const odd = bad((s, o) => !o.sub.includes(o.region.split(' · ')[0]) || (o.facts.Size && !o.sub.endsWith(o.facts.Size)));
  check('...with its region and size', !odd.length, some(odd));
  const mode = bad((s, o) => { const a = o.mode.split(' · ')[0], b = o.facts.Mode; return b.startsWith('Horde') ? a !== 'Horde, co-op' : a !== b; });
  check('...and its mode', !mode.length, some(mode));
  const say = { capture: 'Capture', domination: 'Domination', uplinks: 'Uplinks', territories: 'Territories' };
  const vics = bad((s, o) => (o.mode.split(' · ')[1] || 'Capture') !== (s.menu ? say[s.menu.vic] : 'Capture'));
  check('...and how it is won, as the host\'s menu has it', !vics.length, some(vics));
  const lob = bad((s, o) => s.menu && o.facts.Victory !== say[s.menu.vic]);
  check('...and so does the lobby', !lob.length, some(lob));
  const n4 = bad((s, o) => s.menu && (o.teams !== s.menu.teams || o.n !== s.menu.n));
  check('Teams, and as many colonies as the host\'s menu has', !n4.length, some(n4));
  const pics = [...new Set(got.map((o) => o.pic).filter(Boolean))], gone = pics.filter((f) => !fs.existsSync(path.join(root, f)));
  check('every line has its picture', pics.length > 10 && !gone.length && !bad((s, o) => !o.pic && !s.card.anyBiome).length && got.every((o, k) => !all[k].card || o.error || o.thumb), [gone, ...some(bad((s, o) => !o.pic && !s.card.anyBiome))]);
  const sea = all.map((s, k) => [s, got[k]]).filter(([s, o]) => s.card && o.map === 'The Grey Sound');
  check('The Grey Sound: the ocean floor, and its own picture', sea.length > 3 && sea.every(([, o]) => /^Ocean floor · /.test(o.sub) && /region-seafloor/.test(o.pic)), sea.slice(0, 3).map(([s, o]) => [s.how, o.map, o.sub, o.pic]));
  if (process.argv.includes('-v')) for (const l of [...new Set(got.filter((o) => o.map).map((o) => `${o.map} | ${o.sub} | ${o.mode} | ${o.pic}`))]) console.log('     ' + l);
  check('no page errors', !errors.length, errors.slice(0, 5));
  await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 4000))]);
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

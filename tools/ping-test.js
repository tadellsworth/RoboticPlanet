// Browser check for multiplayer pings (js/coop.js), with the real relay's room (relay/src/index.js, Room) passing the
// messages between pages: each page is a device, index.html from file://, joined to the room by a stand-in socket, and
// the game started as the host's Start does (the relay's start, then each page's own mpOnStart). The real input paths:
// Alt+click on the map and the minimap, . under the pointer, a long press on the minimap (a touch pointer held 550 ms)
// and the Ping button on the bar.
//  - 2 vs 2, two people on Team A (places 0 and 1), a rival person on Team B (place 2), a computer in place 3: the Ping
//    button shows for the teammates; each way, a ping lands on the other's map (COOP.pings, at the tile, drawn on the
//    minimap too) with a toast; the rival's socket never gets one, nor his page; the rate limit (PING_RATE) holds; the
//    fingerprint (hashState) is the same before and after a ping arrives, and matches across the devices.
//  - The rival in that game (only a computer ally? no: no teammate at all) and a person whose only teammate is a
//    computer ally (2 vs 2: place 0 a person with a computer ally, place 2 a person with one): no Ping button, the keys
//    and Alt+click do nothing, nothing is sent. (The Ally panel's own pings show only on the commander's map.)
//  - 1 vs 1 and a free-for-all (two people, two computers): the same, nothing.
//  - Co-op scenarios: Supply line (side by side, allied colonies) and Holdout together (one colony run by both).
// Usage: node tools/ping-test.js [2v2|ally|free|coop]  (one part only)
'use strict';
const path = require('node:path');
const { chromium } = require('playwright');
const url = 'file://' + path.join(__dirname, '..', 'index.html');
let fails = 0;
const only = process.argv[2], part = (k) => !only || only === k;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** A device's connection to the room (as relay/test/room.test.mjs plays the Worker's WebSocketPair). */
function connect(room, q, out) {
  const L = { message: [], close: [], error: [] }, got = [];
  const server = { accept() {}, send(t) { got.push(JSON.parse(t)); out.push(t); }, close() { for (const f of L.close) f({}); }, addEventListener(k, f) { L[k].push(f); } };
  globalThis.WebSocketPair = function () { return { 0: {}, 1: server }; };
  room.fetch({ url: 'http://relay/room/PINGS?' + new URLSearchParams(q), headers: { get: () => 'websocket' } });
  return { got, sayText: (t) => { for (const f of L.message) f({ data: t }); }, say: (m) => { for (const f of L.message) f({ data: JSON.stringify(m) }); }, marks: () => got.filter((m) => m.t === 'mark') };
}

/** A game of `people` pages through one room; `start(page0)` gives { settings, slots } as the host's Start would. */
async function game(browser, Room, people, start) {
  const room = new Room({}, {}), devs = [];
  for (let k = 0; k < people; k++) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage(), d = { k, ctx, page, q: [], errors: [] };
    page.on('pageerror', (e) => { if (!/setPointerCapture|Tainted canvases/.test(e.message)) d.errors.push(e.message); }); // (a synthetic touch pointer isn't a live one; file:// taints canvas exports)
    await page.addInitScript(() => { window.BOTFALL_NO_SW = true; });
    await page.exposeFunction('__up', (t) => d.conn.sayText(t));
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'), null, { timeout: 60000 });
    await page.evaluate(() => {
      NET.ws = { readyState: 1, send: (t) => window.__up(t), close() {} };
      NET.onLobby = null; NET.onChat = null; NET.onLink = null; NET.fresh = false;
      NET.onStart = (m) => mpOnStart(m);
      // (every ping shown, kept here too: COOP.pings forgets one after COOP_PING_MS)
      const t0 = toast;
      toast = function (text) { (window.__toasts = window.__toasts || []).push(String(text)); return t0.apply(this, arguments); };
      const add = coopAddPing;
      coopAddPing = function (x, y, q) { (window.__got = window.__got || []).push({ x, y, q }); return add.apply(this, arguments); };
    });
    d.conn = connect(room, { id: 'dev' + k, name: ['Ada', 'Bo', 'Cy'][k], ...(k ? {} : { create: '1' }) }, d.q);
    devs.push(d);
  }
  // Messages from the room to each page, in order, through the page's own netIn. A ping (mark) arriving is wrapped in
  // two fingerprints: it must not touch the game.
  let flushing = true;
  const flush = async () => {
    while (flushing) {
      for (const d of devs) {
        if (!d.q.length) continue;
        const batch = d.q.splice(0);
        await d.page.evaluate((batch) => {
          for (const t of batch) {
            try {
              if (t.includes('"mark"') && MP.on) { const h0 = hashState(); netIn(t); if (hashState() !== h0) window.__hashMoved = (window.__hashMoved || 0) + 1; } else netIn(t);
            } catch (e) { (window.__inErr = window.__inErr || []).push(String(e && e.stack || e).slice(0, 300)); }
          }
        }, batch).catch((e) => { if (flushing) d.errors.push('delivery: ' + e.message); });
      }
      await wait(15);
    }
  };
  const pump = flush();
  await wait(300);
  const { settings, slots } = typeof start === 'function' ? await devs[0].page.evaluate(start) : start;
  devs[0].conn.say({ t: 'start', settings, slots });
  for (const d of devs) await d.page.waitForFunction(() => UI.inGame && MP.on && MP.turn > MP.t0 + 3, null, { timeout: 60000 });
  for (const d of devs) await d.page.evaluate(() => { const b = document.getElementById('briefing'); if (b && !b.hidden) b.click(); });
  await wait(500);
  return { devs, close: async () => { flushing = false; await pump; for (const d of devs) await d.ctx.close(); } };
}

const versus = (players, teams) => ({
  settings: { mode: 'versus', coop: [], seed: 4242, diff: 'normal', size: 1, rough: 1, rich: 1, shape: 0, biome: 'desert', players, style: 0, styles: [0, 0, 0, 0], nuke: false, mega: false, upWin: false, events: false, bloomTide: false, victory: 'capture', murmur: 'off', scars: 'off', teams: !!teams, teamOf: teams || null, mods: [] },
  slots: null,
});
const scenario = (id) => new Function(`return (() => {
  const def = SCENARIOS['${id}'];
  const settings = { mode: def.mode, coop: [], scen: { id: '${id}', swap: false }, seed: def.seed, diff: 'normal', size: def.size, rough: def.rough, rich: def.rich, shape: def.shape, biome: def.biome,
    players: def.players, style: 0, styles: [0, 0, 0, 0], nuke: false, mega: true, upWin: false, events: false, victory: 'capture', murmur: def.murmur, scars: 'off', teams: false, teamOf: null, mods: [] };
  let slots;
  if (def.crew) { const cols = playerCount(settings.mode, settings.shape); slots = [0]; while (slots.length < cols) slots.push(-1); slots.push(1); Object.assign(settings, { coop: [1], cols, coopCol: 0, slotsN: slots.length }); }
  else { slots = [0, 1]; while (slots.length < settings.players) slots.push(-1); }
  return { settings, slots };
})()`);

/** What a page shows of pings: the button, its pings (from whom, where), and how many it has sent. */
const look = (d) => d.page.evaluate(() => ({ btn: !document.getElementById('btn-ping').hidden, on: pingOn(), mates: mpTeammates(), me: MP.me, pings: (window.__got || []).map((p) => ({ q: p.q, x: p.x, y: p.y })), live: COOP.pings.length, sent: (COOP.sent || []).length, hashMoved: window.__hashMoved || 0, inErr: window.__inErr || [], toasts: window.__toasts || [] }));
const reset = (devs) => Promise.all(devs.map((d) => d.page.evaluate(() => { COOP.pings.length = 0; COOP.sent = []; window.__hashMoved = 0; window.__got = []; window.__toasts = []; })));
const marksTo = (d) => d.conn.marks().length;
/** A spot on the map canvas (client px) and the tile under it. */
const mapSpot = (d, fx, fy) => d.page.evaluate(([fx, fy]) => { const r = document.getElementById('game').getBoundingClientRect(), cx = r.left + r.width * fx, cy = r.top + r.height * fy, w = screenToWorld(cx - r.left, cy - r.top); return { cx, cy, x: w.x, y: w.y }; }, [fx, fy]);
const miniSpot = (d, fx, fy) => d.page.evaluate(([fx, fy]) => { const r = document.getElementById('mm-canvas').getBoundingClientRect(); const cx = r.left + r.width * fx, cy = r.top + r.height * fy, top = document.elementFromPoint(cx, cy); return { cx, cy, x: fx * S.W, y: fy * S.H, top: top ? top.id || top.className || top.tagName : '' }; }, [fx, fy]);
const near = (p, s) => p && Math.abs(p.x - s.x) < 0.6 && Math.abs(p.y - s.y) < 0.6;

/** Every input path, from page `a`; returns where each ping was meant to land. */
async function pingAll(a) {
  const want = [];
  // Alt+click on the map.
  let s = await mapSpot(a, 0.4, 0.45);
  await a.page.keyboard.down('Alt'); await a.page.mouse.click(s.cx, s.cy); await a.page.keyboard.up('Alt');
  want.push({ how: 'Alt+click on the map', ...s });
  // . under the pointer.
  s = await mapSpot(a, 0.6, 0.55);
  await a.page.mouse.move(s.cx, s.cy); await wait(50); await a.page.keyboard.press('.');
  want.push({ how: '. under the pointer', ...s });
  await wait(5200); // (PING_RATE: three in five seconds)
  // Alt+click on the minimap.
  s = await miniSpot(a, 0.3, 0.7);
  await a.page.keyboard.down('Alt'); await a.page.mouse.click(s.cx, s.cy); await a.page.keyboard.up('Alt');
  want.push({ how: 'Alt+click on the minimap', ...s });
  // A long press on the minimap (a touch pointer held past 550 ms).
  s = await miniSpot(a, 0.7, 0.3);
  await a.page.evaluate(([x, y]) => { document.getElementById('mm-canvas').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', pointerId: 7, clientX: x, clientY: y, isPrimary: true })); }, [s.cx, s.cy]);
  await a.page.waitForFunction(() => !P3.lp, null, { timeout: 5000 }).catch(() => {});
  await a.page.evaluate(([x, y]) => { window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'touch', pointerId: 7, clientX: x, clientY: y })); }, [s.cx, s.cy]);
  want.push({ how: 'a long press on the minimap', ...s });
  // The Ping button: the middle of the view.
  const cam = await a.page.evaluate(() => ({ x: clamp(R.cam.x, 0, S.W), y: clamp(R.cam.y, 0, S.H) }));
  await a.page.click('#btn-ping');
  want.push({ how: 'the Ping button', ...cam });
  return want;
}

/** No pings from this page by any path: nothing on its map, nothing sent, no toast about it. */
async function inert(label, d, others) {
  const before = others.map(marksTo);
  const L = await look(d);
  check(`${label}: no Ping button, pingOn false`, !L.btn && !L.on, L);
  const s = await mapSpot(d, 0.5, 0.5), m = await miniSpot(d, 0.5, 0.5);
  await d.page.keyboard.down('Alt'); await d.page.mouse.click(s.cx, s.cy); await d.page.keyboard.up('Alt');
  await d.page.mouse.move(s.cx, s.cy); await d.page.keyboard.press('.');
  await d.page.keyboard.down('Alt'); await d.page.mouse.click(m.cx, m.cy); await d.page.keyboard.up('Alt');
  await d.page.evaluate(([x, y]) => { document.getElementById('mm-canvas').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', pointerId: 9, clientX: x, clientY: y })); }, [m.cx, m.cy]);
  await wait(700);
  await d.page.evaluate(() => { window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'touch', pointerId: 9 })); coopPingHere(false); });
  await wait(300);
  const A = await look(d);
  check(`${label}: Alt+click, ., the long press and coopPingHere do nothing (no ping, none sent, no ping toast)`, !A.pings.length && !A.sent && !A.toasts.some((t) => /ping/i.test(t)), A);
  check(`${label}: nobody's socket got a ping`, others.every((o, i) => marksTo(o) === before[i]), others.map(marksTo));
}

(async () => {
  const { Room } = await import('../relay/src/index.js');
  globalThis.Response = class { constructor(body, o) { this.status = o && o.status; } };
  const browser = await chromium.launch();

  // ---- 2 vs 2: Ada and Bo on Team A (places 0, 1), Cy on Team B (place 2), a computer in place 3.
  if (part('2v2')) {
    const g = await game(browser, Room, 3, versus(4, { 0: 0, 1: 0, 2: 1 }));
    const [A, B, C] = g.devs;
    const la = await look(A), lb = await look(B), lc = await look(C);
    check('2v2: the teammates see the Ping button, the rival not', la.btn && lb.btn && !lc.btn, { la, lb, lc });
    check('2v2: teammates are each other (mpTeammates)', JSON.stringify(la.mates) === '[1]' && JSON.stringify(lb.mates) === '[0]' && !lc.mates.length, { a: la.mates, b: lb.mates, c: lc.mates });
    for (const [a, b] of [[A, B], [B, A]]) {
      await reset(g.devs);
      const c0 = marksTo(C), want = await pingAll(a);
      await wait(400);
      const La = await look(a), Lb = await look(b), Lc = await look(C);
      const tag = `2v2 ${a.k ? 'Bo' : 'Ada'} → ${b.k ? 'Bo' : 'Ada'}`;
      for (const w of want) {
        const got = Lb.pings.find((p) => p.q === a.k && near(p, w));
        check(`${tag}: ${w.how} lands on the teammate's map at the tile (${Math.floor(w.x)}, ${Math.floor(w.y)})`, !!got, { w, pings: Lb.pings });
        check(`${tag}: ${w.how} shows on the sender's own map`, La.pings.some((p) => p.q === a.k && near(p, w)), { w, pings: La.pings });
      }
      check(`${tag}: a toast names who pinged`, Lb.toasts.some((t) => /pinged a spot/.test(t)), Lb.toasts);
      check(`${tag}: the rival's socket got none, his map shows none`, marksTo(C) === c0 && !Lc.pings.length, { marks: marksTo(C) - c0, pings: Lc.pings });
      check(`${tag}: the game's fingerprint unmoved by pings arriving`, !Lb.hashMoved, Lb.hashMoved);
    }
    // The minimap draws them (coopMiniLayer): a pixel of the ping's colour where one is.
    // The minimap draws them (drawCoopMini): an arc at the ping's spot, in the pinger's colour.
    const drawn = await B.page.evaluate(() => new Promise((r) => {
      COOP.pings.length = 0; COOP.pings.push({ x: S.W / 2, y: S.H / 2, q: 0, t0: performance.now() });
      const f = drawCoopMini, arcs = [];
      drawCoopMini = function (ctx, sx, sy) { const arc = ctx.arc; ctx.arc = function (x, y, rad) { arcs.push({ x: x / sx, y: y / sy, col: ctx.strokeStyle }); return arc.apply(this, arguments); }; try { return f.apply(this, arguments); } finally { ctx.arc = arc; } };
      setTimeout(() => { drawCoopMini = f; r({ arcs: arcs.slice(0, 3), W: S.W, H: S.H, col: pingColor(0) }); }, 1500);
    }));
    check('2v2: the minimap draws the ping at its spot, in the pinger\'s colony colour', drawn.arcs.some((a) => Math.abs(a.x - drawn.W / 2) < 0.6 && Math.abs(a.y - drawn.H / 2) < 0.6 && a.col.toLowerCase() === drawn.col.toLowerCase()), drawn);
    // Rate limit: four at once, three go.
    await reset(g.devs);
    const b0 = marksTo(B), c0 = marksTo(C);
    const sent = await A.page.evaluate(() => [coopPing(10, 10), coopPing(11, 11), coopPing(12, 12), coopPing(13, 13)]);
    await wait(400);
    const Lr = await look(A);
    check('2v2: the rate limit holds (3 per 5 s; the 4th asks to wait)', JSON.stringify(sent) === '[true,true,true,false]' && marksTo(B) - b0 === 3 && marksTo(C) === c0 && Lr.toasts.some((t) => /Easy on the pings/.test(t)), { sent, toB: marksTo(B) - b0, toC: marksTo(C) - c0 });
    // The relay would never send a rival's ping on, but a page must not take one either.
    const fake = await C.page.evaluate(() => mpTeammates());
    await B.page.evaluate(() => { coopPeer({ t: 'mark', p: 2, x: 5, y: 5 }); });
    check('2v2: a ping claiming to be from the rival is dropped', !(await look(B)).pings.some((p) => p.q === 2), fake);
    check('2v2: pings show on the map while fresh (COOP.pings)', (await look(B)).live > 0);
    await inert('2v2, the rival with no teammate', C, [A, B]);
    const h = await Promise.all(g.devs.map((d) => d.page.evaluate(() => { const T = MP.turn; return { T, tick: S.tick }; })));
    const errs = g.devs.flatMap((d) => d.errors).concat(...(await Promise.all(g.devs.map(look))).map((L) => L.inErr));
    check('2v2: no desyncs, no page errors', (await Promise.all(g.devs.map((d) => d.page.evaluate(() => MP.desyncs)))).every((x) => !x) && !errs.length, { errs, h });
    await g.close();
  }

  // ---- 2 vs 2 where each person's only teammate is a computer ally (places 0 and 2 people, 1 and 3 computers).
  if (part('ally')) {
    const g = await game(browser, Room, 2, (() => {
      const s = { mode: 'versus', coop: [], seed: 4243, diff: 'normal', size: 1, rough: 1, rich: 1, shape: 0, biome: 'desert', players: 4, style: 0, styles: [0, 0, 0, 0], nuke: false, mega: false, upWin: false, events: false, bloomTide: false, victory: 'capture', murmur: 'off', scars: 'off', teams: true, teamOf: { 0: 0, 1: 1 }, mods: [] };
      return { settings: s, slots: [0, -1, 1, -1] };
    })());
    const [A, B] = g.devs;
    const ally = await A.page.evaluate(() => ({ ME, ally: allies(ME, 1), allyBtn: !document.getElementById('btn-ally').hidden }));
    check('computer ally only: the ally is on my team (and its own Ally button shows)', ally.ally, ally);
    await inert('computer ally only (Ada)', A, [B]);
    await inert('computer ally only (Bo)', B, [A]);
    await g.close();
  }

  // ---- 1 vs 1 and a free-for-all (two people, two computers).
  for (const [label, players] of part('free') ? [['1v1', 2], ['free-for-all', 4]] : []) {
    const g = await game(browser, Room, 2, versus(players, null));
    const [A, B] = g.devs;
    await inert(`${label} (Ada)`, A, [B]);
    await inert(`${label} (Bo)`, B, [A]);
    check(`${label}: no page errors`, !g.devs.flatMap((d) => d.errors).length, g.devs.flatMap((d) => d.errors));
    await g.close();
  }

  // ---- Co-op scenarios: side by side (Supply line) and one colony run by both (Holdout together).
  for (const id of part('coop') ? ['supply', 'holdout'] : []) {
    const g = await game(browser, Room, 2, scenario(id));
    const [A, B] = g.devs;
    const la = await look(A), lb = await look(B);
    check(`${id}: both see the Ping button`, la.btn && lb.btn, { la, lb });
    for (const [a, b] of [[A, B], [B, A]]) {
      await reset(g.devs);
      const s = await mapSpot(a, 0.45, 0.5);
      await a.page.mouse.move(s.cx, s.cy); await wait(50); await a.page.keyboard.press('.');
      const m = await miniSpot(a, 0.5, 0.5);
      await a.page.evaluate(() => { window.__pl = []; const pa = pingAtEvent; pingAtEvent = function (e, mini) { const r = pa.apply(this, arguments); window.__pl.push({ mini, r, x: e.clientX, y: e.clientY, sent: COOP.sent.length, on: pingOn() }); return r; }; });
      await a.page.keyboard.down('Alt'); await a.page.mouse.click(m.cx, m.cy); await a.page.keyboard.up('Alt');
      await wait(400);
      m.mine = (await look(a)).pings; m.log = await a.page.evaluate(() => window.__pl);
      const Lb = await look(b);
      check(`${id} ${a.k ? 'Bo' : 'Ada'} → ${b.k ? 'Bo' : 'Ada'}: . and Alt+click on the minimap land at the tile`, Lb.pings.some((p) => near(p, s)) && Lb.pings.some((p) => near(p, m)) && !Lb.hashMoved, { s, m, pings: Lb.pings });
    }
    check(`${id}: no page errors`, !g.devs.flatMap((d) => d.errors).length, g.devs.flatMap((d) => d.errors));
    await g.close();
  }

  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'all passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

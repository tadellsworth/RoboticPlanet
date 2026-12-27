// Contingency's special units on screen (js/contingency-units-ui.js), in a browser: each callsign's Foundry block with its
// Build, Cancel and Show buttons, the button beside the cards, the selection bar and the unit's panel, and all four at work
// drawn by day and by night with no error. About 40 s.
// Usage: node tools/contingency-units-e2e.js [url] [<folder for pictures>]   (no url, or '-': it serves the repository itself)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), pics = process.argv[3];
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

/** In the page: a battle for Redwash as the callsign whose unit this is, a clearing between the bases, a Foundry by yours; the clock stopped (go(s) runs it). */
function stage(unit) {
  const cs = CONT_UNITS[unit].cs, them = cs === 1 ? 0 : 1, run = contNewRun({ seed: 11, callsign: cs, difficulty: 'normal' }), at = CONT_MAP.ix.redwash, side = run.sides.findIndex((s) => s.cs === them);
  run.groups = [{ id: 1, side: 0, at, stars: 2, xp: 0 }, { id: 2, side, at, stars: 2, xp: 0 }]; Object.assign(run.t[at], { owner: side, fort: 0, murmur: 0, res: null });
  const b = contNewBattle(run, at, 'assault', [0, side], side, { 0: [1], [side]: [2] }, {}); run.battles = [b]; run.phase = 'battles';
  contHideGlobe(); contBegin(run, b, contBattleOptions(run, b));
  for (const e of document.querySelectorAll('.screen')) e.hidden = true;
  UI.paused = true; for (const P of S.players) P.ai = false;
  const A = getE(S.players[0].lander), B = getE(S.players[1].lander), cx = Math.round((A.x + B.x) / 2), cy = Math.round((A.y + B.y) / 2);
  for (let j = -9; j <= 9; j++) for (let i = -13; i <= 13; i++) { const t = tIdx(cx + i, cy + j); if (S.bAt[t]) continue; S.terrain[t] = T_GROUND; S.elev[t] = 0; S.ramp[t] = 0; S.res[t] = 0; S.amt[t] = 0; }
  S.netVer++; for (const u of S.bots) { u.inside = 0; killBot(u, true); } S.bots = S.bots.filter((u) => !u.dead); S.critters = []; S.contingency.waves = [0, 0];
  window.go = (s) => { for (let k = 0; k < Math.round(s / SIM_STEP); k++) simStep(SIM_STEP); };
  window.put = (p, k, x, y) => { const u = addBot(p, k, Math.floor(x), Math.floor(y)); u.x = x; u.y = y; u.inside = 0; u.task = { type: 'stand', i: Math.floor(x), j: Math.floor(y) }; return u; };
  window.at = { cx, cy }; let F = null;
  for (let r = 3; r < 14 && !F; r++) for (let j = -r; j <= r && !F; j++) for (let i = -r; i <= r && !F; i++) { const x = A.x + i, y = A.y + j, t = inMap(x, y) ? tIdx(x, y) : -1; if (t >= 0 && S.terrain[t] === T_GROUND && !S.bAt[t] && !S.res[t] && !S.road[t]) { F = addBuilding(0, 'foundry', x, y, true); F.built = true; } }
  window.F = F; centerOn(F.x, F.y);
}

(async () => {
  const srv = !process.argv[2] || process.argv[2] === '-' ? await serve() : null, URL = srv ? `http://127.0.0.1:${srv.address().port}/` : process.argv[2];
  const b = await chromium.launch();
  const one = async (unit) => {
    const errs = [], c = await b.newContext({ viewport: { width: 1440, height: 860 } }); await c.addInitScript(() => { window.BOTFALL_NO_SW = true; });
    const p = await c.newPage(); p.on('pageerror', (e) => errs.push(String(e.stack).slice(0, 300))); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
    const pic = async (n) => { if (pics) await p.screenshot({ path: `${pics}/${unit}-${n}.png` }); }, txt = (id) => p.evaluate((i) => { const e = document.getElementById(i); return e ? e.textContent : null; }, id), wait = (ms = 450) => p.waitForTimeout(ms);
    await p.goto(URL); await p.waitForFunction(() => typeof contUnitBlock === 'function' && typeof S !== 'undefined' && !!S, null, { timeout: 20000 });
    await p.evaluate(stage, unit); const name = await p.evaluate((k) => BOTS[k].name, unit);
    await p.evaluate(() => openBuildingSheet(F)); await wait();
    check(`${name}: its block on the Bot Foundry's panel, and "build it" beside the cards`, await txt('sh-cu-b') === 'Build it' && await txt('sh-cu') === '5 Alloy and 5 Chips. 2 to build this battle' && await txt('cg-bar-unit') === `${name} build it`, [await txt('sh-cu-b'), await txt('sh-cu'), await txt('cg-bar-unit')]);
    check('none of the four in the ordinary order list', await p.evaluate(() => !/Quartermaster|Crucible|Rainmaker|Landing Beacon/.test(document.getElementById('sh-orders').textContent)));
    await pic('foundry');
    await p.click('#sh-cu-b'); await wait();
    check('ordered: it says so, and can be cancelled', await p.evaluate((k) => F.orders && F.orders[k] === 1, unit) && await txt('sh-cu-b') === 'Cancel' && await txt('sh-cu') === 'Being built: part 1 of 5' && / being built$/.test(await txt('cg-bar-unit')), [await txt('sh-cu-b'), await txt('sh-cu'), await txt('cg-bar-unit')]);
    await p.evaluate(() => { F.orders.warbot = 9; F.omode = undefined; F.rr = foundryList(F).indexOf('warbot'); }); await wait();
    const waits = [await txt('sh-cu'), await txt('cg-bar-unit')]; await p.evaluate(() => { F.omode = 'first'; }); await wait();
    check('behind warbots taking turns it is "ordered"; with Top of the list first it is built first', waits[0] === 'Ordered: waiting its turn' && / ordered$/.test(waits[1]) && / being built$/.test(await txt('cg-bar-unit')), [waits, await txt('sh-cu'), await txt('cg-bar-unit')]);
    await p.evaluate(() => { delete F.orders.warbot; F.omode = undefined; }); await wait();
    await p.click('#sh-cu-b'); await wait(); const off = await p.evaluate(() => !F.orders || !hasOrders(F)); await p.click('#sh-cu-b'); await wait();
    check('cancelled and ordered again', off && await txt('sh-cu-b') === 'Cancel');
    await p.evaluate(() => { for (let n = 0; n < 4; n++) put(0, 'warbot', at.cx - 3.5 + n * 0.9, at.cy - 1.2); spawnFromFoundry(F); contBattleCheck(); }); await wait();
    check('built: Show it, and one more this battle', await txt('sh-cu-b') === 'Show it' && /^In the field\. 1 more/.test(await txt('sh-cu')), [await txt('sh-cu-b'), await txt('sh-cu')]);
    await p.click('#cg-bar-unit button'); await wait();
    const panel = await p.evaluate(() => document.getElementById('sheet-body').innerText);
    check('its button opens it, selected, with its own rows', await p.evaluate(() => UI.sel.length === 1 && UI.sel[0] === contUnitLive(0).id) && /built this battle\s*1 of 2/i.test(panel) && /Waiting|Keeping behind 4/.test(panel), panel.slice(0, 500));
    check('no rank on its panel, and the clock stands clear of the selection box', !/experience to/.test(panel) && await p.evaluate(() => document.getElementById('cg-bar').getBoundingClientRect().left >= document.getElementById('selbar').getBoundingClientRect().right));
    check('the selection bar says how it goes', /stays behind your army by itself/.test(await p.evaluate(() => document.querySelector('.sel-mouse').textContent)));
    // at work, by day and by night
    for (const tod of ['day', 'night']) {
      await p.evaluate(([unit, tod]) => {
        setTodMode(tod); closeSheet(); const u = contUnitLive(0), { cx, cy } = at; u.x = cx - 2; u.y = cy + 0.5; u.task = { type: 'stand', i: cx - 2, j: cy };
        for (let n = 0; n < 6; n++) { const v = put(1, 'warbot', cx + 1.4 + 0.5 * (n % 3), cy + 0.2 + 0.4 * Math.floor(n / 3)); v.ammo = 0; v.cd = 1e9; v.hp = 1; }
        R.cam.x = cx; R.cam.y = cy; R.cam.z = 70; clampCam(); go(unit === 'landbeacon' ? 21 : 0.3);
      }, [unit, tod]);
      for (let k = 0; k < 4; k++) { await wait(130); if (k === 1) await pic(tod); await p.evaluate((s) => go(s), unit === 'crucible' ? 0.9 : 0.25); }
    }
    check(`${name} at work, day and night: no errors`, !errs.length && await p.evaluate((k) => !!driveFrame(contUnitLive(0))), errs);
    await c.close();
  };
  await Promise.all([one('quartermaster'), one('crucible')]); await Promise.all([one('rainmaker'), one('landbeacon')]);
  await b.close(); if (srv) srv.close();
  console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('stopped: ' + e.message.slice(0, 500)); process.exit(1); });

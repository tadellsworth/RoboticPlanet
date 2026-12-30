// The hidden menu's Knocked-out rivals and Rival truce in a browser, with real clicks:
//   python3 -m http.server 9918 --bind 127.0.0.1 &   NODE_PATH=/opt/node-tools/node_modules node tools/comeback-e2e.js [picture folder]
const { chromium } = require('playwright'), fs = require('node:fs'), path = require('node:path');
const out = process.argv[2]; if (out) fs.mkdirSync(out, { recursive: true });
let fails = 0; const check = (n, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1400, height: 950 }, deviceScaleFactor: 2 }), errs = [];
  p.on('pageerror', (e) => errs.push(e.stack));
  await p.addInitScript(() => { window.BOTFALL_NO_SW = true; });
  await p.goto((process.env.URL || 'http://127.0.0.1:9918/index.html') + '?relay=ws://127.0.0.1:1');
  await p.waitForFunction(() => typeof newGame === 'function' && typeof UI === 'object' && document.getElementById('m-movebase'));
  await p.evaluate(() => startNewGame({ shape: 0, seed: 7, size: 3, rough: 1, rich: 2, players: 4, mode: 'versus', difficulty: 'normal', murmur: 'off', caves: true }));
  await p.waitForTimeout(8000);
  await p.evaluate(() => {
    document.querySelectorAll('.screen').forEach((s) => { s.hidden = true; }); S.paused = false;
    for (let k = 0; k < 30 * 240; k++) simStep(SIM_STEP);
    for (const q of [1, 3]) { const L = getE(S.players[q].lander); L.owner = 2; eliminate(q, 2); }
    const L = getE(S.players[2].lander); L.owner = 0; eliminate(2, 0); // (the last of them: a win)
  });
  await p.waitForTimeout(1500);
  const won = await p.evaluate(() => S.winner);
  await p.evaluate(() => keepPlaying()); await p.waitForTimeout(1200);
  check('won, and played on', won === 0 && await p.evaluate(() => S.winner === -1 && S.endless), won);
  await p.keyboard.press('`'); await p.waitForTimeout(500);
  const seen = await p.evaluate(() => ({ rows: document.querySelectorAll('#bo-body [data-back]').length, truce: !!document.getElementById('bo-truce'), open: !document.getElementById('screen-boost').hidden, wide: document.querySelector('#screen-boost .card').scrollWidth <= document.querySelector('#screen-boost .card').clientWidth + 1 }));
  check('the three fallen rivals and All of them are there, and the truce', seen.open && seen.rows === 4 && seen.truce && seen.wide, seen);
  if (out) await p.screenshot({ path: path.join(out, 'boosts.png') });
  await p.click('#bo-body [data-back="1"] [data-how="land"]'); await p.click('#bo-body [data-back="2"] [data-how="take"]'); await p.waitForTimeout(200);
  const one = await p.evaluate(() => [S.players.map((P) => !!P.out), document.getElementById('bo-msg').textContent, document.querySelectorAll('#bo-body [data-back]').length]);
  check('one lands afresh, one takes its colony back; one is left', !one[0][1] && !one[0][2] && one[0][3] && one[2] === 1, one);
  await p.click('#bo-truce'); await p.waitForTimeout(200);
  if (out) await p.screenshot({ path: path.join(out, 'after.png') });
  check('the truce is on, and nothing counts toward records', await p.evaluate(() => !foes(1, 2) && foes(1, 0) && metaAssisted() && /End/.test(document.getElementById('bo-truce').textContent)));
  await p.evaluate(() => closeBoost()); await p.waitForTimeout(300);
  check('it plays on', await p.evaluate(() => { for (let k = 0; k < 30 * 30; k++) simStep(SIM_STEP); return S.winner === -1 && !S.players[1].out; }));
  check('no errors on the page', !errs.length, errs);
  await b.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();

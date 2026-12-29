// Sign in with Google, end to end on this computer: the real relay under `wrangler dev` (relay/, with its Durable
// Objects), the game in a browser (two "devices": two browser profiles), and Google played here. Google's sign-in
// script isn't loaded: a stand-in for google.accounts.id draws a button that hands the game an ID token signed by a key
// made here, and the relay is pointed at this key's public half (GOOGLE_CERTS_URL) instead of Google's.
// Usage: node tools/account-e2e.js [outDir]   (needs npx wrangler, playwright; ports 8791-8793 free, or E2E_PORT=<base>)
const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { webcrypto: crypto } = require('crypto');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = path.resolve(process.argv[2] || '.'); // (whole: the relay runs in relay/, and would write its files there)
const P0 = +process.env.E2E_PORT || 8791, WEB = P0, RELAY = P0 + 1, CERTS = P0 + 2; // (E2E_PORT: another base port when 8791-8793 are taken)
const CLIENT_ID = '108641087540-22v6g1t3jd0dd30dkpdtj3a5sem12if4.apps.googleusercontent.com';
let fails = 0;
const check = (n, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : '  ' + JSON.stringify(x ?? ''))); if (!ok) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const kp = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const pub = await crypto.subtle.exportKey('jwk', kp.publicKey);
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const token = async (sub, name) => {
    const t = Math.floor(Date.now() / 1000), head = enc({ alg: 'RS256', kid: 'e2e' }) + '.' + enc({ iss: 'https://accounts.google.com', aud: CLIENT_ID, sub, given_name: name, email: 'x@example.com', iat: t, exp: t + 3600 });
    return head + '.' + Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', kp.privateKey, Buffer.from(head))).toString('base64url');
  };
  // Google's keys, played.
  const certs = http.createServer((q, r) => { r.setHeader('content-type', 'application/json'); r.end(JSON.stringify({ keys: [{ ...pub, kid: 'e2e', alg: 'RS256' }] })); }).listen(CERTS, '127.0.0.1');
  // The game, as a static site.
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
  const web = http.createServer((q, r) => {
    let p = decodeURIComponent(q.url.split('?')[0]);
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, path.normalize(p));
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; r.end(); return; }
    r.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream');
    fs.createReadStream(f).pipe(r);
  }).listen(WEB, '127.0.0.1');
  // The relay.
  const persist = path.join(OUT, 'wrangler-state');
  fs.rmSync(persist, { recursive: true, force: true });
  const wr = spawn('npx', ['--yes', 'wrangler@4.40.0', 'dev', '--port', String(RELAY), '--ip', '127.0.0.1', '--persist-to', persist, '--var', `GOOGLE_CERTS_URL:http://127.0.0.1:${CERTS}/certs`], { cwd: path.join(ROOT, 'relay'), detached: true, env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' } });
  let log = '';
  wr.stdout.on('data', (d) => { log += d; });
  wr.stderr.on('data', (d) => { log += d; });
  let up = false;
  for (let i = 0; i < 120 && !up; i++) { await sleep(1000); try { up = (await (await fetch(`http://127.0.0.1:${RELAY}/`)).text()).includes('relay: ok'); } catch (e) { /* not yet */ } }
  check('wrangler dev runs the relay', up, log.slice(-800));
  const done = async () => { try { process.kill(-wr.pid, 'SIGINT'); } catch (e) { /* it has stopped */ } certs.close(); web.close(); await sleep(500); fs.rmSync(persist, { recursive: true, force: true }); };
  if (!up) { await done(); process.exit(1); }
  process.on('uncaughtException', async (e) => { console.error(e); await done(); process.exit(1); });
  process.on('unhandledRejection', async (e) => { console.error(e); await done(); process.exit(1); });

  const b = await chromium.launch();
  const URL = `http://localhost:${WEB}/?relay=http://127.0.0.1:${RELAY}`;
  async function device(tag) {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }), p = await ctx.newPage(), errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    p.on('response', async (r) => { if (/\/account\//.test(r.url()) && r.status() >= 400) errs.push('relay ' + r.status() + ' ' + await r.text().catch(() => '')); });
    await p.addInitScript(() => {
      window.BOTFALL_NO_SW = true;
      // Google Identity Services, played: its button hands over the token the test put in window.__token.
      window.google = { accounts: { id: {
        initialize(o) { window.__gcb = o.callback; window.__gopts = o; },
        renderButton(el) { const x = document.createElement('button'); x.id = 'g-mock'; x.type = 'button'; x.textContent = 'Sign in with Google (test)'; x.onclick = () => window.__gcb({ credential: window.__token }); el.appendChild(x); },
        disableAutoSelect() { window.__gout = 1; },
      } } };
    });
    await p.goto(URL);
    await p.waitForTimeout(1500);
    return { ctx, p, errs, tag };
  }
  /** Sign in; `restarts`: the menu starts again after it (a busy computer can take long to load it whole). */
  const signIn = async (d, sub, name, restarts) => {
    await d.p.click('#m-acct');
    await d.p.waitForSelector('#g-mock');
    await d.p.evaluate((t) => { window.__token = t; }, await token(sub, name));
    const nav = d.p.waitForNavigation({ timeout: restarts ? 60000 : 8000, waitUntil: 'commit' }).catch(() => null);
    await d.p.click('#g-mock');
    const got = await nav;
    if (got) await d.p.waitForLoadState('load', { timeout: 120000 });
    return got;
  };

  const A = await device('A');
  check('signed out: the menu shows Sign in with Google', await A.p.evaluate(() => !$('m-acct').hidden && $('m-acct-name').textContent === 'Sign in'));
  await A.p.click('#m-acct');
  await A.p.waitForTimeout(300);
  check('the dialog shows Google\'s button and the privacy note', await A.p.evaluate(() => !$('screen-account').hidden && !!$('g-mock') && /never your email/.test($('screen-account').textContent) && window.__gopts.client_id.startsWith('108641087540-')));
  await A.p.screenshot({ path: path.join(OUT, 'account-signin.png') });
  await A.p.keyboard.press('Escape');
  check('Esc closes it', await A.p.evaluate(() => $('screen-account').hidden));
  // A's own things, then sign in.
  await A.p.evaluate(() => {
    localStorage.setItem('tf-wallclock', '0');
    localStorage.setItem('botfall.campaign', JSON.stringify({ lv: 5, unlocked: 30, done: { [MISSIONS[0].id]: [true, false, false, false, false] } }));
    localStorage.setItem('terrafall.slot.1', localStorage.getItem('botfall.save.v1') || '{"v":1,"seed":5}');
    localStorage.setItem('terrafall.saveMeta.v1', JSON.stringify({ slots: { 1: { name: 'Ridge base', at: Date.now(), map: 'Planet #5', mode: 'Versus', time: 900 } } }));
  });
  await signIn(A, '777001', 'Ada');
  await A.p.waitForTimeout(1500);
  check('A: the dialog says it\'s signed in', /Signed in\./.test(await A.p.evaluate(() => $('ac-msg').textContent)));
  await A.p.keyboard.press('Escape');
  check('A: signed in, the tile shows the name and Synced', await A.p.evaluate(() => $('m-acct-name').textContent === 'Ada' && /Synced/.test($('m-acct-sub').textContent) && !!$('m-acct-av').querySelector('img.medal') && $('m-acct-av').querySelector('img').src.includes('/' + medalMine() + '.webp')), await A.p.evaluate(() => [$('m-acct-name').textContent, $('m-acct-sub').textContent]));
  const worn = await A.p.evaluate(() => { const k = MEDALS_FREE.find((x) => x !== medalMine()); medalWear(k); const now = $('m-acct-av').querySelector('img').src.includes('/' + k + '.webp'); $('m-acct-av').querySelector('img').onerror(); const l = $('m-acct-av').textContent; delete $('m-acct-av').dataset.k; acctPaint(); return [now, l]; });
  check('A: another medal worn shows on the tile at once; without its picture, the initial', worn[0] && worn[1] === 'A', worn);
  await A.p.waitForTimeout(400);
  await A.p.screenshot({ path: path.join(OUT, 'account-menu.png') });
  await A.p.click('#m-acct'); await A.p.waitForTimeout(400);
  await A.p.screenshot({ path: path.join(OUT, 'account-dialog.png') });
  await A.p.keyboard.press('Escape');

  const B = await device('B');
  await B.p.evaluate(() => localStorage.setItem('botfall.campaign', JSON.stringify({ lv: 5, unlocked: 30, done: { [MISSIONS[1].id]: [false, true, false, false, false] } })));
  const reloaded = await signIn(B, '777001', 'Ada', true);
  await B.p.waitForTimeout(2500);
  check('B: signing in restarted the menu to take the settings in', !!reloaded);
  const got = await B.p.evaluate(() => ({ clock: localStorage.getItem('tf-wallclock'), camp: Object.keys(JSON.parse(localStorage.getItem('botfall.campaign')).done).length, slot: JSON.parse(localStorage.getItem('terrafall.saveMeta.v1') || '{}').slots, name: $('m-acct-name').textContent, wall: typeof wallClockOn === 'function' ? wallClockOn() : null }));
  check('B: A\'s Local time switch, both devices\' missions, A\'s save slot', got.clock === '0' && got.wall === false && got.camp === 2 && got.slot && got.slot[1] && got.slot[1].name === 'Ridge base' && got.name === 'Ada', got);
  // A save changed on both: B is asked.
  await A.p.evaluate(() => { const m = JSON.parse(localStorage.getItem('terrafall.saveMeta.v1')); m.slots[1].at = Date.now(); m.slots[1].name = 'A later'; localStorage.setItem('terrafall.saveMeta.v1', JSON.stringify(m)); });
  await B.p.evaluate(() => { const m = JSON.parse(localStorage.getItem('terrafall.saveMeta.v1')); m.slots[1].at = Date.now() + 1; m.slots[1].name = 'B later'; localStorage.setItem('terrafall.saveMeta.v1', JSON.stringify(m)); });
  await A.p.evaluate(() => acctSync(true, 'now'));
  await B.p.evaluate(() => acctSync(true, 'now'));
  await B.p.waitForTimeout(3500);
  const ask = await B.p.evaluate(() => ({ open: !$('screen-account').hidden, n: document.querySelectorAll('#ac-ask-list .ac-ask').length, tile: $('m-acct-sub').textContent }));
  check('B: a slot changed on both devices: the dialog opens and asks', ask.open && ask.n === 1 && /Choose/.test(ask.tile), ask);
  await B.p.screenshot({ path: path.join(OUT, 'account-ask.png') });
  await B.p.click('#ac-ask-list [data-keep="account"]');
  await B.p.waitForTimeout(800);
  const kept = await B.p.evaluate(() => ({ name: JSON.parse(localStorage.getItem('terrafall.saveMeta.v1')).slots[1].name, asks: ACCT.asks.length, shown: document.querySelectorAll('#ac-ask-list .ac-ask').length, hid: $('ac-asks').hidden }));
  check('B: kept the account\'s: A\'s line is here now, nothing left to ask', kept.name === 'A later' && kept.asks === 0 && kept.hid, kept);
  // Two different Contingency campaigns in slot 1: B is asked, with each campaign's line, and keeps both.
  await B.p.keyboard.press('Escape');
  await A.p.evaluate(() => { contStore(contNewRun({ seed: 1111 })); return acctSync(true, 'now'); });
  await B.p.evaluate(() => { contStore(contNewRun({ seed: 2222 })); return acctSync(true, 'now'); });
  await B.p.waitForTimeout(3500);
  const cask = await B.p.evaluate(() => ({ open: !$('screen-account').hidden, text: $('ac-ask-list').textContent, both: !!document.querySelector('#ac-ask-list [data-keep="both"]') }));
  check('B: two campaigns in one slot: asked, each with its year and when, and Keep both offered', cask.open && /Contingency campaign 1/.test(cask.text) && (cask.text.match(/T\+\d+/g) || []).length === 2 && cask.both, cask);
  await B.p.screenshot({ path: path.join(OUT, 'account-ask-campaign.png') });
  await B.p.click('#ac-ask-list [data-keep="both"]');
  await B.p.waitForTimeout(1500);
  await A.p.evaluate(() => acctSync(true, 'now'));
  const seeds = (p) => p.evaluate(() => contSlots().list.map((x) => x.seed).sort());
  check('B kept both campaigns, and A has both too', JSON.stringify(await seeds(B.p)) === '[1111,2222]' && JSON.stringify(await seeds(A.p)) === '[1111,2222]', [await seeds(A.p), await seeds(B.p)]);
  await B.p.evaluate(() => openAccount()); await B.p.waitForTimeout(300);
  await B.p.click('#ac-signout'); await B.p.waitForTimeout(800);
  check('B: signed out, the save stays', await B.p.evaluate(() => $('m-acct-name').textContent === 'Sign in' && !!localStorage.getItem('terrafall.slot.1') && !localStorage.getItem('terrafall.account')));
  for (const d of [A, B]) check(d.tag + ': no page errors', d.errs.length === 0, d.errs);
  await b.close();
  await done();
  console.log(fails ? `${fails} failed` : 'all passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

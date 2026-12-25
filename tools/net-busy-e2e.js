#!/usr/bin/env node
// A page so busy that it reads nothing of what its line brings: slow frames and somebody typing, which a browser puts before
// everything else that waits (a minute and more has been seen). The line is good, and must not be taken for a dead one
// (netTick, js/net.js): in a lobby what you type next would be lost ("Not sent"), in a game your turns would wait. In a real
// browser, on a little page with the game's own js/net.js, frames made slow on purpose, and a real socket (tools/socket-server.js).
//  - Slow frames and typing for 40 seconds: the line is kept, and what is said into it arrives.
//  - A line that really is dead (nothing comes, and it doesn't close) is let go all the same: at 12 seconds, and hardly later on a slow page.
// Usage: node tools/net-busy-e2e.js   (about a minute and a half)
'use strict';
const path = require('node:path'), fs = require('node:fs'), http = require('node:http');
const { chromium } = require('playwright'), { sockets } = require('./socket-server.js');
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
const PAGE = `<!DOCTYPE html><title>busy</title><input id="say"><script>
  var MP = { on: false }, UI = {}, S = null, MPJ = {}, FRAME = 0, seen = { closed: 0, quiet: 0, frames: 0 };
</script><script src="util.js"></script><script src="net.js"></script><script>
  NET.ver = 'v1';
  function frame() { netTick(); seen.frames++; seen.quiet = Math.max(seen.quiet, NET.heard ? Date.now() - NET.heard : 0); const end = performance.now() + FRAME; while (performance.now() < end); document.title = String(seen.frames); requestAnimationFrame(frame); }
  requestAnimationFrame(frame);
  document.getElementById('say').addEventListener('keydown', () => { const end = performance.now() + FRAME / 4; while (performance.now() < end); });
</script>`;

(async () => {
  let dead = false;
  const heard = [], lines = [];
  const srv = http.createServer((q, r) => { const f = q.url.split('?')[0]; if (f === '/') { r.writeHead(200, { 'content-type': 'text/html' }); r.end(PAGE); return; } if (!/^\/(util|net)\.js$/.test(f)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': 'text/javascript' }); r.end(fs.readFileSync(path.join(__dirname, '../js', f))); });
  sockets(srv, /^\/room\//, (ws) => { // (as much of a relay as this takes: a lobby of one, and an answer to each ping)
    const L = { closed: false }; lines.push(L);
    ws.onClose(() => { L.closed = Date.now(); });
    ws.onMessage((t) => { if (/"ping"/.test(t)) { if (!dead) ws.send('{"t":"pong"}'); } else heard.push(t); });
    ws.send(JSON.stringify({ t: 'hello', seat: 0, host: 0, started: false, seq: 0, caps: ['chat'] }));
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const at = `127.0.0.1:${srv.address().port}`, browser = await chromium.launch(), p = await (await browser.newContext()).newPage(), errors = [];
  p.setDefaultTimeout(120000); p.on('pageerror', (e) => errors.push(e.message));
  const until = (f, ms) => p.waitForFunction(f, null, { timeout: ms, polling: 200 }).then(() => true, () => false);
  await p.goto(`http://${at}/?relay=ws://${at}`);
  await p.evaluate(() => netConnect('ABCDE', { create: true, name: 'Ada' }));
  check('in the lobby', await until(() => NET.state === 'lobby', 60000));
  await p.focus('#say');
  await p.evaluate(() => { FRAME = 900; seen.quiet = 0; });
  const end = Date.now() + 40e3; let keys = 0;
  while (Date.now() < end) { await p.keyboard.type('hello '); keys += 6; }
  const kept = lines.length === 1 && !lines[0].closed, said = await p.evaluate(() => { const ok = netRaw('{"t":"chat","text":"still here"}'); FRAME = 0; return { ok, seen }; });
  console.log(`     ${keys} keys, ${said.seen.frames} frames; the page read nothing for up to ${Math.round(said.seen.quiet / 1000)} s`);
  check('the page was as busy as it had to be for this', said.seen.quiet > 12000, said.seen);
  check('a good line is kept, however long the page has no time to read it', kept, lines);
  check('...and what is said into it arrives', said.ok && await until(() => Date.now() - NET.lastIn < 3000, 20000) && heard.some((t) => t.includes('still here')), [said, heard]);
  const gone = async (ms) => { await until(() => NET.ws && NET.ws.readyState === 1 && Date.now() - NET.lastIn < 3000, 30000); const from = Date.now(), L = lines.at(-1); dead = true; while (!L.closed && Date.now() - from < ms) await new Promise((r) => setTimeout(r, 100)); dead = false; return L.closed ? (L.closed - from) / 1000 : null; };
  const quick = await gone(40e3); check('a line that is really dead is let go after 12 seconds', quick !== null && quick > 7 && quick < 20, quick);
  await p.evaluate(() => { FRAME = 700; });
  const slow = await gone(60e3); check('...and hardly later on a slow page', slow !== null && slow < 40, slow);
  console.log(`     (${quick} s, ${slow} s)`);
  check('no page errors', !errors.length, errors);
  await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 4000))]);
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

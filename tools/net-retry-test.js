#!/usr/bin/env node
// How the page behaves towards a multiplayer server that's down or out of reach, headless: js/net.js and js/online.js in
// a sandbox with a clock and sockets of its own. Checks how often a game cut off tries again (soon at first, then further
// and further apart, at once when the page is looked at), the line to the Board (a line that opens and drops again and
// again backs off too; one that goes quiet is given up while the list is on screen), a chat line said into a dead line, the server's words, the ping of a game left paused, the token for a room, and the host's words
// with no markup in them.
// Usage: node tools/net-retry-test.js
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict');
const src = (f) => fs.readFileSync(path.join(__dirname, '../js', f), 'utf8');

function world() {
  const W = { now: 1.8e12, timers: [], n: 0, socks: [], doc: {}, win: {}, serve: null, store: new Map() };
  const later = (f, ms, every) => { W.timers.push({ id: ++W.n, at: W.now + (ms || 0), f, every }); return W.n; };
  class Sock { constructor(url) { Object.assign(this, { url, readyState: 0, sent: [], at: W.now }); W.socks.push(this); later(() => W.serve(this), 20); } send(t) { this.sent.push(t); } close() { this.drop(); }
    open(...said) { this.readyState = 1; for (const m of said) this.onmessage({ data: JSON.stringify(m) }); } drop() { if (this.readyState === 3) return; this.readyState = 3; later(() => this.onclose && this.onclose({}), 1); } }
  const el = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'hidden' ? true : k === 'children' ? [] : k === 'textContent' ? '' : el), set: () => true, apply: () => el });
  const ctx = vm.createContext({
    console, URLSearchParams, Map, Set, JSON, Math, Number, String, Object, Array, WebSocket: Sock,
    setTimeout: (f, ms) => later(f, ms), clearTimeout: (id) => { W.timers = W.timers.filter((t) => t.id !== id); }, setInterval: (f, ms) => later(f, ms, ms),
    location: { protocol: 'http:', hostname: 'localhost', search: '?relay=ws://relay.test' }, navigator: { onLine: true, webdriver: false },
    localStorage: { getItem: (k) => W.store.get(k) ?? null, setItem: (k, v) => W.store.set(k, String(v)), removeItem: (k) => W.store.delete(k) }, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    document: { hidden: false, visibilityState: 'visible', scripts: [], querySelectorAll: () => [], querySelector: () => null, addEventListener: (k, f) => { (W.doc[k] || (W.doc[k] = [])).push(f); } },
    window: { addEventListener: (k, f) => { (W.win[k] || (W.win[k] = [])).push(f); } }, $: () => el, UI: { inGame: true }, MP: { on: false }, S: {}, mpBroken: () => '', P3: { muted: new Map(), chat: [] }, performance: { now: () => W.now }, __now: () => W.now,
  });
  vm.runInContext(`Date.now = () => __now();\n${src('util.js')}\n${src('net.js')}\n${src('online.js')}`, ctx);
  W.ctx = ctx; W.run = (code) => vm.runInContext(code, ctx);
  W.run("NET.ver = 'v1'"); // (gameVersion reads the whole game)
  W.go = (ms) => { const end = W.now + ms; for (;;) { const t = W.timers.filter((x) => x.at <= end).sort((a, b) => a.at - b.at)[0]; if (!t) break; W.now = Math.max(W.now, t.at); W.timers.splice(W.timers.indexOf(t), 1); if (t.every) W.timers.push({ ...t, at: W.now + t.every }); t.f(); } W.now = end; };
  W.fire = (k) => { for (const f of [...(W.doc[k] || []), ...(W.win[k] || [])]) f({}); };
  return W;
}
let n = 0;
const test = (name, f) => { f(); n++; console.log('ok   ' + name); };
const HELLO = { t: 'hello', seat: 0, host: 0, started: true, seq: 5, caps: ['open'] };

test('a game cut off tries every few seconds for two minutes, then further and further apart', () => {
  const W = world(); let up = true;
  W.serve = (s) => { if (up) s.open(HELLO); else s.drop(); };
  W.run("netConnect('ABCDE', { create: true, name: 'Ada' })"); W.go(1000);
  assert.equal(W.run('NET.state'), 'game');
  up = false; W.socks.at(-1).drop(); W.go(60e3);
  const first = W.socks.length; assert.ok(first > 12 && first < 30, 'the first minute: ' + first);
  W.go(65e3); const soon = W.socks.length; W.go(8 * 60e3 - 5e3);
  assert.ok(W.socks.length - soon <= 17, 'then every half a minute: ' + (W.socks.length - soon));
  const ten = W.socks.length; W.go(3600e3);
  assert.ok(W.socks.length - ten <= 31, 'then every two minutes: ' + (W.socks.length - ten));
  const slow = W.socks.length; W.fire('visibilitychange'); assert.equal(W.socks.length, slow + 1, 'looked at: at once');
  W.go(1000); W.fire('online'); assert.equal(W.socks.length, slow + 2, 'the network back: at once');
  up = true; W.go(125e3); assert.equal(W.run('NET.ws.readyState'), 1); assert.equal(W.run('NET.downAt'), 0);
  up = false; const now = W.socks.length; W.socks.at(-1).drop(); W.go(10e3); assert.ok(W.socks.length - now >= 4, 'and the next drop is tried again soon');
});

test('never got in: four tries, then a word that says it may be the server', () => {
  const W = world(); W.serve = (s) => s.drop(); W.run("var why = []; NET.onError = (w) => why.push(w); netConnect('ABCDE', { create: true })"); W.go(60e3);
  assert.equal(W.socks.length, 4); assert.equal(W.run('why.join()'), 'unreachable');
});

test('a try that hangs is let go after ten seconds and the next one begins: never two lines at once', () => {
  const W = world(); let hang = false; const open = () => W.socks.filter((s) => s.readyState < 2).length, most = [];
  W.serve = (s) => { most.push(open()); if (!hang) s.open(HELLO); };
  W.run("netConnect('ABCDE', { create: true, name: 'Ada' })"); W.go(1000);
  hang = true; W.socks.at(-1).drop(); W.go(9e3); assert.equal(W.socks.length, 2, 'given its time'); W.go(2500); assert.equal(W.socks.length, 3); assert.equal(W.socks[1].readyState, 3, 'let go');
  hang = false; W.go(11e3); assert.equal(W.run('NET.ws.readyState'), 1, 'and back with the next'); assert.equal(open(), 1); assert.deepEqual([...new Set(most)], [1]);
  W.go(60e3); assert.equal(W.socks.length, 4, 'a good line is left alone');
  // (through while the page was too busy to hear it: kept)
  const Q = world(); let port = null; Q.serve = () => {}; Q.run("netConnect('ABCDE', { create: true, name: 'Ada' })");
  Q.run('var MessageChannel'); Q.ctx.MessageChannel = class { constructor() { port = this.port1 = { close() {} }; this.port2 = { postMessage() {} }; } };
  Q.go(10500); assert.ok(port, 'asked'); Q.socks[0].readyState = 1; port.onmessage(); Q.go(5000); assert.equal(Q.socks.length, 1); assert.equal(Q.socks[0].readyState, 1);
});

test('a chat line said into a line gone dead goes again on the next one, and one that got through does not', () => {
  const W = world(); let dead = false, hello = true;
  W.serve = (s) => { if (hello) s.open(HELLO); else s.open(); };
  const chat = (s) => s.sent.filter((t) => /"chat"/.test(t)).map((t) => JSON.parse(t).text).join(' '), say = (t) => W.run(`netSay({ t: 'chat', text: '${t}', id: '${t}' })`);
  const go = (ms) => { for (let k = 0; k < ms; k += 100) { W.go(100); const s = W.socks.at(-1); if (!dead && s.readyState === 1 && hello) s.onmessage({ data: '{"t":"pong"}' }); W.run('netTick()'); } };
  W.run("netConnect('ABCDE', { create: true, name: 'Ada' })"); go(1000);
  say('one'); assert.equal(chat(W.socks[0]), 'one', 'at once'); go(6000); assert.equal(W.run('NET.said.length'), 0, 'got through');
  // a silence that ends by itself: nothing said twice, no order held up
  dead = true; go(3000); say('two'); go(3000); W.run("netSend({ t: 'turn' })"); dead = false; go(8000);
  assert.equal(chat(W.socks[0]), 'one two'); assert.equal(W.run('NET.outbox.length + NET.said.length'), 0); assert.equal(W.socks.length, 1);
  // one that doesn't
  dead = true; go(2000); W.run("var x = netSay({ t: 'chat', text: 'three', id: '3' })"); assert.equal(chat(W.socks[0]), 'one two three'); assert.equal(W.run('netSayWaits(x)'), false, 'not known to be lost yet');
  hello = false; go(12e3); assert.equal(W.socks.length, 2, 'given up after 12 s'); assert.equal(W.run('netSayWaits(x)'), true, 'now it is, and says so');
  for (const t of ['a', 'b', 'c', 'd', 'e', 'f']) say(t);
  go(1000); assert.equal(chat(W.socks[1]), '', 'not before the server says hello');
  hello = true; dead = false; W.socks[1].onmessage({ data: JSON.stringify(HELLO) }); assert.equal(chat(W.socks[1]), 'three a b c d', 'as many as the server takes at a time'); assert.equal(W.run('netSayWaits(x)'), false);
  go(5500); assert.equal(chat(W.socks[1]), 'three a b c d', 'nor sooner than it takes more, if the first were slow on the way'); go(1000); assert.equal(chat(W.socks[1]), 'three a b c d e f', 'and then the others');
  go(6000); assert.equal(W.run('NET.said.length'), 0);
});

test('the free day used up: its own words, and no more tries', () => {
  const W = world(); W.serve = (s) => { s.open({ t: 'error', why: 'busy', day: true }); s.drop(); }; W.run("var why = []; NET.onError = (w) => why.push(w); netConnect('ABCDE', { create: true })"); W.go(600e3);
  assert.equal(W.socks.length, 1); assert.equal(W.run('why.join()'), 'day');
  const words = src('mpui.js').match(/^ {2}day: '(.*)',$/m)[1].replace(/\\'/g, "'");
  assert.equal(words, "The multiplayer server has reached its limit for today: it's back at 00:00 UTC. Single player works as usual.");
});

test('the line to the Board: one that opens and drops again and again backs off; a good one comes straight back', () => {
  for (const [name, cut, most] of [['cut at once', 1000, 60], ['cut after a minute', 60e3, 60], ['never cut', 0, 1]]) {
    const W = world();
    W.serve = (s) => { s.open({ t: 'online', n: 3, g: 0 }); if (cut) W.timers.push({ id: ++W.n, at: W.now + cut, f: () => s.drop() }); };
    const pongs = () => { for (const s of W.socks) { if (s.readyState === 1 && s.sent.length) { s.sent.length = 0; s.onmessage({ data: '{"t":"pong"}' }); } } };
    W.run('setInterval(onlineTick, 1000)'); for (let k = 0; k < 24 * 60; k++) { W.go(60e3); pongs(); }
    const lines = W.socks.filter((s) => s.url.includes('/online')).length;
    assert.ok(lines <= most, `${name}: ${lines} lines in a day`);
  }
  const W = world(); W.serve = (s) => s.open({ t: 'online', n: 3, g: 0 });
  W.run('setInterval(onlineTick, 1000)'); W.go(1000); W.go(125e3); W.socks[0].drop(); W.go(7e3);
  assert.equal(W.socks.length, 2); assert.equal(W.run('ON.got'), true, 'the number never left the screen');
});

test('the ping: bare in a lobby and in a game that has stood paused, or is over, so the room may sleep', () => {
  const W = world(); const bare = '{"t":"ping"}';
  assert.equal(W.run('NET.started = false; netPingText()'), bare);
  assert.notEqual(W.run("NET.started = true; NET.seats = [{ seat: 0, on: true }, { seat: 1, on: true }]; Object.assign(MP, { on: true, paused: false, pausedAt: 0 }); netPingText()"), bare);
  assert.notEqual(W.run('MP.paused = true; MP.pausedAt = Date.now(); netPingText()'), bare);
  W.go(121e3); assert.equal(W.run('netPingText()'), bare);
  W.run("NET.ver = 'v1'");
  assert.equal(W.run("Object.assign(NET.seats[1], { on: false, v: 'v1' }); netPingText()"), bare, 'someone is away: their page asks for the game when it is back (tools/net-rest-test.mjs)');
  assert.notEqual(W.run("NET.seats[1].v = 'older'; netPingText()"), bare, 'an older page away: awake, with its log, until it is back');
  assert.notEqual(W.run('NET.seats[1].on = true; Object.assign(MP, { paused: false, pausedAt: 0 }); S.winner = 1; netPingText()'), bare);
  W.go(121e3); assert.equal(W.run('netPingText()'), bare, 'the end screen left open');
  W.run('S.winner = -1; MP.paused = true; MP.pausedAt = Date.now() - 200e3');
  assert.notEqual(W.run('NET.seats[1].on = true; S.contingency = {}; netPingText()'), bare);
});

test('a token for each room, the same for that room, telling nothing of the device', () => {
  const W = world(), t = (c) => W.run(`NET.code = '${c}'; netRoomToken()`), a = t('AAAAA'), b = t('BBBBB');
  assert.equal(t('AAAAA'), a); assert.notEqual(a, b); assert.match(a, /^[a-z0-9]{16,24}$/);
  for (let k = 0; k < 40; k++) t('C' + k); assert.equal(JSON.parse(W.store.get('terrafall.rooms')).length, 20); assert.notEqual(t('AAAAA'), a, 'long ago: another one');
  W.store.set('terrafall.rooms', '{broken'); assert.equal(t('AAAAA'), '');
});

test('the host\'s settings come in with no markup, the host first among the seats', () => {
  const W = world(); W.serve = (s) => s.open({ ...HELLO, started: false });
  W.run("netConnect('ABCDE', { create: true })"); W.go(100);
  W.socks[0].onmessage({ data: JSON.stringify({ t: 'lobby', host: 2, seats: [{ seat: 0 }, { seat: 1 }, { seat: 2 }], settings: { cg: { turn: '<img src=x onerror=a()>' }, biome: 'x"),url("//y', n: 3, sum: "Ada's" } }) });
  assert.equal(W.run('JSON.stringify(NET.settings)'), JSON.stringify({ cg: { turn: 'img src=x onerror=a()' }, biome: 'x),url(//y', n: 3, sum: "Ada's" }));
  assert.equal(W.run('NET.seats.map((s) => s.seat).join()'), '2,0,1');
});

test('a message in pieces: whole games come together; a piece numbered in the billions, or one speaking for another player, does nothing', () => {
  const W = world(); W.serve = (s) => s.open({ ...HELLO, seq: 0 });
  W.run("var heard = []; function mpIn(m) { heard.push(m); } netConnect('ABCDE', { create: true }); NET.players = [0, 1]"); W.go(100);
  let seq = 0; const say = (m) => W.socks[0].onmessage({ data: JSON.stringify({ t: 'part', id: '1.1', seq: ++seq, by: 1, ...m }) }), t0 = Date.now();
  for (const m of [{ k: 4294967290, n: 4294967291, s: 'x' }, { k: 4294967290, n: 2, s: 'x' }, { k: 0, n: 1e9, s: 'x' }, { k: -1, n: 2, s: 'x' }, { k: '__proto__', n: 2, s: 'x' }, { k: 0, n: 1, s: {} }]) say(m);
  assert.ok(Date.now() - t0 < 1000); assert.equal(W.run('heard.length'), 0);
  const whole = JSON.stringify({ t: 'snap', from: 1, data: 'x'.repeat(50) });
  say({ k: 1, n: 2, s: whole.slice(20) }); say({ k: 0, n: 2, s: whole.slice(0, 20) });
  assert.equal(W.run('heard.length'), 1); assert.equal(W.run('heard[0].data.length'), 50);
  say({ k: 0, n: 1, s: JSON.stringify({ t: 'turn', p: 0, turn: 9, o: [['surrender', []]] }) });
  assert.equal(W.run('heard[1].p'), 1, 'whoever sent it, not who it says');
});

// (a ping is answered at once, by Cloudflare's runtime itself)
const pongs = (s) => { const send = s.send; s.send = (t) => { send.call(s, t); if (t === '{"t":"ping"}' && !s.deaf) s.onmessage({ data: '{"t":"pong"}' }); }; };

test('a line to the list that goes quiet, and nobody says so: given up while the list is on screen, and tried every 20 seconds', () => {
  const W = world(); let deaf = false; W.serve = (s) => { if (deaf) return; pongs(s); s.open({ t: 'online', n: 3, g: 0, v: 1 }); };
  W.run('onlineList = () => {}; onlineListUp = () => true; initOnline()'); W.go(120e3); assert.equal(W.socks.length, 1, 'answered: the same line');
  deaf = W.socks[0].deaf = true; W.go(50e3); assert.equal(W.run('ON.got'), false, 'not there any more'); assert.ok(W.socks.length > 1);
  const n = W.socks.length; W.go(100e3); assert.ok(W.socks.length - n >= 3 && W.socks.length - n <= 6, 'tried: ' + (W.socks.length - n));
  deaf = false; W.go(35e3); assert.equal(W.run('ON.got'), true, 'and back'); const good = W.socks.length; W.go(600e3); assert.equal(W.socks.length, good);
  deaf = true; W.run('onlineListUp = () => false'); W.socks.at(-1).deaf = true; W.go(100e3); assert.equal(W.socks.length, good, 'in a game: no hurry');
});

test('an hour with the list: asked for when it is on screen and has changed, and nothing said otherwise', () => {
  const W = world(); W.serve = (s) => { pongs(s); s.open({ t: 'online', n: 3, g: 1, v: 4 }); }; W.run('initOnline()'); W.go(3000);
  const s = W.socks[0], said = () => s.sent.filter((x) => x !== '{"t":"ping"}'), news = (m) => s.onmessage({ data: JSON.stringify(m) });
  assert.ok(/\/online$/.test(s.url), s.url);
  for (let v = 5; v < 40; v++) { news({ t: 'online', n: 3, g: 1, v }); W.go(4000); }
  assert.deepEqual(said(), [], 'in a game, or on the menu: the server is told nothing');
  W.run('onlineList = () => {}; onlineListUp = () => true'); W.go(1000); assert.deepEqual(said(), ['{"t":"list"}']);
  news({ t: 'games', v: 39, list: [{ code: 'AAAAA', age: 1 }, { code: 'BBBBB', age: 1 }] }); W.go(60e3); assert.equal(said().length, 1, 'up to date: not again');
  news({ t: 'gone', code: 'AAAAA', v: 40 }); W.go(10e3); assert.equal(said().length, 1); assert.equal(W.run('ON.games.size'), 1, 'one gone: known without asking');
  news({ t: 'online', n: 3, g: 2, v: 42 }); W.go(10e3); assert.ok(said().length >= 2, 'changed: asked for');
});

console.log(`net retry: all ${n} passed`);

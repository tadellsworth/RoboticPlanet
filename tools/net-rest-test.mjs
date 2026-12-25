#!/usr/bin/env node
// A multiplayer game that stands still, headless: the real js/net.js and js/lockstep.js (and the pause for a game nobody
// touches, js/mpui.js) on made-up devices with a clock of their own, joined by the relay's real room (relay/src/index.js),
// which goes to sleep after ten seconds without a message, as Cloudflare's does, and loses the game's messages with it.
// Checks that a paused game with a player gone, and an end screen left open, let the room sleep; that whoever comes back
// after that (the same page, or a reloaded one) gets the game as it stands and plays on in step; the same for a game an error has
// stopped; that a short drop is caught up from the room's messages as ever; and that an older page, which can't ask, keeps the
// room awake as before.
// Usage: node tools/net-rest-test.mjs
import fs from 'node:fs'; import vm from 'node:vm'; import assert from 'node:assert/strict';
import { roomState, sleep } from '../relay/test/stand-in.mjs';
import { Room } from '../relay/src/index.js';

const src = (f) => fs.readFileSync(new URL('../js/' + f, import.meta.url), 'utf8');
const ui = src('mpui.js'), idle = ui.slice(ui.indexOf('const IDLE = {'), ui.indexOf('function mpIdleWords')), CODE = `${src('lockstep.js')}\n${src('net.js')}\n${idle}`;
let NOW = 1.8e12; Date.now = () => NOW;
const settle = async () => { for (let k = 0; k < 5; k++) await new Promise((r) => setImmediate(r)); };

function world() {
  const W = { room: null, ctx: roomState(), devs: [], due: [], touched: NOW, asleep: false, sleeps: 0, woken: 0, said: [] };
  W.ctx.storage.owner = W.ctx; W.room = new Room(W.ctx, {});
  const touch = () => { W.touched = NOW; if (W.asleep) { W.asleep = false; W.woken++; } };
  const later = (ms, f) => { W.due.push([NOW + ms, f]); };
  W.device = (name, saved) => {
    const X = { name, frames: true, net: true, timers: [], store: saved || {} };
    class Clock extends Date { static now() { return NOW; } }
    class Socket {
      constructor(url) {
        this.readyState = 0; X.sock = this;
        if (!X.net) { later(50, () => this.shut()); return; }
        const me = this, server = this.server = { closed: false, att: null, room: W.room, send(t) { later(40, () => { if (me.readyState === 1) me.onmessage({ data: t }); }); }, close() { if (this.closed) return; this.closed = true; later(40, () => me.shut()); }, serializeAttachment(a) { this.att = structuredClone(a); }, deserializeAttachment() { return this.att && structuredClone(this.att); } };
        later(40, async () => { touch(); globalThis.WebSocketPair = function () { return { 0: {}, 1: server }; }; me.readyState = 1; await W.room.fetch({ url: url.replace('ws', 'http'), headers: { get: (k) => (k === 'cf-connecting-ip' ? '10.0.0.' + W.devs.indexOf(X) : null) } }); });
      }
      send(t) {
        if (t === '{"t":"ping"}') { later(40, () => { if (this.readyState === 1) this.onmessage({ data: '{"t":"pong"}' }); }); return; } // (answered without waking the room)
        W.said.push([name, JSON.parse(t).t]);
        later(40, () => { if (this.server.closed) return; touch(); W.room.webSocketMessage(this.server, t); });
      }
      close() { if (this.readyState === 3) return; this.readyState = 3; later(40, () => { if (this.server && !this.server.closed) { this.server.closed = true; touch(); W.room.webSocketClose(this.server, 1001); } }); } // (after what was sent before it)
      shut() { if (this.readyState === 3) return; this.readyState = 3; if (this.onclose) this.onclose({}); }
    }
    const hear = [], store = { getItem: (k) => X.store[k] ?? null, setItem: (k, v) => { X.store[k] = String(v); }, removeItem: (k) => { delete X.store[k]; } };
    const c = vm.createContext({
      Date: Clock, Math, JSON, Map, Set, Array, Object, Number, String, URLSearchParams, WebSocket: Socket, console, structuredClone,
      setTimeout: (f, ms) => { const t = { f }; X.timers.push(t); later(ms || 0, () => { if (!t.off && !X.closed) f(); }); return t; }, clearTimeout: (t) => { if (t) t.off = true; },
      performance: { now: () => NOW }, location: { protocol: 'http:', hostname: 'localhost', search: '?relay=ws://relay.test' }, localStorage: store, sessionStorage: store, navigator: { webdriver: false },
      window: { addEventListener: (k, f) => hear.push([k, f]) }, document: { addEventListener() {}, visibilityState: 'visible' },
      UI: { inGame: true }, SIM_STEP: 1 / 30, GAME_PACE: 0.85, clamp: (a, b, d) => Math.max(b, Math.min(d, a)), ME: 0, S: null, allies: () => false, sfx() {}, ORDER_WORK: { room: 900, turn: 25 }, orderCost: () => 1, // (these two: js/orders.js)
    });
    c.fresh = () => { c.S = { tick: 0, time: 0, winner: -1, sum: 7, players: W.people.map((_, id) => ({ id })), msgs: [] }; };
    Object.assign(c, {
      hashState: () => c.S.tick * 1e6 + c.S.sum, simStep: () => { c.S.tick++; c.S.time += 1 / 30; c.S.sum = (c.S.sum * 31 + c.S.tick) % 999983; if (c.S.tick === W.endAt) c.S.winner = 0; },
      applyOrder: (p, n) => { c.S.sum = (c.S.sum + n * (p + 3)) % 999983; return true; }, serializeGame: () => JSON.stringify(c.S), deserializeGame: (t) => { c.S = JSON.parse(t); },
    });
    vm.runInContext(CODE + ';globalThis.X = { NET, MP, MPJ, IDLE, mpLost, mpIsHost, netConnect, netTick, netSend, netClose, netLobbySend, netPingText, netRejoinInfo, mpStart, mpJoin, mpFrame, mpPause, mpIdleTick, mpAINow, mpStop, mpBroken, mpRollAsk, mpRollVote };', c);
    Object.assign(X, c.X, { c, touch: () => { for (const [k, f] of hear) if (k === 'pointermove') f({}); } });
    X.NET.ver = 'v1';
    X.NET.onStart = () => {
      if (X.MP.on || X.MPJ.on) return;
      if (X.NET.fresh) { X.mpJoin({ me: X.NET.me, send: X.netSend, speed: 1 }); return; }
      c.fresh(); X.mpStart({ me: X.NET.me, humans: W.people.map((_, k) => k), send: X.netSend, speed: 1 });
    };
    X.shutPage = () => { X.closed = true; X.frames = false; X.sock.close(); }; // (the page closed: nothing of it runs any more)
    X.cut = () => { X.net = false; if (X.sock.server && !X.sock.server.closed) { X.sock.server.closed = true; touch(); W.room.webSocketClose(X.sock.server, 1006); } X.sock.shut(); };
    X.mend = () => { X.net = true; };
    W.devs.push(X);
    return X;
  };
  W.run = async (sec, each) => {
    for (let f = 0; f < sec * 10; f++) {
      NOW += 100;
      for (;;) { const k = W.due.findIndex(([t]) => t <= NOW); if (k < 0) break; await W.due.splice(k, 1)[0][1](); }
      for (const X of W.devs) if (X.frames) { X.netTick(); X.mpIdleTick(); X.mpFrame(0.1); }
      if (each && f % 10 === 0) each(f / 10);
      if (f % 10 === 0) await settle();
      if (!W.asleep && NOW - W.touched > 10e3) { W.asleep = true; W.sleeps++; W.room = await sleep(W.room); }
    }
  };
  W.start = async (n = 2) => {
    W.people = ['Ada', 'Bo', 'Cy'].slice(0, n);
    for (const [k, name] of W.people.entries()) { const X = W.device(name); X.netConnect('ABCDE', { create: !k, name }); await W.run(1); }
    W.devs[0].netLobbySend({ t: 'start', settings: { seed: 1 }, slots: W.people.map((_, k) => k) });
    await W.run(8); for (const X of W.devs) X.MP.order(5, []); await W.run(4);
    assert.ok(W.devs.every((X) => X.MP.on && X.MP.turn > 20), 'under way');
    return W.devs;
  };
  /** Awake for how much of the next `sec` seconds, and how many messages the room was woken for. */
  W.watch = async (sec) => { const n = W.said.length, w = W.woken; await W.run(sec); return { said: W.said.length - n, woken: W.woken - w, asleep: W.asleep }; };
  W.same = (what) => { const [a, ...rest] = W.devs.filter((X) => !X.closed); for (const b of rest) assert.equal(b.MP.packets && Math.abs(a.MP.turn - b.MP.turn) < 30, true, `${what}: together`); };
  W.inStep = async (what) => {
    // (on together, everyone their own again, orders from each, and nobody's fingerprint differs)
    const L = W.devs.filter((X) => !X.closed);
    await W.run(40); for (const X of L) X.MP.order(11, []); await W.run(6);
    W.same(what);
    for (const X of L) { assert.equal(X.MP.desyncs, 0, `${what}: ${X.name} in step`); assert.ok(!X.mpAINow(X.MP.me), `${what}: ${X.name}'s colony is theirs`); }
    const at = Math.min(...L.map((X) => X.c.S.tick)); assert.ok(at > 100);
  };
  return W;
}
let n = 0;
const test = async (name, f) => { await f(world()); n++; console.log('ok   ' + name); };

await test('paused with a player gone: the room sleeps; the same page, back an hour later, has the game as it stands and plays on', async (W) => {
  const [A, B] = await W.start();
  B.c.S.groups = { 1: [4, 5] }; B.cut(); await W.run(20);
  assert.ok(A.mpAINow(1), 'the computer has their colony');
  await W.run(60); A.mpPause(true); await W.run(60);
  assert.ok(!W.asleep && /"g"/.test(A.netPingText()), 'awake at first: a short drop is caught up from the messages');
  await W.run(90); const q = await W.watch(3600);
  assert.deepEqual([q.said, q.woken, q.asleep], [0, 0, true], 'an hour of nothing');
  const turn = A.MP.turn; assert.ok(B.MP.turn < turn - 100, 'behind');
  B.mend(); await W.run(130); // (it tries again every two minutes by then)
  assert.ok(B.NET.ws && B.MP.paused && B.MP.turn === turn, `as it stands: ${B.MP.turn} of ${turn}`);
  assert.equal(JSON.stringify(B.c.S.groups), '{"1":[4,5]}', 'with my own groups');
  assert.equal(B.c.S.sum, A.c.S.sum);
  B.mpPause(false); await W.inStep('after');
});
await test('...a reloaded page too, and so does one that comes back by itself to a room that slept with everyone in it', async (W) => {
  const [A, B] = await W.start(), info = B.NET;
  B.shutPage(); await W.run(20); A.mpPause(true); await W.run(400); assert.ok(W.asleep);
  const C = W.device('Bo'); C.netConnect('ABCDE', { id: info.id, fresh: true, name: 'Bo' }); await W.run(5);
  assert.ok(C.MP.on && C.MP.paused && C.MP.turn === A.MP.turn); C.mpPause(false); await W.inStep('reloaded');
  A.mpPause(true); await W.run(200); assert.ok(W.asleep); C.cut(); C.mend(); await W.run(5); assert.ok(C.NET.ws && C.MP.paused); // (a blip: nothing asked)
  assert.equal(W.said.filter(([, t]) => t === 'want').length, 1); A.mpPause(false); await W.inStep('a blip');
});
await test('nobody touches it, one page is closed: paused by itself, then asleep, and a move of the mouse goes on', async (W) => {
  const [A, B] = await W.start(); B.shutPage(); await W.run(1100);
  assert.ok(A.MP.paused && A.MP.pausedIdle && W.asleep); const q = await W.watch(7200); assert.deepEqual([q.said, q.woken], [0, 0]);
  const t = A.MP.turn; A.touch(); await W.run(20); assert.ok(!A.MP.paused && A.MP.turn > t + 30 && !W.asleep);
});
await test('the end screen left open: asleep, with everyone there or not; a player who missed the end is shown it', async (W) => {
  W.endAt = 900; const [A, B] = await W.start(); await W.run(5); B.cut(); await W.run(60); assert.equal(A.c.S.winner, 0); assert.equal(B.c.S.winner, -1);
  assert.ok(!W.asleep); await W.run(120); const q = await W.watch(7200); assert.deepEqual([q.said, q.woken, q.asleep], [0, 0, true]);
  B.mend(); await W.run(130); assert.equal(B.c.S.winner, 0); assert.equal(B.c.S.tick, A.c.S.tick);
  await W.run(200); assert.ok(W.asleep); const r = await W.watch(3600); assert.deepEqual([r.said, r.woken], [0, 0], 'both on the end screen');
  const info = B.NET; B.shutPage(); const C = W.device('Bo'); C.netConnect('ABCDE', { id: info.id, fresh: true, name: 'Bo' }); await W.run(5);
  assert.ok(C.MP.on && C.c.S.winner === 0, 'reloaded on the end screen: the end screen again');
});
for (const gone of [false, true]) await test(`stopped by an error on every page and left open: asleep; and ${gone ? 'when one of them is closed after hours, the other' : 'asking to go back to a restore point'} goes on from there`, async (W) => {
  const [A, B] = await W.start(), T = A.c.S.tick + 90, point = A.c.serializeGame(), time = A.c.S.time;
  for (const X of [A, B]) { const frame = X.mpFrame, step = X.c.simStep, S = X.c.S; X.c.simStep = (dt) => { if (X.c.S === S && S.tick >= T) throw new Error('boom'); step(dt); }; X.mpFrame = (dt) => { try { frame(dt); } catch (e) { X.threw = (X.threw || 0) + 1; } }; }
  await W.run(60); assert.deepEqual([A.mpBroken(), B.mpBroken(), A.threw, B.threw, W.asleep], ['all', 'all', 1, 1, false], 'stopped, awake at first');
  await W.run(120); const q = await W.watch(7200); assert.deepEqual([q.said, q.woken, q.asleep], [0, 0, true], 'two hours of nothing');
  if (gone) { A.shutPage(); await W.run(90); assert.ok(B.mpAINow(0) && B.mpIsHost(), 'the computer has their colony'); const r = await W.watch(3600); assert.deepEqual([r.said, r.asleep], [0, true], 'asleep again'); }
  assert.ok((gone ? B : A).mpRollAsk(point, time)); await W.run(2); if (!gone) assert.ok(B.mpRollVote(true)); await W.run(5);
  assert.deepEqual([B.mpBroken(), B.MP.epoch, A.MP.epoch], ['', 1, gone ? 0 : 1]); await W.inStep('gone back');
});
await test('a short drop is caught up from the messages, nothing asked for', async (W) => {
  const [A, B] = await W.start(); B.cut(); await W.run(90); B.mend(); await W.run(10); await W.inStep('back');
  assert.ok(!W.said.some(([, t]) => t === 'want') && !W.asleep && A.MP.snaps === 0);
});
await test('three of them, paused, the first in line gone: the next one answers', async (W) => {
  const [A, B, C] = await W.start(3); B.mpPause(true); await W.run(1); A.shutPage(); const info = C.NET; C.shutPage(); await W.run(300); assert.ok(W.asleep);
  const D = W.device('Cy'); D.netConnect('ABCDE', { id: info.id, fresh: true, name: 'Cy' }); await W.run(5); assert.ok(D.MP.on && D.MP.turn === B.MP.turn && D.MP.paused);
  assert.equal(B.MP.snaps, 1); B.mpPause(false); await W.inStep('the two of them');
});
for (const far of [30, 900]) await test(`back ${far} seconds behind to find nobody: on with the game on the screen, and whoever comes next gets it`, async (W) => {
  const [A, B] = await W.start(); B.cut(); for (let k = 0; k < far; k += 10) { A.touch(); await W.run(10); } A.mpPause(true); await W.run(200); assert.ok(W.asleep); A.cut(); B.mend(); await W.run(150);
  assert.ok(B.NET.ws && !B.MPJ.on, 'not left waiting'); const id = A.NET.id; A.closed = true; A.frames = false;
  const C = W.device('Ada'); C.netConnect('ABCDE', { id, fresh: true, name: 'Ada' }); await W.run(20); assert.ok(C.MP.on); await W.inStep('met again');
  assert.ok(B.MP.turn > 0);
});
for (const goes of [true, false]) await test(goes ? 'they go before they can send it: not left waiting for them' : '...nor for someone who is there and never answers', async (W) => {
  const [A, B] = await W.start(); B.cut(); await W.run(30); A.mpPause(true); await W.run(200); A.frames = false; A.sock.onmessage = () => {}; B.mend();
  for (let k = 0; k < 130 && !B.MPJ.on; k++) await W.run(1);
  assert.ok(B.MPJ.on, 'it asks for the game'); if (goes) A.shutPage(); else await W.run(20); await W.run(3); assert.ok(!B.MPJ.on && B.MP.on, 'on with the game on the screen');
});
await test('an older page is gone: awake till it is back, as before; and a campaign\'s battle never rests', async (W) => {
  const [A, B] = await W.start(); W.room.seats[1].v = 'older'; B.cut(); await W.run(20); A.mpPause(true); await W.run(600); assert.ok(!W.asleep && /"g"/.test(A.netPingText()));
  A.NET.seats[1].v = 'v1'; assert.equal(A.netPingText(), '{"t":"ping"}'); A.c.S.contingency = {}; assert.ok(/"g"/.test(A.netPingText()));
});
await test('messages lost, and the first player\'s fingerprint goes on differing: it asks for the game itself only where the server doesn\'t see to that', async (W) => {
  const [A] = await W.start(), asks = (caps) => { A.NET.caps = caps; Object.assign(A.MP, { gap: true, odd: 6, askT: -99 }); return A.mpLost(); }, all = A.NET.caps;
  assert.ok(all.includes('kick') && A.mpIsHost()); assert.equal(asks(all), false, 'this server does'); assert.equal(asks(['chat', 'prefs', 'resume']), true, 'the one before it does not');
  A.MP.gap = false; assert.equal(A.mpLost(), false, 'nothing lost, nothing asked');
});
await test('Back pressed before the server has answered: no empty seat is left behind', async (W) => {
  W.people = ['Ada']; const A = W.device('Ada'); A.netConnect('ABCDE', { create: true, name: 'Ada' }); await W.run(1);
  const B = W.device('Bo'); B.netConnect('ABCDE', { name: 'Bo' }); B.netClose(); await W.run(3);
  assert.equal(W.room.seats.filter(Boolean).length, 1); assert.equal(A.NET.seats.length, 1); assert.equal(B.sock.readyState, 3);
  B.netConnect('ABCDE', { name: 'Bo' }); B.netConnect('ABCDE', { name: 'Bo' }); await W.run(3); assert.equal(W.room.seats.filter(Boolean).length, 2, 'two presses, one seat');
});
console.log(`net rest: all ${n} passed`);
process.exit(0);

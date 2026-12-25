// Strangers in the lobby, and what the relay keeps and writes: floods of messages, one person in every game, a code seen on
// the list, a second Join, Ready when the game changes, lines that die without a word, restarts. The relay's own code
// (src/index.js, src/board.js) on stand-ins for the runtime, and a clock of the test's own (devices.mjs).
// Usage: node relay/test/strangers.test.mjs [part of a test's name]
import assert from 'node:assert/strict';
import { Room, Board } from '../src/index.js';
import { nets, placeOf } from '../src/addr.js';
import { world, connect } from './stand-in.mjs';
import { virtual, pass } from './devices.mjs';

let n = 0;
const MIN = 60e3, SET = { mode: 'versus', shape: 3, size: 2, biome: 'jungle', diff: 'normal', players: 2, places: 2, sum: 'Ada\'s own words' };
/** A world whose objects' alarms ring when they're due, and that counts what Cloudflare would: rows written, alarms, requests. */
function planet() {
  const W = world(Room, Board), seen = new Map(), room0 = W.room;
  W.rows = 0; W.rings = 0; W.by = {};
  const watch = (o, name) => {
    seen.set(name, 1);
    const st = o.ctx.storage, put = st.put, set = st.setAlarm;
    st.put = (k, v) => { W.rows++; W.by[name + ' put'] = (W.by[name + ' put'] || 0) + 1; return put.call(st, k, v); }; st.setAlarm = (t) => { W.rows++; W.by[name + ' alarm'] = (W.by[name + ' alarm'] || 0) + 1; return set.call(st, t); };
    st.deleteAlarm = async () => { o.ctx.alarm = null; };
  };
  watch(W.board, '');
  const codes = new Set();
  W.room = (c) => { const r = room0(c); codes.add(c); if (!seen.has(c)) watch(r, c); return r; };
  W.each = async () => {
    for (const o of [W.board, ...[...codes].map((c) => W.room(c))]) if (o.ctx.alarm && o.ctx.alarm <= Date.now()) { o.ctx.alarm = null; W.rings++; await o.alarm(); }
    // (whatever happens: a room that is stored has an alarm, or nothing would ever wipe it)
    for (const c of codes) { const r = W.room(c); if (r.ctx.data.size) assert.ok(r.ctx.alarm, 'stored, and no alarm: ' + c); }
  };
  W.pass = async (ms, step = 1000, each) => { await pass(ms, step, async () => { if (each) await each(); await W.each(); }); await W.settle(); };
  W.kept = (c) => JSON.stringify([...W.room(c).ctx.data.values()]);
  return W;
}
const test = async (name, f) => {
  if (process.argv[2] && !name.includes(process.argv[2])) return;
  virtual();
  try { await f(planet()); n++; console.log('ok   ' + name); } catch (e) { console.log('FAIL ' + name); throw e; } finally { virtual(false); }
};
const host = async (W, code, o = {}) => {
  const H = await connect(W.room(code), { id: 'h' + code, name: o.name || 'Ada', v: 'v1', create: '1', dev: 'devh' + code }, { code, ip: o.ip || '10.2.0.1' });
  H.say({ t: 'settings', settings: { ...SET, ...o.set } });
  if (o.pub !== false) H.say({ t: 'public', on: true });
  await W.settle();
  return H;
};
const join = async (W, code, id, o = {}) => { const C = await connect(W.room(code), { id, name: o.name || 'Bo', v: 'v1', dev: o.dev === undefined ? 'dev' + id : o.dev, ...o.q }, { code, ip: o.ip || '10.3.0.' + (id.charCodeAt(0) + id.length * 7) }); await W.settle(); return C; };
const why = (C) => (C.last('error') || {}).why || 'in', listed = (W) => W.board.listed().map((g) => g.game.code);
const ready = (H) => H.last('lobby').seats.map((s) => s.ready);

/* ---- what stays after a restart (finding 0) ---- */

await test('a restart nobody comes back from: names, addresses and device codes go within minutes', async (W) => {
  for (const [code, pub, crash] of [['PRIVA', false, true], ['PUBLI', true, true], ['ASLEE', false, false]]) {
    const H = await host(W, code, { pub, set: { places: 4 } }); await join(W, code, 'b', { name: 'Zoe' });
    H.say({ t: 'prefs', ready: true }); await W.pass(6000);
    assert.ok(/Zoe/.test(W.kept(code)) && /10\.3\.0/.test(W.kept(code)), 'they are kept while people wait');
    for (const w of W.room(code).ctx.sockets) w.closed = true; // (the lines are cut; nobody is told)
    await W.sleepRoom(code, crash);
    await W.pass(11 * MIN);
    assert.equal(W.room(code).ctx.data.size, 0, code + ': all of it is gone'); assert.equal(W.room(code).ctx.alarm, null);
    assert.equal((await join(W, code, 'c')).last('error').why, 'none');
  }
});

await test('the same in a game: addresses and device codes went when it started, the rest within minutes', async (W) => {
  const H = await host(W, 'GAMEA', { pub: false }), B = await join(W, 'GAMEA', 'b', { name: 'Zoe' });
  H.say({ t: 'start', settings: SET });
  assert.ok(!/10\.\d|dev[hb]/.test(W.kept('GAMEA')), 'no address, no device code: ' + W.kept('GAMEA'));
  H.say({ t: 'turn', turn: 3, d: 3, o: [] }); B.say({ t: 'turn', turn: 3, d: 3, o: [] });
  await W.pass(2 * MIN, 1000, () => { H.say({ t: 'ping', at: 1 }); B.say({ t: 'ping', at: 1 }); });
  for (const w of W.room('GAMEA').ctx.sockets) w.closed = true;
  await W.sleepRoom('GAMEA', true);
  await W.pass(6 * MIN);
  // (the restart itself wakes nobody: the room looks when its alarm rings, at the latest when a socket would have been quiet)
  const at = Date.now();
  await W.pass(40 * MIN, 5000, () => { if (!W.room('GAMEA').ctx.data.size && !W.room('GAMEA').goneAt) W.room('GAMEA').goneAt = Date.now(); });
  assert.equal(W.room('GAMEA').ctx.data.size, 0, 'gone');
  assert.ok((W.room('GAMEA').goneAt - at) / MIN < 10, 'within ' + (W.room('GAMEA').goneAt - at) / MIN + ' min more');
});

await test('...and in a game whose players’ lines die without a word: closed, addresses and all, within minutes', async (W) => {
  const H = await host(W, 'GAMEB', { pub: false }), B = await join(W, 'GAMEB', 'b', { name: 'Zoe' }), room = W.room('GAMEB');
  H.say({ t: 'start', settings: SET });
  await W.pass(12 * MIN, 5000, () => { H.say({ t: 'ping', at: 1 }); B.say({ t: 'ping', at: 1 }); });
  assert.deepEqual([H.server.closed, B.server.closed], [false, false], 'they answer, so they stay');
  room.ctx.getWebSocketAutoResponseTimestamp = () => null; // (nor has the runtime heard anything)
  const at = Date.now(); let shut = 0, gone = 0;
  await W.pass(40 * MIN, 5000, () => { if (H.server.closed && B.server.closed) shut = shut || Date.now(); if (!room.ctx.data.size) gone = gone || Date.now(); });
  assert.ok(shut && (shut - at) / MIN <= 11, 'the lines closed after ' + (shut - at) / MIN + ' min'); assert.ok(gone && (gone - at) / MIN <= 16, 'all of it gone after ' + (gone - at) / MIN + ' min');
});

await test('whatever people do, and whenever it restarts, a stored room has an alarm and ends up wiped', async (W) => {
  let s = 5; const R = (k) => { s = (s * 48271) % 2147483647; return s % k; };
  for (let g = 0; g < 25; g++) {
    const code = 'RND' + String.fromCharCode(65 + (g % 26)) + 'A', all = [await host(W, code, { pub: g % 2 === 0, set: { places: 4 } })];
    for (let k = 0; k < 30; k++) {
      const C = all[R(all.length)], what = R(11);
      if (what === 0) all.push(await join(W, code, 'g' + g + 'k' + k));
      if (what === 1) C.drop();
      if (what === 2) C.say({ t: 'leave' });
      if (what === 3) C.say({ t: 'prefs', ready: R(2) === 1, color: R(4) });
      if (what === 4) C.say({ t: 'public', on: R(2) === 1 });
      if (what === 5) C.say({ t: 'settings', settings: { ...SET, shape: R(9), places: 2 + R(3) } });
      if (what === 6) C.say({ t: 'start', settings: SET });
      if (what === 7) await W.sleepRoom(code, false);
      if (what === 8) { if (R(2)) for (const w of W.room(code).ctx.sockets) w.closed = true; await W.sleepRoom(code, true); }
      if (what === 9) C.say({ t: 'kick', seat: R(4) });
      if (what === 10) C.say({ t: 'pause', on: R(2) === 1 });
      await W.pass(R(3) ? 2000 : R(400) * 1000);
    }
    for (const C of all) if (R(2)) C.drop();
    await W.pass(75 * MIN, 5000);
    assert.equal(W.room(code).ctx.data.size, 0, 'game ' + g + ' wiped');
  }
});

/* ---- writing (finding 9) ---- */

await test('a flood in the lobby writes next to nothing, and its line is cut', async (W) => {
  const kinds = [() => ({ t: 'prefs' }), (k) => ({ t: 'prefs', ready: k % 2 === 0 }), (k) => ({ t: 'name', name: 'N' + k }), (k) => ({ t: 'settings', settings: { ...SET, shape: k % 200 } }), (k) => ({ t: 'public', on: k % 2 === 0 }), (k) => ({ t: 'chat', text: 'x' + k })];
  for (const [i, make] of kinds.entries()) for (const rate of [40, 2]) {
    const code = 'FLD' + 'ABCDEF'[i] + (rate === 2 ? 'S' : 'F'), H = await host(W, code, { pub: false }), B = await join(W, code, 'b'), F = i === 3 || i === 4 ? H : B;
    const wrote = () => (W.by[code + ' put'] || 0) + (W.by[code + ' alarm'] || 0), was = wrote();
    let k = 0;
    await W.pass(10 * MIN, 1000, () => { for (let j = 0; j < rate; j++) if (!F.server.closed) F.say(make(k++)); });
    const rows = wrote() - was;
    if (rate === 40) assert.ok(F.server.closed && k < 2000, `${code}: cut off after ${k} messages`);
    assert.ok(rows <= (i === 4 ? 100 : 60), `${code}: ${k} messages in ten minutes wrote ${rows} rows `);
  }
});

await test('...an hour of someone pressing Ready twice a second, and what a dropped line may cost', async (W) => {
  await host(W, 'HOURA', { pub: false }); const B = await join(W, 'HOURA', 'b'), was = W.rows;
  let k = 0;
  await W.pass(60 * MIN, 1000, () => { B.say({ t: 'prefs', ready: k++ % 2 === 0 }); B.say({ t: 'prefs', ready: k++ % 2 === 0 }); });
  assert.ok(W.rows - was < 130, 'an hour wrote ' + (W.rows - was) + ' rows');
  assert.equal(W.room('HOURA').seats[1].ready, (k - 1) % 2 === 0, 'and how it ended up is what counts');
});

await test('what’s gathered isn’t lost: a sleep keeps it, everyone sees each change at once', async (W) => {
  const H = await host(W, 'GATHE', { pub: false }), B = await join(W, 'GATHE', 'b');
  const was = W.rows;
  for (let k = 0; k < 6; k++) B.say({ t: 'prefs', color: k % 4 });
  B.say({ t: 'prefs', ready: true });
  assert.deepEqual([H.last('lobby').seats[1].ready, H.last('lobby').seats[1].color], [true, 1], 'seen at once');
  assert.ok(W.rows - was <= 1);
  await W.pass(6000);
  await W.sleepRoom('GATHE', true);
  assert.deepEqual([W.room('GATHE').seats[1].ready, W.room('GATHE').seats[1].color], [true, 1], 'stored within seconds');
  const h = W.rows; for (let k = 0; k < 20; k++) B.say({ t: 'prefs', ready: true, color: 1 });
  await W.pass(8000); assert.equal(W.rows, h, 'nothing changed, nothing written');
});

/* ---- one person in every game (findings 10 and 12) ---- */

await test('one address waits in three public games at most, whatever its page says', async (W) => {
  for (let k = 0; k < 8; k++) await host(W, 'SEAT' + 'ABCDEFGH'[k], { ip: '10.4.0.' + k });
  const got = [];
  for (let k = 0; k < 8; k++) got.push(why(await join(W, 'SEAT' + 'ABCDEFGH'[k], 'x' + k, { ip: '10.9.0.1', q: k % 2 ? { open: '1' } : {} })));
  assert.deepEqual(got, ['in', 'in', 'in', 'busy', 'busy', 'busy', 'busy', 'busy'], 'three, though a full game is off the list');
  assert.equal(listed(W).length, 5, 'the rest are still there for others');
  const C = await join(W, 'SEATD', 'y', { ip: '10.9.0.1' }); assert.equal(C.last('error').seats, true, 'and their page can say why');
  assert.equal(why(await join(W, 'SEATD', 'z', { ip: '10.9.0.2' })), 'in', 'someone else gets in');
});

await test('...and takes two seats in one, with or without the code; the host’s own house takes what it likes', async (W) => {
  const H = await host(W, 'TWOTW', { set: { places: 4 } });
  assert.deepEqual([why(await join(W, 'TWOTW', 'p', { ip: '10.9.0.1' })), why(await join(W, 'TWOTW', 'q', { ip: '10.9.0.1' })), why(await join(W, 'TWOTW', 'r', { ip: '10.9.0.1' }))], ['in', 'in', 'busy']);
  void H;
  await host(W, 'HOUSE', { set: { places: 4 } });
  assert.deepEqual([why(await join(W, 'HOUSE', 'p', { ip: '10.2.0.1' })), why(await join(W, 'HOUSE', 'q', { ip: '10.2.0.1' })), why(await join(W, 'HOUSE', 'r', { ip: '10.2.0.1' }))], ['in', 'in', 'in']);
  // A private game: the code is all it takes, as ever
  await host(W, 'FRIEN', { pub: false });
  assert.deepEqual([why(await join(W, 'FRIEN', 'p', { ip: '10.9.0.1' })), why(await join(W, 'FRIEN', 'q', { ip: '10.9.0.1' })), why(await join(W, 'FRIEN', 'r', { ip: '10.9.0.1' }))], ['in', 'in', 'in']);
});

await test('the joins from one address a minute count for a page that doesn’t say it comes from the list', async (W) => {
  const asked = []; await host(W, 'RATES', { set: { places: 4 } });
  W.room('RATES').env.RL_OPEN = { limit: async ({ key }) => { asked.push(key); return { success: asked.length < 2 }; } };
  assert.equal(why(await join(W, 'RATES', 'p', { ip: '10.9.0.1' })), 'in');
  assert.equal(why(await join(W, 'RATES', 'q', { ip: '10.9.0.1' })), 'busy');
  assert.deepEqual(asked, ['10.9.0.1', '10.9.0.1']);
  delete W.room('RATES').env.RL_OPEN;
});

await test('a home line with many networks can’t fill the list; an honest host always finds a place', async (W) => {
  assert.deepEqual(nets(placeOf('2001:db8:1:2a7::5')), ['2001:db8:1:2a7::/64', '2001:db8:1:200::/56', '2001:db8:1::/48']);
  assert.deepEqual(nets('10.1.2.3'), ['10.1.2.3']);
  const say = (code, ip) => W.board.room({ code, ip, who: [], game: { code, at: Date.now() } }).json().then((a) => a.ok);
  let got = 0;
  for (let k = 0; k < 50; k++) for (let j = 0; j < 4; j++) if (await say('X' + k + '-' + j, placeOf(`2001:db8:1:${(0x200 + k).toString(16)}::1`))) got++;
  assert.equal(got, 8, 'fifty networks in one /56');
  for (let k = 0; k < 50; k++) if (await say('Y' + k, placeOf(`2001:db8:1:${(0x1000 * (1 + (k % 14)) + k).toString(16)}::1`))) got++;
  assert.equal(got, 16, 'and in one /48');
});

await test('...when it is full, whoever has the most games on it makes room, and their host hears why', async (W) => {
  const T = await host(W, 'GREED', { ip: '2001:db8:7:1::1' });
  for (let k = 0; k < 15; k++) W.board.room({ code: 'G' + k, ip: placeOf(`2001:db8:7:${(k * 0x400).toString(16)}::1`), who: [], game: { code: 'G' + k, at: Date.now() + 1000 + k } });
  for (let k = 0; W.board.games.size < 200; k++) W.board.room({ code: 'Z' + k, ip: '10.20.' + (k >> 6) + '.' + (k & 63), who: [], game: { code: 'Z' + k, at: Date.now() } });
  const H = await host(W, 'HONES', { ip: '10.30.0.1' });
  assert.equal(H.last('lobby').pub, true, 'on the list');
  assert.ok(listed(W).includes('HONES') && W.board.games.size === 200);
  assert.deepEqual([T.last('lobby').pub, T.last('note').why], [false, 'many'], 'the one that had waited longest of theirs is private again');
  const second = await host(W, 'GREEE', { ip: '2001:db8:7:9::1' });
  assert.equal(second.last('note').why, 'many', 'they can’t push others off');
});

/* ---- a code seen on the list (finding 13) ---- */

await test('private again: who saw the code on the list can’t walk in; who sits there stays; the host may open the door', async (W) => {
  const H = await host(W, 'AGAIN', { set: { places: 4 } }), B = await join(W, 'AGAIN', 'b');
  H.say({ t: 'public', on: false });
  assert.deepEqual([H.last('lobby').pub, H.last('lobby').shut], [false, true], 'the page can say that nobody gets in by the code now');
  assert.equal(why(await join(W, 'AGAIN', 'x')), 'private');
  B.drop(); assert.equal(why(await join(W, 'AGAIN', 'b')), 'in', 'back with their own id');
  H.say({ t: 'public', on: false, code: true });
  assert.equal(H.last('lobby').shut, undefined);
  assert.equal(why(await join(W, 'AGAIN', 'y')), 'in', 'by the code');
  H.say({ t: 'public', on: true }); H.say({ t: 'public', on: false });
  assert.equal(why(await join(W, 'AGAIN', 'z')), 'private', 'shut again after the next time');
  // The host leaves and it passes on, private
  const K = await host(W, 'PASSE', { set: { places: 4 } }), L = await join(W, 'PASSE', 'b');
  K.say({ t: 'leave' });
  assert.deepEqual([L.last('lobby').pub, L.last('lobby').shut, L.last('note').why], [false, true, 'left']);
  assert.equal(why(await join(W, 'PASSE', 'x')), 'private');
  // A room never public lets in whoever has the code, as ever
  await host(W, 'NEVER', { pub: false }); assert.equal(why(await join(W, 'NEVER', 'x')), 'in');
});

/* ---- Join pressed twice (finding 15) ---- */

await test('...but whoever had a seat there and only lost their line is let back in, the host too, not one who was removed or left', async (W) => {
  const cut = (C) => C.drop(1006), at = { ip: '10.3.0.77' };
  // The host's line drops for longer than the seat is kept: the game passes on, private, and they come back to it
  let H = await host(W, 'BACKH', { set: { places: 4 } }); const B = await join(W, 'BACKH', 'b'); await W.pass(20e3);
  cut(H); await W.pass(40e3); cut(H);
  assert.deepEqual([B.last('lobby').host, B.last('lobby').pub, B.last('lobby').shut, B.last('lobby').seats.length], [1, false, true, 1], 'the next one\'s, private, and the seat is free');
  H = await connect(W.room('BACKH'), { id: 'hBACKH', name: 'Ada', v: 'v1', dev: 'devhBACKH' }, { code: 'BACKH', ip: '10.2.0.1' }); await W.settle();
  assert.equal(why(H), 'in', 'back, a minute later'); assert.equal(H.last('hello').host, 1, 'as a guest');
  assert.equal(why(await join(W, 'BACKH', 'x', at)), 'private', 'nobody else is');
  // A guest, whose seat went while it was public; one who left; one who was removed; and through a sleep of the room
  const G = await host(W, 'BACKG', { set: { places: 4 } }), C = await join(W, 'BACKG', 'c'), D = await join(W, 'BACKG', 'd'), E = await join(W, 'BACKG', 'e'); await W.pass(20e3);
  cut(C); D.say({ t: 'leave' }); await W.pass(40e3); G.say({ t: 'kick', seat: 3 }); await W.settle(); void E;
  G.say({ t: 'public', on: false }); await W.pass(70e3); await W.sleepRoom('BACKG', false);
  assert.deepEqual([why(await join(W, 'BACKG', 'd')), why(await join(W, 'BACKG', 'e')), why(await join(W, 'BACKG', 'x', at))], ['private', 'removed', 'private']);
  assert.equal(why(await join(W, 'BACKG', 'c')), 'in');
  // What is kept for it: the code each made up for this one join, nothing else, a few of them, and not past the start
  const R = W.room('BACKG'); G.say({ t: 'public', on: true }); await W.settle();
  for (let k = 0; k < 20; k++) { const X = await join(W, 'BACKG', 'id' + k, { ip: '10.4.0.' + k }); X.say({ t: 'name', name: 'Zoe' + k }); cut(X); await W.pass(31e3); }
  await W.pass(70e3);
  assert.deepEqual([R.lost.length, R.lost.every((x) => /^id\d+$/.test(x))], [8, true]); assert.ok(!/Zoe|10\.4\.0/.test(W.kept('BACKG')), 'no name or address of theirs');
  G.say({ t: 'start', settings: SET }); await W.settle();
  assert.deepEqual([R.lost, /"id19"/.test(W.kept('BACKG'))], [[], false], 'forgotten at the start');
  // Alone on the list with the line down: someone who comes meanwhile doesn't cost the host the room
  const L = await host(W, 'ALONE'); await W.pass(20e3); cut(L); await W.pass(50e3);
  assert.equal(why(await join(W, 'ALONE', 'x', at)), 'full'); await W.pass(5e3);
  const L2 = await connect(W.room('ALONE'), { id: 'hALONE', name: 'Ada', v: 'v1', dev: 'devhALONE' }, { code: 'ALONE', ip: '10.2.0.1' }); await W.settle();
  assert.deepEqual([why(L2), L2.last('lobby') && L2.last('lobby').host, L2.last('lobby') && L2.last('lobby').pub], ['in', 0, true], 'the host is back in it, and it is on the list');
});

await test('a second Join from the same device takes over its own seat at once', async (W) => {
  let line = 0;
  for (const gap of [40, 800, 5000, 25000]) for (const closed of [true, false]) {
    const ip = '10.8.0.' + ++line;
    const code = 'DB' + 'ABCD'[[40, 800, 5000, 25000].indexOf(gap)] + (closed ? 'C' : 'O') + 'A', H = await host(W, code, { ip: '10.2.1.' + line });
    const one = await join(W, code, 'p1', { ip, dev: 'same', q: { open: '1' } });
    one.say({ t: 'prefs', color: 2 }); assert.equal(why(one), 'in');
    assert.equal(why(await join(W, code, 'zz')), 'full', 'a game for two is full');
    await W.pass(gap, 20);
    if (closed) one.drop();
    const two = await join(W, code, 'p2', { ip, dev: 'same', q: { open: '1' } });
    if (!closed && gap > 10000) { assert.equal(why(two), 'full', 'a second page of theirs, long after, is a second person'); continue; }
    assert.equal(why(two), 'in', `${gap} ms, ${closed ? 'closed' : 'still open'}`);
    assert.deepEqual([two.last('hello').seat, two.last('hello').host], [one.last('hello').seat, 0]);
    assert.deepEqual(H.last('lobby').seats.map((s) => s.on), [true, true], 'nobody is Away');
    if (!closed) assert.equal(one.server.closed, true, 'the first line is let go');
    await W.pass(40e3);
    assert.equal(H.last('lobby').seats.length, 2, 'and the seat stays theirs');
  }
});

await test('...in a game for four it takes one seat, not two; another device never takes yours; and the host’s seat is safe', async (W) => {
  const H = await host(W, 'FOURS', { set: { places: 4 } });
  for (let k = 0; k < 4; k++) { await join(W, 'FOURS', 'p' + k, { dev: 'same' }); await W.pass(300, 100); }
  assert.equal(H.last('lobby').seats.length, 2);
  await join(W, 'FOURS', 'q', { dev: 'other', ip: '10.3.0.99' }); await join(W, 'FOURS', 'r', { dev: '' }); assert.equal(H.last('lobby').seats.length, 4);
  // (somebody who somehow says the host's device: the host's line is up, so it's a seat of its own or none)
  const T = await host(W, 'TAKER', { set: { places: 4 } }); const X = await join(W, 'TAKER', 'x', { dev: 'devhTAKER' });
  assert.notEqual(X.last('hello').seat, T.last('hello').seat); assert.equal(T.server.closed, false);
  // A person the host removed doesn't get back in this way
  T.say({ t: 'kick', seat: X.last('hello').seat }); const Y = await join(W, 'TAKER', 'x2', { dev: 'devhTAKER' });
  assert.ok(['removed', 'in'].includes(why(Y))); assert.equal(T.last('lobby').host, 0);
});

/* ---- Ready when the game changes (finding 17) ---- */

await test('Ready is off again when the host, the map, the mode, the places or a rule changes; not for a colour or a name', async (W) => {
  const H = await host(W, 'READY', { pub: false, set: { players: 3, places: 3 } }), B = await join(W, 'READY', 'b'), C = await join(W, 'READY', 'c');
  const all = () => { for (const X of [B, C]) X.say({ t: 'prefs', ready: true }); H.say({ t: 'prefs', ready: true }); }, set = async (s) => { await W.pass(3000); H.say({ t: 'settings', settings: { ...SET, players: 3, places: 3, ...s } }); return ready(H); };
  let now = {};
  for (const [what, s] of Object.entries({ map: { shape: 4 }, mode: { mode: 'colony' }, region: { biome: 'tundra' }, size: { size: 3 }, rivals: { diff: 'hard' }, places: { places: 4 }, colonies: { players: 4 }, victory: { victory: 'capture' }, scenario: { scen: { id: 'dam' } } })) {
    all(); await W.pass(1000); assert.deepEqual(ready(H), [true, true, true]);
    now = { ...now, ...s };
    assert.deepEqual(await set(now), [false, false, false], what);
  }
  all(); await W.pass(4000);
  B.say({ t: 'prefs', color: 3 }); C.say({ t: 'name', name: 'Cy' }); H.say({ t: 'name', name: 'Eve' });
  assert.deepEqual(await set({ ...now, sum: 'said another way' }), [true, true, true], 'colours, names and the words that sum it up');
  assert.deepEqual(await set({ ...now, sum: 'said another way' }), [true, true, true], 'the same again');
  const D = await join(W, 'READY', 'd'); assert.deepEqual(ready(H), [true, true, true, false], 'someone new comes in');
  D.say({ t: 'leave' });
  // One person moved to another side: theirs only
  await set({ ...now, teams: true, teamOf: { 0: 0, 1: 1, 2: 1 } }); all(); await W.pass(3000);
  assert.deepEqual(await set({ ...now, teams: true, teamOf: { 0: 0, 1: 0, 2: 1 } }), [true, false, true], 'whose side changed');
  all(); await W.pass(3000); H.say({ t: 'leave' });
  assert.deepEqual([B.last('lobby').host, ...ready(B)], [1, false, false], 'the host has left: it’s another’s game now');
  // The host's line drops for a moment: still theirs, and Ready stays
  const K = await host(W, 'BLINK', { pub: false }), L = await join(W, 'BLINK', 'b'); L.say({ t: 'prefs', ready: true });
  K.drop(); await W.pass(5000); await join(W, 'BLINK', 'hBLINK', { ip: '10.2.0.1', dev: 'devhBLINK' });
  assert.deepEqual(L.last('lobby').seats.map((s) => s.ready), [false, true]);
  L.server.room.seats[0].ws.close(); await W.pass(40e3);
  assert.deepEqual([L.last('lobby').host, L.last('lobby').seats.find((s) => s.seat === 1).ready], [1, false], 'gone for good: the next one’s');
});

/* ---- lines that die without a word ---- */

await test('someone who vanishes without closing is forgotten within minutes: in the lobby, on the list, in the count', async (W) => {
  const answered = new Map(); // (when the runtime last answered a socket's ping)
  const alive = (o) => { o.ctx.getWebSocketAutoResponseTimestamp = (w) => answered.get(w) || null; };
  alive(W.board); const H = await host(W, 'GHOST', { set: { places: 4 } }), B = await join(W, 'GHOST', 'b'), P = await W.page(), Q = await W.page();
  alive(W.room('GHOST'));
  const ping = (...who) => () => { for (const x of who) answered.set(x.server, Date.now()); };
  await W.pass(10 * MIN, 5000, ping(H, B, P, Q));
  assert.deepEqual([H.last('lobby').seats.length, W.board.pages().length], [2, 2], 'those who answer stay, however quiet they are');
  let left = 0, gone = 0; const t0 = Date.now(); // (B's laptop is shut, Q's phone is out of reach)
  await W.pass(8 * MIN, 1000, () => { ping(H, P)(); if (!left && H.last('lobby').seats.length === 1) left = Date.now() - t0; if (!gone && W.board.pages().length === 1) gone = Date.now() - t0; });
  assert.ok(left > 3 * MIN && left < 5.6 * MIN, 'a seat in the lobby: after ' + left / MIN + ' min'); assert.ok(gone > 2 * MIN && gone < 4.2 * MIN, 'the count: after ' + gone / MIN + ' min');
  assert.ok(!/10\.3\.0/.test(W.kept('GHOST') + JSON.stringify([...W.board.ctx.data.values()])), 'and nothing of them is kept');
  const t1 = Date.now(); let off = 0; // (now the host's too)
  await W.pass(12 * MIN, 1000, () => { ping(P)(); if (!off && !listed(W).length) off = Date.now() - t1; });
  assert.ok(off && off < 5.6 * MIN, 'the game is off the list after ' + off / MIN + ' min');
  assert.equal(W.room('GHOST').ctx.data.size, 0, 'and the room is gone'); assert.ok(!/GHOST/.test(JSON.stringify([...W.board.ctx.data.values()])));
});

await test('what that costs while nothing else happens: alarms and rows an hour', async (W) => {
  const answered = new Map(), alive = (o) => { o.ctx.getWebSocketAutoResponseTimestamp = (w) => answered.get(w) || null; };
  alive(W.board);
  const pages = []; for (let k = 0; k < 300; k++) pages.push(await W.page({ ip: '10.50.' + (k >> 5) + '.' + (k & 31) }));
  await W.pass(MIN);
  const cost = async (who, set) => { const a = [W.rings, W.rows]; await W.pass(60 * MIN, 5000, () => { if (Date.now() % 25e3 < 5000) for (const w of who) answered.set(w, Date.now()); if (set) set(); }); return [W.rings - a[0], W.rows - a[1]]; };
  const board = await cost(pages.map((p) => p.server));
  assert.ok(board[0] <= 31 && board[1] <= 31, 'the count, 300 pages: ' + board);
  for (const p of pages) p.drop();
  await W.pass(5 * MIN);
  const H = await host(W, 'WAITS', { pub: false }), B = await join(W, 'WAITS', 'b'); alive(W.room('WAITS'));
  const lobby = await cost([H.server, B.server]);
  assert.ok(lobby[0] <= 19 && lobby[1] <= 19, 'a lobby two people wait in: ' + lobby);
  H.say({ t: 'start', settings: SET });
  await W.pass(2 * MIN, 5000, () => { H.say({ t: 'ping', at: 1 }); B.say({ t: 'ping', at: 1 }); });
  const quiet = await cost([H.server, B.server]);
  assert.ok(quiet[0] <= 8 && quiet[1] <= 8, 'a paused game: ' + quiet);
  console.log(`     (an hour: the count ${board}, a lobby ${lobby}, a paused game ${quiet}: alarms, rows)`);
});

console.log(`strangers tests: all ${n} passed`);

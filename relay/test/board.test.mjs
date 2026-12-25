// Tests of the public games and the players-online number: the Board (src/board.js), a room's Public switch, Remove and
// what the list of open games hears of it (src/index.js), and the word filter (src/words.js). The Worker's runtime is
// played by stand-ins (stand-in.mjs: world), the clock by this file.
// Usage: node relay/test/board.test.mjs
import assert from 'node:assert/strict';
import relay, { Room, Board } from '../src/index.js';
import { cleanText, badName } from '../src/words.js';
import { placeOf } from '../src/addr.js';
import { world, connect } from './stand-in.mjs';

let ahead = 0, n = 0;
const real = Date.now;
Date.now = () => real() + ahead;
const later = async (o, ms) => { ahead += ms; await o.alarm(); };
const test = async (name, f) => { try { await f(world(Room, Board)); n++; console.log('ok   ' + name); } catch (e) { console.log('FAIL ' + name); throw e; } };
const SET = { mode: 'versus', shape: 3, size: 2, biome: 'jungle', diff: 'normal', players: 2, places: 2, sum: 'text of the host\'s own' };
/** A room with its host in, its settings sent, and public if asked. */
const host = async (W, code, o = {}) => {
  const H = await connect(W.room(code), { id: 'h' + code, name: o.name || 'Ada', v: 'v1', create: '1' }, { code, ip: o.ip || '10.2.0.1' });
  H.say({ t: 'settings', settings: { ...SET, ...o.set } });
  if (o.pub !== false) H.say({ t: 'public', on: true });
  await W.settle();
  return H;
};
const join = (W, code, id, o = {}) => connect(W.room(code), { id, name: o.name || 'Bo', ...o.q }, { code, ip: o.ip || '10.3.0.' + id.charCodeAt(0) });
const codes = (P) => (P.last('games') || { list: [] }).list.map((g) => g.code);

await test('the number goes up and down, straight away and then at most every ten seconds', async (W) => {
  const A = await W.page();
  assert.deepEqual(A.last('online'), { t: 'online', n: 1, g: 0, v: 0 });
  const B = await W.page(), C = await W.page();
  assert.equal(B.last('online').n, 2, 'a new page hears the number as it is'); assert.equal(C.last('online').n, 3);
  assert.equal(A.last('online').n, 1, 'the others hear a little later');
  await later(W.board, 10e3);
  assert.equal(A.last('online').n, 3);
  C.drop(); B.drop();
  await later(W.board, 10e3);
  assert.equal(A.last('online').n, 1);
  const said = A.got.length;
  await later(W.board, 2 * 60e3); // (the check: nothing changed)
  assert.ok(A.got.length <= said + 1);
  // What the Board remembers of a page while it's open: when it came, and (to the runtime alone) its place. Nothing of what it asks.
  const D = await W.page({ ip: '10.1.9.9' });
  D.say({ t: 'list' }); D.say({ t: 'show', k: 2 });
  assert.equal(D.last('games').list.length, 0);
  assert.deepEqual(Object.keys(D.server.att), ['at']); assert.deepEqual(D.server.tags, ['ip:10.1.9.9']);
  assert.equal(W.board.ctx.data.size, 0, 'nothing is stored while no game waits');
});

await test('a private room is never on the list; public, it is; and what it shows', async (W) => {
  const P = await W.page({ list: true }), Q = await W.page();
  const H = await host(W, 'PRIVA', { pub: false });
  assert.equal(H.last('lobby').pub, false, 'private is the start');
  assert.equal(W.calls.length, 0, 'the Board hears nothing of a private room');
  const H2 = await host(W, 'PUBLI', { ip: '10.2.0.2', name: 'Cy' });
  assert.equal(H2.last('lobby').pub, true);
  const g = P.last('games').list;
  assert.deepEqual(g, [{ code: 'PUBLI', host: 'Cy', v: 'v1', taken: 1, places: 2, mode: 'versus', shape: 3, biome: 'jungle', size: 2, diff: 'normal', age: 0 }], 'no text of the host\'s, no address');
  assert.ok(!JSON.stringify(P.got).includes('10.2.'), 'no page ever hears an address');
  assert.equal(Q.all('games').length, 0, 'only a page that asks for the list gets it');
  await later(W.board, 10e3);
  assert.equal(Q.last('online').g, 1, 'the others hear how many');
  H.say({ t: 'public', on: true }); await W.settle(); await later(W.board, 3e3);
  assert.deepEqual(codes(P).sort(), ['PRIVA', 'PUBLI'], 'switched at any time');
  H.say({ t: 'public', on: false }); await W.settle();
  assert.equal(P.last('gone').code, 'PRIVA', 'off again: said at once');
  const late = await W.page({ list: true });
  assert.deepEqual(codes(late), ['PUBLI']);
});

await test('full, someone leaves, a new setting, the start, everyone gone', async (W) => {
  const P = await W.page({ list: true }), H = await host(W, 'AAAAA', { set: { places: 3 } });
  const B = await join(W, 'AAAAA', 'b', { q: { open: '1' } });
  assert.equal(B.last('hello').seat, 1);
  assert.equal(B.last('lobby').pub, true, 'everyone in the lobby sees which it is');
  await W.settle(); await later(W.board, 3e3);
  assert.equal(P.last('games').list[0].taken, 2);
  const C = await join(W, 'AAAAA', 'c', { q: { open: '1' } });
  await W.settle();
  assert.equal(P.last('gone').code, 'AAAAA', 'full: gone at once');
  assert.equal((await join(W, 'AAAAA', 'd', { q: { open: '1' } })).last('error').why, 'full', 'the list lets no more in than it\'s for');
  assert.equal((await join(W, 'AAAAA', 'e')).last('error').why, 'full', '...nor does the code, which is on the list for all to see');
  await W.settle();
  ahead += 30e3; C.say({ t: 'leave' });
  await W.settle(); await later(W.board, 3e3);
  const g = P.last('games').list[0];
  assert.equal(g.taken, 2); assert.ok(g.age >= 30, 'back on the list, with the time it has been open: ' + g.age);
  H.say({ t: 'settings', settings: { ...SET, places: 4, shape: 7 } }); await W.settle(); await later(W.board, 3e3);
  assert.equal(P.last('games').list[0].shape, 7); assert.equal(P.last('games').list[0].places, 4);
  const gone = P.all('gone').length;
  H.say({ t: 'start', settings: SET }); await W.settle();
  assert.equal(P.all('gone').length, gone + 1, 'started: gone at once');
  H.say({ t: 'public', on: true }); await W.settle();
  assert.equal((await W.page({ list: true })).last('games').list.length, 0, 'and it can\'t be public again');
  const H2 = await host(W, 'BBBBB'); await later(W.board, 3e3);
  assert.deepEqual(codes(P), ['BBBBB']);
  H2.drop(); await W.settle();
  assert.equal(P.last('gone').code, 'BBBBB', 'empty: gone at once');
  const H3 = await connect(W.room('BBBBB'), { id: 'hBBBBB', name: 'Ada', v: 'v1' }, { code: 'BBBBB', ip: '10.2.0.1' });
  await W.settle(); await later(W.board, 3e3);
  assert.equal(H3.last('lobby').pub, true); assert.deepEqual(codes(P), ['BBBBB'], 'the host back from a dropped connection: on it again');
  H3.say({ t: 'leave' });
  const H4 = await connect(W.room('BBBBB'), { id: 'new', name: 'Eve', create: '1' }, { code: 'BBBBB' });
  assert.equal(H4.last('lobby').pub, false, 'a new room by an old code is private');
});

await test('only the host, and never a campaign or a resumed game', async (W) => {
  const H = await host(W, 'CCCCC', { pub: false }), B = await join(W, 'CCCCC', 'b');
  B.say({ t: 'public', on: true }); B.say({ t: 'kick', seat: 0 });
  assert.equal(H.last('lobby').pub, false); assert.equal(H.server.closed, false);
  for (const set of [{ cg: { rounds: 3 } }, { resume: { gid: 'g' } }]) {
    H.say({ t: 'settings', settings: set }); assert.deepEqual(H.last('lobby').settings, set);
    H.say({ t: 'public', on: true }); assert.equal(H.last('lobby').pub, false, 'refused');
  }
  H.say({ t: 'kick', seat: 0 }); H.say({ t: 'kick', seat: 9 }); H.say({ t: 'kick' });
  assert.equal(H.last('lobby').seats.length, 2);
  const alone = await connect(new Room((await import('./stand-in.mjs')).roomState(), {}), { id: 'x', name: 'X', create: '1' });
  assert.ok(!alone.last('hello').caps.includes('open'), 'no Board, no switch'); assert.ok(H.last('hello').caps.includes('open'));
});

await test('a removed player can\'t come back; a household and a reloaded page aren\'t shut out with them', async (W) => {
  const H = await host(W, 'DDDDD'), B = await join(W, 'DDDDD', 'b', { ip: '10.9.0.1', q: { dev: 'tokb' } });
  H.say({ t: 'kick', seat: 1 });
  assert.equal(B.last('error').why, 'removed'); assert.equal(B.server.closed, true);
  assert.equal(H.last('lobby').seats.length, 1);
  assert.equal((await join(W, 'DDDDD', 'b', { ip: '10.9.0.1' })).last('error').why, 'removed', 'the same address');
  assert.equal((await join(W, 'DDDDD', 'b2', { ip: '10.9.0.7', q: { dev: 'tokb' } })).last('error').why, 'removed', 'the same device from another');
  await W.sleepRoom('DDDDD');
  assert.equal((await join(W, 'DDDDD', 'b3', { ip: '10.9.0.1', q: { open: '1' } })).last('error').why, 'removed', 'still so after a sleep');
  const C = await join(W, 'DDDDD', 'c', { ip: '10.9.0.2' });
  assert.ok(C.last('hello'), 'anyone else is welcome');
  // Two in one house: removing one keeps out their device, not the other's.
  const E = await host(W, 'EEEEE', { ip: '10.9.1.1', set: { places: 4 } });
  await join(W, 'EEEEE', 'f', { ip: '10.9.1.1', q: { dev: 'tokf' } });
  E.say({ t: 'kick', seat: 1 });
  assert.equal((await join(W, 'EEEEE', 'f', { ip: '10.9.1.1', q: { dev: 'tokf' } })).last('error').why, 'removed');
  assert.ok((await join(W, 'EEEEE', 'g', { ip: '10.9.1.1', q: { dev: 'tokg' } })).last('hello'), 'the host\'s own house may still come in');
  // A page reloaded in the lobby has its old seat again, at once, but isn't Ready for having been so before.
  const K = await join(W, 'EEEEE', 'k', { ip: '10.9.2.2', q: { dev: 'tokk' } }); K.say({ t: 'prefs', ready: true }); K.drop();
  const K2 = await join(W, 'EEEEE', 'k2', { ip: '10.9.2.2', q: { dev: 'tokk' } });
  assert.equal(K2.last('hello').seat, K.last('hello').seat); assert.equal(K2.last('lobby').seats.length, 3); assert.equal(K2.last('lobby').seats[2].ready, false);
  K2.say({ t: 'leave' });
  assert.ok((await join(W, 'EEEEE', 'k3', { ip: '10.9.2.2', q: { dev: 'tokk' } })).last('hello'));
});

await test('strangers who close the page free their seat; a private lobby keeps it', async (W) => {
  const H = await host(W, 'FFFFF', { set: { places: 2 } }), P = await W.page({ list: true });
  const B = await join(W, 'FFFFF', 'b', { q: { open: '1' } }); await W.settle();
  assert.equal(P.last('gone').code, 'FFFFF');
  B.say({ t: 'prefs', ready: true }); B.drop();
  assert.equal(H.last('lobby').seats.length, 2, 'away, for a moment');
  assert.equal((await join(W, 'FFFFF', 'c', { q: { open: '1' } })).last('error').why, 'full', 'the seat is still theirs');
  await later(W.room('FFFFF'), 30e3); await W.settle(); await later(W.board, 3e3);
  assert.equal(H.last('lobby').seats.length, 1); assert.deepEqual(codes(P), ['FFFFF'], 'and the game is on the list again');
  assert.ok((await join(W, 'FFFFF', 'c', { q: { open: '1' } })).last('hello'));
  const R = await host(W, 'GGGGG', { pub: false, ip: '10.2.0.9' }), D = await join(W, 'GGGGG', 'd');
  D.drop(); await later(W.room('GGGGG'), 60e3);
  assert.equal(R.last('lobby').seats.length, 2, 'private: as ever');
  assert.equal((await join(W, 'GGGGG', 'e', { q: { open: '1' } })).last('error').why, 'private', 'no way in from the list');
});

await test('asleep: a room and the Board wake up knowing what they knew', async (W) => {
  const P = await W.page({ list: true }), H = await host(W, 'HHHHH', { set: { places: 3 } });
  await W.sleepBoard(); await W.sleepRoom('HHHHH');
  assert.deepEqual(codes(await W.page({ list: true })), ['HHHHH'], 'the list is still there');
  await join(W, 'HHHHH', 'b', { q: { open: '1' } }); await W.settle(); await later(W.board, 10e3);
  assert.equal(P.last('games').list[0].taken, 2, 'and still changes'); assert.equal(P.last('online').n, 2);
  await W.sleepRoom('HHHHH');
  H.say({ t: 'public', on: false }); await W.settle();
  assert.equal(P.last('gone').code, 'HHHHH', 'a woken room takes itself off');
  assert.ok(!JSON.stringify([...W.board.ctx.data]).includes('HHHHH'), 'and nothing of it is kept');
  // A number still owed when the Board fell asleep goes out all the same.
  const Q = await W.page(); await W.sleepBoard();
  await later(W.board, 10e3);
  assert.equal(P.last('online').n, 3); Q.drop();
});

await test('the check: a dead page, a dead host, a room that never said goodbye, the Board out of reach', async (W) => {
  const P = await W.page({ list: true }), dead = await W.page();
  let heard = new Map([[P.server, () => Date.now()]]);
  W.board.ctx.getWebSocketAutoResponseTimestamp = (w) => (heard.has(w) ? new Date(heard.get(w)()) : null);
  const H = await host(W, 'JJJJJ'), L = await host(W, 'KKKKK', { ip: '10.2.0.3' });
  W.room('JJJJJ').ctx.getWebSocketAutoResponseTimestamp = () => null; // (its host's laptop is shut)
  W.room('KKKKK').ctx.getWebSocketAutoResponseTimestamp = () => new Date(Date.now());
  await later(W.board, 10e3);
  assert.equal(P.last('online').n, 2); assert.equal(P.last('online').g, 2);
  await later(W.board, 3 * 60e3); await W.settle();
  assert.equal(dead.server.closed, true, 'a page gone quiet is let go');
  for (const c of ['JJJJJ', 'KKKKK']) await later(W.room(c), 65e3); await W.settle();
  assert.equal(H.server.closed, true, 'so is a host, by the room\'s own check'); assert.equal(L.server.closed, false);
  assert.equal(P.all('gone').at(-1).code, 'JJJJJ');
  await later(W.board, 10e3);
  assert.equal(P.last('online').n, 1); assert.equal(P.last('online').g, 1);
  W.down = true; L.say({ t: 'leave' }); await W.settle();
  assert.equal(W.board.games.size, 1, 'the room couldn\'t say it was over');
  await later(W.board, 11 * 60e3); await W.settle();
  assert.equal(W.board.games.size, 0, 'the check finds out');
});

await test('limits: public games and pages from one address, a flicked switch, a chattering page', async (W) => {
  for (const c of ['L1111', 'L2222', 'L3333', 'L4444']) assert.equal((await host(W, c.replace(/1/g, 'A'), { ip: '10.5.5.5' })).last('lobby').pub, true);
  const H = await host(W, 'LMORE', { ip: '10.5.5.5' });
  assert.equal(H.last('note').why, 'many'); assert.equal(H.last('lobby').pub, false, 'one too many: private, and the host hears why');
  assert.equal((await host(W, 'OTHER', { ip: '10.5.5.6' })).last('lobby').pub, true);
  const socks = [];
  for (let k = 0; k < 41; k++) socks.push(await W.page({ ip: '10.6.6.6' }));
  assert.deepEqual([socks[39].status, socks[40].status], [101, 429]);
  const F = await host(W, 'FLICK', { ip: '10.5.5.7' }), before = W.calls.length;
  for (let k = 0; k < 200; k++) F.say({ t: 'public', on: k % 2 === 0 });
  await W.settle();
  assert.ok(W.calls.length - before <= 8, 'the Board hears a few of two hundred: ' + (W.calls.length - before));
  const R = W.room('FLICK'), S = R.seats[0]; ahead += 20e3; if (S.later) R.takeLater(S.ws, S);
  clearTimeout(R.tell.timer); R.tell.timer = 0; await R.tellBoard(); await W.settle();
  assert.ok(!W.board.games.has('FLICK'), 'and how it ended up');
  for (let k = 0; k < 25; k++) socks[0].say({ t: 'list' });
  assert.equal(socks[0].server.code, 1008);
});

await test('the word filter: names and chat, and what it leaves alone', async (W) => {
  const rot = (s) => s.replace(/[a-z]/g, (c) => String.fromCharCode(((c.charCodeAt(0) - 84) % 26) + 97));
  for (const s of ['hello, attack at 5!', 'send 455 ore to 80085', 'Scunthorpe therapist assassin classic cocktail raccoon Nigeria swanky', 'a b c d e', 'push it']) assert.equal(cleanText(s), s);
  assert.equal(cleanText(rot('jung gur shpx') + '!'), 'what the f***!');
  for (const s of ['shpxvat', 'fu1g', 'f u v g', 'F.u.v.g'.toLowerCase(), 'shhhhpx', 'ohyyfuvg', 'fuvggl', 'fuvggvat', 'cbeaf', 'fcvpf', 'fu1gurnq']) assert.ok(/^[a-z]\*+$/.test(cleanText(rot(s))), s);
  for (const s of ['Ishita', 'Akshita', 'Harshita', 'Kinoshita', 'Takeshita', 'Yamashita', 'Matsushita', 'Yoshito', 'Siriporn', 'Somporn', 'Shittu', 'Peniston', 'Cumming', 'Yoshi7', 'Sushi7', 'Hoshi 7', 'Spicy', 'Spicer', 'Cocky', 'Fagan', 'Analise', 'Mr. Hitchcock']) assert.ok(!badName(s), s);
  for (const s of ['that attack was spicy', 'spices', 'a chink in the wall', 'summa cum laude', 'raze it with 7 tanks']) assert.equal(cleanText(s), s);
  assert.ok(badName(rot('k_shpx_k'))); assert.ok(badName(rot('k_fuvg_k'))); assert.ok(!badName('Dick')); assert.ok(!badName('Mr. Hancock'));
  const H = await host(W, 'WWWWW'), B = await join(W, 'WWWWW', 'b', { name: rot('fuvgybeq') });
  assert.equal(H.last('lobby').seats[1].name, 'Player');
  B.say({ t: 'name', name: rot('phag') }); assert.equal(H.last('lobby').seats[1].name, 'Player');
  B.say({ t: 'chat', text: rot('fuvg') + ' happens' }); assert.equal(H.last('chat').text, 's*** happens');
});

await test('the Worker: /online is for sockets, counted by address; the Board\'s own door is shut to it', async (W) => {
  const env = { BOARD: { idFromName: (c) => c, get: () => ({ fetch: (r) => ({ status: 101, url: r.url }) }) }, RL_ONLINE: { limit: async ({ key }) => ({ success: key !== '10.8.8.8' }) } };
  const call = (p, h = {}) => relay.fetch({ url: 'https://relay' + p, method: 'GET', headers: { get: (k) => ({ upgrade: 'websocket', 'cf-connecting-ip': '1.1.1.1', ...h })[k.toLowerCase()] ?? null } }, env);
  assert.equal((await call('/online')).status, 101);
  assert.equal((await call('/online', { upgrade: null })).status, 426);
  assert.equal((await call('/online', { 'cf-connecting-ip': '10.8.8.8' })).status, 429);
  assert.equal((await call('/room')).status, 404); assert.equal((await call('/listing')).status, 404);
  // Joining from the list has a limit of its own: over it, a refusal the game has words for; by code it isn't touched.
  Object.assign(env, { ROOMS: { idFromName: (c) => c, get: () => ({ fetch: async () => 'in' }) }, RL_OPEN: { limit: async ({ key }) => ({ success: key !== '10.8.8.9' }) } });
  globalThis.WebSocketPair ||= class { constructor() { const s = { got: [], accept() {}, send(t) { s.got.push(t); }, close() {} }; globalThis.__pair = s; return [{}, s]; } };
  const room = (q, ip) => call('/room/ABCDE?id=x&name=y&v=1' + q, { 'cf-connecting-ip': ip }).catch((e) => String(e));
  assert.equal(await room('&open=1', '10.8.8.10'), 'in'); assert.equal(await room('', '10.8.8.9'), 'in'); assert.notEqual(await room('&open=1', '10.8.8.9'), 'in');
  delete env.BOARD; assert.equal((await call('/online')).status, 404, 'a relay without a Board answers as today\'s does');
});
/** The relay restarted, as every deploy does: all lines cut at once and no handler told (or, who: only theirs), the room anew from storage. */
const restart = async (W, code, who) => { const c = W.room(code).ctx; for (const w of who || c.sockets) w.closed = true; if (c.alarm && c.alarm <= Date.now()) c.alarm = null; return W.sleepRoom(code); };
const back = (W, code, id, o = {}) => connect(W.room(code), { id, name: o.name || 'Ada', v: 'v1', ...o.q }, { code, ip: o.ip || '10.2.0.1' });

await test('a restart long after the last change ends neither a quiet lobby nor a paused game', async (W) => {
  for (const [code, game] of [['QUIET', false], ['PAUSE', true]]) {
    const H = await host(W, code, { pub: false }); await join(W, code, 'b');
    W.room(code).ctx.getWebSocketAutoResponseTimestamp = () => new Date(Date.now()); // (their pages ping, and the runtime answers)
    if (game) { H.say({ t: 'start', settings: SET }); H.say({ t: 'pause', on: true, p: 0 }); }
    ahead += 40 * 60e3; // (nothing said, and nothing stored, for forty minutes)
    const R = await restart(W, code);
    assert.ok(R.ctx.alarm > Date.now() + 4 * 60e3, 'they have five minutes from now');
    ahead += 60e3;
    const H2 = await back(W, code, 'h' + code, game ? { q: { since: '1' } } : {}), B2 = await back(W, code, 'b', { name: 'Bo', ip: '10.3.0.98', q: game ? { since: '1' } : {} });
    assert.deepEqual([H2.last('hello').seat, B2.last('hello').seat, H2.last('hello').started], [0, 1, game]);
    await later(R, 5 * 60e3);
    assert.ok(R.ctx.data.has('room') && !H2.server.closed, 'with them back the alarm wipes nothing');
    if (game) { H2.say({ t: 'pause', on: false, p: 0 }); assert.equal(B2.last('pause').on, false, 'and the game goes on'); assert.ok(B2.last('pause').seq > 1e6); }
  }
  // Nobody comes back: gone after the five minutes, as ever, however often it's woken meanwhile.
  const R = await restart(W, 'QUIET'), due = R.ctx.alarm;
  ahead += 60e3;
  const R2 = await W.sleepRoom('QUIET');
  assert.equal(R2.ctx.alarm, due, 'another waking doesn\'t put it off');
  await later(R2, 4 * 60e3 + 1);
  assert.equal(R2.ctx.data.size, 0); assert.equal((await back(W, 'QUIET', 'hQUIET')).last('error').why, 'none');
  // An alarm the room had set for something else (Bo's seat in a public lobby) isn't taken for that one.
  await host(W, 'ALARM'); const Bo = await join(W, 'ALARM', 'b'); Bo.say({ t: 'prefs', ready: true }); Bo.drop();
  const R3 = W.room('ALARM'), soon = R3.ctx.alarm; assert.ok(soon <= Date.now() + 30e3);
  for (const w of R3.ctx.sockets) w.closed = true;
  ahead += 30e3; const R4 = await W.sleepRoom('ALARM'); await R4.alarm(); // (nothing woke it before)
  assert.ok(R4.ctx.data.has('room')); assert.ok(R4.ctx.alarm > Date.now() + 4 * 60e3);
  assert.equal((await back(W, 'ALARM', 'hALARM')).last('hello').seat, 0);
});

await test('the host leaves: whoever has waited longest is host, not a stranger who takes the free seat', async (W) => {
  const H = await host(W, 'MMMMM', { set: { places: 4 } }), B = await join(W, 'MMMMM', 'b'), C = await join(W, 'MMMMM', 'c', { name: 'Cy' });
  assert.equal(B.last('lobby').host, 0);
  const L = await W.page({ list: true }); assert.equal(L.last('games').list[0].host, 'Ada');
  H.say({ t: 'leave' }); await W.settle();
  assert.equal(B.last('lobby').host, 1);
  assert.equal(B.last('lobby').pub, false, 'the one who made it public has gone: private again'); assert.equal(L.last('gone').code, 'MMMMM');
  assert.equal(B.got.at(-1).why, 'left', 'the new host is told'); assert.equal(C.last('note'), undefined);
  await later(W.board, 10e3); assert.ok(!JSON.stringify(L.got).includes('"Bo"'), 'and his name was never on the list');
  assert.equal((await join(W, 'MMMMM', 'd', { q: { open: '1' } })).last('error').why, 'private');
  B.say({ t: 'public', on: true }); await W.settle(); await later(W.board, 3e3);
  assert.equal(L.last('games').list[0].host, 'Bo', 'by his own choice it is');
  const D = await join(W, 'MMMMM', 'd', { name: 'Dee', q: { open: '1' } });
  assert.deepEqual(D.last('lobby').seats.map((s) => s.seat), [1, 0, 2], 'the host first, for pages that deal the places in this order');
  assert.equal(D.last('hello').seat, 0, 'the free seat'); assert.equal(D.last('hello').host, 1); assert.equal(B.last('lobby').host, 1, 'and Bo is host still');
  D.say({ t: 'kick', seat: 1 }); D.say({ t: 'public', on: false });
  assert.equal(B.server.closed, false); assert.equal(B.last('lobby').pub, true, 'the stranger can do nothing of a host\'s');
  await W.sleepRoom('MMMMM'); C.say({ t: 'prefs', ready: true });
  assert.equal(C.last('lobby').host, 1, 'the same after a sleep');
  B.drop();
  assert.equal(C.last('lobby').host, 1, 'his line drops: his still, for as long as his seat is kept');
  C.say({ t: 'kick', seat: 1 }); C.say({ t: 'start', settings: SET });
  assert.equal(C.last('lobby').seats.length, 3); assert.equal(C.last('lobby').started, false, 'nobody stands in for him meanwhile');
  const B2 = await back(W, 'MMMMM', 'b', { name: 'Bo', ip: '10.3.0.98' });
  B2.say({ t: 'kick', seat: 0 }); assert.equal(D.last('error').why, 'removed');
  B2.drop(); await later(W.room('MMMMM'), 30e3);
  assert.equal(C.last('lobby').host, 2, 'gone for good: then the next longest'); assert.equal(C.last('lobby').pub, false); assert.equal(C.last('note').why, 'left');
  // A private room: the same, and after half a minute the next one may host; the first is host again when back, however late.
  const F = await host(W, 'FRIEN', { pub: false }), G = await join(W, 'FRIEN', 'g');
  F.drop(); assert.equal(G.last('lobby').host, 0);
  for (const m of [{ t: 'kick', seat: 0 }, { t: 'public', on: true }, { t: 'start', settings: SET }]) G.say(m);
  assert.deepEqual([G.last('lobby').seats.length, G.last('lobby').pub, G.last('lobby').started], [2, false, false]);
  await later(W.room('FRIEN'), 30e3); assert.equal(G.last('lobby').host, 1);
  const F2 = await back(W, 'FRIEN', 'hFRIEN'); assert.equal(F2.last('hello').host, 0);
  G.say({ t: 'kick', seat: 0 }); assert.equal(G.last('lobby').seats.length, 2);
  F2.drop(); await later(W.room('FRIEN'), 30e3); G.say({ t: 'kick', seat: 0 }); assert.equal(G.last('lobby').seats.length, 1, 'an empty seat may go');
  assert.equal((await back(W, 'FRIEN', 'hFRIEN')).last('hello').host, 1, 'but they aren\'t shut out');
  // A room stored by the relay before this one, whose seats have no number.
  const O = await host(W, 'OLDER', { pub: false }), P = await join(W, 'OLDER', 'b'), data = W.room('OLDER').ctx.data, room = data.get('room');
  for (const s of room.seats) if (s) delete s.n;
  data.set('room', room); await W.sleepRoom('OLDER');
  P.say({ t: 'prefs', ready: true }); assert.equal(P.last('lobby').host, 0);
  O.say({ t: 'leave' }); const Q = await join(W, 'OLDER', 'q');
  assert.equal(Q.last('hello').seat, 0); assert.equal(Q.last('hello').host, 1);
  P.say({ t: 'start', settings: SET }); assert.deepEqual(Q.last('start').players.map((x) => x.seat), [1, 0], 'a page from before this says no order: the host has the first place');
});

await test('a seat left while the room slept, or by a restart, is freed in a public game', async (W) => {
  const P = await W.page({ list: true }), ring = async (R) => { const due = R.ctx.alarm; assert.ok(due, 'an alarm is set'); if (due > Date.now()) ahead += due - Date.now(); R.ctx.alarm = null; await R.alarm(); await W.settle(); return due; };
  // Bo's line goes with nobody told, and the room wakes twice before his time is up.
  const H = await host(W, 'NNNNN'), B = await join(W, 'NNNNN', 'b', { q: { open: '1' } }); await W.settle();
  let R = await restart(W, 'NNNNN', [B.server]);
  const first = R.ctx.alarm; assert.ok(first <= Date.now() + 30e3);
  ahead += 20e3; R = await W.sleepRoom('NNNNN');
  assert.ok(R.ctx.alarm <= first + 1000, 'waking again doesn\'t start his time over');
  await ring(R); await later(W.board, 3e3);
  assert.equal(H.last('lobby').seats.length, 1); assert.deepEqual(codes(P), ['NNNNN'], 'on the list again');
  assert.ok(R.ctx.alarm > Date.now() + 60e3, 'and the next alarm is only the one a stored room always has');
  // Everyone's line goes (a deploy); only the host comes back.
  const H2 = await host(W, 'PPPPP', { ip: '10.2.0.7' }); await join(W, 'PPPPP', 'b', { q: { open: '1' } }); await W.settle();
  R = await restart(W, 'PPPPP');
  ahead += 5e3;
  const H3 = await back(W, 'PPPPP', 'hPPPPP', { ip: '10.2.0.7' });
  assert.equal(H3.last('lobby').pub, true); assert.equal(H3.last('lobby').seats.length, 2);
  await ring(R); await later(W.board, 3e3);
  assert.equal(H3.last('lobby').seats.length, 1); assert.ok(codes(P).includes('PPPPP'));
  R = await W.sleepRoom('PPPPP');
  assert.ok(R.seats[0].on && !R.seats[0].away, 'and the host isn\'t taken for gone');
  // Switched to Public only after that: the same.
  await host(W, 'RRRRR', { pub: false, ip: '10.2.0.8' }); await join(W, 'RRRRR', 'b');
  R = await restart(W, 'RRRRR');
  const H4 = await back(W, 'RRRRR', 'hRRRRR', { ip: '10.2.0.8' });
  ahead += 60e3; H4.say({ t: 'public', on: true }); await ring(R); await later(W.board, 3e3);
  assert.equal(H4.last('lobby').seats.length, 1); assert.ok(codes(P).includes('RRRRR'));
});

await test('no room on the list: the host hears why after the lobby that would hide it', async (W) => {
  for (const c of ['SAAAA', 'SBBBB', 'SCCCC', 'SDDDD']) await host(W, c, { ip: '10.5.5.8' });
  const H = await host(W, 'SMORE', { ip: '10.5.5.8' });
  assert.equal(H.got.at(-1).t, 'note'); assert.equal(H.last('lobby').pub, false);
});

await test('the rooms can\'t be reached: said in words old and new pages know, and a reconnect just waits', async () => {
  let why = 'Exceeded allowed duration in Durable Objects free tier.', got = [], code = 0;
  const no = { idFromName: (c) => c, get: () => ({ fetch: async () => { throw new Error(why); } }) }, warn = console.warn;
  const call = (p) => relay.fetch({ url: 'https://relay' + p, method: 'GET', headers: { get: (k) => ({ upgrade: 'websocket', 'cf-connecting-ip': '1.1.1.1' })[k.toLowerCase()] ?? null } }, { ROOMS: no, BOARD: no });
  globalThis.WebSocketPair = function () { return { 0: {}, 1: { accept() {}, send: (t) => got.push(JSON.parse(t)), close: (c) => { code = c; } } }; };
  console.warn = () => {};
  try {
    assert.equal((await call('/room/ABCDE?id=a&create=1')).status, 101);
    assert.deepEqual(got, [{ t: 'error', why: 'busy', day: true }]); assert.equal(code, 1000);
    assert.equal((await call('/room/ABCDE?id=a&since=40')).status, 503, 'a game under way tries again later');
    assert.equal((await call('/online')).status, 503);
    got = [];
    for (const e of ['Durable Object exceeded its CPU time limit and was reset.', 'Durable Object reset because its code was updated.']) { why = e; assert.equal((await call('/room/ABCDE?id=a')).status, 503); }
    assert.deepEqual(got, [], 'anything else is over in a moment: the page tries again');
  } finally { console.warn = warn; }
});

await test('what a stranger hosting sends reaches nobody\'s page as markup, nor as a million cards', async (W) => {
  const H = await host(W, 'XXXXX', { set: { places: 3 } }), B = await join(W, 'XXXXX', 'b', { q: { open: '1' } }), was = B.all('lobby').length;
  H.say({ t: 'settings', settings: { ...SET, cg: { resume: { turn: '<img src=x onerror=alert(1)>', sides: [], ai: [] } } } });
  H.say({ t: 'settings', settings: { ...SET, resume: { gid: 'x' } } });
  H.say({ t: 'public', on: false }); H.say({ t: 'settings', settings: { cg: {} } });
  for (const x of [{ players: 1e6 }, { players: '2' }, { players: 2.5 }, { players: -1 }, { cols: 9 }, { slotsN: 1e9 }]) H.say({ t: 'settings', settings: { ...SET, ...x } });
  H.say({ t: 'start', settings: { ...SET, cg: {} } }); H.say({ t: 'start', settings: { ...SET, cols: 2000 } });
  assert.deepEqual(B.got.slice(-1)[0].settings, SET && { ...SET, places: 3 }); assert.equal(B.all('lobby').length, was + 1, 'only the switch was heard');
  assert.equal(B.all('start').length, 0);
  for (const x of [{ biome: 'x"), url("https://them/pic' }, { sum: '<b>' }, { sum: 'a > b' }, { mods: ['ok', '<i>'] }, { look: { '<i>': 1 } }, { a: { b: [{ c: '"' }] } }, JSON.parse('{"__proto__":{"cg":{"x":1}}}')]) { H.say({ t: 'settings', settings: { ...SET, ...x } }); H.say({ t: 'start', settings: { ...SET, ...x } }); }
  assert.equal(B.all('lobby').length, was + 1); assert.equal(B.all('start').length, 0, 'nor is a game begun with them');
  const fine = { ...SET, sum: 'Ada\'s game & more', mods: ['i'], look: [1, null, true], places: [{ name: 'Ada', back: true }] };
  H.say({ t: 'settings', settings: fine }); assert.deepEqual(B.last('lobby').settings, fine, 'the game\'s own go through, a list of places too');
  H.say({ t: 'start', settings: SET }); assert.equal(B.all('start').length, 1);
  B.say({ t: 'turn', turn: 3, o: [['fgName', [1, '\u003cimg src=x\u003e'], 2]] }); assert.deepEqual(H.last('turn').o, [['fgName', [1, 'img src=x'], 2]]);
  B.say({ t: 'part', id: 'a', k: 0, n: 1, s: '{"a":"<"}' }); assert.equal(H.last('part'), undefined, 'and pieces of nothing in particular go nowhere (play.test.mjs has the rest)');
});

await test('one person with two seats, and a whole street of addresses', async (W) => {
  const H = await host(W, 'YYYYY', { set: { places: 4 } }), two = (id, o) => join(W, 'YYYYY', id, { ip: '10.7.0.1', q: { open: '1', dev: 'dev' + id }, ...o });
  await two('p'); await two('q');
  assert.equal((await two('r')).last('error').why, 'busy', 'two seats from one address by the list');
  H.say({ t: 'kick', seat: 1 });
  assert.ok((await two('s')).last('hello'), 'back once: it may have been the other one of the house');
  H.say({ t: 'kick', seat: 1 });
  assert.equal((await two('t')).last('error').why, 'removed', 'not twice');
  assert.ok(W.room('YYYYY').seats[2], 'the other keeps the seat'); H.say({ t: 'kick', seat: 2 });
  assert.equal((await two('u')).last('error').why, 'removed');
  const S = await join(W, 'YYYYY', 'v', { ip: '10.2.0.1', q: { dev: 'v' } });
  for (let k = 0; k < 3; k++) H.say({ t: 'kick', seat: S.last('hello').seat });
  assert.ok((await join(W, 'YYYYY', 'w', { ip: '10.2.0.1', q: { dev: 'w' } })).last('hello'), 'the host\'s own address is never shut out');
  // IPv6: the first half of the address is the line.
  assert.deepEqual(['1.2.3.4', '::ffff:1.2.3.4', '2001:DB8:0:7:1:2:3:4', '2001:db8:0:7::9', '2001:db8::1', 'fe80::1%eth0', '::1', null].map(placeOf), ['1.2.3.4', '1.2.3.4', '2001:db8:0:7::/64', '2001:db8:0:7::/64', '2001:db8:0:0::/64', 'fe80:0:0:0::/64', '0:0:0:0::/64', 'local']);
  const pages = [];
  for (let k = 0; k < 41; k++) pages.push(await W.page({ ip: '2001:db8:0:7::' + k.toString(16) }));
  assert.deepEqual([pages[39].status, pages[40].status], [101, 429]);
  assert.equal((await W.page({ ip: '2001:db8:0:8::1' })).status, 101);
  const A = await W.page(), Z = await W.page();
  for (let k = 0; k < 30; k++) A.server.room.webSocketMessage(A.server, 'x'.repeat(201)); Z.server.room.webSocketMessage(Z.server, new ArrayBuffer(4));
  assert.deepEqual([A.server.code, Z.server.code], [1008, 1008], 'a page that sends what the game never does is cut off at once');
});
console.log(`board tests: all ${n} passed`);

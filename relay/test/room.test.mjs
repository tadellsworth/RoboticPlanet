// Tests of the relay's game rooms (src/index.js, Room) for what came with polish round 3: hello's caps, each seat's
// Ready and colour in the lobby, lobby chat, and in a game chat lines, pings and cursors passed on unnumbered (to: only
// those players) and never logged. The Worker's WebSocketPair and Response are played by small stand-ins.
// Also: a room that sleeps (the Hibernation API) and wakes keeps its lobby, game and seats; the limits per socket and
// per address. The Worker's runtime is played by stand-ins (stand-in.mjs).
// Usage: node relay/test/room.test.mjs
import assert from 'node:assert/strict';
import { Room } from '../src/index.js';

import { roomState, connect, sleep } from './stand-in.mjs';

const room = new Room(roomState(), {});
const A = await connect(room, { id: 'a', name: 'Tad', create: '1' });
const B = await connect(room, { id: 'b', name: 'Sam' });
const C = await connect(room, { id: 'c', name: 'Kim' });
assert.deepEqual(A.last('hello').caps, ['chat', 'prefs', 'resume', 'kick', 'icon', 'card'], 'hello lists what this relay does');

// Ready and colour: kept per seat, in the lobby's seats.
B.say({ t: 'prefs', ready: true, color: 2 });
let seats = A.last('lobby').seats;
assert.equal(seats[1].ready, true); assert.equal(seats[1].color, 2);
assert.equal(seats[0].ready, false); assert.equal(seats[0].color, -1);
B.say({ t: 'prefs', color: 9 }); // (out of range: ignored)
assert.equal(A.last('lobby').seats[1].color, 2);
B.say({ t: 'prefs', ready: false });
assert.equal(A.last('lobby').seats[1].ready, false, 'Ready can be taken back');

// Lobby chat: to the others (not back to the sender), cleaned, rate-limited.
B.say({ t: 'chat', text: 'hi\u0007 all', id: 'x1' });
assert.equal(A.last('chat').text, 'hi  all', 'arrives, a control character made a space');
assert.equal(A.last('chat').by, 1); assert.equal(A.last('chat').name, 'Sam');
assert.ok(!/\u0007/.test(A.last('chat').text), 'control characters go');
assert.equal(B.all('chat').length, 0, 'not echoed to the sender');
assert.equal(C.all('chat').length, 1);
for (let k = 0; k < 10; k++) B.say({ t: 'chat', text: 'spam ' + k });
assert.equal(A.all('chat').length, 6, 'six lines in five seconds at most');
B.say({ t: 'chat', text: '   ' });
assert.equal(A.all('chat').length, 6, 'an empty line is dropped');

// Start: three people, then a game.
A.say({ t: 'start', settings: { mode: 'versus' } });
assert.ok(A.last('start'));
const seq0 = room.seq;
// In a game: chat to the team only (players 0 and 2), unnumbered and not logged.
A.say({ t: 'chat', text: 'go north', team: true, to: [2], id: 'g1' });
assert.equal(C.last('chat').text, 'go north'); assert.equal(C.last('chat').p, 0); assert.equal(C.last('chat').seq, undefined);
assert.ok(!B.all('chat').some((m) => m.text === 'go north'), 'the rival never gets the team\'s line');
assert.equal(room.seq, seq0, 'chat takes no number'); assert.ok(!room.log.some(([, t]) => /go north/.test(t)), '...and is not logged');
// A ping to a teammate only; a cursor (no to) to everyone else.
A.say({ t: 'mark', x: 3, y: 4, to: [2] });
assert.equal(C.last('mark').x, 3); assert.equal(B.all('mark').length, 0);
A.say({ t: 'cur', x: 1, y: 1 });
assert.equal(B.all('cur').length, 1); assert.equal(C.all('cur').length, 1); assert.equal(A.all('cur').length, 0);
// Game messages are still numbered and logged.
A.say({ t: 'turn', turn: 3, d: 3, o: [] });
assert.equal(room.seq, seq0 + 1); assert.equal(B.last('turn').seq, seq0 + 1);

// A game resumed from the host's restore point: the lobby shows the place and game each device had; the start keeps an
// open place for someone not here yet, leaves out a person it doesn't seat, and the open place's own person takes it
// once the game is under way (anyone else is still refused).
{
  const r = new Room(roomState(), {});
  const H = await connect(r, { id: 'h', name: 'Tad', create: '1', place: '2', rid: 'g1' });
  const X = await connect(r, { id: 'x', name: 'Bo', place: '0', rid: 'g1' });
  const Y = await connect(r, { id: 'y', name: 'Zed' });
  assert.deepEqual(H.last('lobby').seats.map((s) => s.place), [2, 0, undefined], 'each seat\'s place from the resumed game');
  H.say({ t: 'start', settings: { mode: 'versus', resume: { gid: 'g1' } }, slots: [1, -1, 0, -1], open: [{ place: 3, name: 'Kim' }] });
  assert.deepEqual(r.players, [1, -1, 0, -1], 'the host\'s seating, one person left out');
  assert.equal(r.seats[2], null, 'the person not seated is let go');
  assert.equal((await connect(r, { id: 'q', name: 'Nobody', place: '1', rid: 'g1' })).last('error').why, 'started', 'a computer\'s place is not open');
  const K = await connect(r, { id: 'k', name: 'Kim2', place: '3', rid: 'g1', fresh: '1' });
  assert.equal(K.last('hello').started, true);
  const seat = K.last('hello').seat;
  assert.equal(r.players[3], seat, 'the open place is theirs');
  assert.deepEqual(K.last('start').players[3], { seat, name: 'Kim2' });
  assert.deepEqual(H.last('lobby').players, [1, -1, 0, seat], 'everyone hears who plays each place');
  assert.equal((await connect(r, { id: 'k2', name: 'Kim', place: '3', rid: 'g1' })).last('error').why, 'started', 'taken: no longer open');
  K.say({ t: 'want' });
  assert.equal(H.last('want').by, seat, 'their messages carry their seat'); assert.equal(H.last('want').p, 3, '...and their place');
  // (by name, for a device that lost its place: and a start that seats nobody here but some other seat is refused)
  const r2 = new Room(roomState(), {});
  const H2 = await connect(r2, { id: 'h', name: 'Tad', create: '1' });
  await connect(r2, { id: 'b', name: 'Bo' });
  H2.say({ t: 'start', settings: { resume: { gid: 'g2' } }, slots: [-1, 1], open: [] });
  assert.equal(r2.started, false, 'the host must be seated');
  H2.say({ t: 'start', settings: { resume: { gid: 'g2' } }, slots: [0, -1], open: [{ place: 1, name: 'Ann' }] });
  assert.equal(r2.started, true);
  const A2 = await connect(r2, { id: 'a', name: 'Ann' });
  assert.equal(r2.players[1], A2.last('hello').seat, 'taken by the name that played it');
}
// Sleeping rooms: the room goes out of memory between messages (a new object on the same storage and sockets), and
// keeps its lobby, its seats' sockets, the game and the message numbers going up.
{
  const ctx = roomState();
  let r = new Room(ctx, {});
  const H = await connect(r, { id: 'h', name: 'Tad', create: '1' }, { code: 'SLEEP' });
  const G = await connect(r, { id: 'g', name: 'Bo' }, { code: 'SLEEP', ip: '10.0.0.2' });
  H.say({ t: 'settings', settings: { mode: 'versus', map: 'x' } });
  G.say({ t: 'prefs', ready: true, color: 3 });
  r = await sleep(r);
  assert.equal(r.code, 'SLEEP'); assert.equal(r.host(), 0, 'the host is still the host');
  assert.deepEqual(r.settings, { mode: 'versus', map: 'x' }, 'the host\'s settings survive a sleep');
  G.say({ t: 'chat', text: 'still here?' });
  assert.equal(H.last('chat').text, 'still here?', 'a woken room still knows whose socket is whose');
  assert.equal(H.last('lobby').seats[1].ready, true); assert.equal(H.last('lobby').seats[1].color, 3);
  H.say({ t: 'start', settings: { mode: 'versus' } });
  H.say({ t: 'turn', turn: 3, o: [] });
  const s1 = G.last('turn').seq;
  r = await sleep(r);
  assert.equal(r.started, true, 'a game under way survives a sleep');
  G.say({ t: 'turn', turn: 3, o: [] });
  assert.ok(H.last('turn').seq > s1, 'numbers go on up after a sleep'); assert.equal(H.last('turn').p, 1);
  // A dropped device rejoins its seat (since: the log after its last message), after another sleep.
  G.drop();
  assert.equal(H.last('lobby').seats[1].on, false, 'the others see it go');
  r = await sleep(r);
  const G2 = await connect(r, { id: 'g', name: 'Bo', since: String(s1) }, { code: 'SLEEP', ip: '10.0.0.2' });
  assert.equal(G2.last('hello').seat, 1); assert.equal(G2.last('hello').started, true); assert.ok(G2.last('start'), 'the start again');
  assert.equal(H.last('lobby').seats[1].on, true);
  // Replaced: the same device again (a second tab, a fast reconnect) takes over the seat; the old socket closes.
  const G3 = await connect(r, { id: 'g', name: 'Bo' }, { code: 'SLEEP', ip: '10.0.0.2' });
  assert.equal(G2.server.closed, true); assert.equal(G3.last('hello').seat, 1);
  G2.say({ t: 'turn', turn: 4, o: [] });
  assert.ok(!H.all('turn').some((m) => m.turn === 4), 'a replaced socket speaks for no-one');
  // Everyone gone: the room is wiped once its empty time is up (the alarm), and then the code is free.
  H.drop(); G3.drop();
  assert.ok(ctx.alarm > Date.now(), 'an empty room sets its alarm');
  // (when it's due; one set for something else, before they went, may ring first and is set again)
  const real = Date.now, left = real(); let at = 0;
  for (let k = 0; k < 3 && ctx.alarm; k++) { at = ctx.alarm; ctx.alarm = null; Date.now = () => at; await r.alarm(); }
  Date.now = real;
  assert.ok(at - left > 4.9 * 60e3 && at - left < 5.1 * 60e3, 'five minutes after the last one left');
  assert.equal(ctx.data.size, 0, 'storage wiped');
  assert.equal((await connect(r, { id: 'z', name: 'Late' }, { code: 'SLEEP' })).last('error').why, 'none', 'the game has ended');
  assert.ok((await connect(r, { id: 'n', name: 'New', create: '1' }, { code: 'SLEEP' })).last('hello'), 'and the code can be used again');
}

// A lobby someone left: the seat is free, and a room whose last seat left can be made again by its code.
{
  const r = new Room(roomState(), {});
  const H = await connect(r, { id: 'h', name: 'Tad', create: '1' });
  const L = await connect(r, { id: 'l', name: 'Lee' });
  L.say({ t: 'leave' });
  assert.equal(H.last('lobby').seats.length, 1, 'gone from the lobby');
  H.say({ t: 'leave' });
  assert.ok((await connect(r, { id: 'q', name: 'Q', create: '1' })).last('hello'), 'empty: made again');
}

// Limits: a socket that floods is closed (1008); over-size messages and settings are dropped; one address can't hold
// more than MAX_SOCKETS_PER_IP sockets in a room (refused ones still closing count).
{
  const r = new Room(roomState(), {});
  const H = await connect(r, { id: 'h', name: 'Tad', create: '1' });
  const F = await connect(r, { id: 'f', name: 'Flo' }, { ip: '10.9.9.9' });
  H.say({ t: 'settings', settings: { big: 'x'.repeat(70000) } });
  assert.equal(H.last('lobby').settings, null, 'huge settings are ignored');
  H.say({ t: 'start', settings: { mode: 'versus' } });
  H.sayText(JSON.stringify({ t: 'turn', pad: 'x'.repeat(1 << 20) }));
  assert.equal(F.all('turn').length, 0, 'over 1 MB: dropped');
  for (let k = 3; k < 18; k++) H.say({ t: 'turn', turn: k, d: 15, o: [] }); // (a burst a reconnect could send: fine)
  assert.equal(H.server.closed, false); assert.equal(F.all('turn').length, 15);
  for (let k = 0; k < 5000 && !F.server.closed; k++) F.say({ t: 'cur', x: k, y: 0 });
  assert.ok(H.all('cur').length <= 41, 'cursors: a few of thousands get through');
  assert.equal(F.server.closed, true, 'a flood closes the socket'); assert.equal(F.server.code, 1008);
  assert.equal(H.last('lobby').seats[1].on, false, '...and the seat shows offline (it may come back)');
  const r2 = new Room(roomState(), {});
  await connect(r2, { id: 'a0', name: 'A', create: '1' }, { ip: '10.7.7.7' });
  const socks = [];
  for (let k = 1; k < 10; k++) socks.push(await connect(r2, { id: 'a' + k, name: 'A' }, { ip: '10.7.7.7', linger: true }));
  assert.deepEqual(socks.map((c) => (c.last('error') || {}).why || 'in'), ['in', 'in', 'in', 'full', 'full', 'busy', 'busy', 'busy', 'busy'],
    'four seats; refused sockets still closing count against the address');
}
console.log('room tests: all passed');


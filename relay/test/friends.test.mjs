// Tests of Friends on the relay (src/friends.js): the store through the Worker's own routing (src/index.js) and the accounts'
// sessions, who is online and invitations through the real Board, and Add friend through the real Room (stand-in.mjs,
// objects.mjs: nothing live). Every name is made up.
// Usage: node relay/test/friends.test.mjs
import assert from 'node:assert/strict';
import worker, { Room, Board } from '../src/index.js';
import { PALS } from '../src/friends.js';
import { objects, person, SITE } from './objects.mjs';
const Reply = globalThis.Response, { world, connect } = await import('./stand-in.mjs');
globalThis.Response = Reply; // (stand-in's own answers sockets only)
let now = Date.UTC(2026, 11, 30, 12);
Date.now = () => now;

/** Everything together: accounts, friends, a Board and rooms that reach each other. */
function setup() {
  const W = world(Room, Board), env = Object.assign(W.board.env, objects());
  // (sockets: Node's Response takes no 101)
  globalThis.Response = class extends Reply { constructor(b, o) { super(b, o && o.status === 101 ? {} : o); } };
  // (tickets are checked on another thread: a while in real time, not a few turns of the loop)
  W.settle = () => new Promise((ok) => setTimeout(ok, 40));
  return { W, env };
}
async function call(env, token, op, body, origin = SITE) {
  const r = await worker.fetch(new Request('https://relay.example/friends' + (op ? '/' + op : ''), { method: op ? 'POST' : 'GET', headers: { origin, ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: op ? JSON.stringify(body || {}) : undefined }), env);
  return { status: r.status, ...(await r.json()) };
}
/** Someone signed in, with Friends on. */
async function on(env, sub, name) { const t = await person(env, sub), s = await call(env, t, 'join', { name }); assert.equal(s.ok, true, JSON.stringify(s)); return { t, ...s, call: (op, body) => call(env, t, op, body) }; }
async function pals(env, A, B) { await A.call('ask', { code: B.code }); const r = await B.call('answer', { id: A.id, yes: true }); assert.equal(r.friends.length > 0, true); }
const names = (l) => l.map((x) => x.name).sort().join();
const db = (env) => env.FRIENDS.objs.get('friends').state.db;
const everything = (env) => JSON.stringify(['folk', 'pals', 'asks', 'blocks'].map((t) => db(env).prepare(`SELECT * FROM ${t}`).all()));

const tests = [], test = (name, fn) => tests.push([name, fn]);

test('Only the game\'s pages, and only with a session; off until joined', async () => {
  const { env } = setup(), t = await person(env, 1);
  assert.equal((await call(env, t, '', null, 'https://evil.example')).status, 403);
  assert.equal((await call(env, '', '')).status, 401);
  assert.equal((await call(env, '1.' + '0'.repeat(32), '')).status, 401);
  assert.deepEqual(await call(env, t, ''), { status: 200, ok: true, on: false });
  assert.equal((await call(env, t, 'ask', { code: 'ABCDEFGH' })).why, 'off');
  assert.equal((await call(env, t, 'join', { name: 'Admin' })).why, 'word');
  assert.equal((await call(env, t, 'who', {})).status, 404); // (the Board's own question isn't for the web)
  assert.equal((await call(env, t, 'seat', {})).status, 404);
});

test('A request, seen by the other alone, and friends only when they say yes', async () => {
  const { env } = setup(), A = await on(env, 1, 'Marlow'), B = await on(env, 2, 'Ines');
  assert.match(A.code, /^[A-Z2-9]{8}$/);
  assert.equal((await A.call('ask', { code: 'ZZZZZZZZ' })).why, 'none');
  assert.equal((await A.call('ask', { code: A.code })).why, 'self');
  let a = await A.call('ask', { code: B.code.slice(0, 4).toLowerCase() + '-' + B.code.slice(4) });
  assert.equal(a.now, false);
  assert.equal(a.sent.length, 1);
  assert.ok(!JSON.stringify(a).includes('Ines'), 'the asker is told no name before the yes');
  let b = await call(env, B.t, '');
  assert.equal(names(b.asks), 'Marlow'); assert.equal(b.friends.length, 0);
  assert.equal((await A.call('answer', { id: B.id, yes: true })).why, 'none'); // (nobody answers for another)
  b = await B.call('answer', { id: A.id, yes: true });
  assert.equal(names(b.friends), 'Marlow'); assert.equal(b.asks.length, 0);
  a = await call(env, A.t, '');
  assert.equal(names(a.friends), 'Ines'); assert.equal(a.sent.length, 0);
  assert.equal((await A.call('ask', { code: B.code })).why, 'already');
  await A.call('drop', { id: B.id });
  assert.equal((await call(env, B.t, '')).friends.length, 0);
});

test('Both ask: friends at once. A no: the request is gone. A new code: the old one is nobody\'s', async () => {
  const { env } = setup(), A = await on(env, 1, 'Marlow'), B = await on(env, 2, 'Ines');
  await A.call('ask', { code: B.code });
  assert.equal((await B.call('answer', { id: A.id, yes: false })).asks.length, 0);
  assert.equal((await call(env, A.t, '')).sent.length, 0);
  await A.call('ask', { code: B.code });
  assert.equal((await B.call('ask', { code: A.code })).now, true);
  const n = await B.call('code');
  assert.notEqual(n.code, B.code);
  assert.equal((await A.call('ask', { code: B.code })).why, 'none');
});

test('Blocked: no friend any more, their requests are never seen and they aren\'t told', async () => {
  const { env } = setup(), A = await on(env, 1, 'Marlow'), B = await on(env, 2, 'Ines'), C = await on(env, 3, 'Okoro');
  await pals(env, A, B);
  assert.equal((await B.call('block', { id: C.id })).why, 'none'); // (not just anybody)
  assert.equal(names((await B.call('block', { id: A.id })).blocked), 'Marlow');
  const a = await A.call('ask', { code: B.code });
  assert.equal(a.ok, true); assert.equal(a.now, false); assert.equal(a.sent.length, 1);
  assert.equal((await call(env, B.t, '')).asks.length, 0);
  assert.equal((await B.call('ask', { code: A.code })).why, 'blocked');
  assert.equal(names((await B.call('block', { id: A.id, on: false })).asks), 'Marlow');
});

test('Limits: requests out, friends, and guesses a day', async () => {
  const { env } = setup(), A = await on(env, 1, 'Marlow'), was = PALS.sent, max = PALS.friends;
  PALS.sent = 2; PALS.friends = 2;
  const L = []; for (let i = 0; i < 4; i++) L.push(await on(env, 10 + i, 'Player ' + i));
  await A.call('ask', { code: L[0].code }); await A.call('ask', { code: L[1].code });
  assert.equal((await A.call('ask', { code: L[2].code })).why, 'many');
  for (const k of [0, 1]) await L[k].call('answer', { id: A.id, yes: true });
  await L[2].call('ask', { code: A.code });
  assert.equal((await A.call('answer', { id: L[2].id, yes: true })).why, 'most');
  PALS.sent = was; PALS.friends = max;
  let r; for (let i = 0; i < 45; i++) r = await A.call('ask', { code: 'ZZZZZZZZ' });
  assert.equal(r.status, 429);
  now += 86400e3;
  assert.equal((await A.call('ask', { code: 'ZZZZZZZZ' })).why, 'none');
});

test('Kept: names, codes, who with whom, and nothing else; not the account\'s number', async () => {
  const { env } = setup(), A = await on(env, 987654321, 'Marlow'), B = await on(env, 2, 'Ines');
  await pals(env, A, B);
  const all = everything(env);
  assert.ok(!all.includes('987654321') && !all.includes('Given'), all);
  assert.deepEqual(Object.keys(db(env).prepare('SELECT * FROM folk').get()).sort(), ['code', 'hide', 'id', 'name', 'used', 'who']);
});

test('Friends off, the account deleted, and 400 days unused: all of it goes', async () => {
  const { env } = setup(), A = await on(env, 1, 'Marlow'), B = await on(env, 2, 'Ines'), C = await on(env, 3, 'Okoro');
  await pals(env, A, B); await pals(env, C, B); await A.call('ask', { code: C.code });
  assert.equal((await A.call('leave')).on, false);
  assert.ok(!everything(env).includes(A.id));
  const r = await worker.fetch(new Request('https://relay.example/account', { method: 'DELETE', headers: { origin: SITE, authorization: 'Bearer ' + C.t } }), env);
  assert.equal(r.status, 200);
  assert.ok(!everything(env).includes(C.id));
  assert.equal(names((await call(env, B.t, '')).friends), '');
  now += 401 * 86400e3;
  await env.FRIENDS.objs.get('friends').obj.alarm();
  assert.equal(everything(env), '[[],[],[],[]]');
});

test('Friends not answering: the account isn\'t deleted halfway', async () => {
  const { env } = setup(), A = await on(env, 1, 'Marlow');
  env.FRIENDS.down = true;
  const r = await worker.fetch(new Request('https://relay.example/account', { method: 'DELETE', headers: { origin: SITE, authorization: 'Bearer ' + A.t } }), env);
  assert.equal(r.status, 503);
  env.FRIENDS.down = false;
  assert.equal((await call(env, A.t, '')).on, true);
});

/** A page of X's, open and named. */
async function page(W, X, more = {}) { const P = await W.page(); P.say({ t: 'me', k: X.ticket, ic: 'gear', card: { r: 5, w: 1, h: 2, k: 30, n: 1, m: ['war'] }, ...more }); await W.settle(); return P; }
const sees = (P, id) => { let s = 0; for (const m of P.got) { if (m.t === 'here') { const x = m.list.find((q) => q.id === id); s = x ? x.s : 0; } if (m.t === 'fr' && m.id === id) s = m.s; } return s; };

test('Online: friends see each other come, play and go, with medal and card; strangers don\'t', async () => {
  const { W, env } = setup(), A = await on(env, 1, 'Marlow'), B = await on(env, 2, 'Ines'), C = await on(env, 3, 'Okoro');
  await pals(env, A, B);
  const a = await page(W, A), c = await page(W, C), b = await page(W, B);
  assert.equal(a.last('me').ok, true);
  assert.equal(sees(a, B.id), 1); assert.equal(sees(b, A.id), 1);
  const f = b.last('here').list[0]; assert.equal(f.ic, 'gear'); assert.equal(f.card.k, 30);
  assert.equal(c.all('fr').length, 0); assert.equal(c.last('here').list.length, 0);
  b.say({ t: 'st', g: 1 }); assert.equal(sees(a, B.id), 2);
  await W.sleepBoard(); // (it sleeps, and still knows)
  b.say({ t: 'st', g: 0 }); assert.equal(sees(a, B.id), 1);
  const b2 = await page(W, B); b.drop(); assert.equal(sees(a, B.id), 1); // (another page of theirs)
  b2.drop(); assert.equal(sees(a, B.id), 0);
  assert.ok(!JSON.stringify([...W.board.ctx.data]).includes(A.id), 'the Board stores nobody');
});

test('A made-up or old ticket names nobody; a medal is worn only by whose it is', async () => {
  const { W, env } = setup(), A = await on(env, 1, 'Marlow'), B = await on(env, 2, 'Ines');
  await pals(env, A, B);
  const a = await page(W, A), P = await W.page();
  for (const k of ['x', B.ticket.replace(B.id, A.id), B.ticket.slice(0, -1) + (B.ticket.endsWith('0') ? '1' : '0')]) { P.say({ t: 'me', k }); await W.settle(); assert.equal(P.last('me').ok, false); }
  assert.equal(sees(a, B.id), 0);
  await page(W, B, { ic: 'creator' });
  assert.equal(a.last('fr').ic, undefined);
  now += PALS.ticket + 1; P.say({ t: 'me', k: B.ticket }); await W.settle(); assert.equal(P.last('me').ok, false);
});

test('Appear offline, a friend removed, Friends off: seen at once, and pages told to look', async () => {
  const { W, env } = setup(), A = await on(env, 1, 'Marlow'), B = await on(env, 2, 'Ines');
  const a = await page(W, A), b = await page(W, B);
  await A.call('ask', { code: B.code }); await W.settle();
  assert.equal(b.all('friends').length, 1);
  await B.call('answer', { id: A.id, yes: true }); await W.settle();
  assert.equal(sees(a, B.id), 1); assert.equal(sees(b, A.id), 1);
  await B.call('hide', { on: true }); await W.settle();
  assert.equal(sees(a, B.id), 0); assert.equal(sees(b, A.id), 1);
  a.say({ t: 'inv', to: B.id, code: 'ABCDE' }); assert.equal(a.last('invd').ok, false); assert.equal(b.all('inv').length, 0);
  await B.call('hide', { on: false }); await W.settle(); assert.equal(sees(a, B.id), 1);
  await B.call('drop', { id: A.id }); await W.settle();
  assert.equal(sees(a, B.id), 0); assert.equal(sees(b, A.id), 0);
  b.say({ t: 'st', g: 1 }); assert.equal(sees(a, B.id), 0);
  await pals(env, A, B); await W.settle(); assert.equal(sees(b, A.id), 1);
  await A.call('leave'); await W.settle(); assert.equal(sees(b, A.id), 0);
  a.say({ t: 'st', g: 1 }); assert.equal(sees(b, A.id), 0);
});

test('Invitations: to a friend who is online, one at a time, and to nobody else', async () => {
  const { W, env } = setup(), A = await on(env, 1, 'Marlow'), B = await on(env, 2, 'Ines'), C = await on(env, 3, 'Okoro');
  await pals(env, A, B);
  const a = await page(W, A), b = await page(W, B), c = await page(W, C);
  a.say({ t: 'inv', to: B.id, code: 'ABCDE' }); a.say({ t: 'inv', to: B.id, code: 'ABCDE' });
  assert.equal(b.all('inv').length, 1); assert.equal(b.last('inv').from, A.id); assert.equal(b.last('inv').code, 'ABCDE');
  a.say({ t: 'inv', to: C.id, code: 'ABCDE' }); assert.equal(a.last('invd').ok, false); assert.equal(c.all('inv').length, 0);
  a.say({ t: 'inv', to: B.id, code: '<b>' }); now += 20e3; a.say({ t: 'inv', to: B.id, code: 'FGHJK' }); assert.equal(b.all('inv').length, 2);
});

test('Add friend from a room: a request like any other, and the tickets stay with the relay', async () => {
  const { W, env } = setup(), A = await on(env, 1, 'Marlow'), B = await on(env, 2, 'Ines'), room = W.room('ABCDE'), out = [];
  const a = await connect(room, { id: 'a', name: 'Host', create: '1' }, { out }), b = await connect(room, { id: 'b', name: 'Guest' }, { out }), c = await connect(room, { id: 'c', name: 'Other' }, { out });
  assert.ok(a.last('hello').caps.includes('friend'));
  a.say({ t: 'icon', ic: 'gear', fk: A.ticket }); b.say({ t: 'icon', ic: 'gear', fk: B.ticket });
  a.say({ t: 'friend', seat: 2 }); await W.settle(); assert.equal(a.last('friend').why, 'none');
  c.say({ t: 'friend', seat: 0 }); await W.settle(); assert.equal(c.last('friend').why, 'off');
  a.say({ t: 'friend', seat: 1 }); await W.settle();
  assert.equal(a.last('friend').ok, true); assert.equal(a.last('friend').now, false);
  assert.equal(names((await call(env, B.t, '')).asks), 'Marlow');
  assert.equal((await call(env, A.t, '')).sent[0].say, 'Guest');
  b.say({ t: 'friend', seat: 0 }); await W.settle(); assert.equal(b.last('friend').now, true);
  const all = out.join('');
  assert.ok(!all.includes(A.ticket) && !all.includes(B.ticket) && !all.includes(A.id) && !all.includes(B.id));
  await W.sleepRoom('ABCDE');
  a.say({ t: 'friend', seat: 1 }); await W.settle(); assert.equal(a.last('friend').why, 'already');
});

test('Friends off at the server: no path, no Add friend, all else as before', async () => {
  const { W, env } = setup(), A = await on(env, 1, 'Marlow');
  env.FRIENDS_OFF = '1';
  const r = await worker.fetch(new Request('https://relay.example/friends', { headers: { origin: SITE } }), env); assert.equal(r.status, 404);
  const a = await connect(W.room('ABCDE'), { id: 'a', name: 'Host', create: '1' });
  assert.ok(!a.last('hello').caps.includes('friend'));
  const P = await page(W, A); assert.equal(P.last('me').ok, false); assert.equal(P.last('online').n, 1);
});

let bad = 0;
for (const [name, fn] of tests) { try { await fn(); console.log('ok   ' + name); } catch (e) { bad++; console.log('FAIL ' + name + '\n     ' + String(e.stack).split('\n').slice(0, 6).join('\n     ')); } }
console.log(bad ? `${bad} FAILED` : 'ALL PASSED'); process.exit(bad ? 1 : 0);

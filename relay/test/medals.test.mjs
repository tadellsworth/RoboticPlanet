// Tests of the medals beside players' names (relay/src/medals.js): the free ones are anybody's; the creator's is given by
// a code that works for one account only, and a room lets nobody else wear it.
// Usage: node relay/test/medals.test.mjs
import assert from 'node:assert/strict';
import { Room } from '../src/index.js';
import { handleAccount, sha } from '../src/accounts.js';
import { codeText, FREE } from '../src/medals.js';
import { objects } from './objects.mjs';
import { roomState, connect } from './stand-in.mjs';

const env = objects(), soon = () => new Promise((ok) => setTimeout(ok, 60));
const call = (env, method, path, { token, body }) => handleAccount(new Request('https://relay.example' + path, { method, headers: { origin: 'https://terrafall.app', ...(token ? { authorization: 'Bearer ' + token } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }), env);
const signin = async (sub) => (await (await env.ACCOUNTS.get('google:' + sub).fetch('https://account/signin', { method: 'POST', body: JSON.stringify({ sub, name: 'Ada' }) })).json()).token;
env.MEDAL_CODES = { [await sha(codeText('abc-123'))]: 'creator' };
const tad = await signin('111'), sly = await signin('222'), give = async (token, code) => { const r = await call(env, 'POST', '/account/medal', { token, body: { code } }); return [r.status, await r.json()]; };
assert.deepEqual(await give(sly, 'WRONG'), [403, { ok: false, why: 'code' }]);
assert.equal((await give('111.' + '0'.repeat(32), 'ABC-123'))[0], 401);
assert.deepEqual(await give(tad, 'Abc 123'), [200, { ok: true, medals: ['creator'] }]);
assert.deepEqual(await give(tad, 'ABC-123'), [200, { ok: true, medals: ['creator'] }]); // (again: no harm)
assert.deepEqual(await give(sly, 'ABC-123'), [403, { ok: false, why: 'used' }]);
assert.deepEqual((await (await call(env, 'GET', '/account/sync', { token: tad })).json()).medals, ['creator']);
assert.equal((await (await call(env, 'GET', '/account/sync', { token: sly })).json()).medals, undefined);
assert.ok(!JSON.stringify(env.ACCOUNTS.objs.get('medal:creator').state.db.prepare('SELECT * FROM meta').all()).includes('111'));

// The account deleted, by its player or after 400 days unused: the same code works again for the same person, and only for them.
assert.equal((await env.ACCOUNTS.get('google:111').fetch('https://account/forget', { method: 'POST', headers: { 'x-key': await sha(tad.split('.')[1]) } })).status, 200);
const back = await signin('111');
assert.equal((await (await call(env, 'GET', '/account/sync', { token: back })).json()).medals, undefined);
assert.deepEqual(await give(sly, 'ABC-123'), [403, { ok: false, why: 'used' }]);
assert.deepEqual(await give(back, 'ABC-123'), [200, { ok: true, medals: ['creator'] }]);

const room = new Room(roomState(), env), A = await connect(room, { id: 'a', name: 'Tad', create: '1' }), B = await connect(room, { id: 'b', name: 'Sly' }), ic = (k) => (A.last('lobby').seats.find((q) => q.seat === k) || {}).ic;
B.say({ t: 'icon', ic: 'bison' }); assert.equal(ic(1), 'bison');
B.say({ t: 'icon', ic: '<b>' }); B.say({ t: 'icon', ic: 'creator' }); B.say({ t: 'icon', ic: 'creator', key: sly }); B.say({ t: 'icon', ic: 'creator', key: '111.' + 'a'.repeat(32) }); await soon();
assert.equal(ic(1), 'bison');
B.say({ t: 'icon', ic: 'mp10' }); assert.equal(ic(1), 'mp10'); B.say({ t: 'icon', ic: 'bison' }); // (an earned one, on the page's word)
A.say({ t: 'icon', ic: 'creator', key: back }); await soon();
assert.equal(ic(0), 'creator'); assert.equal(ic(1), 'bison');
assert.ok(!B.got.some((m) => JSON.stringify(m).includes(tad.split('.')[1])), 'the session goes to nobody');
assert.ok(!JSON.stringify([...room.ctx.data]).includes(back.split('.')[1]));
// The player card's record goes round with the medal, made safe; none at all once it's hidden; and the room keeps it no longer than itself.
const card = (k) => A.last('lobby').seats.find((q) => q.seat === k).card, good = { r: 212, w: 34, h: 87, k: 14206, n: 27, m: ['general', 'maw'] };
assert.ok(A.last('hello').caps.includes('card')); assert.equal(card(1), undefined);
B.say({ t: 'icon', ic: 'bison', card: good }); assert.deepEqual(card(1), good); assert.equal(ic(1), 'bison');
B.say({ t: 'icon', ic: 'bison', card: { r: -5, w: '<b>', h: 1e99, k: 2.7, n: 999, m: ['maw', 'maw', '<img>', 'creator', 7, 'war', 'mp1', 'mp10'], x: 'y'.repeat(999) } });
assert.deepEqual(card(1), { r: 0, w: 0, h: 1e9, k: 2, n: FREE.length, m: ['maw', 'war'] });
B.say({ t: 'icon', ic: 'bison', card: [1] }); assert.equal(card(1), undefined);
B.say({ t: 'icon', ic: 'bison', card: good }); assert.deepEqual(card(1), good); B.say({ t: 'icon', ic: 'bison' }); assert.equal(card(1), undefined);
console.log('medals: all passed');
process.exit(0);

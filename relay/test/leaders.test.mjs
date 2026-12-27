// Tests of the leaderboards on the relay (src/leaders.js), through the Worker's own routing (src/index.js) and the
// accounts' sessions (src/accounts.js; Google's check is not under test here: accounts.test.mjs), on Durable Objects played
// in Node (objects.mjs). Every name is made up.
// Usage: node relay/test/leaders.test.mjs
import assert from 'node:assert/strict';
import { gunzipSync, gzipSync } from 'node:zlib';
import worker from '../src/index.js';
import { LEAD, boardOf, forgetLeaders } from '../src/leaders.js';
import { boardName } from '../src/names.js';
import { objects, person, rec, packed, rows, SITE } from './objects.mjs';

const HOUR = 3600e3, DAY = 24 * HOUR;
let siteBuild = 'abc1234', siteAsks = 0; // (what terrafall.app says it serves; '' : no build.txt)
globalThis.fetch = async (url) => {
  if (!String(url).startsWith('https://terrafall.app/build.txt')) throw new Error('no network in tests: ' + url);
  siteAsks++;
  return siteBuild ? new Response(siteBuild + ' 2026-12-23\n') : new Response('not found', { status: 404 });
};
let now = Date.UTC(2026, 11, 23, 12); // (a Wednesday)
Date.now = () => now;
const TODAY = 'd:2026-12-23', WEEK = 'w:2026-12-21';

function setup() { forgetLeaders(); siteBuild = 'abc1234'; now = Date.UTC(2026, 11, 23, 12); return objects(); }
const db = (env) => env.LEADERS.objs.get('leaders').state.db;
async function call(env, method, path, { body, token, origin = SITE, raw } = {}) {
  const h = {};
  if (origin) h.origin = origin;
  if (token) h.authorization = 'Bearer ' + token;
  const r = await worker.fetch(new Request('https://relay.example' + path, { method, headers: h, body: raw || (body === undefined ? undefined : JSON.stringify(body)) }), env);
  return { status: r.status, headers: r.headers, ...(r.headers.get('content-type') === 'application/json' ? await r.json() : { bytes: Buffer.from(await r.arrayBuffer()) }) };
}
const join = (env, token, name) => call(env, 'POST', '/leaders/join', { token, body: { name } });
const start = async (env, board, build = 'abc1234 2026-12-23') => call(env, 'POST', '/leaders/start', { body: { board, build } });
const send = (env, token, run) => call(env, 'POST', '/leaders/finish', { token, raw: packed(run) });
/** A whole try: start, play `secs` of game at 2×, finish. */
async function win(env, token, board, secs, more) {
  const s = await start(env, board);
  now += Math.round(secs / 1.7 * 1000);
  return send(env, token, rec(board, s.stamp, secs, more));
}
const read = (env, q) => call(env, 'GET', '/leaders?' + q);
const admin = (env, body, key = 'the-owners-key') => call(env, 'POST', '/leaders/admin', { body, token: key, origin: null });

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

test('Boards have a name each: a day, or a week by its Monday, and nothing else', () => {
  assert.equal(boardOf('d:2026-12-23').ends, Date.UTC(2026, 11, 24));
  assert.equal(boardOf('d:2026-12-23').closes, Date.UTC(2026, 11, 24, 6));
  assert.equal(boardOf('w:2026-12-21').ends, Date.UTC(2026, 11, 28));
  assert.equal(boardOf('w:2026-12-21').closes, Date.UTC(2026, 11, 29));
  for (const b of ['w:2026-12-22', 'd:2026-02-30', 'd:2026-13-01', 'x:2026-12-23', 'd:2026-12-23 ', '', null, 'd:1999-01-01']) assert.equal(boardOf(b), null, String(b));
});

test('Without the binding (or before it): the path isn\'t there, and nothing else changes', async () => {
  const env = setup(), t = await person(env, 1);
  delete env.LEADERS;
  assert.equal((await call(env, 'GET', '/leaders?b=' + TODAY)).status, 404);
  assert.equal((await call(env, 'DELETE', '/account', { token: t })).ok, true);
});

test('Switched off (BOARDS_OFF): the path isn\'t there, and a deleted account still takes its name and times with it', async () => {
  const env = setup(), t = await person(env, 1);
  await join(env, t, 'Marlow');
  await win(env, t, TODAY, 1500);
  env.BOARDS_OFF = '1';
  assert.equal((await call(env, 'GET', '/leaders?b=' + TODAY)).status, 404);
  assert.equal((await call(env, 'DELETE', '/account', { token: t })).ok, true);
  for (const x of ['members', 'entries', 'runs']) assert.equal(db(env).prepare(`SELECT COUNT(*) AS n FROM ${x}`).get().n, 0, x);
});

test('Only the game\'s own pages, and the right methods', async () => {
  const env = setup();
  assert.equal((await call(env, 'GET', '/leaders?b=' + TODAY, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await call(env, 'GET', '/leaders?b=' + TODAY, { origin: null })).status, 403);
  assert.equal((await call(env, 'GET', '/leaders/join')).status, 405);
  assert.equal((await call(env, 'GET', '/leaders/nowhere')).status, 404);
  const pre = await call(env, 'OPTIONS', '/leaders/finish');
  assert.equal(pre.status, 204);
  assert.match(pre.headers.get('access-control-allow-headers'), /authorization/);
  assert.equal((await call(env, 'GET', '/leaders?b=' + TODAY, { origin: 'http://localhost:9000' })).status, 200);
});

test('An empty board; one that hasn\'t begun, or is long gone, is no board', async () => {
  const env = setup(), r = await read(env, `b=${TODAY},${WEEK}`);
  assert.deepEqual(r.boards, { [TODAY]: { n: 0, top: [] }, [WEEK]: { n: 0, top: [] } });
  assert.equal(r.now, now);
  assert.equal((await read(env, 'b=d:2026-12-24')).status, 400);
  assert.equal((await read(env, 'b=d:2026-11-20')).status, 400);
  assert.equal((await read(env, 'b=')).status, 400);
});

test('Joining: signed in only, a name of one\'s own, the word filter, no two alike', async () => {
  const env = setup(), a = await person(env, 1), b = await person(env, 2);
  assert.equal((await join(env, '', 'Marlow')).status, 401);
  assert.equal((await join(env, '1.' + '0'.repeat(32), 'Marlow')).status, 401);
  assert.deepEqual((({ ok, on }) => ({ ok, on }))(await call(env, 'POST', '/leaders/me', { token: a })), { ok: true, on: false });
  for (const n of ['', 'M', 'x'.repeat(17), '<b>Bold</b>', 'a"b', '...', ' ', 7]) assert.equal((await join(env, a, n)).why, 'name', String(n));
  assert.equal((await join(env, a, 'sh1thead')).why, 'word');
  assert.equal((await join(env, a, 'Terrafall')).why, 'word');
  const r = await join(env, a, '  Marlow   K. ');
  assert.equal(r.name, 'Marlow K.');
  assert.match(r.pid, /^[0-9a-f]{32}$/);
  assert.equal((await join(env, b, 'marlow k')).why, 'taken'); // (capitals and signs don't tell two people apart)
  assert.equal((await join(env, b, 'Ines')).ok, true);
  const me = await call(env, 'POST', '/leaders/me', { token: a });
  assert.deepEqual([me.on, me.name, me.pid], [true, 'Marlow K.', r.pid]);
  // (looking isn't playing: privacy.html says "last played for a board")
  const used = () => db(env).prepare("SELECT used FROM members WHERE name LIKE 'Marlow%'").get().used, was = used();
  now += 3 * DAY; await call(env, 'POST', '/leaders/me', { token: a });
  assert.equal(used(), was);
  assert.equal((await join(env, a, 'Marlowe')).pid, r.pid); // (another name: the same person)
});

test('Names: nobody blank, nobody in another\'s letters, no bad word dressed up, nobody who passes for the game', () => {
  const c = (...x) => String.fromCodePoint(...x), why = (s) => boardName(s).why, fold = (s) => boardName(s).fold;
  // People's names in the letters they write them in.
  for (const n of ['Marlow', 'Bram V.', 'Ana L.', "O'Neill", 'Colonist 104', 'x_Kai_x', 'José', 'Søren', 'Łukasz', 'Işıl', 'Thanh Hằng', 'Anais', 'Scunthorpe', 'Stafford', 'Иван Петров', 'Ελένη', '太郎', 'Taro 太郎', '김민수', 'ひろし', 'עידו', 'محمد', 'สมชาย', 'สมศรี', 'น้ำฝน', 'अमित', 'প্রিয়া', 'கவிதா', 'O\u2019Neill', 'Дем\u02bcян']) assert.equal(why(n), undefined, n);
  // Ordinary names a word filter trips over: a short word made by two names side by side, or by i and l taken for one.
  for (const n of ['Nazlı', 'Nazli K.', 'Nazil', 'Rizwan Khan', 'Marwan Khalil', 'Rowan K.', 'Rowan King', 'Ewan Kelly', 'Obi-Wan Kenobi', 'Wan K.', 'Wan K. Lee', 'Wan Khairul', 'Orbit Chief', 'Rabbit Chaser', 'Koenig Gerard', 'Matthew Horen', 'Whit Lerner', 'Dido']) assert.equal(why(n), undefined, n);
  // Invisible letters, a phrase in one letter, small capitals, wide letters, two scripts in a name.
  for (const n of [c(0x3164, 0x3164), c(0x115f, 0x1160), 'Marlow' + c(0x3164), 'Mar' + c(0x115f) + 'low', c(0xfdfa).repeat(16), c(0x1242b).repeat(4), c(0x1d0d, 0x1d00, 0x280, 0x29f, 0x1d0f, 0x1d21), c(0xff2d, 0xff41), 'M' + c(0x430) + 'rlow', 'Marl' + c(0x3bf) + 'w', c(0x202e) + 'wolraM', 'Ma\u200brlow', 'Mar' + c(0x4e28) + 'ow', 'Terrafa' + c(0x4e28, 0x4e28), 'ก' + c(0xe49).repeat(4), 'Marlow' + c(0x301).repeat(3)]) assert.equal(why(n), 'name', n);
  // What reads the same is the same name.
  assert.deepEqual([...new Set(['Marlow', 'MarIow', 'Mar1ow', 'M\u00e0rlow', 'M.A.R.L.O.W', 'marl0w', 'Marlovv', 'Mar low'].map(fold))], ['marlow']);
  assert.equal(fold(c(0x421, 0x43e, 0x441, 0x43e)), fold('Coco')); // (all in Cyrillic)
  assert.notEqual(fold('Marlow 2'), fold('Marlow'));
  assert.notEqual(fold('สมศรี'), fold('สมศร')); // (in Thai and in India's scripts a vowel sign is a letter of the name)
  assert.equal(boardName('O\u2019Neill').name, "O'Neill");
  for (const n of ['sh it', 's h i t', 'sh\u0131thead', 'bull shit', 'shlthead', 'bull sh1t', 'BuIIshit', 'sh1thead', 'x_shithead_x', 'sh_it head', 'bi tch', 'bit ch', 'Naz1', 'NazIi']) assert.equal(why(n), 'word', n);
  for (const n of ['Admin', 'Adm1n', '4dmin', 'AdmIn 2', 'The Admin', 'Terrafall', 'TerrafaII', 'T3rrafall', '7err4fa11', 'Terra fall', 'Terrafall Team', 'Moderator', 'System', 'You', 'Админ', '管理员 2']) assert.equal(why(n), 'word', n);
});

test('A win goes on the board: its place, one best a person, and what everyone reads', async () => {
  const env = setup(), a = await person(env, 1), b = await person(env, 2), A = await join(env, a, 'Marlow'), B = await join(env, b, 'Ines');
  const one = await win(env, a, TODAY, 1500);
  assert.deepEqual([one.ok, one.better, one.place, one.n, one.t], [true, true, 1, 1, 45000], JSON.stringify(one));
  assert.equal((await win(env, b, TODAY, 1200)).place, 1);
  const slower = await win(env, a, TODAY, 1800);
  assert.deepEqual([slower.better, slower.place, slower.t, slower.n], [false, 2, 45000, 2]);
  const faster = await win(env, a, TODAY, 1100);
  assert.deepEqual([faster.better, faster.place, faster.t, faster.n], [true, 1, 33000, 2]);
  const r = await read(env, `b=${TODAY}&me=${B.pid}`);
  assert.deepEqual(r.boards[TODAY], { n: 2, top: [{ name: 'Marlow', t: 33000, c: 0, r: '' }, { name: 'Ines', t: 36000, c: 0, r: '' }], me: { place: 2, t: 36000, c: 0 } });
  assert.ok(!JSON.stringify(r).includes(A.pid)); // (nobody's pid is told to others)
  assert.deepEqual((await read(env, `b=${TODAY}&top=1`)).boards[TODAY].top.length, 1);
  // A new name shows on the board at once.
  await join(env, a, 'Marlow II');
  assert.equal((await read(env, `b=${TODAY}`)).boards[TODAY].top[0].name, 'Marlow II');
});

test('Not joined, or not signed in: no time is taken', async () => {
  const env = setup(), a = await person(env, 1);
  assert.equal((await win(env, a, TODAY, 1500)).why, 'join');
  assert.equal((await win(env, '', TODAY, 1500)).status, 401);
  assert.equal((await read(env, 'b=' + TODAY)).boards[TODAY].n, 0);
});

test('Typing a number: no stamp, another\'s stamp, a used one, one that\'s been changed', async () => {
  const env = setup(), a = await person(env, 1), b = await person(env, 2);
  await join(env, a, 'Marlow'); await join(env, b, 'Ines');
  const s = await start(env, TODAY), w = await start(env, WEEK);
  now += 1500e3;
  assert.equal((await send(env, a, rec(TODAY, 'nothing', 600))).why, 'stamp');
  assert.equal((await send(env, a, rec(TODAY, w.stamp, 600))).why, 'stamp'); // (the Weekly's stamp on the Daily)
  const p = s.stamp.split('.'); p[1] = String(+p[1] - 9e6);
  assert.equal((await send(env, a, rec(TODAY, p.join('.'), 600))).why, 'stamp'); // (begun earlier than it was)
  assert.equal((await send(env, a, rec(TODAY, s.stamp, 600, { build: 'fffffff' }))).why, 'stamp');
  const run = rec(TODAY, s.stamp, 600);
  assert.equal((await send(env, a, run)).place, 1);
  const again = await send(env, a, run); // (sent twice, the answer lost on the way: the same place, nothing counted twice)
  assert.deepEqual([again.ok, again.better, again.place, again.n], [true, false, 1, 1]);
  assert.equal((await send(env, b, run)).why, 'used');
  // (the same win again after a better one: that one stands)
  assert.equal((await win(env, a, TODAY, 500)).better, true);
  assert.deepEqual((({ ok, better, t }) => ({ ok, better, t }))(await send(env, a, run)), { ok: true, better: false, t: 15000 });
});

test('The clock: no more game than fits in the time since the start', async () => {
  const env = setup(), a = await person(env, 1);
  await join(env, a, 'Marlow');
  let s = await start(env, TODAY);
  now += 200e3; // (200 s of real time: at most (200 + 90) × 2.55 = 740 s of game)
  assert.equal((await send(env, a, rec(TODAY, s.stamp, 760))).why, 'clock');
  assert.equal((await send(env, a, rec(TODAY, s.stamp, 730))).ok, true);
  s = await start(env, TODAY);
  assert.equal((await send(env, a, rec(TODAY, s.stamp, 40))).why, 'clock'); // (nothing at once, however short)
  now += 30e3;
  assert.equal((await send(env, a, rec(TODAY, s.stamp, 108))).ok, true); // (a rush: four Warbots at the Command Base, 1:48, played at 3×)
  s = await start(env, TODAY);
  now += HOUR;
  assert.equal((await send(env, a, rec(TODAY, s.stamp, 29))).why, 'time');
  assert.equal((await send(env, a, rec(TODAY, s.stamp, 13 * 3600, { hashes: [] }))).status, 400);
});

test('The recording: whole, the player\'s own orders alone, none that don\'t count', async () => {
  const env = setup(), a = await person(env, 1);
  await join(env, a, 'Marlow');
  const s = await start(env, TODAY), bad = async (more) => (await send(env, a, rec(TODAY, s.stamp, 600, more))).why;
  now += HOUR;
  assert.equal(await bad({ orders: [[10, 1, 'surrender', []]] }), 'body'); // (an order for the rival)
  assert.equal(await bad({ orders: [] }), 'body');
  assert.equal(await bad({ hashes: [] }), 'body');
  assert.equal(await bad({ orders: [[90, 0, 'a', []], [10, 0, 'b', []]] }), 'body');
  assert.equal(await bad({ orders: [[99999999, 0, 'a', []]] }), 'body');
  assert.equal(await bad({ orders: [[1, 0, '~boost', [1, 'x']]] }), 'counts');
  assert.equal(await bad({ orders: [[1, 0, 'rivalDifficulty', ['easy']]] }), 'counts');
  assert.equal(await bad({ orders: [[1, 0, 'paint', []]] }), 'counts');
  assert.equal(await bad({ scars: '<i>' }), 'body');
  assert.equal(await bad({ v: 2 }), 'body');
  assert.equal(await bad({ orders: [[1, 0, 'agName', [7, 'Words of mine']]] }), 'body'); // (nobody's own words are kept or shown)
  assert.equal(await bad({ orders: [[1, 0, 'wfOrder', [['a sentence, say, to be read by others']]]] }), 'body');
  assert.equal(await bad({ orders: [[1, 0, 'place', [{ 'x y': 1 }]]] }), 'body');
  assert.equal(await bad({ orders: [[1, 0, 'place', [[[[[[[[1]]]]]]]]]] }), 'body');
  for (const parts of [7, [[1, 2]], [[1, 2, 'A B']], [[3, 900, 'abc1234']], [[1, 99999999, 'abc1234']], [[2, 900, 'abc1234'], [1, 950, 'abc1234']], [[1, 900, 'abc1234'], [1, 800, 'abc1234']], Array(LEAD.parts + 1).fill([0, 0, 'abc1234'])]) assert.equal(await bad({ parts }), 'body', JSON.stringify(parts).slice(0, 80));
  assert.equal((await call(env, 'POST', '/leaders/finish', { token: a, raw: Buffer.from('not gzip') })).why, 'body');
  assert.equal((await call(env, 'POST', '/leaders/finish', { token: a, raw: Buffer.alloc(LEAD.body + 1) })).status, 413);
  assert.equal((await call(env, 'POST', '/leaders/finish', { token: a, raw: gzipSync(Buffer.alloc(LEAD.open + 1, 32)) })).status, 413); // (a small file that unpacks to a big one)
  assert.equal((await send(env, a, rec(TODAY, s.stamp, 600))).ok, true); // (none of those used up the stamp)
});

test('A recording is measured as it is kept, and by what it takes to open: nothing the check couldn\'t read, nothing that fills the memory', async () => {
  const env = setup(), a = await person(env, 1);
  await join(env, a, 'Marlow');
  const s = await start(env, TODAY);
  now += HOUR;
  const raw = (args) => call(env, 'POST', '/leaders/finish', { token: a, raw: gzipSync(JSON.stringify(rec(TODAY, s.stamp, 600)).replace('["quarry",5,6]', args)) });
  assert.equal((await raw(`["depot",5,6,[${Array(400e3).fill('1e20')}]]`)).why, 'big'); // (2 MB as sent, 8 MB written anew)
  assert.equal((await raw(`["depot",5,6,[${Array(9000).fill('{}')}]]`)).ok, true);
  assert.equal((await raw(`["depot",5,6,[${Array(900e3).fill('{}')}]]`)).why, 'big');
  // The longest game a page records still fits: 20,000 orders, about as the game gives them.
  const s2 = await start(env, TODAY), run = rec(TODAY, s2.stamp, 500), n = LEAD.orders;
  let q = 7; const rnd = (k) => { q = (q * 48271) % 2147483647; return q % k; };
  run.orders = Array.from({ length: n }, (_, i) => { const t = Math.floor(i * run.end / n), x = rnd(180), y = rnd(180); return [[t, 0, 'place', [['depot', 'charger', 'barracks'][rnd(3)], x, y]], [t, 0, 'command', [[rnd(9000), rnd(9000), rnd(9000), rnd(9000)], { i: x, j: y }]], [t, 0, 'cmdSet', [rnd(9000), [rnd(9000), rnd(9000)], 'adv', [[x, y], [rnd(180), rnd(180)]]]]][rnd(3)]; });
  now += HOUR;
  const long = packed(run);
  assert.ok(long.length > 260e3 && long.length < LEAD.body, String(long.length));
  assert.equal((await call(env, 'POST', '/leaders/finish', { token: a, raw: long })).ok, true, String(long.length));
});

test('Small files that open to big ones, many at once: opened one at a time, one a person, and the rest told to come back', async () => {
  const env = setup(), a = await person(env, 1);
  await join(env, a, 'Marlow');
  const s = await start(env, TODAY), D = globalThis.DecompressionStream, obj = env.LEADERS.objs.get('leaders').obj;
  now += HOUR;
  // (a file of 6 KB: 6 MB of numbers, neither lists nor objects; the same with names in one object)
  const sent = (args) => gzipSync(JSON.stringify(rec(TODAY, s.stamp, 600)).replace('["quarry",5,6]', args));
  assert.equal((await call(env, 'POST', '/leaders/finish', { token: a, raw: sent(`[["a",${Array(1.4e6).fill('0.5')}]]`) })).why, 'big');
  assert.equal((await call(env, 'POST', '/leaders/finish', { token: a, raw: sent(`[{${Array.from({ length: 3e5 }, (_, i) => `"${i % 9}":1`)}}]`) })).why, 'big');
  // (an army of two hundred given three thousand orders is a game like any other)
  const army = rec(TODAY, s.stamp, 600);
  army.orders = Array.from({ length: 3000 }, (_, i) => [i * 6, 0, 'command', [Array.from({ length: 200 }, (_, k) => 1000 + k * 7), { i: i % 180, j: 9 }]]);
  assert.equal((await call(env, 'POST', '/leaders/finish', { token: a, raw: packed(army) })).ok, true);
  let begun = 0, ended = 0, most = 0;
  globalThis.DecompressionStream = class extends D { constructor(f) { super(f); most = Math.max(most, ++begun - ended); } };
  const all = await Promise.all(['one', 'one', ...Array.from({ length: LEAD.line + 1 }, (_, i) => 'p' + i)].map((who) => obj.open(packed(rec(TODAY, s.stamp, 600)), who).then((q) => { ended++; return q.why || 'ok'; })));
  globalThis.DecompressionStream = D;
  assert.deepEqual(all, ['ok', 'busy', ...Array(LEAD.line - 1).fill('ok'), 'busy', 'busy']);
  assert.ok(most <= 2 && obj.line.size === 0, String(most)); // (the next one begins a moment before the one before has said so)
  obj.line.set('x', 0); for (let i = 1; i < LEAD.line; i++) obj.line.set('x' + i, 0);
  const r = await win(env, a, TODAY, 500);
  assert.deepEqual([r.status, r.why], [503, 'busy']); // (the page keeps the time and sends it again)
  obj.line.clear();
  assert.equal((await win(env, a, TODAY, 500)).ok, true);
});

test('What is kept of a recording: the orders and what it takes to play them, no stamp, nothing slipped in; where it was taken up again is the check\'s alone', async () => {
  const env = setup(), a = await person(env, 1), b = await person(env, 2);
  await join(env, a, 'Marlow'); await join(env, b, 'Ines');
  const parts = [[1, 1000, 'abc1234'], [2, 9000, 'new5678']];
  assert.equal((await win(env, a, TODAY, 900, { parts, note: 'hello', more: { mail: 'x' } })).ok, true);
  const rid = db(env).prepare('SELECT rid FROM entries').get().rid, run = JSON.parse(gunzipSync((await admin(env, { op: 'run', rid })).bytes));
  assert.deepEqual(Object.keys(run).sort(), ['board', 'build', 'end', 'hashes', 'mixed', 'orders', 'scars', 'v']);
  assert.deepEqual((await admin(env, { op: 'todo' })).rows.map((x) => x.parts), [parts]);
  assert.equal((await win(env, b, TODAY, 950, { parts: [[1, 1000, 'abc1234']] })).ok, true); // (one version throughout: nothing to say to who watches)
  now = Date.UTC(2026, 11, 24, 7);
  const seen = await Promise.all((await read(env, 'b=' + TODAY)).boards[TODAY].top.map(async (x) => JSON.parse(gunzipSync((await call(env, 'GET', '/leaders/run/' + x.r)).bytes))));
  assert.deepEqual(seen.map((x) => [x.mixed, 'parts' in x]), [[1, false], [undefined, false]]);
});

test('Versions: an older page is told so and gets no stamp; the one before the last counts for half an hour, whoever is asked', async () => {
  const env = setup(), a = await person(env, 1);
  await join(env, a, 'Marlow');
  const s = await start(env, TODAY), early = now;
  assert.ok(s.stamp);
  siteBuild = 'new5678'; now += 60e3;
  assert.ok((await start(env, TODAY, 'new5678 2026-12-23')).stamp); // (a page newer than we knew of: the site is asked again)
  assert.ok((await start(env, TODAY)).stamp);
  forgetLeaders(); // (another of Cloudflare's machines, which never saw the first one served)
  assert.ok((await start(env, TODAY)).stamp);
  now += 31 * 60e3;
  assert.equal((await start(env, TODAY)).old, true);
  forgetLeaders();
  assert.equal((await start(env, TODAY)).old, true);
  // A game begun while its version was served counts, however many came out since.
  siteBuild = 'nxt9012'; now += HOUR;
  assert.equal((await send(env, a, rec(TODAY, s.stamp, 1500))).ok, true, String(now - early));
  // One the site has never named: begun all the same, and at the end the site is asked again.
  const u = await start(env, TODAY, 'far3456');
  assert.ok(u.stamp);
  now += 10 * 60e3;
  const run = rec(TODAY, u.stamp, 900, { build: 'far3456' });
  let r = await send(env, a, run);
  assert.deepEqual([r.status, r.why], [503, 'version']); // (its copy may be behind: the page sends it again in a while)
  siteBuild = 'far3456'; now += 60e3;
  r = await send(env, a, run);
  assert.deepEqual([r.ok, r.better], [true, true], JSON.stringify(r));
  const v = await start(env, TODAY, 'bad7890');
  now += 61 * 60e3;
  assert.equal((await send(env, a, rec(TODAY, v.stamp, 600, { build: 'bad7890' }))).why, 'old');
});

test('An older version put up again is the one that counts, and the other gets old', async () => {
  const env = setup(), a = await person(env, 1);
  await join(env, a, 'Marlow');
  assert.ok((await start(env, TODAY)).stamp);
  siteBuild = 'new5678'; now += HOUR;
  const s = await start(env, TODAY, 'new5678');
  assert.ok(s.stamp);
  siteBuild = 'abc1234'; now += HOUR; // (taken back)
  assert.ok((await start(env, TODAY)).stamp);
  now += 2 * HOUR;
  const mine = await start(env, TODAY);
  assert.ok(mine.stamp, JSON.stringify(mine));
  assert.equal((await start(env, TODAY, 'new5678')).old, true);
  forgetLeaders();
  assert.ok((await start(env, TODAY)).stamp);
  assert.equal((await send(env, a, rec(TODAY, s.stamp, 1500, { build: 'new5678' }))).ok, true); // (begun while it was served)
  assert.equal((await send(env, a, rec(TODAY, mine.stamp, 60))).why, 'clock');
  now += 600e3;
  assert.equal((await send(env, a, rec(TODAY, mine.stamp, 900))).ok, true);
});

test('No build.txt on the site: every page counts, and the site is asked once in five minutes', async () => {
  const env = setup();
  siteBuild = '';
  assert.ok((await start(env, TODAY, 'dev')).stamp);
  siteAsks = 0;
  for (let i = 0; i < 20; i++) await start(env, TODAY, 'dev');
  assert.equal(siteAsks, 0);
});

test('A try begins within the day; its win counts until 06:00 the next, the Weekly\'s until the end of Monday', async () => {
  const env = setup(), a = await person(env, 1);
  await join(env, a, 'Marlow');
  now = Date.UTC(2026, 11, 23, 23, 50);
  const s = await start(env, TODAY);
  now = Date.UTC(2026, 11, 24, 5, 59);
  assert.equal((await start(env, TODAY)).why, 'closed');
  assert.equal((await send(env, a, rec(TODAY, s.stamp, 900))).ok, true);
  now = Date.UTC(2026, 11, 23, 23, 50);
  const s2 = await start(env, TODAY);
  now = Date.UTC(2026, 11, 24, 6, 1);
  assert.equal((await send(env, a, rec(TODAY, s2.stamp, 700))).why, 'closed');
  now = Date.UTC(2026, 11, 27, 22);
  const w = await start(env, WEEK);
  now = Date.UTC(2026, 11, 28, 20);
  assert.equal((await send(env, a, rec(WEEK, w.stamp, 5000))).ok, true);
});

test('The best 100 show; someone further down still gets their own place', async () => {
  const env = setup(), people = [];
  for (let i = 0; i < 104; i++) { const t = await person(env, 100 + i); people.push({ t, pid: (await join(env, t, 'Colonist ' + i)).pid }); }
  const base = now;
  for (let i = 0; i < 104; i++) { now = base; const r = await win(env, people[i].t, WEEK, 1000 + i * 10); assert.equal(r.place, i + 1); }
  const r = await read(env, `b=${WEEK}&me=${people[102].pid}`);
  assert.equal(r.boards[WEEK].top.length, 100);
  assert.equal(r.boards[WEEK].n, 104);
  assert.deepEqual(r.boards[WEEK].me, { place: 103, t: 60600, c: 0 });
  // Recordings are kept of the best ten alone, whoever comes and goes.
  assert.equal(db(env).prepare('SELECT COUNT(*) AS n FROM runs').get().n, 10);
  assert.equal((await win(env, people[103].t, WEEK, 900)).place, 1);
  assert.equal(db(env).prepare('SELECT COUNT(*) AS n FROM runs').get().n, 10);
  assert.equal((await read(env, `b=${WEEK}&fresh=1`)).boards[WEEK].top[0].name, 'Colonist 103');
  // Each write is a few rows (the free plan has 100,000 a day): the dearest finish, with its recording.
  rows.written = 0;
  await win(env, people[50].t, WEEK, 800);
  assert.ok(rows.written <= 9, 'rows written for a finish: ' + rows.written);
});

test('Reads: the object is asked once a minute, however many pages ask', async () => {
  const env = setup();
  env.LEADERS.asked = 0;
  for (let i = 0; i < 50; i++) await read(env, `b=${TODAY},${WEEK}&top=1&me=${'a'.repeat(32)}`);
  assert.equal(env.LEADERS.asked, 1);
  now += 61e3;
  const r = await read(env, 'b=' + TODAY);
  assert.equal(env.LEADERS.asked, 2);
  assert.match(r.headers.get('cache-control'), /max-age=60/);
});

test('Recordings: nobody\'s until the board is over, then the best can be watched', async () => {
  const env = setup(), a = await person(env, 1);
  await join(env, a, 'Marlow');
  await win(env, a, TODAY, 1200);
  const rid = db(env).prepare('SELECT rid FROM entries').get().rid;
  assert.equal((await read(env, 'b=' + TODAY)).boards[TODAY].top[0].r, '');
  assert.equal((await call(env, 'GET', '/leaders/run/' + rid)).status, 404);
  now = Date.UTC(2026, 11, 24, 6, 1);
  assert.equal((await read(env, 'b=' + TODAY)).boards[TODAY].top[0].r, rid);
  const r = await call(env, 'GET', '/leaders/run/' + rid);
  assert.equal(r.status, 200);
  assert.equal(JSON.parse(gunzipSync(r.bytes)).end, 36000);
  assert.equal((await call(env, 'GET', '/leaders/run/' + 'f'.repeat(32))).status, 404);
});

test('Leaving deletes the name, every time and every recording; so does deleting the account', async () => {
  for (const how of ['leave', 'account']) {
    const env = setup(), a = await person(env, 424242), b = await person(env, 2), A = await join(env, a, 'Marlow');
    await join(env, b, 'Ines');
    await win(env, a, TODAY, 1500); await win(env, a, WEEK, 3000); await win(env, b, TODAY, 2000);
    const all = () => JSON.stringify(['members', 'entries', 'boards', 'used', 'counts', 'meta'].map((t) => db(env).prepare(`SELECT * FROM ${t}`).all()));
    assert.ok(all().includes('Marlow') && !all().includes('424242') && !all().includes('Given')); // (never Google's number or name)
    const who = db(env).prepare("SELECT who FROM members WHERE name = 'Marlow'").get().who;
    assert.ok(all().split(who).length === 4); // (them, and a time on each of two boards: no list of what else they did)
    const r = how === 'leave' ? await call(env, 'POST', '/leaders/leave', { token: a }) : await call(env, 'DELETE', '/account', { token: a });
    assert.equal(r.ok, true, how);
    assert.ok(!all().includes('Marlow') && !all().includes(A.pid) && !all().includes(who), how); // (nor the scrambled number, anywhere)
    assert.deepEqual(db(env).prepare('SELECT name FROM members').all().map((x) => x.name), ['Ines']);
    assert.equal(db(env).prepare('SELECT COUNT(*) AS n FROM entries').get().n, 1);
    assert.equal(db(env).prepare('SELECT COUNT(*) AS n FROM runs').get().n, 1);
    const t = (await read(env, `b=${TODAY},${WEEK}&fresh=1`)).boards;
    assert.deepEqual([t[TODAY].n, t[TODAY].top.map((x) => x.name), t[WEEK].n], [1, ['Ines'], 0]);
    if (how === 'leave') assert.equal((await call(env, 'POST', '/leaders/me', { token: a })).on, false);
  }
});

test('A name joined with while the account is being deleted, on another device, goes too', async () => {
  const env = setup(), a = await person(env, 1), L = env.LEADERS, get = L.get;
  await join(env, a, 'Marlow');
  // The boards are told first: just after that, a join that had been let through arrives.
  let left = 0;
  L.get = (n) => { const o = get(n); return { fetch: async (url, init) => { const r = await o.fetch(url, init); if (String(url).endsWith('/leave') && !left++) await o.fetch('https://leaders/join', { method: 'POST', headers: init.headers, body: '{"name":"Marlow again"}' }); return r; } }; };
  assert.equal((await call(env, 'DELETE', '/account', { token: a })).ok, true);
  assert.equal(left, 2);
  assert.equal(db(env).prepare('SELECT COUNT(*) AS n FROM members').get().n, 0);
  L.get = get;
  // Or the join, let through while there was an account, arrives after all of that.
  const b = await person(env, 1), c = await person(env, 1), A = env.ACCOUNTS, ask = A.get;
  let held = 0;
  A.get = (n) => { const o = ask(n); return { fetch: async (url, init) => { const r = await o.fetch(url, init); if (String(url).endsWith('/who') && !held++) await call(env, 'DELETE', '/account', { token: c }); return r; } }; };
  assert.equal((await join(env, b, 'Marlow again')).status, 401);
  assert.equal(db(env).prepare('SELECT COUNT(*) AS n FROM members').get().n, 0);
});

test('A made-up session makes nothing: no table, no row, for the boards or for the account', async () => {
  const env = setup(), t = '777.' + '0'.repeat(32);
  assert.equal((await call(env, 'POST', '/leaders/me', { token: t })).status, 401);
  assert.equal((await call(env, 'GET', '/account/sync', { token: t })).status, 401);
  assert.equal((await call(env, 'DELETE', '/account', { token: t })).status, 401);
  assert.deepEqual(env.ACCOUNTS.objs.get('google:777').state.db.prepare('SELECT name FROM sqlite_master').all(), []);
});

test('An account that can\'t be cleared from the boards isn\'t half deleted', async () => {
  const env = setup(), a = await person(env, 1);
  await join(env, a, 'Marlow');
  env.LEADERS.down = true;
  assert.equal((await call(env, 'DELETE', '/account', { token: a })).status, 503);
  env.LEADERS.down = false;
  assert.equal((await call(env, 'GET', '/account/sync', { token: a })).ok, true); // (still there, to try again)
});

test('Over the free day\'s limit: 503, nothing thrown', async () => {
  const env = setup();
  env.LEADERS.down = true;
  assert.equal((await call(env, 'GET', '/leaders?b=' + TODAY)).status, 503);
  assert.equal((await start(env, TODAY)).status, 503);
});

test('Limits: a person\'s finishes and names a day, everyone\'s times a day, an address\'s calls a minute', async () => {
  const env = setup(), a = await person(env, 1);
  for (let i = 0; i < LEAD.joins; i++) assert.equal((await join(env, a, 'Marlow ' + i)).ok, true);
  assert.equal((await join(env, a, 'Marlow X')).why, 'often');
  let r;
  for (let i = 0; i <= LEAD.finishes; i++) r = await send(env, a, { nothing: 1 });
  assert.equal(r.status, 429);
  assert.deepEqual(db(env).prepare('SELECT k, n FROM counts').all().map((x) => [/^name:\d+$/.test(x.k), x.n]), [[true, LEAD.joins]]); // (how often a person asks isn't kept: only how much came from their lot of players)
  // The memory gone (the object rested), over and over: one person still can't use up what everyone shares.
  let sent = 0;
  for (let i = 0; i < 150; i++) { env.LEADERS.objs.get('leaders').obj.today.n.clear(); r = await win(env, a, WEEK, 200 - i); if (r.ok) sent++; }
  assert.deepEqual([sent, r.why], [LEAD.time.lot, 'often']);
  const b = await person(env, 2);
  await join(env, b, 'Ines');
  assert.equal((await win(env, b, TODAY, 1500)).ok, true);
  db(env).prepare("INSERT INTO counts (k, day, n) VALUES ('time:none', ?, ?)").run(Math.floor(now / DAY), LEAD.time.all);
  assert.equal((await win(env, b, TODAY, 1400)).why, 'full');
  env.RL_LEADERS = { limit: async () => ({ success: false }) };
  assert.equal((await read(env, 'b=' + TODAY)).why, 'often');
});

test('The check and the owner: list, checked, set aside, back, removed, kept off; only with the key', async () => {
  const env = setup(), a = await person(env, 1), b = await person(env, 2), A = await join(env, a, 'Marlow');
  await join(env, b, 'Ines');
  await win(env, a, TODAY, 600); await win(env, b, TODAY, 1500);
  assert.equal((await admin(env, { op: 'list', board: TODAY }, 'wrong')).status, 403);
  assert.equal((await admin(env, { op: 'list', board: TODAY }, '')).status, 403);
  assert.equal((await admin({ ...env, BOARDS_KEY: undefined }, { op: 'list', board: TODAY })).status, 503);
  const todo = (await admin(env, { op: 'todo', n: 3 })).rows;
  assert.deepEqual(todo.map(({ rid, ...x }) => x), [{ board: TODAY, place: 1, t: 18000, build: 'abc1234', run: 1 }, { board: TODAY, place: 2, t: 45000, build: 'abc1234', run: 1 }]); // (no names)
  assert.ok(!/Marlow|Ines|"at"/.test(JSON.stringify(await admin(env, { op: 'list', board: TODAY })))); // (nor in a list, unless they're asked for; nor when a time was sent)
  assert.deepEqual((await admin(env, { op: 'list', board: TODAY, names: 1 })).rows.map((x) => [x.name, x.at > 1e12]), [['Marlow', true], ['Ines', true]]);
  assert.equal(JSON.parse(gunzipSync((await admin(env, { op: 'run', rid: todo[0].rid })).bytes)).end, 18000); // (before the board is over, too)
  assert.equal((await admin(env, { op: 'checked', rid: todo[1].rid })).ok, true);
  assert.equal((await admin(env, { op: 'aside', rid: todo[0].rid, note: 'no win' })).ok, true);
  assert.deepEqual((await admin(env, { op: 'todo' })).rows, []);
  let r = (await read(env, `b=${TODAY}&fresh=1&me=${A.pid}`)).boards[TODAY];
  assert.deepEqual([r.n, r.top.map((x) => [x.name, x.c]), r.me], [1, [['Ines', 1]], { aside: 1, t: 18000 }]);
  // The one set aside plays again: a new time takes the old one's place, and waits for the check before anyone sees it.
  const next = await win(env, a, TODAY, 1600);
  assert.deepEqual([next.ok, next.better, next.waits, next.place, next.n], [true, true, 1, undefined, 1]);
  assert.deepEqual((({ n, me }) => ({ n, me }))((await read(env, `b=${TODAY}&fresh=1&me=${A.pid}`)).boards[TODAY]), { n: 1, me: { waits: 1, t: 48000 } });
  const waits = (await admin(env, { op: 'todo' })).rows;
  assert.deepEqual(waits.map((x) => [x.place, x.t, x.run]), [[0, 48000, 1]]);
  assert.equal((await win(env, a, WEEK, 3000)).waits, 1); // (on the other boards too)
  await admin(env, { op: 'remove', rid: (await admin(env, { op: 'list', board: WEEK })).rows[0].rid });
  await admin(env, { op: 'checked', rid: waits[0].rid });
  const row = (await admin(env, { op: 'list', board: TODAY, names: 1 })).rows.find((x) => x.name === 'Marlow');
  assert.deepEqual([row.state, row.place, row.note, row.run], [1, 2, undefined, 1]);
  assert.equal((await read(env, `b=${TODAY}&fresh=1`)).boards[TODAY].n, 2);
  assert.equal((await win(env, a, WEEK, 2900)).place, 1); // (one that came out: trusted again)
  await admin(env, { op: 'aside', rid: row.rid });
  assert.equal((await admin(env, { op: 'list', board: TODAY })).rows.filter((x) => x.run).length, 1); // (set aside: not one of the best, so its orders go)
  await admin(env, { op: 'back', rid: row.rid });
  assert.equal((await read(env, `b=${TODAY}&fresh=1`)).boards[TODAY].n, 2);
  assert.equal((await admin(env, { op: 'remove', rid: row.rid })).ok, true);
  assert.equal((await read(env, `b=${TODAY}&fresh=1`)).boards[TODAY].n, 1);
  assert.equal((await admin(env, { op: 'remove', rid: row.rid })).status, 404);
  // Kept off: the name and times go, and they can't come back until the owner says so.
  await win(env, a, TODAY, 1700);
  const again = (await admin(env, { op: 'list', board: TODAY, names: 1 })).rows.find((x) => x.name === 'Marlow');
  assert.equal((await admin(env, { op: 'off', rid: again.rid })).ok, true);
  assert.equal((await join(env, a, 'Marlow')).why, 'off-board');
  assert.equal((await win(env, a, TODAY, 1700)).why, 'off-board');
  assert.equal((await call(env, 'POST', '/leaders/me', { token: a })).on, false);
  await call(env, 'POST', '/leaders/leave', { token: a });
  assert.equal((await join(env, a, 'Marlow')).why, 'off-board');
  const who = db(env).prepare('SELECT who FROM members WHERE off = 1').get().who, off = (await admin(env, { op: 'offs' })).rows;
  assert.deepEqual(off.map((x) => [Number.isInteger(x.n), Object.keys(x).join()]), [[true, 'n,used']]);
  assert.ok(!JSON.stringify(off).includes(who.slice(0, 8))); // (what a run says at GitHub anyone can read: never the scrambled number)
  // Deleting the account: told that this much stays, for the year.
  const del = await call(env, 'DELETE', '/account', { token: a });
  assert.deepEqual([del.ok, del.kept], [true, true]);
  assert.equal((await admin(env, { op: 'on', n: off[0].n + 1 })).status, 404);
  assert.equal((await admin(env, { op: 'on', n: off[0].n })).ok, true);
  assert.equal((await join(env, await person(env, 1), 'Marlow')).ok, true);
});

test('A false time set aside can\'t come straight back: not sent again, nor by leaving and joining again, nor after a slow one', async () => {
  const env = setup(), a = await person(env, 1), b = await person(env, 2);
  await join(env, a, 'Marlow'); await join(env, b, 'Ines');
  await win(env, b, TODAY, 1500);
  const top = async () => (await read(env, `b=${TODAY}&fresh=1`)).boards[TODAY].top.map((x) => x.name).join();
  await win(env, a, TODAY, 200);
  assert.equal(await top(), 'Marlow,Ines');
  for (let i = 0; i < 4; i++) {
    const { rows } = await admin(env, { op: 'todo' });
    await admin(env, { op: 'aside', rid: rows.find((x) => x.t < 9000).rid });
    if (i > 1) { await call(env, 'POST', '/leaders/leave', { token: a }); await join(env, a, 'Marlow'); }
    now += 6e3;
    assert.equal((await win(env, a, TODAY, 190 - i)).waits, 1, 'round ' + i);
    assert.equal(await top(), 'Ines', 'round ' + i);
  }
  // Somebody else isn't held up by it, nor the same player far down the board, where nothing is checked.
  db(env).exec("DELETE FROM counts WHERE k LIKE 'caught:%'"); // (whoever is in the same lot today is: one player in 64)
  assert.equal((await win(env, b, TODAY, 1400)).place, 1);
  for (let i = 0; i < 10; i++) { const t = await person(env, 50 + i); await join(env, t, 'Colonist ' + i); await win(env, t, TODAY, 1000 + i); }
  const rid = (await admin(env, { op: 'list', board: TODAY, names: 1 })).rows.find((x) => x.name === 'Marlow').rid;
  await admin(env, { op: 'aside', rid });
  const low = await win(env, a, TODAY, 2000);
  assert.deepEqual([low.place, low.waits], [12, undefined]);
  // (that slow one took the place of the one set aside, and the mark went with it: still, the next one among the best waits)
  assert.equal((await win(env, a, TODAY, 180)).waits, 1);
  assert.equal(await top().then((x) => x.startsWith('Colonist 0,')), true);
  db(env).exec("DELETE FROM counts WHERE k LIKE 'caught:%'");
  // One that waits among the best ten and is passed by ten others can't be checked any more: it's on the board like those down there.
  const c = await person(env, 3), C = await join(env, c, 'Okoro');
  await win(env, c, WEEK, 900);
  await admin(env, { op: 'aside', rid: (await admin(env, { op: 'list', board: WEEK })).rows[0].rid });
  assert.equal((await win(env, c, WEEK, 5000)).waits, 1);
  for (let i = 0; i < 10; i++) await win(env, await person(env, 50 + i), WEEK, 3000 + i);
  const w = (await read(env, `b=${WEEK}&fresh=1&me=${C.pid}`)).boards[WEEK];
  assert.deepEqual([w.n, w.me], [11, { place: 11, t: 150000, c: 0 }]);
  assert.equal((await win(env, c, WEEK, 800)).waits, 1); // (...but no way out for them)
});

test('Ten recordings a board, whatever is set aside and put back; one of the best without its recording is still listed to check', async () => {
  const env = setup(), t = [];
  for (let i = 0; i < 12; i++) { t.push(await person(env, 10 + i)); await join(env, t[i], 'Colonist ' + i); await win(env, t[i], TODAY, 1000 + 10 * i); }
  const list = async () => (await admin(env, { op: 'list', board: TODAY })).rows, kept = async () => (await list()).filter((x) => x.run).map((x) => x.place).join();
  assert.equal(await kept(), '1,2,3,4,5,6,7,8,9,10');
  const four = (await list())[3].rid;
  await admin(env, { op: 'aside', rid: four });
  const sixth = await person(env, 40); await join(env, sixth, 'Juno'); await win(env, sixth, TODAY, 1055); // (another in its place: ten recordings again)
  assert.equal(await kept(), '1,2,3,4,5,6,7,8,9,10');
  await admin(env, { op: 'back', rid: four });
  assert.equal(await kept(), '1,2,3,5,6,7,8,9,10');
  now = Date.UTC(2026, 11, 24, 7);
  assert.equal((await read(env, 'b=' + TODAY)).boards[TODAY].top.filter((x) => x.r).length, 9);
  // Ten ahead of a false time leave: it's among the best three now, and nobody can play it again. The check is told of it.
  for (const p of [...t.slice(0, 10), sixth]) await call(env, 'POST', '/leaders/leave', { token: p });
  assert.deepEqual((await admin(env, { op: 'todo' })).rows.map((x) => [x.place, x.run]), [[1, 0], [2, 0]]);
});

test('Old boards go three weeks after they end, people not seen for 400 days too, and then nothing is left ticking', async () => {
  const env = setup(), a = await person(env, 1);
  await join(env, a, 'Marlow');
  await win(env, a, TODAY, 1500);
  const L = env.LEADERS.objs.get('leaders');
  assert.equal(L.state.alarm(), Date.UTC(2026, 11, 24, 0, 5)); // (soon after midnight, when boards end)
  now = Date.UTC(2026, 11, 24) + LEAD.keep - HOUR; await L.obj.alarm();
  assert.equal(L.state.alarm(), Date.UTC(2026, 11, 24) + LEAD.keep + 5 * 60e3);
  assert.equal(db(env).prepare('SELECT COUNT(*) AS n FROM entries').get().n, 1);
  now += 2 * HOUR; await L.obj.alarm();
  for (const t of ['entries', 'runs', 'boards', 'used', 'counts']) assert.equal(db(env).prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n, 0, t);
  assert.equal(db(env).prepare('SELECT COUNT(*) AS n FROM members').get().n, 1);
  now += LEAD.idle; await L.state.storage.deleteAlarm(); await L.obj.alarm();
  assert.equal(db(env).prepare('SELECT COUNT(*) AS n FROM members').get().n, 0);
  assert.equal(L.state.alarm(), null);
});

let failed = 0;
for (const [name, fn] of tests) {
  try { await fn(); console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.stack || e)); }
}
console.log(failed ? `${failed} of ${tests.length} failed` : `all ${tests.length} passed`);
process.exit(failed ? 1 : 0);

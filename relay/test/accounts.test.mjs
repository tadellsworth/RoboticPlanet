// Tests of Sign in with Google on the relay (src/accounts.js, src/google.js), through the Worker's own routing
// (src/index.js). Google is played here: a key pair made for the test signs the ID tokens, and fetch serves its public
// half as Google's JWKS. Each account's Durable Object storage is an in-memory SQLite database (node:sqlite, Node 22.13+).
// Usage: node relay/test/accounts.test.mjs
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import worker from '../src/index.js';
import { Accounts, ACCT } from '../src/accounts.js';
import { verifyGoogleToken, forgetGoogleKeys, GOOGLE_CLIENT_ID, GOOGLE_CERTS } from '../src/google.js';

function fakeState() {
  const db = new DatabaseSync(':memory:');
  let alarm = null;
  const sql = {
    exec(q, ...binds) {
      const st = db.prepare(q);
      const rows = /^\s*SELECT/i.test(q) ? st.all(...binds) : (st.run(...binds), []);
      return { toArray: () => rows, one: () => rows[0] };
    },
  };
  return { db, alarm: () => alarm, storage: { sql, getAlarm: async () => alarm, setAlarm: async (t) => { alarm = t; }, deleteAlarm: async () => { alarm = null; } } };
}

/** The ACCOUNTS namespace: one object (and database) per name, made when first asked for. */
function setup() {
  const objs = new Map();
  const ns = {
    idFromName: (n) => n,
    get: (n) => {
      if (!objs.has(n)) { const state = fakeState(); objs.set(n, { state, obj: new Accounts(state) }); }
      const o = objs.get(n);
      return { fetch: (url, init) => o.obj.fetch(new Request(url, init)) };
    },
  };
  return { objs, env: { ACCOUNTS: ns } };
}

// Google, played: an RSA key pair, its public half served as the JWKS.
const kp = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const other = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const pub = await crypto.subtle.exportKey('jwk', kp.publicKey);
let certFetches = 0, certsUp = true;
const realFetch = globalThis.fetch;
globalThis.fetch = async (url) => {
  if (String(url) === GOOGLE_CERTS) {
    certFetches++;
    if (!certsUp) return new Response('down', { status: 503 });
    return new Response(JSON.stringify({ keys: [{ ...pub, kid: 'k1', alg: 'RS256', use: 'sig' }] }), { headers: { 'cache-control': 'public, max-age=20000' } });
  }
  throw new Error('no network in tests: ' + url);
};

const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
async function idToken(claims = {}, { kid = 'k1', key = kp.privateKey, alg = 'RS256' } = {}) {
  const now = Math.floor(Date.now() / 1000);
  const body = { iss: 'https://accounts.google.com', aud: GOOGLE_CLIENT_ID, sub: '110248495921238986420', iat: now, exp: now + 3600, given_name: 'Ada', name: 'Ada Lovelace', email: 'ada@example.com', picture: 'https://example.com/a.png', ...claims };
  const head = enc({ alg, kid, typ: 'JWT' }) + '.' + enc(body);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(head));
  return head + '.' + Buffer.from(sig).toString('base64url');
}

const SITE = 'https://terrafall.app';
let now = Date.UTC(2026, 11, 2, 12);
const realNow = Date.now;
Date.now = () => now;

function call(env, method, path, { body, token, origin = SITE } = {}) {
  const h = {};
  if (origin) h.origin = origin;
  if (token) h.authorization = 'Bearer ' + token;
  if (body !== undefined) h['content-type'] = 'application/json';
  return worker.fetch(new Request('https://relay.example' + path, { method, headers: h, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }), env);
}
const signin = async (env, claims) => (await call(env, 'POST', '/account/signin', { body: { credential: await idToken(claims) } })).json();
const pull = async (env, token, since = 0) => call(env, 'GET', '/account/sync?since=' + since, { token });
const push = async (env, token, items) => call(env, 'POST', '/account/sync', { token, body: { items } });

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

test('Google\'s token: signature, issuer, audience, expiry checked; the first name kept, never the email', async () => {
  forgetGoogleKeys();
  const ok = await verifyGoogleToken(await idToken());
  assert.deepEqual(ok, { ok: true, sub: '110248495921238986420', name: 'Ada' });
  assert.equal((await verifyGoogleToken(await idToken({ iss: 'accounts.google.com' }))).ok, true);
  assert.equal((await verifyGoogleToken(await idToken({ given_name: undefined, name: 'Grace Hopper' }))).name, 'Grace');
  assert.equal((await verifyGoogleToken(await idToken({ aud: 'someone-else.apps.googleusercontent.com' }))).why, 'aud');
  assert.equal((await verifyGoogleToken(await idToken({ iss: 'https://evil.example' }))).why, 'iss');
  assert.equal((await verifyGoogleToken(await idToken({ exp: Math.floor(now / 1000) - 120 }))).why, 'expired');
  assert.equal((await verifyGoogleToken(await idToken({ exp: Math.floor(now / 1000) - 30 }))).ok, true); // (a minute's leeway)
  assert.equal((await verifyGoogleToken(await idToken({ iat: Math.floor(now / 1000) + 3600 }))).why, 'token');
  assert.equal((await verifyGoogleToken(await idToken({ sub: '' }))).why, 'token');
  assert.equal((await verifyGoogleToken(await idToken({}, { key: other.privateKey }))).why, 'sig'); // signed by someone else
  assert.equal((await verifyGoogleToken(await idToken({}, { alg: 'none' }))).why, 'token');
  // A tampered body: the signature no longer fits.
  const t = (await idToken()).split('.');
  t[1] = enc({ ...JSON.parse(Buffer.from(t[1], 'base64url')), sub: '999' });
  assert.equal((await verifyGoogleToken(t.join('.'))).why, 'sig');
  for (const bad of ['', 'x', 'a.b', 'a.b.c.d', 'not a.jwt.at all']) assert.equal((await verifyGoogleToken(bad)).ok, false);
});

test('Google\'s keys: fetched once and kept, fetched again for a key not seen (rotation); none to be had → keys', async () => {
  forgetGoogleKeys();
  certFetches = 0;
  for (let i = 0; i < 3; i++) assert.equal((await verifyGoogleToken(await idToken())).ok, true);
  assert.equal(certFetches, 1);
  assert.equal((await verifyGoogleToken(await idToken({}, { kid: 'k-new' }))).why, 'sig');
  assert.equal(certFetches, 2);
  forgetGoogleKeys();
  certsUp = false;
  assert.equal((await verifyGoogleToken(await idToken())).why, 'keys');
  certsUp = true;
});

test('sign in: a session token for the account; a bad Google token is refused and makes nothing', async () => {
  const { env, objs } = setup();
  const o = await signin(env);
  assert.equal(o.ok, true);
  assert.match(o.token, /^110248495921238986420\.[0-9a-f]{32}$/);
  assert.equal(o.name, 'Ada');
  assert.equal(o.expires, now + ACCT.sessionLife);
  const st = objs.get('google:110248495921238986420').state;
  // Kept: the sub, the first name, times, the session's hash. Not the email, the picture, the full name, the token.
  const dump = JSON.stringify([st.db.prepare('SELECT * FROM meta').all(), st.db.prepare('SELECT * FROM sessions').all()]);
  assert.ok(!/ada@example|example\.com|Lovelace/.test(dump), dump);
  assert.ok(!dump.includes(o.token.split('.')[1]));
  assert.match(dump, /"Ada"/);
  const bad = await call(env, 'POST', '/account/signin', { body: { credential: await idToken({ aud: 'x' }) } });
  assert.equal(bad.status, 400);
  assert.equal((await bad.json()).why, 'aud');
  assert.equal((await call(env, 'POST', '/account/signin', { body: 'not json' })).status, 400);
  assert.equal((await call(env, 'POST', '/account/signin', { body: { credential: 'x'.repeat(9000) } })).status, 413);
  assert.equal(objs.size, 1);
});

test('sync: write, read back from another device, since= sends only what is newer', async () => {
  const { env } = setup();
  const a = (await signin(env)).token, b = (await signin(env)).token;
  assert.notEqual(a, b);
  let r = await push(env, a, { 'botfall.audio': { v: '{"music":0.4}', t: now, b: 0 }, 'terrafall.records': { v: '{"wins":3}', t: now, b: 0 } });
  assert.equal(r.status, 200);
  const w = await r.json();
  assert.deepEqual(w.done, { 'botfall.audio': 1, 'terrafall.records': 2 });
  assert.equal(w.rev, 2);
  const g = await (await pull(env, b)).json();
  assert.equal(g.name, 'Ada');
  assert.equal(g.items['botfall.audio'].v, '{"music":0.4}');
  assert.deepEqual(g.revs, { 'botfall.audio': 1, 'terrafall.records': 2 });
  await push(env, b, { 'terrafall.records': { v: '{"wins":4}', t: now + 5, b: 2 } });
  const g2 = await (await pull(env, a, 2)).json();
  assert.deepEqual(Object.keys(g2.items), ['terrafall.records']);
  assert.equal(g2.items['terrafall.records'].rev, 3);
  // A deletion is kept as null, so the other devices learn of it.
  await push(env, a, { 'botfall.audio': { v: null, t: now, b: 1 } });
  const g3 = await (await pull(env, b, 3)).json();
  assert.equal(g3.items['botfall.audio'].v, null);
});

test('conflicts: a write based on an old revision is not made; the account\'s copy comes back to merge', async () => {
  const { env } = setup();
  const a = (await signin(env)).token, b = (await signin(env)).token;
  await push(env, a, { 'terrafall.slot.1': { v: 'save-from-A', t: now, b: 0 } });
  // B never saw A's: its write (based on nothing) clashes and changes nothing.
  const r = await (await push(env, b, { 'terrafall.slot.1': { v: 'save-from-B', t: now + 1, b: 0 }, 'botfall.voice': { v: '0', t: now, b: 0 } })).json();
  assert.deepEqual(r.clash, { 'terrafall.slot.1': { v: 'save-from-A', t: now, rev: 1 } });
  assert.deepEqual(r.done, { 'botfall.voice': 2 });
  assert.equal((await (await pull(env, a)).json()).items['terrafall.slot.1'].v, 'save-from-A');
  // Having asked the player (keep B's), B writes again on the revision it now knows.
  const r2 = await (await push(env, b, { 'terrafall.slot.1': { v: 'save-from-B', t: now + 2, b: 1 } })).json();
  assert.deepEqual(r2.done, { 'terrafall.slot.1': 3 });
  // A, still on revision 1, now clashes in turn.
  assert.ok((await (await push(env, a, { 'terrafall.slot.1': { v: 'A again', t: now + 3, b: 1 } })).json()).clash['terrafall.slot.1']);
});

test('accounts are kept apart: another account sees none of it, and a token for one can\'t open another', async () => {
  const { env, objs } = setup();
  const ada = (await signin(env)).token;
  const bob = (await signin(env, { sub: '204', given_name: 'Bob' })).token;
  await push(env, ada, { 'botfall.campaign': { v: 'ada-progress', t: now, b: 0 } });
  const g = await (await pull(env, bob)).json();
  assert.deepEqual(g.items, {});
  assert.equal(g.name, 'Bob');
  // Bob's secret with Ada's account id: no session there.
  const forged = '110248495921238986420.' + bob.split('.')[1];
  assert.equal((await pull(env, forged)).status, 401);
  assert.equal(objs.size, 2);
  for (const t of [undefined, 'nonsense', 'a.b', '110248495921238986420.' + '0'.repeat(32)]) assert.equal((await pull(env, t)).status, 401);
});

test('size limits: an item over 768 KB, more than 6 MB in all, more than 80 items, a body over 4 MB', async () => {
  const { env } = setup();
  const t = (await signin(env)).token;
  const big = 'x'.repeat(ACCT.itemMax + 1);
  let r = await (await push(env, t, { 'terrafall.slot.1': { v: big, t: now, b: 0 } })).json();
  assert.deepEqual(r.refused, { 'terrafall.slot.1': 'big' });
  const part = 'y'.repeat(ACCT.itemMax);
  const items = {};
  for (let i = 0; i < 9; i++) items['k' + i] = { v: part, t: now, b: 0 };
  // 9 × 768 KB is past 6 MB and the 4 MB body: refused whole.
  assert.equal((await push(env, t, items)).status, 413);
  let done = 0;
  for (let i = 0; i < 9; i++) {
    const o = await (await push(env, t, { ['k' + i]: { v: part, t: now, b: 0 } })).json();
    if (o.done['k' + i]) done++; else assert.equal(o.refused['k' + i], 'big');
  }
  assert.equal(done, 8); // (8 × 768 KB = 6 MB)
  // Overwriting one with something smaller still works.
  const o = await (await push(env, t, { k0: { v: 'small', t: now, b: 1 } })).json();
  assert.ok(o.done.k0);
  const many = {};
  for (let i = 0; i < 81; i++) many['m' + i] = { v: '1', t: now, b: 0 };
  assert.equal((await push(env, t, many)).status, 400);
  // Bad keys and values.
  for (const bad of [{ 'a b': { v: '1', t: now, b: 0 } }, { k: { v: 5, t: now, b: 0 } }, { k: { v: '1', b: 0 } }, { k: { v: '1', t: now, b: -1 } }, {}]) assert.equal((await push(env, t, bad)).status, 400);
});

test('abuse: 800 writes, 3000 reads and 40 sign-ins a day per account, then 429; the next day it is fine', async () => {
  const { env, objs } = setup();
  const t = (await signin(env)).token;
  const st = objs.get('google:110248495921238986420').state;
  st.db.prepare('INSERT INTO counts (kind, day, n) VALUES (?, ?, ?)').run('write', Math.floor(now / 86400e3), ACCT.writes - 1);
  st.db.prepare('INSERT INTO counts (kind, day, n) VALUES (?, ?, ?)').run('read', Math.floor(now / 86400e3), ACCT.reads - 1);
  assert.equal((await push(env, t, { a: { v: '1', t: now, b: 0 } })).status, 200);
  assert.equal((await push(env, t, { a: { v: '2', t: now, b: 1 } })).status, 429);
  assert.equal((await pull(env, t)).status, 200);
  assert.equal((await pull(env, t)).status, 429);
  for (let i = 1; i < ACCT.signins; i++) assert.equal((await call(env, 'POST', '/account/signin', { body: { credential: await idToken() } })).status, 200);
  assert.equal((await call(env, 'POST', '/account/signin', { body: { credential: await idToken() } })).status, 429);
  now += 86400e3;
  assert.equal((await pull(env, t)).status, 200);
  // (at most 12 devices: the sign-ins above dropped the longest unused, the first)
  assert.equal(st.db.prepare('SELECT COUNT(*) AS n FROM sessions').get().n, ACCT.sessions);
});

test('sessions: sign out ends this device\'s only; 180 days unused ends one; delete removes everything', async () => {
  const { env, objs } = setup();
  const a = (await signin(env)).token, b = (await signin(env)).token;
  await push(env, a, { x: { v: '1', t: now, b: 0 } });
  assert.equal((await call(env, 'POST', '/account/signout', { token: a })).status, 200);
  assert.equal((await pull(env, a)).status, 401);
  assert.equal((await pull(env, b)).status, 200);
  now += ACCT.sessionLife + 1000;
  assert.equal((await pull(env, b)).status, 401);
  const c = (await signin(env)).token;
  assert.equal((await (await pull(env, c)).json()).items.x.v, '1');
  assert.equal((await call(env, 'DELETE', '/account', { token: c })).status, 200);
  const st = objs.get('google:110248495921238986420').state;
  for (const t of ['items', 'sessions', 'meta']) assert.equal(st.db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n, 0, t);
  assert.equal((await pull(env, c)).status, 401);
  const d = (await signin(env)).token;
  assert.deepEqual((await (await pull(env, d)).json()).items, {});
});

test('an account unused for 400 days deletes itself; one used since waits', async () => {
  const { env, objs } = setup();
  const t = (await signin(env)).token;
  await push(env, t, { x: { v: '1', t: now, b: 0 } });
  const { state, obj } = objs.get('google:110248495921238986420');
  assert.equal(state.alarm(), now + ACCT.idle);
  now += 100 * 86400e3;
  assert.equal((await pull(env, t)).status, 200);
  now += 350 * 86400e3; // 450 days after the first use, 350 after the last
  await obj.alarm();
  assert.equal(state.db.prepare('SELECT COUNT(*) AS n FROM items').get().n, 1);
  now += 100 * 86400e3;
  await obj.alarm();
  assert.equal(state.db.prepare('SELECT COUNT(*) AS n FROM items').get().n, 0);
});

test('CORS and routing: the game\'s sites and localhost only; wrong paths and methods; not set up → 503', async () => {
  const { env } = setup();
  const pre = await call(env, 'OPTIONS', '/account/sync', { origin: 'http://localhost:8765' });
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get('access-control-allow-origin'), 'http://localhost:8765');
  assert.match(pre.headers.get('access-control-allow-headers'), /authorization/);
  for (const origin of ['https://evil.example', 'https://terrafall.app.evil.example', 'null']) assert.equal((await call(env, 'POST', '/account/signin', { origin, body: { credential: await idToken() } })).status, 403);
  const ok = await call(env, 'POST', '/account/signin', { body: { credential: await idToken() } });
  assert.equal(ok.headers.get('access-control-allow-origin'), SITE);
  // No Origin at all (a script, not the game's page): refused, sign-in and every call with a token, before any check.
  const token = (await ok.json()).token;
  const bare = await call(env, 'POST', '/account/signin', { origin: null, body: { credential: await idToken() } });
  assert.equal(bare.status, 403);
  assert.deepEqual(await bare.json(), { ok: false, why: 'origin' });
  assert.equal((await call(env, 'GET', '/account/sync', { origin: null, token })).status, 403);
  assert.equal((await call(env, 'POST', '/account/sync', { origin: null, token, body: { items: {} } })).status, 403);
  assert.equal((await call(env, 'POST', '/account/signout', { origin: null, token })).status, 403);
  assert.equal((await call(env, 'DELETE', '/account', { origin: null, token })).status, 403);
  assert.equal((await call(env, 'OPTIONS', '/account/sync', { origin: null })).status, 403);
  assert.equal((await call(env, 'GET', '/account/sync', { origin: 'https://evil.example', token })).status, 403);
  assert.equal((await call(env, 'GET', '/account/sync', { token })).status, 200); // (the session still works from the game)
  assert.equal((await call(env, 'GET', '/account/signin')).status, 405);
  assert.equal((await call(env, 'GET', '/account')).status, 405);
  assert.equal((await call(env, 'GET', '/account/other')).status, 404);
  assert.equal((await call({}, 'POST', '/account/signin', { body: { credential: 'x' } })).status, 503);
  assert.equal(await (await worker.fetch(new Request('https://relay.example/'), env)).text(), 'Terrafall relay: ok');
});

let failed = 0;
for (const [name, fn] of tests) {
  try { await fn(); console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.stack || e)); }
}
Date.now = realNow;
globalThis.fetch = realFetch;
console.log(failed ? `${failed} of ${tests.length} failed` : `all ${tests.length} passed`);
process.exit(failed ? 1 : 0);

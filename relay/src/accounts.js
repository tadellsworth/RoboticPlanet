/*
 * Accounts: a player's settings, progress and saves kept with their Google account, so every device they sign in on
 * has them (the game's Sign in with Google on the main menu, js/account.js). The relay checks Google's ID token
 * (google.js) once, at sign-in, and gives the device a session token of its own; nothing else from Google is kept.
 *
 *   POST   /account/signin   body { credential: <Google ID token> }  → 200 { ok, token, name, expires }
 *   GET    /account/sync?since=<rev>   Authorization: Bearer <token> → 200 { ok, name, rev, items: { key: { v, t, rev } },
 *                                                                        revs: { key: rev } }
 *   POST   /account/sync     Authorization; body { items: { key: { v, t, b } } }
 *                                                                    → 200 { ok, rev, done: { key: rev },
 *                                                                        clash: { key: { v, t, rev } }, refused: { key: why } }
 *   POST   /account/medal    Authorization; body { code }           → 200 { ok, medals } (a medal given by its one-time code:
 *                                                                        medals.js) or 403 { why: 'code' | 'used' }
 *   POST   /account/signout  Authorization                          → 200 { ok: true } (this device's session ends)
 *   DELETE /account          Authorization                          → 200 { ok: true } (everything kept is deleted, their
 *                                                                        name and times on the leaderboards, and their friends, too: leaders.js, friends.js;
 *                                                                        kept: true if the owner keeps them off those, for
 *                                                                        which a scrambled number stays there)
 *   Any other answer is JSON { ok: false, why }: 401 { why: 'session' } (no session, or it ended: sign in again),
 *   400 { why: 'body' | 'token' | ... } (a bad request, or a Google token that didn't check: its why from google.js),
 *   413 { why: 'big' }, 429 { why: 'often' }, 403 { why: 'origin' }. OPTIONS answers the browser's CORS preflight.
 *
 *   token   <Google sub>.<32 hex>: the account it's for, then a secret; only a hash of the secret is kept. It lasts 180
 *           days from its last use. At most 12 devices are signed in at once (the longest unused is signed out).
 *   items   the game's own keys (letters, digits and . _ : -, up to 64 characters), each a string (v; null: deleted on a
 *           device, kept so the others learn it), when the device changed it (t, ms since 1970: the newer of two
 *           settings wins) and its revision (rev: the account's counter when it was written). since= asks for the items
 *           written after that revision; revs lists every item's revision.
 *   b       the revision the device's copy is based on (0: it never had one). A write based on an older revision than
 *           the account's is not made: it comes back in clash with the account's copy, for the device to merge (union,
 *           max, the newer setting) or to ask the player which save to keep, then write again. Never silently lost.
 *
 * Kept: the Google sub (in the Durable Object's name and the token), the first name Google gives (for "Signed in as"),
 * when the account was made and last used, the sessions' hashes, and the items. Not the email, the picture or the full
 * name. An account unused for 400 days is deleted by itself.
 *
 * Limits: an item at most 768 KB (the game sends saves gzipped and base64-encoded), 6 MB in all, 80 items, a request
 * body at most 4 MB; a day: 40 sign-ins, 800 writes and 3000 reads per account (then 429 { why: 'often' }).
 * CORS as the cloud saves (saves.js corsFor): terrafall.app, www.terrafall.app, and http://localhost on any port; every
 * /account request (the preflight too) must come with one of those as its Origin, else 403 { why: 'origin' }: a
 * browser always sends it on these cross-site calls, so a token is only ever used from the game's own pages.
 *
 * Storage: one Durable Object per account (Accounts, SQLite-backed: binding ACCOUNTS, migration v4 in wrangler.toml),
 * named 'google:' + sub, so no account's request ever reaches another's data. Only signing in makes one: asked of an
 * account that isn't there (a made-up token, on /leaders too), an object writes nothing, and nothing of it stays.
 */

import { corsFor } from './saves.js';
import { verifyGoogleToken, GOOGLE_CLIENT_ID } from './google.js';
import { CODES, codeText } from './medals.js';
import { forgetFriends } from './friends.js';

const DAY = 86400e3;
export const ACCT = {
  itemMax: 768 << 10, totalMax: 6 << 20, keysMax: 80, bodyMax: 4 << 20, signinBody: 8 << 10,
  writes: 800, reads: 3000, signins: 40, sessions: 12, sessionLife: 180 * DAY, idle: 400 * DAY,
};
const KEY = /^[A-Za-z0-9._:-]{1,64}$/;
export const TOKEN = /^([0-9A-Za-z_-]{1,64})\.([0-9a-f]{32})$/;
const PLAIN = { 'content-type': 'application/json', 'x-content-type-options': 'nosniff', 'cache-control': 'no-store' };

function reply(status, body, cors) { return new Response(JSON.stringify(body), { status, headers: { ...PLAIN, ...(cors || {}) } }); }

export async function sha(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** The body as text, or null past `max` bytes. */
async function readText(request, max) {
  if (+(request.headers.get('content-length') || 0) > max) return null;
  if (!request.body) return '';
  const reader = request.body.getReader(), parts = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.byteLength;
    if (n > max) { reader.cancel().catch(() => {}); return null; }
    parts.push(value);
  }
  const all = new Uint8Array(n);
  let at = 0;
  for (const p of parts) { all.set(p, at); at += p.byteLength; }
  return new TextDecoder().decode(all);
}

/** The relay's /account routes (index.js sends them here). `verify` stands in for Google in tests. */
export async function handleAccount(request, env, verify = verifyGoogleToken) {
  // Only the game's own pages: a browser always sends Origin on these cross-site calls, so a request without one (a
  // script holding someone's Google ID token or session token) or from another site is refused.
  const cors = corsFor(request.headers.get('origin'));
  if (!cors) return reply(403, { ok: false, why: 'origin' });
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { ...cors, 'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS', 'access-control-allow-headers': 'content-type, authorization', 'access-control-max-age': '86400' } });
  }
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '');
  const route = { '/account/signin': ['POST'], '/account/sync': ['GET', 'POST'], '/account/signout': ['POST'], '/account/medal': ['POST'], '/account': ['DELETE'] }[path];
  if (!route) return reply(404, { ok: false, why: 'path' }, cors);
  if (!route.includes(request.method)) return reply(405, { ok: false, why: 'method' }, cors);
  if (!env.ACCOUNTS) return reply(503, { ok: false, why: 'off' }, cors);
  const store = (sub) => env.ACCOUNTS.get(env.ACCOUNTS.idFromName('google:' + sub));
  const pass = async (r) => reply(r.status, await r.json().catch(() => ({ ok: false, why: 'store' })), cors);

  if (path === '/account/signin') {
    const text = await readText(request, ACCT.signinBody);
    if (text == null) return reply(413, { ok: false, why: 'big' }, cors);
    let cred = '';
    try { cred = JSON.parse(text).credential; } catch (e) { cred = ''; }
    if (typeof cred !== 'string' || !cred) return reply(400, { ok: false, why: 'body' }, cors);
    const v = await verify(cred, { clientId: env.GOOGLE_CLIENT_ID || GOOGLE_CLIENT_ID, ...(env.GOOGLE_CERTS_URL ? { certsUrl: env.GOOGLE_CERTS_URL } : {}) });
    if (!v.ok) return reply(v.why === 'keys' ? 503 : 400, { ok: false, why: v.why }, cors);
    return pass(await store(v.sub).fetch('https://account/signin', { method: 'POST', body: JSON.stringify({ sub: v.sub, name: v.name }) }));
  }

  const m = TOKEN.exec((request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim());
  if (!m) return reply(401, { ok: false, why: 'session' }, cors);
  const headers = { 'x-key': await sha(m[2]) };
  if (path === '/account/medal') {
    const text = await readText(request, 1024), codes = env.MEDAL_CODES || CODES; // (MEDAL_CODES: the tests' own)
    let code = '';
    try { code = JSON.parse(text).code; } catch (e) { code = ''; }
    const h = await sha(codeText(code)), medal = Object.prototype.hasOwnProperty.call(codes, h) ? codes[h] : '';
    const who = await store(m[1]).fetch('https://account/who', { method: 'POST', headers });
    if (who.status !== 200) return pass(who);
    if (!medal) return reply(403, { ok: false, why: 'code' }, cors);
    // (one object for each such medal remembers whose it is, by a hash; no account's own object has a name like this)
    const claim = await env.ACCOUNTS.get(env.ACCOUNTS.idFromName('medal:' + medal)).fetch('https://account/claim', { method: 'POST', body: await sha('medal ' + m[1]) });
    if (claim.status !== 200) return pass(claim);
    return pass(await store(m[1]).fetch('https://account/give', { method: 'POST', headers, body: medal }));
  }
  const op = path === '/account' ? 'forget' : path === '/account/signout' ? 'signout' : request.method === 'GET' ? 'get' : 'put';
  let body = null;
  if (op === 'put') {
    body = await readText(request, ACCT.bodyMax);
    if (body == null) return reply(413, { ok: false, why: 'big' }, cors);
  }
  const since = Math.max(0, Math.floor(+url.searchParams.get('since') || 0));
  // Their leaderboard name and times go with the account: first, so a failure leaves something to try again from; and once
  // more when the account is gone, as another device of theirs may have been joining at that very moment.
  if (op === 'forget' && (env.LEADERS || env.FRIENDS)) {
    const who = await store(m[1]).fetch('https://account/who', { method: 'POST', headers });
    if (who.status !== 200) return pass(who);
    const leave = async () => { if (!(await forgetFriends(env, m[1]))) return null; if (!env.LEADERS) return {}; try { const r = await env.LEADERS.get(env.LEADERS.idFromName('leaders')).fetch('https://leaders/leave', { method: 'POST', headers: { 'x-sub': m[1] }, body: '{}' }); return r.status === 200 ? await r.json() : null; } catch (e) { return null; /* not now */ } };
    const left = await leave();
    if (!left) return reply(503, { ok: false, why: 'store' }, cors);
    const r = await store(m[1]).fetch('https://account/forget', { method: 'POST', headers });
    if (r.status !== 200) return pass(r);
    await leave();
    return reply(200, { ok: true, ...(left.kept ? { kept: true } : {}) }, cors);
  }
  return pass(await store(m[1]).fetch(`https://account/${op}?since=${since}`, { method: 'POST', headers, body }));
}

function answer(status, body) { return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }); }

/** One account's store (handleAccount has checked the Google token or found the session token's shape). */
export class Accounts {
  constructor(state) {
    this.state = state;
    this.sql = state.storage.sql;
    // (is there an account at all? Not until somebody signs in: see fetch)
    this.there = this.sql.exec("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'sessions'").toArray().length > 0;
    if (this.there) this.init();
  }

  init() {
    this.there = true;
    this.sql.exec('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS sessions (keyhash TEXT PRIMARY KEY, at INTEGER NOT NULL, used INTEGER NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS items (k TEXT PRIMARY KEY, v TEXT, t INTEGER NOT NULL, rev INTEGER NOT NULL, size INTEGER NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS counts (kind TEXT NOT NULL, day INTEGER NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (kind, day))');
  }

  meta(k, d) { const r = this.sql.exec('SELECT v FROM meta WHERE k = ?', k).toArray()[0]; return r ? r.v : d; }
  setMeta(k, v) { this.sql.exec('INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v', k, v); }

  /** The medals this account was given (medals.js). */
  medals() { return String(this.meta('medals', '') || '').split(',').filter(Boolean); }

  /** One more of `kind` today: false past the day's limit. */
  count(kind, limit, now) {
    const day = Math.floor(now / DAY);
    const r = this.sql.exec('SELECT n FROM counts WHERE kind = ? AND day = ?', kind, day).toArray()[0];
    if (r && r.n >= limit) return false;
    this.sql.exec('INSERT INTO counts (kind, day, n) VALUES (?, ?, 1) ON CONFLICT (kind, day) DO UPDATE SET n = n + 1', kind, day);
    this.sql.exec('DELETE FROM counts WHERE day < ?', day - 1);
    return true;
  }

  async fetch(request) {
    const url = new URL(request.url), op = url.pathname.slice(1), now = Date.now();
    if (op === 'signin') {
      const { sub, name } = await request.json();
      if (!this.there) this.init();
      if (!this.count('signin', ACCT.signins, now)) return answer(429, { ok: false, why: 'often' });
      if (!this.meta('sub')) { this.setMeta('sub', sub); this.setMeta('created', now); this.setMeta('rev', 0); }
      this.setMeta('name', name || '');
      const key = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
      this.sql.exec('INSERT INTO sessions (keyhash, at, used) VALUES (?, ?, ?)', await sha(key), now, now);
      const all = this.sql.exec('SELECT keyhash FROM sessions ORDER BY used DESC, at DESC').toArray();
      for (const r of all.slice(ACCT.sessions)) this.sql.exec('DELETE FROM sessions WHERE keyhash = ?', r.keyhash);
      await this.used(now);
      return answer(200, { ok: true, token: sub + '.' + key, name: name || '', expires: now + ACCT.sessionLife });
    }
    if (op === 'claim') { // (the object of a medal that only one account has: medals.js)
      const who = await request.text();
      if (!this.there) this.init();
      if (!this.meta('whose')) this.setMeta('whose', who);
      return this.meta('whose') === who ? answer(200, { ok: true }) : answer(403, { ok: false, why: 'used' });
    }
    // Everything else needs a live session.
    if (!this.there) return answer(401, { ok: false, why: 'session' });
    const keyhash = request.headers.get('x-key') || '';
    const s = keyhash && this.sql.exec('SELECT used FROM sessions WHERE keyhash = ?', keyhash).toArray()[0];
    if (!s || s.used + ACCT.sessionLife <= now) {
      if (s) this.sql.exec('DELETE FROM sessions WHERE keyhash = ?', keyhash);
      return answer(401, { ok: false, why: 'session' });
    }
    if (now - s.used > 3600e3) this.sql.exec('UPDATE sessions SET used = ? WHERE keyhash = ?', now, keyhash);

    if (op === 'who') return answer(200, { ok: true }); // (leaders.js: is this session one of the account's?)
    if (op === 'medals') return answer(200, { ok: true, medals: this.medals() }); // (a room: may this one wear it?)
    if (op === 'give') {
      const had = this.medals(), medal = await request.text();
      if (!had.includes(medal)) this.setMeta('medals', [...had, medal].join());
      return answer(200, { ok: true, medals: this.medals() });
    }
    if (op === 'signout') {
      this.sql.exec('DELETE FROM sessions WHERE keyhash = ?', keyhash);
      return answer(200, { ok: true });
    }
    if (op === 'forget') {
      for (const t of ['items', 'sessions', 'meta', 'counts']) this.sql.exec(`DELETE FROM ${t}`);
      await this.state.storage.deleteAlarm();
      if (typeof this.state.storage.deleteAll === 'function') { await this.state.storage.deleteAll(); this.there = false; }
      return answer(200, { ok: true });
    }
    if (op === 'get') {
      if (!this.count('read', ACCT.reads, now)) return answer(429, { ok: false, why: 'often' });
      await this.used(now);
      const since = Math.max(0, +url.searchParams.get('since') || 0), items = {}, revs = {};
      for (const r of this.sql.exec('SELECT k, v, t, rev FROM items').toArray()) {
        revs[r.k] = r.rev;
        if (r.rev > since) items[r.k] = { v: r.v, t: r.t, rev: r.rev };
      }
      return answer(200, { ok: true, name: this.meta('name', ''), rev: this.meta('rev', 0), items, revs, ...(this.medals().length ? { medals: this.medals() } : {}) });
    }
    if (op !== 'put') return answer(404, { ok: false, why: 'path' });
    let o;
    try { o = JSON.parse(await request.text()); } catch (e) { o = null; }
    const list = o && o.items && typeof o.items === 'object' && !Array.isArray(o.items) ? Object.entries(o.items) : null;
    if (!list || !list.length || list.length > ACCT.keysMax) return answer(400, { ok: false, why: 'body' });
    for (const [k, it] of list) {
      if (!KEY.test(k) || !it || typeof it !== 'object' || !(it.v === null || typeof it.v === 'string') || !Number.isFinite(it.t) || !Number.isInteger(it.b) || it.b < 0) return answer(400, { ok: false, why: 'body', key: k });
    }
    if (!this.count('write', ACCT.writes, now)) return answer(429, { ok: false, why: 'often' });
    await this.used(now);
    let rev = this.meta('rev', 0);
    const done = {}, clash = {}, refused = {};
    let total = this.sql.exec('SELECT COALESCE(SUM(size), 0) AS n, COUNT(*) AS c FROM items').toArray()[0];
    let size = total.n, keys = total.c;
    for (const [k, it] of list) {
      const cur = this.sql.exec('SELECT v, t, rev, size FROM items WHERE k = ?', k).toArray()[0];
      if ((cur ? cur.rev : 0) !== it.b) { clash[k] = cur ? { v: cur.v, t: cur.t, rev: cur.rev } : { v: null, t: 0, rev: 0 }; continue; }
      const n = it.v === null ? 0 : it.v.length;
      if (n > ACCT.itemMax || size - (cur ? cur.size : 0) + n > ACCT.totalMax) { refused[k] = 'big'; continue; }
      if (!cur && keys >= ACCT.keysMax) { refused[k] = 'many'; continue; }
      rev++;
      this.sql.exec('INSERT INTO items (k, v, t, rev, size) VALUES (?, ?, ?, ?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v, t = excluded.t, rev = excluded.rev, size = excluded.size', k, it.v, Math.floor(it.t), rev, n);
      size += n - (cur ? cur.size : 0);
      if (!cur) keys++;
      done[k] = rev;
    }
    this.setMeta('rev', rev);
    return answer(200, { ok: true, rev, done, clash, refused });
  }

  /** The account was used now: noted (at most hourly), and the alarm that deletes an idle account set from it. */
  async used(now) {
    if (now - this.meta('used', 0) < 3600e3) return;
    this.setMeta('used', now);
    await this.state.storage.setAlarm(now + ACCT.idle);
  }

  /** An account unused for 400 days is deleted; one used since waits again. */
  async alarm() {
    if (!this.there) return;
    const used = this.meta('used', 0), now = Date.now();
    if (used && used + ACCT.idle > now) { await this.state.storage.setAlarm(used + ACCT.idle); return; }
    for (const t of ['items', 'sessions', 'meta', 'counts']) this.sql.exec(`DELETE FROM ${t}`);
    if (typeof this.state.storage.deleteAll === 'function') { await this.state.storage.deleteAll(); this.there = false; }
  }
}

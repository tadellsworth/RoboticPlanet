/*
 * Friends: people who play together find each other again (the game's js/friends.js). Optional, and signed in with Google.
 * Two people are friends only when both have said so; until then neither is told anything of the other but the name on
 * a request.
 *
 *   GET  /friends                 Authorization: Bearer <session token> → 200 { ok, on: false } or { ok, on: true, ...state }
 *   POST /friends/join   { name }        Friends on, or another name (names.js says what a name may be)
 *   POST /friends/ask    { code }        a request to whoever has that friend code (they had asked too: friends at once)
 *   POST /friends/answer { id, yes }     a request answered
 *   POST /friends/drop   { id }          a friend removed, or a request of one's own taken back
 *   POST /friends/block  { id, on }      blocked (no friend any more, and requests from them are never seen), or not any longer
 *   POST /friends/hide   { on }          appear offline
 *   POST /friends/code   {}              a new friend code; the old one is nobody's
 *   POST /friends/leave  {}              Friends off: everything kept here of this person is deleted
 *   state   { id, code, name, hide, ticket, friends: [{ id, name }], asks: [{ id, name }], sent: [{ id, say }], blocked: [{ id, name }] }
 *   Any other answer: { ok: false, why }: 401 'session', 400 'body' | 'name' | 'word' | 'self', 404 'none', 409 'already' |
 *   'blocked' | 'many' | 'most' | 'theirs', 429 'often'. Origins as /account (saves.js corsFor).
 *
 * Kept (privacy.html, Friends: nothing more without the owner's yes and the notice saying it first): the name picked, the
 * friend code, who is friends with whom, requests waiting for an answer, and who is blocked. The account is known by a
 * scrambled number. NOT kept: who is online, medals and player cards, invitations: those live on the pages' open lines
 * (board.js) and go when the line does. Gone when Friends is turned off, the account deleted, or 400 days after it was last used.
 *
 * ticket  what a page shows the Board, or a room, to say who it is there: id.expiry.medals.mac, good for two days. It holds
 *         nothing secret of the account and does nothing here but name its owner.
 * `tell`  what the Board should hear after a change ({ set: [{ id, f, h }], ping: [id] }): this object never calls another, so
 *         whoever asked it (handleFriends, a room) passes that on: tellBoard.
 *
 * Storage: one Durable Object for everyone (Friends, SQLite: binding FRIENDS, migration v7 in wrangler.toml).
 */
import { corsFor } from './saves.js';
import { boardName } from './names.js';
import { TOKEN, sha } from './accounts.js';

const DAY = 86400e3;
export const PALS = { friends: 100, sent: 30, asks: 50, blocked: 200, idle: 400 * DAY, ticket: 2 * DAY, day: { ask: 40, code: 6, join: 12, act: 300 } };
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', ID = /^[A-Z2-9]{8}$/;
const PLAIN = { 'content-type': 'application/json', 'x-content-type-options': 'nosniff', 'cache-control': 'no-store' };
const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

function reply(status, body, cors) { return new Response(JSON.stringify(body), { status, headers: { ...PLAIN, ...(cors || {}) } }); }
const no = (status, why) => reply(status, { ok: false, why });
/** Eight letters and numbers that can't be mistaken for each other (every letter as likely as any other). */
function eight() {
  let s = '';
  while (s.length < 8) for (const b of crypto.getRandomValues(new Uint8Array(12))) if (b < 248 && s.length < 8) s += ABC[b % 31];
  return s;
}
async function mac(key, s) {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(s))).slice(0, 32);
}

const store = (env) => env.FRIENDS.get(env.FRIENDS.idFromName('friends'));
/** Ask the store something: { status, body }. */
export async function askFriends(env, op, body, headers) {
  const r = await store(env).fetch('https://friends/' + op, { method: 'POST', headers: headers || {}, body: JSON.stringify(body || {}) });
  return { status: r.status, body: await r.json() };
}
/** What changed, to the Board: whoever of them has a page open sees it at once. (Not now: they see it when they next look.) */
export async function tellBoard(env, tell) {
  if (!tell || !env.BOARD || !(tell.set.length || tell.ping.length)) return;
  try { await env.BOARD.get(env.BOARD.idFromName('board')).fetch('https://board/folk', { method: 'POST', body: JSON.stringify(tell) }); } catch (e) { /* later */ }
}
/** An account's friends deleted with it (accounts.js). False: not now. */
export async function forgetFriends(env, sub) {
  if (!env.FRIENDS) return true;
  try { const r = await askFriends(env, 'leave', {}, { 'x-sub': sub }); await tellBoard(env, r.body.tell); return r.status === 200; } catch (e) { return false; }
}

const OPS = ['join', 'ask', 'answer', 'drop', 'block', 'hide', 'code', 'leave'];
/** The relay's /friends routes (index.js sends them here). */
export async function handleFriends(request, env) {
  const cors = corsFor(request.headers.get('origin'));
  if (!cors) return reply(403, { ok: false, why: 'origin' });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type, authorization', 'access-control-max-age': '86400' } });
  const op = new URL(request.url).pathname.replace(/\/+$/, '').slice('/friends/'.length) || 'state';
  if (op !== 'state' && !OPS.includes(op)) return reply(404, { ok: false, why: 'path' }, cors);
  if (request.method !== (op === 'state' ? 'GET' : 'POST')) return reply(405, { ok: false, why: 'method' }, cors);
  const m = TOKEN.exec((request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim());
  if (!m) return reply(401, { ok: false, why: 'session' }, cors);
  let body = {};
  if (op !== 'state') {
    if (+(request.headers.get('content-length') || 0) > 1024) return reply(413, { ok: false, why: 'big' }, cors);
    const text = await request.text();
    if (text.length > 1024) return reply(413, { ok: false, why: 'big' }, cors);
    try { body = JSON.parse(text || '{}'); } catch (e) { body = null; }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return reply(400, { ok: false, why: 'body' }, cors);
  }
  const key = await sha(m[2]), account = () => env.ACCOUNTS.get(env.ACCOUNTS.idFromName('google:' + m[1])).fetch('https://account/medals', { method: 'POST', headers: { 'x-key': key } });
  const who = await account();
  if (who.status !== 200) return reply(who.status, await who.json().catch(() => ({ ok: false, why: 'store' })), cors);
  const own = ((await who.json()).medals || []).join('+');
  const r = await askFriends(env, op, body, { 'x-sub': m[1], 'x-own': own });
  const { tell, ...out } = r.body;
  // (joined just as another device of theirs deleted the account: nothing of them may stay. accounts.js has the other half)
  if (op === 'join' && r.status === 200 && (await account()).status === 401) { await forgetFriends(env, m[1]); return reply(401, { ok: false, why: 'session' }, cors); }
  await tellBoard(env, tell);
  return reply(r.status, out, cors);
}

export class Friends {
  constructor(state) {
    this.state = state;
    this.sql = state.storage.sql;
    this.days = new Map(); // 'kind id' → how often today (memory only)
    this.day = 0;
    for (const q of ['meta (k TEXT PRIMARY KEY, v)', 'folk (id TEXT PRIMARY KEY, who TEXT NOT NULL UNIQUE, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL, hide INTEGER NOT NULL, used INTEGER NOT NULL)',
      'pals (a TEXT NOT NULL, b TEXT NOT NULL, PRIMARY KEY (a, b))', 'asks (a TEXT NOT NULL, b TEXT NOT NULL, at INTEGER NOT NULL, say TEXT NOT NULL, PRIMARY KEY (a, b))',
      'blocks (a TEXT NOT NULL, b TEXT NOT NULL, PRIMARY KEY (a, b))']) this.sql.exec('CREATE TABLE IF NOT EXISTS ' + q);
    this.sql.exec('CREATE INDEX IF NOT EXISTS asks_to ON asks (b)');
    this.sql.exec('CREATE INDEX IF NOT EXISTS blocks_of ON blocks (b)');
  }

  all(q, ...b) { return this.sql.exec(q, ...b).toArray(); }
  one(q, ...b) { return this.all(q, ...b)[0]; }
  /** This object's own secret, made once. */
  key() {
    const r = this.one("SELECT v FROM meta WHERE k = 'key'");
    if (r) return r.v;
    const v = hex(crypto.getRandomValues(new Uint8Array(32)));
    this.sql.exec("INSERT INTO meta (k, v) VALUES ('key', ?)", v);
    return v;
  }
  often(kind, id, now) {
    const d = Math.floor(now / DAY), k = kind + ' ' + id;
    if (d !== this.day) { this.day = d; this.days.clear(); }
    this.days.set(k, (this.days.get(k) || 0) + 1);
    return this.days.get(k) > PALS.day[kind];
  }

  person(id) { return this.one('SELECT * FROM folk WHERE id = ?', id); }
  pals(id) { return this.all('SELECT b FROM pals WHERE a = ?', id).map((r) => r.b); }
  friends(a, b) { return !!this.one('SELECT a FROM pals WHERE a = ? AND b = ?', a, b); }
  blocked(a, b) { return !!this.one('SELECT a FROM blocks WHERE a = ? AND b = ?', a, b); }
  /** For the Board: whose friends or switches are new (set), and who should just look again (ping). */
  tell(set, ping = []) { return { set: set.map((id) => { const p = this.person(id); return p ? { id, f: this.pals(id).join(''), h: p.hide } : { id, f: null }; }), ping }; }

  async ticket(p, own, now) {
    const s = `${p.id}.${(now + PALS.ticket).toString(36)}.${own}`;
    return s + '.' + (await mac(this.key(), 'ticket ' + s));
  }
  /** Whose ticket is this? { p, own }, or null. */
  async holder(k, now) {
    const m = /^(([A-Z2-9]{8})\.([0-9a-z]{6,10})\.([a-z0-9+]{0,60}))\.([0-9a-f]{32})$/.exec(String(k || ''));
    if (!m || parseInt(m[3], 36) < now || (await mac(this.key(), 'ticket ' + m[1])) !== m[5]) return null;
    const p = this.person(m[2]);
    return p ? { p, own: m[4].split('+').filter(Boolean) } : null;
  }

  async state_(p, own, now) {
    const named = (q) => this.all(q, p.id);
    return { ok: true, on: true, id: p.id, code: p.code, name: p.name, hide: !!p.hide, ticket: await this.ticket(p, own, now),
      friends: named('SELECT f.id, f.name FROM pals x JOIN folk f ON f.id = x.b WHERE x.a = ?'),
      asks: named('SELECT f.id, f.name FROM asks x JOIN folk f ON f.id = x.a WHERE x.b = ? AND NOT EXISTS (SELECT 1 FROM blocks z WHERE z.a = x.b AND z.b = x.a) ORDER BY x.at'),
      sent: named('SELECT b AS id, say FROM asks WHERE a = ? ORDER BY at'),
      blocked: named('SELECT f.id, f.name FROM blocks x JOIN folk f ON f.id = x.b WHERE x.a = ?') };
  }

  async fetch(request) {
    const op = new URL(request.url).pathname.slice(1), now = Date.now(), o = JSON.parse((await request.text()) || '{}');
    // (the Board and the rooms, by ticket)
    if (op === 'who') { const h = await this.holder(o.k, now); return h ? reply(200, { ok: true, id: h.p.id, f: this.pals(h.p.id).join(''), h: h.p.hide, own: h.own }) : no(403, 'ticket'); }
    if (op === 'seat') {
      const a = await this.holder(o.a, now), b = await this.holder(o.b, now);
      if (!a) return no(403, 'ticket');
      if (!b) return no(404, 'none');
      const r = this.ask(a.p, b.p, String(o.say || '').slice(0, 16), now);
      return r.why ? no(r.status, r.why) : reply(200, { ok: true, now: r.now, tell: r.tell });
    }
    const sub = request.headers.get('x-sub') || '', own = request.headers.get('x-own') || '';
    if (!sub) return no(401, 'session');
    const who = await mac(this.key(), 'who ' + sub);
    let p = this.one('SELECT * FROM folk WHERE who = ?', who), tell = null;
    if (op === 'leave') return reply(200, { ok: true, on: false, tell: p ? this.leave(p.id) : null });
    if (op === 'join') {
      if (this.often('join', who, now)) return no(429, 'often');
      const n = boardName(o.name);
      if (n.why) return no(400, n.why);
      if (p) { this.sql.exec('UPDATE folk SET name = ? WHERE id = ?', n.name, p.id); tell = { set: [], ping: [...this.pals(p.id), ...this.all('SELECT b FROM asks WHERE a = ?', p.id).filter((r) => !this.blocked(r.b, p.id)).map((r) => r.b)] }; }
      else {
        const id = this.fresh('id');
        this.sql.exec('INSERT INTO folk (id, who, code, name, hide, used) VALUES (?, ?, ?, ?, 0, ?)', id, who, this.fresh('code'), n.name, now);
        if (!(await this.state.storage.getAlarm())) await this.state.storage.setAlarm(now + DAY);
      }
      p = this.one('SELECT * FROM folk WHERE who = ?', who);
      return reply(200, { ...(await this.state_(p, own, now)), tell });
    }
    if (!p) return op === 'state' ? reply(200, { ok: true, on: false }) : no(409, 'off');
    if (now - p.used > DAY) this.sql.exec('UPDATE folk SET used = ? WHERE id = ?', now, p.id);
    if (op !== 'state' && this.often('act', p.id, now)) return no(429, 'often');
    let more = {};
    if (op === 'ask') {
      const code = String(o.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (this.often('ask', p.id, now)) return no(429, 'often'); // (a wrong code counts too: nobody finds people by guessing)
      const b = ID.test(code) && this.one('SELECT * FROM folk WHERE code = ?', code);
      if (!b) return no(404, 'none');
      const r = this.ask(p, b, code.slice(0, 4) + '-' + code.slice(4), now);
      if (r.why) return no(r.status, r.why);
      tell = r.tell; more = { now: r.now };
    } else if (op === 'answer' || op === 'drop' || op === 'block') {
      const id = String(o.id || '');
      if (!ID.test(id)) return no(400, 'body');
      if (op === 'answer') {
        if (!this.one('SELECT a FROM asks WHERE a = ? AND b = ?', id, p.id)) return no(404, 'none');
        if (o.yes === true) {
          const why = this.room(p.id, id);
          if (why) return no(409, why);
          this.pair(p.id, id);
          tell = this.tell([p.id, id]);
        } else { this.sql.exec('DELETE FROM asks WHERE a = ? AND b = ?', id, p.id); tell = { set: [], ping: [id] }; }
      } else if (op === 'drop') {
        const was = this.friends(p.id, id), hid = this.blocked(id, p.id);
        this.part(p.id, id);
        this.sql.exec('DELETE FROM asks WHERE a = ? AND b = ?', p.id, id);
        if (was) tell = this.tell([p.id, id]); else if (!hid) tell = { set: [], ping: [id] };
      } else if (o.on === false) this.sql.exec('DELETE FROM blocks WHERE a = ? AND b = ?', p.id, id);
      else {
        const was = this.friends(p.id, id);
        // (only someone this person knows from here: a friend, or a request)
        if (!was && !this.one('SELECT a FROM asks WHERE a = ? AND b = ?', id, p.id)) return no(404, 'none');
        if (this.one('SELECT COUNT(*) AS n FROM blocks WHERE a = ?', p.id).n >= PALS.blocked) return no(409, 'many');
        this.part(p.id, id);
        this.sql.exec('DELETE FROM asks WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)', p.id, id, id, p.id);
        this.sql.exec('INSERT INTO blocks (a, b) VALUES (?, ?) ON CONFLICT (a, b) DO NOTHING', p.id, id);
        tell = was ? this.tell([p.id, id]) : { set: [], ping: [id] };
      }
    } else if (op === 'hide') { this.sql.exec('UPDATE folk SET hide = ? WHERE id = ?', o.on === true ? 1 : 0, p.id); tell = this.tell([p.id]); }
    else if (op === 'code') {
      if (this.often('code', p.id, now)) return no(429, 'often');
      this.sql.exec('UPDATE folk SET code = ? WHERE id = ?', this.fresh('code'), p.id);
    } else if (op !== 'state') return no(404, 'path');
    return reply(200, { ...(await this.state_(this.person(p.id), own, now)), ...more, tell });
  }

  /** An id or a code nobody has. */
  fresh(col) { for (;;) { const s = eight(); if (!this.one(`SELECT id FROM folk WHERE ${col} = ?`, s)) return s; } }
  /** May these two be friends, or has one of them as many as there can be? */
  room(a, b) { const n = (id) => this.one('SELECT COUNT(*) AS n FROM pals WHERE a = ?', id).n; return n(a) >= PALS.friends ? 'most' : n(b) >= PALS.friends ? 'theirs' : ''; }
  pair(a, b) {
    this.sql.exec('INSERT INTO pals (a, b) VALUES (?, ?), (?, ?) ON CONFLICT (a, b) DO NOTHING', a, b, b, a);
    this.sql.exec('DELETE FROM asks WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)', a, b, b, a);
  }
  part(a, b) { this.sql.exec('DELETE FROM pals WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)', a, b, b, a); }

  /** a asks b. { now: friends at once, tell }, or { status, why }. (Someone b has blocked is told the request went out, and b never sees it.) */
  ask(a, b, say, now) {
    const bad = (why, status = 409) => ({ status, why });
    if (a.id === b.id) return bad('self', 400);
    if (this.friends(a.id, b.id)) return bad('already');
    if (this.blocked(a.id, b.id)) return bad('blocked');
    const hid = this.blocked(b.id, a.id);
    if (!hid && this.one('SELECT a FROM asks WHERE a = ? AND b = ?', b.id, a.id)) {
      const why = this.room(a.id, b.id);
      if (why) return bad(why);
      this.pair(a.id, b.id);
      return { now: true, tell: this.tell([a.id, b.id]) };
    }
    if (this.one('SELECT a FROM asks WHERE a = ? AND b = ?', a.id, b.id)) return { now: false, tell: null };
    if (this.one('SELECT COUNT(*) AS n FROM asks WHERE a = ?', a.id).n >= PALS.sent) return bad('many');
    if (this.one('SELECT COUNT(*) AS n FROM asks WHERE b = ?', b.id).n >= PALS.asks) return bad('theirs');
    this.sql.exec('INSERT INTO asks (a, b, at, say) VALUES (?, ?, ?, ?)', a.id, b.id, now, say);
    return { now: false, tell: { set: [], ping: hid ? [a.id] : [a.id, b.id] } };
  }

  /** Everything of this person gone. What the Board should hear. */
  leave(id) {
    const pals = this.pals(id), asked = this.all('SELECT a, b FROM asks WHERE a = ? OR b = ?', id, id).map((r) => (r.a === id ? r.b : r.a));
    for (const t of ['pals', 'asks', 'blocks']) this.sql.exec(`DELETE FROM ${t} WHERE a = ? OR b = ?`, id, id);
    this.sql.exec('DELETE FROM folk WHERE id = ?', id);
    return this.tell([id, ...pals], asked);
  }

  /** Once a day: whoever hasn't been here for 400 days is forgotten. */
  async alarm() {
    const now = Date.now();
    for (const r of this.all('SELECT id FROM folk WHERE used < ?', now - PALS.idle)) this.leave(r.id);
    if (this.one('SELECT id FROM folk LIMIT 1')) await this.state.storage.setAlarm(now + DAY);
  }
}

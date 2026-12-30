/*
 * The Board: who is online, and the public games waiting for players. One Durable Object for everyone.
 *
 * Pages. Every page with the game open holds one WebSocket to  /online  (the game: js/online.js); the number of players
 * online is the number of those sockets, and nothing else is known about them: not what a page has on its screen, nor
 * whether a game is played in it. Every page hears the same:
 *     online { n, g, v }  how many are online, how many public games are waiting, and the list's version
 *     gone   { code, v }  a game has filled, started, turned private or emptied: said at once
 * A page may ask for the list, and does when it shows it and `v` says it has changed; that is answered and not noted:
 *     list                →  games { v, list }
 *
 * Friends (friends.js), for a page that says whose it is, and only while its line is open: nothing here is stored but on the
 * line itself. `folk` finds the lines of a person. A page may say
 *     me  { k, ic, card }  whose it is (their ticket, checked by Friends; '' : nobody's any more), their medal and player card
 *                          →  me { ok }, then here { list: [{ id, s, ic, card }] }, their friends who are online
 *     st  { g }            in a game, or not
 *     inv { to, code }     an invitation to a friend  →  invd { to, ok }; the friend's pages hear inv { from, code }
 * and hears  fr { id, s, ic, card } when a friend comes, goes or starts a game (s: 0 offline or hidden, 1 online, 2 in a
 * game), and  friends  when a request or the list has changed and the page should fetch it. Friends' changes come by
 * POST /folk { set, ping } (tellBoard in friends.js).
 *
 * Rooms. A room (src/index.js) tells the Board of its game when the host makes it public, when it changes, and when it's
 * over (POST /room { code, game: null or what the list shows, full, ip, who }), as a call between the two objects: nothing
 * outside the Worker can reach it. It also asks before it lets someone new into a public game (POST /seat { code, ip }).
 * The addresses (ip: the host's; who: the people waiting with them) go no further than here. They are counted, so that one
 * person can't fill the list with games, nor sit in every game on it, and they go when the game starts, turns private or
 * empties. A home line with IPv6 can use thousands of addresses, so the wider networks are counted too (addr.js nets).
 * A full game isn't on the list, but still counts for that (full). When the list itself is full, whoever has the most games
 * on it gives up the one that has waited longest (POST http://room/off).
 *
 * Costs (Cloudflare's free plan allows 100,000 requests and 13,000 GB-seconds a day for all of the relay). The sockets
 * use the Hibernation API: the Board sleeps, unbilled, whenever nobody comes or goes. The pages' keepalive is answered by
 * the runtime without waking it. What it sends is free; what it can't send yet (the number goes out at most every
 * COUNT_MS, the list's version every LIST_MS) waits for an alarm, not a timer, so it sleeps through the wait.
 *
 * Kept: the list, in the object's storage, because a sleep would wipe it from memory; a game's line is deleted when the
 * game leaves the list. It is stored together with word of it going out, so at most every LIST_MS. While a page is open or a
 * game waits, an alarm rings when the page heard from longest ago would have been quiet for QUIET_MS: whoever has gone
 * without closing (a closed laptop) is let go, about three minutes after, and rooms not heard from for ASK_MS are asked
 * whether their game is still waiting. Pages ping at least once a minute, so that is one alarm every two or three minutes,
 * 500 to 700 a day (each a request and a row), however many are online.
 */

const COUNT_MS = 10e3;         // the number goes out to the pages at most this often
const LIST_MS = 3e3;           // ...and word that the list has changed (a game leaving it is said at once)
const QUIET_MS = 3 * 60e3;     // a page not heard from for this long is gone (its keepalive: every 25 s, 60 in the background)
const CHECK_MS = 60e3;         // ...looked at no more often than this
const ASK_MS = 10 * 60e3;      // a room not heard from for this long is asked whether its game is still waiting
const MAX_GAMES = 200;         // public games on the list at once
const MAX_GAMES_PER_IP = [4, 8, 16]; // ...from one address, and from the wider networks it is in (IPv6: addr.js nets)
const MAX_WAITS_PER_IP = [3, 6, 12]; // public games people from one address may be waiting in at once, as guests
const HELD_MS = 20e3;          // a place asked for counts for this long, until the room's own word comes
const MAX_PAGES_PER_IP = 40;   // open pages from one address (a school's, say)
const MAX_PAGES = 20000;       // ...and in all (Cloudflare allows an object 32,768 sockets)
const SAY_BURST = 20, SAY_MS = 3000; // what a page may say: that many at once, then one every so often

const SAY_MAX = 700;           // characters in one
const INV_MS = 15e3;           // one invitation to the same friend this often
const ROOM = /^[A-Z0-9]{4,8}$/;
const PING = '{"t":"ping"}', PONG = '{"t":"pong"}';

function told(ws) { try { return ws.deserializeAttachment() || {}; } catch (e) { return {}; } }
function answer(o) { return new Response(JSON.stringify(o), { headers: { 'content-type': 'application/json' } }); }
function say(ws, text) { try { ws.send(text); } catch (e) { /* closing */ } }

import { place, nets } from './addr.js';
import { FREE, OWNED, cardOf } from './medals.js';
import { askFriends } from './friends.js';

export class Board {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.games = new Map();   // room code → { game (as the list shows it; null: full just now), ip, who, seen, held: [[ip, when]...] }
    this.v = 0;               // the list's version: one more each time it changes
    this.gone = new WeakSet(); // sockets closing now (still in getWebSockets for a moment)
    this.budget = new WeakMap();
    this.folk = null;         // person → the lines of their pages (made from the lines when first needed: lines())
    this.asked = new WeakMap(); // line → the last `me` it sent, while Friends is asked about it
    this.invs = new Map();    // 'from to' → when that invitation went
    this.due = { n: false, list: false };  // something changed that the pages haven't heard
    this.at = { n: 0, list: 0 };           // when they last did
    this.dirty = false;       // is there something to store?
    this.checked = 0;         // when the pages were last looked over
    this.alarmAt = 0;
    this.fresh = true;        // just woken (or new)
    try { if (typeof WebSocketRequestResponsePair === 'function') ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG)); } catch (e) { /* not on this runtime */ }
    this.ready = ctx.blockConcurrencyWhile ? ctx.blockConcurrencyWhile(() => this.load()) : this.load();
  }

  async load() {
    const saved = await this.ctx.storage.get('board');
    if (saved) { this.games = new Map(saved.games || []); this.v = saved.v || 0; }
    this.alarmAt = (await this.ctx.storage.getAlarm()) || 0;
    if (this.alarmAt && this.alarmAt < Date.now() + COUNT_MS) this.due = { n: true, list: true }; // (it slept with something still to say)
  }

  save() {
    this.dirty = false;
    const games = [...this.games].map(([code, { held, ...g }]) => [code, g]);
    try { const p = this.ctx.storage.put('board', { games, v: this.v }); if (p && p.catch) p.catch(() => {}); } catch (e) { /* storage refused: it works on while awake */ }
  }

  pages() { return this.ctx.getWebSockets().filter((w) => !this.gone.has(w)); }

  async fetch(request) {
    await this.ready;
    const url = new URL(request.url);
    if (url.pathname === '/room') return this.room(await request.json());
    if (url.pathname === '/seat') return this.seat(await request.json());
    if (url.pathname === '/folk') return this.news(await request.json());
    const ip = place(request);
    if (this.ctx.getWebSockets('ip:' + ip).length >= MAX_PAGES_PER_IP || this.ctx.getWebSockets().length >= MAX_PAGES) return new Response('Too many pages', { status: 429 });
    const [client, ws] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(ws, ['ip:' + ip]);
    try { ws.serializeAttachment({ at: Date.now() }); } catch (e) { /* stand-in */ }
    say(ws, this.count());
    this.changed('n');
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws, data) {
    const now = Date.now(), b = this.budget.get(ws) || { n: SAY_BURST, at: now };
    b.n = Math.min(SAY_BURST, b.n + (now - b.at) / SAY_MS) - 1; b.at = now;
    this.budget.set(ws, b);
    if (b.n < 0 || typeof data !== 'string' || data.length > SAY_MAX) { try { ws.close(1008, 'too many messages'); } catch (e) { /* closed */ } this.bye(ws); return; }
    if (data === '{"t":"list"}') { say(ws, this.list()); return; }
    let m;
    try { m = JSON.parse(data); } catch (e) { return; }
    if (!m || typeof m !== 'object') return;
    if (m.t === 'me') return this.me(ws, m);
    if (m.t === 'st') { const a = told(ws); if (a.p && (a.s === 2) !== (m.g === 1)) { this.note(ws, { s: m.g === 1 ? 2 : 1 }); this.spread(a.p); } }
    else if (m.t === 'inv') this.invite(ws, m);
  }

  /* ---- friends */

  /** The lines of each person who has said who they are. */
  lines(id) {
    if (!this.folk) { this.folk = new Map(); for (const w of this.pages()) { const p = told(w).p; if (p) this.join(p, w); } }
    return this.folk.get(id) || [];
  }
  join(id, ws) { if (!this.folk.has(id)) this.folk.set(id, new Set()); this.folk.get(id).add(ws); }
  part(ws) {
    const p = told(ws).p, L = p && this.lines(p);
    if (!p || !L.delete) return;
    L.delete(ws);
    if (!L.size) this.folk.delete(p);
  }
  note(ws, more) { try { ws.serializeAttachment({ ...told(ws), ...more }); } catch (e) { /* closing */ } }
  /** A person's friends, from any of their lines (kept as one string: eight characters each). */
  palsOf(id) { for (const w of this.lines(id)) return (told(w).f || '').match(/.{8}/g) || []; return []; }
  /** How a person looks to a friend: { id, s, ic, card }. */
  look(id) {
    let s = 0, out = { id, s: 0 };
    for (const w of this.lines(id)) { const a = told(w); if (a.h) return { id, s: 0 }; if ((a.s || 1) > s) { s = a.s || 1; out = { id, s, ...(a.ic ? { ic: a.ic } : {}), ...(a.c ? { card: a.c } : {}) }; } }
    return out;
  }
  here(ws) { say(ws, JSON.stringify({ t: 'here', list: this.palsOf(told(ws).p).map((id) => this.look(id)).filter((x) => x.s) })); }
  /** How this person is now, to every friend with a page open. */
  spread(id, pals = this.palsOf(id)) { const text = JSON.stringify({ t: 'fr', ...this.look(id) }); for (const f of pals) for (const w of this.lines(f)) say(w, text); }

  async me(ws, m) {
    const go = {}, was = told(ws).p;
    this.asked.set(ws, go);
    let r = null;
    if (m.k && this.env.FRIENDS && !this.env.FRIENDS_OFF) { try { r = (await askFriends(this.env, 'who', { k: String(m.k).slice(0, 200) })).body; } catch (e) { r = { later: true }; } }
    if (this.asked.get(ws) !== go || this.gone.has(ws)) return; // (it has said something newer, or gone)
    if (was && (!r || !r.ok || r.id !== was)) this.nobody(ws);
    if (!r || !r.ok) { say(ws, JSON.stringify({ t: 'me', ok: false, ...(r && r.later ? { later: true } : {}) })); return; }
    const ic = FREE.includes(m.ic) || (OWNED.includes(m.ic) && r.own.includes(m.ic)) ? m.ic : '';
    this.lines(r.id); // (the index made before this line is in it)
    this.note(ws, { p: r.id, f: r.f, h: r.h, s: m.g === 1 ? 2 : 1, ic, c: cardOf(m.card) });
    this.join(r.id, ws);
    say(ws, '{"t":"me","ok":true}');
    this.here(ws);
    this.spread(r.id);
  }
  /** This line is nobody's any more (signed out, Friends off). */
  nobody(ws) {
    const id = told(ws).p, pals = this.palsOf(id);
    this.part(ws);
    this.note(ws, { p: '', f: '', ic: '', c: null });
    this.spread(id, pals);
  }

  /** Friends' word: whose friends or switches have changed, and who should look at their list again. */
  news({ set, ping }) {
    const on = set.filter((x) => [...this.lines(x.id)].length);
    for (const x of on) for (const w of [...this.lines(x.id)]) { if (x.f === null) { this.part(w); this.note(w, { p: '', f: '', ic: '', c: null }); } else this.note(w, { f: x.f, h: x.h }); }
    for (const id of new Set([...on.filter((x) => x.f !== null).map((x) => x.id), ...ping])) for (const w of this.lines(id)) say(w, '{"t":"friends"}');
    // (each of them hears who of their friends is online now; the friends of each hear how they are)
    for (const x of on) if (x.f !== null) { for (const w of this.lines(x.id)) this.here(w); this.spread(x.id); }
    return answer({ ok: true });
  }

  /** An invitation: to a friend who is online and shows it. Passed on, not kept. */
  invite(ws, m) {
    const from = told(ws).p, to = String(m.to || ''), now = Date.now(), k = from + ' ' + to;
    if (!from || !ROOM.test(String(m.code || ''))) return;
    if (this.invs.size > 500) for (const [x, at] of this.invs) if (now - at > INV_MS) this.invs.delete(x);
    const ok = this.palsOf(from).includes(to) && this.look(to).s > 0, soon = now - (this.invs.get(k) || 0) < INV_MS;
    if (ok && !soon) { this.invs.set(k, now); for (const w of this.lines(to)) say(w, JSON.stringify({ t: 'inv', from, code: m.code })); }
    say(ws, JSON.stringify({ t: 'invd', to, ok }));
  }

  webSocketClose(ws, code) {
    try { ws.close(code === 1005 || code === 1006 || !code ? 1000 : code, 'bye'); } catch (e) { /* closed already */ }
    this.bye(ws);
  }

  webSocketError(ws) { this.bye(ws); }

  bye(ws) {
    if (this.gone.has(ws)) return;
    const p = told(ws).p, pals = p ? this.palsOf(p) : [];
    if (p) this.part(ws);
    this.gone.add(ws);
    if (p) this.spread(p, pals);
    this.changed('n');
  }

  /** A room's word on its game: what the list shows of it, or null (off the list; full: only while it has no place left). */
  room({ code, game, full, ip, who }) {
    const had = this.games.get(code), now = Date.now();
    if (!game && !full) {
      if (had) this.drop(code);
      return answer({ ok: true });
    }
    if (!had && !this.roomFor(ip)) return answer({ ok: false, why: 'many' });
    this.games.set(code, { game: game || null, ip, who: Array.isArray(who) ? who.slice(0, 8) : [], seen: now });
    this.dirty = true;
    if (had && had.game && !game) { this.left(code); return answer({ ok: true }); }
    if (!game) { this.wake(); this.save(); return answer({ ok: true }); }
    this.v++;
    this.changed('list');
    if (!had || !had.game) this.changed('n');
    return answer({ ok: true });
  }

  /** May this address have another game on the list? (When it's full, somebody with more of them makes room.) */
  roomFor(ip) {
    const mine = nets(ip), of = (net) => [...this.games.values()].filter((g) => nets(g.ip).includes(net)).length;
    if (mine.some((net, k) => of(net) >= MAX_GAMES_PER_IP[k])) return false;
    if (this.games.size < MAX_GAMES) return true;
    // (by the widest network: that's as far as one line's addresses go)
    const wide = (g) => nets(g.ip).pop(), count = new Map();
    for (const g of this.games.values()) count.set(wide(g), (count.get(wide(g)) || 0) + 1);
    const [net, n] = [...count].reduce((a, b) => (b[1] > a[1] ? b : a));
    if (n <= (count.get(mine[mine.length - 1]) || 0) + 1) return false;
    const code = [...this.games].filter(([, g]) => wide(g) === net).sort(([, a], [, b]) => ((a.game && a.game.at) || a.seen) - ((b.game && b.game.at) || b.seen))[0][0];
    this.drop(code);
    const p = (async () => { try { await this.env.ROOMS.get(this.env.ROOMS.idFromName(code)).fetch('http://room/off'); } catch (e) { /* (it hears when it next speaks) */ } })();
    if (this.ctx.waitUntil) this.ctx.waitUntil(p);
    return true;
  }

  /** A room asks: may someone from this address take a place in its game, or do they wait in enough others already? */
  seat({ code, ip }) {
    const now = Date.now(), here = (g) => [...new Set([...g.who, ...(g.held || []).filter(([, at]) => now - at < HELD_MS).map(([x]) => x)])];
    const others = [...this.games].filter(([c]) => c !== code).map(([, g]) => here(g).flatMap(nets)), g = this.games.get(code);
    if (nets(ip).some((net, k) => others.filter((list) => list.includes(net)).length >= MAX_WAITS_PER_IP[k])) return answer({ ok: false });
    if (g) g.held = [...(g.held || []).filter(([, at]) => now - at < HELD_MS), [ip, now]].slice(-8);
    return answer({ ok: true });
  }

  /** A game that's over: forgotten here, and off the list. */
  drop(code) {
    const g = this.games.get(code);
    this.games.delete(code);
    this.dirty = true;
    if (g && g.game) this.left(code); else { this.save(); this.wake(); }
  }

  /** A game off the list: the pages hear at once. */
  left(code) {
    this.v++;
    const text = JSON.stringify({ t: 'gone', code, v: this.v });
    for (const w of this.pages()) say(w, text);
    this.save();
    this.changed('n');
  }

  listed() { return [...this.games.values()].filter((g) => g.game); }
  count() { return JSON.stringify({ t: 'online', n: this.pages().length, g: this.listed().length, v: this.v }); }
  /** The list: each game with how long it's been open (seconds; the pages' clocks may differ from this one). */
  list() { const now = Date.now(); return JSON.stringify({ t: 'games', v: this.v, list: this.listed().map(({ game: { at, ...g } }) => ({ ...g, age: Math.max(0, Math.round((now - at) / 1000)) })) }); }

  /** The number ('n') or the list has changed: out now, or as soon as it may. */
  changed(what) { this.due[what] = true; this.flush(); }

  flush() {
    const now = Date.now();
    let out = false;
    for (const [k, gap] of [['n', COUNT_MS], ['list', LIST_MS]]) if (this.due[k] && now - this.at[k] >= gap) out = true;
    if (out) {
      const text = this.count();
      for (const k of ['n', 'list']) if (this.due[k]) { this.due[k] = false; this.at[k] = now; } // (one message says both)
      for (const w of this.pages()) say(w, text);
      if (this.dirty) this.save();
    }
    this.wake();
  }

  /** When a page was last heard from: when it came, or its last ping (answered by the runtime). */
  lastHeard(w) {
    let at = told(w).at || 0;
    try { at = Math.max(at, +this.ctx.getWebSocketAutoResponseTimestamp(w) || 0); } catch (e) { /* stand-in */ }
    return at;
  }

  /** The alarm, for whatever comes first: something still due to go out, or the next look at who has gone quiet. */
  wake() {
    const now = Date.now(), soon = this.checked + CHECK_MS;
    let t = Math.min(this.due.n ? this.at.n + COUNT_MS : Infinity, this.due.list ? this.at.list + LIST_MS : Infinity, ...[...this.games.values()].map((g) => Math.max(soon, g.seen + ASK_MS)));
    if (this.alarmAt && this.alarmAt <= t && this.alarmAt <= now + CHECK_MS) return; // (soon enough for the pages too, whoever they are)
    for (const w of this.pages()) t = Math.min(t, Math.max(soon, this.lastHeard(w) + QUIET_MS));
    if (t === Infinity || (this.alarmAt && this.alarmAt <= t)) return;
    this.alarmAt = Math.max(t, now);
    try { const p = this.ctx.storage.setAlarm(this.alarmAt); if (p && p.catch) p.catch(() => { this.alarmAt = 0; }); } catch (e) { this.alarmAt = 0; }
  }

  async alarm() {
    await this.ready;
    this.alarmAt = 0;
    if (this.fresh) this.due = { n: true, list: true }; // (woken for something it may have forgotten in its sleep)
    this.fresh = false;
    if (Date.now() - this.checked >= CHECK_MS) await this.check();
    this.flush();
  }

  /** The check: pages gone quiet, and games whose room hasn't been heard from. */
  async check() {
    const now = Date.now();
    this.checked = now;
    for (const w of this.pages()) if (now - this.lastHeard(w) > QUIET_MS) { try { w.close(1001, 'quiet'); } catch (e) { /* closed */ } this.bye(w); }
    for (const [code, g] of [...this.games]) {
      if (now - g.seen < ASK_MS) continue;
      let a = {};
      try { a = await (await this.env.ROOMS.get(this.env.ROOMS.idFromName(code)).fetch('http://room/listing')).json(); } catch (e) { /* no answer: off the list */ }
      if (this.games.get(code) !== g) continue; // (it spoke up meanwhile)
      if (!a.game && !a.full) { this.drop(code); continue; }
      const same = JSON.stringify(a.game || null) === JSON.stringify(g.game), was = g.game;
      Object.assign(g, { seen: now, game: a.game || null, who: Array.isArray(a.who) ? a.who : g.who });
      this.dirty = true;
      if (!same && was && !g.game) this.left(code);
      else if (!same) { this.v++; this.changed('list'); }
    }
    if (this.dirty) this.save();
  }
}

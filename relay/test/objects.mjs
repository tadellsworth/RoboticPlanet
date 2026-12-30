// Durable Objects with SQLite storage played in Node (node:sqlite, 22.13+), and the whole relay served from them on this
// computer: for relay/test/leaders.test.mjs, tools/leaders-e2e.js and pictures of the leaderboards.
//   const env = objects();  worker.fetch(request, env)      ACCOUNTS and LEADERS, empty
//   const token = await person(env, 7)                      someone signed in (no Google here): their session's token
//   const s = await serve(env, 8805); s.url; s.close()      the same Worker behind a port, for a browser
import { DatabaseSync } from 'node:sqlite';
import http from 'node:http';
import { gzipSync } from 'node:zlib';
import worker from '../src/index.js';
import { Accounts, handleAccount } from '../src/accounts.js';
import { Leaders } from '../src/leaders.js';
import { Friends } from '../src/friends.js';

export const SITE = 'https://terrafall.app';
export const rows = { written: 0 };

export function fakeState() {
  const db = new DatabaseSync(':memory:');
  let alarm = null;
  const sql = { exec(q, ...b) { const st = db.prepare(q); const got = /^\s*SELECT/i.test(q) ? st.all(...b) : (rows.written += Number(st.run(...b).changes), []); return { toArray: () => got }; } };
  return { db, alarm: () => alarm, storage: { sql, getAlarm: async () => alarm, setAlarm: async (t) => { alarm = t; }, deleteAlarm: async () => { alarm = null; } } };
}
/** A namespace of `Class`, one object a name; `asked` counts its requests; `down`: the free day is used up. */
function space(Class) {
  const objs = new Map(), ns = { objs, asked: 0, down: false, idFromName: (n) => n, get: (n) => {
    if (!objs.has(n)) { const state = fakeState(); objs.set(n, { state, obj: new Class(state) }); }
    return { fetch: (url, init) => { ns.asked++; if (ns.down) throw new Error('Exceeded allowed duration in Durable Objects free tier.'); return objs.get(n).obj.fetch(new Request(url, init)); } };
  } };
  return ns;
}
export function objects() { return { ACCOUNTS: space(Accounts), LEADERS: space(Leaders), FRIENDS: space(Friends), BOARDS_KEY: 'the-owners-key' }; }

export async function person(env, sub) {
  const r = await handleAccount(new Request('https://relay.example/account/signin', { method: 'POST', headers: { origin: SITE }, body: '{"credential":"x"}' }), env, async () => ({ ok: true, sub: String(sub), name: 'Given' }));
  return (await r.json()).token;
}

/** A recording won after `secs` of game, as far as the server can tell. */
export function rec(board, stamp, secs, more = {}) {
  const end = Math.round(secs * 30), hashes = [];
  for (let t = 1800; t <= end; t += 1800) hashes.push([t, t * 7]);
  return { v: 1, board, stamp, build: 'abc1234', scars: 'full', end, orders: [[0, 0, 'place', ['quarry', 5, 6]], [Math.min(90, end), 0, 'move', [[1, 2], 9, 9]]], hashes, ...more };
}
export const packed = (run) => gzipSync(JSON.stringify(run));

export function serve(env, port) {
  const server = http.createServer(async (q, a) => {
    const parts = [];
    for await (const p of q) parts.push(p);
    let r;
    try { r = await worker.fetch(new Request(`http://127.0.0.1:${port}${q.url}`, { method: q.method, headers: q.headers, body: parts.length && q.method !== 'GET' ? Buffer.concat(parts) : undefined }), env); } catch (e) { r = new Response(String(e), { status: 500 }); }
    a.writeHead(r.status, Object.fromEntries(r.headers));
    a.end(Buffer.from(await r.arrayBuffer()));
  });
  return new Promise((ok) => server.listen(port, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${port}`, close: () => server.close() })));
}

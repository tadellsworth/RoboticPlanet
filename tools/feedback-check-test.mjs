// Tests of tools/feedback-check.mjs (the daily look at whether feedback still works), against a stand-in GitHub and relay.
// Usage: node tools/feedback-check-test.mjs
import assert from 'node:assert/strict'; import http from 'node:http'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
let s, wrote;
const srv = http.createServer((q, r) => { let b = ''; q.on('data', (d) => { b += d; }); q.on('end', () => {
  const say = (code, o, h = {}) => { r.writeHead(code, { 'content-type': 'application/json', ...h }); r.end(JSON.stringify(o)); }, mine = q.url.startsWith('/repos/o/public/');
  if (q.url === '/feedback' && q.method === 'GET') return say(200, { on: true, waiting: s.hours ? 2 : 0, hours: s.hours });
  if (q.url === '/feedback') return say(s.live, { ok: false, why: s.live === 400 ? 'short' : 'off' });
  if (mine && q.method === 'GET') return say(200, s.open ? [s.open] : []);
  if (mine) { wrote.push([q.method, q.url, JSON.parse(b)]); return say(q.method === 'POST' ? 201 : 200, {}); }
  assert.equal(q.headers.authorization, 'Bearer sekret'); assert.ok(q.method === 'GET' || b === '{}', 'it must never write');
  if (s.key !== 200) return say(s.key, {});
  return q.method === 'GET' ? say(200, [], s.ends ? { 'github-authentication-token-expiration': s.ends } : {}) : say(q.method === 'PUT' ? s.files : 422, {});
}); });
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const at = `http://127.0.0.1:${srv.address().port}`, inDays = (n) => new Date(Date.now() + n * 864e5 + 6e4).toISOString().replace('T', ' ').replace(/\..*/, ' UTC');
const run = (set, env = {}) => new Promise((ok) => {
  s = { live: 400, key: 200, files: 422, ends: inDays(200), open: null, hours: 0, ...set }; wrote = []; let out = '';
  const p = spawn(process.execPath, [fileURLToPath(new URL('feedback-check.mjs', import.meta.url))], { env: { ...process.env, API: at, RELAY: at, FEEDBACK_TOKEN: 'sekret', FEEDBACK_REPO: 'o/hidden', GITHUB_TOKEN: 'mine', GITHUB_REPOSITORY: 'o/public', NO_PROXY: '*', ...env } });
  p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; }); p.on('exit', (code) => { assert.ok(!/sekret|hidden/.test(out + JSON.stringify(wrote)), 'nothing secret is said'); ok({ code, out, wrote }); });
});
const issue = { number: 7, title: 'Player feedback needs attention', body: 'old' };
let r = await run({}); assert.deepEqual([r.code, r.wrote.length], [0, 0], r.out);
r = await run({ ends: '' }); assert.equal(r.code, 0, r.out);
r = await run({ open: issue }); assert.deepEqual(r.wrote, [['PATCH', '/repos/o/public/issues/7', { state: 'closed' }]]);
r = await run({ key: 401 }); assert.equal(r.code, 1); assert.equal(r.wrote[0][0], 'POST'); assert.match(r.wrote[0][2].body, /expired or was deleted/); assert.deepEqual(r.wrote[0][2].assignees, ['o']);
r = await run({ key: 404, open: issue }); assert.deepEqual([r.code, r.wrote.length, r.wrote[0][0]], [1, 1, 'PATCH']); assert.match(r.wrote[0][2].body, /can't open/);
r = await run({ ends: inDays(5) }); assert.equal(r.code, 1); assert.match(r.wrote[0][2].body, /runs out in 5 days/);
r = await run({ files: 403 }); assert.match(r.wrote[0][2].body, /may not write Contents/);
r = await run({ live: 503 }); assert.match(r.wrote[0][2].body, /not switched on/);
r = await run({ hours: 9 }); assert.match(r.wrote[0][2].body, /2 reports are waiting/); r = await run({ hours: 1 }); assert.equal(r.code, 0);
r = await run({ key: 500 }); assert.equal(r.code, 1);
r = await run({}, { FEEDBACK_TOKEN: '' }); assert.match(r.wrote[0][2].body, /not both set/);
console.log('feedback-check: all passed'); srv.close();

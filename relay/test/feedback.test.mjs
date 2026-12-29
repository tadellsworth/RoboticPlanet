// Tests of player feedback (relay/src/feedback.js): what is filed, and what is kept while GitHub doesn't take it.
// Usage: node relay/test/feedback.test.mjs   (Node 22.13 or later)
import assert from 'node:assert/strict'; import { handleFeedback, Gate } from '../src/feedback.js'; import { fakeState } from './objects.mjs';
let hub = 'ok', calls = [], n = 0, ip = 0;
globalThis.fetch = async (url, o) => { // (GitHub)
  if (hub === 'down') throw new Error('no answer');
  const b = JSON.parse(o.body), put = o.method === 'PUT'; calls.push([o.method, url, b]);
  if (hub === 'key' || (hub === 'one' && /poison/.test(b.title))) return new Response('{}', { status: hub === 'key' ? 401 : 422 });
  if (put && hub === 'there') return new Response('{}', { status: 422 });
  if (!put && hub === 'half') return new Response('{}', { status: 503 });
  return new Response(JSON.stringify({ number: ++n }), { status: 201 });
};
function world() {
  const state = fakeState(), env = { FEEDBACK_TOKEN: 'T', FEEDBACK_REPO: 'o/r' }, gate = new Gate(state, env);
  env.GATE = { idFromName: (x) => x, get: () => ({ fetch: async (u, i) => gate.fetch(new Request(u, i)) }) };
  const send = async (b, more = {}) => { const r = await handleFeedback(new Request('https://x/feedback', { method: 'POST', headers: { 'cf-connecting-ip': String(++ip), ...more }, body: typeof b === 'string' ? b : JSON.stringify(b) }), env); return [r.status, await r.json()]; };
  const look = async () => (await handleFeedback(new Request('https://x/feedback'), env)).json();
  calls = []; hub = 'ok'; return { state, env, gate, send, look };
}
const issues = () => calls.filter((c) => /issues$/.test(c[1])).map((c) => c[2]), bits = (w) => w.state.db.prepare('SELECT COUNT(*) AS n FROM bits').all()[0].n;
const save = JSON.stringify({ big: 'x\u00e9'.repeat(900000) }), shot = 'data:image/jpeg;base64,AAAA';

{ // As it should go.
  const w = world(), [code, r] = await w.send({ type: 'bug', text: 'Hi @bob <!-- x', contact: 'a@b.c', save, shot, meta: { seed: 5 } });
  assert.deepEqual([code, r.ok, calls.length], [200, true, 3]); const i = issues()[0];
  assert.ok(!i.body.includes('@bob') && !i.body.includes('<!--') && i.body.includes('| seed | 5 |') && i.body.includes('a@b.c')); assert.deepEqual(i.labels, ['bug', 'from-game']);
  assert.equal(Buffer.from(calls[0][2].content, 'base64').toString(), save);
  assert.deepEqual(await w.send({ type: 'idea', text: '  ' }), [400, { ok: false, why: 'short' }]); assert.equal((await w.send('nope'))[0], 400);
  calls = []; assert.deepEqual(await w.send({ text: 'buy this', website: 'x' }), [200, { ok: true, n: 0 }]); assert.equal(calls.length, 0);
  let last; for (let k = 0; k < 6; k++) last = await w.send({ text: 'again' }, { 'cf-connecting-ip': 'same' }); assert.equal(last[0], 429);
  assert.deepEqual(await w.look(), { on: true, waiting: 0, hours: 0 }); assert.equal(w.state.alarm(), null);
  w.env.FEEDBACK_TOKEN = ''; assert.equal((await w.send({ text: 'hello' }))[0], 503); assert.equal((await w.look()).on, false);
}
for (const bad of ['down', 'key', 'half']) { // GitHub doesn't take it: kept whole, tried again, filed once, and then gone from here.
  const w = world(); hub = bad;
  assert.deepEqual(await w.send({ type: 'bug', text: 'kept ' + bad, save, shot }), [200, { ok: true, n: 0, kept: true }]); await w.send({ type: 'idea', text: 'second' });
  assert.equal((await w.look()).waiting, 2); assert.ok(w.state.alarm() > Date.now() + 3e6);
  await w.gate.alarm(); assert.equal((await w.look()).waiting, 2); assert.ok(w.state.alarm());
  calls = []; hub = 'ok'; await w.gate.alarm();
  assert.deepEqual(issues().map((i) => i.title).sort(), ['[Bug] kept ' + bad, '[Idea] second']); const i = issues().find((x) => /kept/.test(x.title));
  assert.match(i.body, /Save file:\*\* \[saves/); assert.match(i.body, /Picture of the map:\*\* \[shots/); assert.match(i.body, /kept by the game's server/);
  const put = calls.find((c) => /saves/.test(c[1])); if (bad === 'half') assert.ok(!put, 'stored the first time: not twice'); else assert.equal(Buffer.from(put[2].content, 'base64').toString(), save);
  assert.deepEqual([(await w.look()).waiting, bits(w), w.state.alarm()], [0, 0, null]);
}
{ // One that GitHub never takes doesn't hold up the rest; a file that is there already counts as stored.
  const w = world(); hub = 'down'; await w.send({ text: 'poison' }); await w.send({ text: 'fine one', shot }); await w.send({ text: 'fine two' });
  hub = 'one'; await w.gate.alarm(); await w.gate.alarm(); assert.equal((await w.look()).waiting, 1);
  hub = 'down'; await w.send({ type: 'bug', text: 'there', save }); hub = 'there'; await w.gate.alarm(); await w.gate.alarm(); assert.ok(issues().some((i) => /\[saves\//.test(i.body)));
}
{ // 60 days at most, and no more than there is room for.
  const w = world(); hub = 'down'; await w.send({ text: 'old one' }); w.state.db.prepare('UPDATE kept SET at = ?').run(Date.now() - 61 * 864e5);
  assert.equal((await w.look()).hours, 61 * 24); await w.gate.alarm(); assert.deepEqual([(await w.look()).waiting, bits(w)], [0, 0]);
  await w.send({ text: 'one' }); w.state.db.prepare('UPDATE kept SET size = ?').run(1.5e8); await w.send({ text: 'two', save }); assert.ok(bits(w) === 2, 'the words only');
  w.state.db.prepare('UPDATE kept SET size = ?').run(1.5e8); assert.deepEqual(await w.send({ text: 'three' }), [502, { ok: false, why: 'github' }]);
}
console.log('feedback: all passed');

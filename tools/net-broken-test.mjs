#!/usr/bin/env node
// A multiplayer game that an error stops (js/lockstep.js mpNet), and what the players then do: the real js/net.js and
// js/lockstep.js on make-believe devices (relay/test/devices.mjs) against the relay's real room and rules, with a step of the
// game that throws. The games are played in public and in private, by two and by three.
//  - closed:   somebody closes the page (the host too): the computer has their colony within the minute, whoever is left can ask
//              to go back, and the game goes on. Also when the one who's gone had sent more turns than anybody (a slow line).
//  - reloaded: somebody loads the page again (the host too): they get the game as it stopped, aren't left waiting for it, and
//              with everyone's yes it goes on, the same for all.
//  - left:     somebody presses Leave.
//  - alone:    the step throws on one device only: it says so at once, the others hardly wait and play on, it doesn't take its
//              colony back while it stands still, and once its page is loaded again it plays on with them.
//  - lied:     a changed page gives somebody the game and says that it has stopped, in some turn or other: no page floods or hangs.
//  - battle:   a battle of a Contingency campaign, which has no restore points: one that has stopped is sent to nobody (so it begins
//              again: tools/contingency-mp-e2e.js stopped), one that runs or is paused is.
// Usage: node tools/net-broken-test.mjs [closed|reloaded|left|alone|lied|battle]   PAGE=folder: another page's js/
import { fileURLToPath } from 'node:url';
import { game, virtual } from '../relay/test/devices.mjs';
import { Room } from '../relay/src/index.js';
import { Play } from '../relay/src/play.js';

const page = process.env.PAGE || fileURLToPath(new URL('..', import.meta.url)), only = process.argv[2];
let bad = 0, n = 0;
const yes = (x, what) => { if (!x) { bad++; console.log('  not right:', what); } };
virtual();

/** A step that throws from tick S.boom on (on the games that have one: a game gone back to from before hasn't), and the errors counted. */
const arm = (D) => D.eval(`var ERRS = 0; { const step = simStep, frame = mpFrame; simStep = (dt) => { if (S.boom && S.tick >= S.boom) { S.sum++; throw new Error('boom'); } step(dt); }; mpFrame = (dt) => { try { frame(dt); } catch (e) { ERRS++; } }; }`);
const live = (G) => G.D.filter((D) => !D.gone);
async function stopped(o, alone) {
  const G = await game(Room, { page, Play, ...o });
  if (o.slow !== undefined) G.D[o.slow].lag = 700; // (its turns go out further ahead than the others')
  G.D.forEach(arm); await G.run(o.slow !== undefined ? 40 : 20);
  const T = Math.max(...G.D.map((D) => D.eval('S.tick'))) + 90;
  for (const D of alone === undefined ? G.D : [G.D[alone]]) D.eval(`S.boom = ${T}`);
  await G.run(alone === undefined ? 12 : 14);
  if (alone === undefined) yes(G.D.every((D) => D.eval('mpBroken()') === 'all' && D.eval('S.tick') === T && D.eval('ERRS') === 1), 'every page has stopped at the same tick: ' + JSON.stringify(G.D.map((D) => D.eval('[mpBroken(), S.tick]'))));
  return G;
}
const shut = (G, D) => { D.eval('clearTimeout(NET.timer); NET.state = "off"; NET.ws = null'); const s = D.sock.server; if (!s.closed) { s.closed = true; G.room.webSocketClose(s, 1001); } D.gone = true; };
/** The host asks to go back, the others say yes, and the game goes on, together. */
async function back(G, what) {
  const L = live(G), H = L.find((D) => D.eval('MP.on && mpIsHost()'));
  yes(H, `${what}: there is a host`);
  if (!H) return;
  const e = H.eval('MP.epoch');
  H.eval('{ const p = POINTS.filter((x) => x[0] < S.time - 3).pop() || POINTS[0]; mpRollAsk(p[1], p[0]); }');
  await G.run(3); for (const D of L) if (D !== H) D.eval('MP.on && mpRollVote(true)');
  await G.run(4);
  const a = L.map((D) => D.eval('S ? S.tick : 0'));
  await G.run(20);
  yes(L.every((D, k) => D.eval('!!S && MP.on && !MPJ.on && !mpBroken() && !mpAINow(MP.me)') && D.eval('MP.epoch') === e + 1 && D.eval('S.tick') - a[k] > 20 * 25 * 0.8), `${what}: back, and everyone plays on: ` + JSON.stringify(G.info()));
  yes(!G.odd.length, `${what}: the same game for all: ` + JSON.stringify(G.odd));
}
async function test(name, f) {
  if (only && !name.startsWith(only)) return;
  const was = bad; n++;
  try { await f(); } catch (e) { bad++; console.log('  failed:', e); }
  console.log(bad > was ? 'BAD ' : 'ok  ', name);
}
const WAYS = [[true, 2], [true, 3], [false, 2], [false, 3]], kind = ([open, people]) => `${open ? 'public' : 'private'}, ${people} players`;

for (const w of WAYS) for (const who of ['the last player', 'the host']) await test(`closed: ${kind(w)}, ${who} closes the page`, async () => {
  const G = await stopped({ open: w[0], people: w[1] }), D = who === 'the host' ? G.D[0] : G.D[w[1] - 1];
  shut(G, D); await G.run(60);
  yes(live(G).every((X) => X.eval(`mpAINow(${D.k})`)), 'the computer has their colony: ' + JSON.stringify(G.info()));
  await back(G, 'after a minute');
});
await test('closed: three players, and the one who closes the page has a slow line (their turns go furthest ahead)', async () => {
  const G = await stopped({ open: true, people: 3, slow: 2 });
  yes(G.D[2].eval('MP.d') > G.D[0].eval('MP.d') + 3, 'further ahead: ' + JSON.stringify(G.D.map((D) => D.eval('MP.d'))));
  shut(G, G.D[2]); await G.run(60);
  yes(live(G).every((X) => X.eval('mpAINow(2)')), 'the computer has their colony: ' + JSON.stringify(G.info()));
  await back(G, 'after a minute');
});
for (const w of WAYS) for (const who of ['the last player', 'the host']) await test(`reloaded: ${kind(w)}, ${who} loads the page again`, async () => {
  const G = await stopped({ open: w[0], people: w[1] }), D = who === 'the host' ? G.D[0] : G.D[w[1] - 1];
  const kept = D.eval('JSON.stringify(POINTS)'); // (the host's latest restore point is in the browser's storage: tools/mp-restore-test.js)
  D.reload(); arm(D); D.eval(`POINTS = ${kept}`); await G.run(25);
  yes(D.eval('MP.on && !MPJ.on && mpBroken()') === 'all' && D.eval('ERRS') === 0, 'they have the game as it stopped: ' + JSON.stringify(G.info()));
  yes(G.D.every((X) => !X.eval(`mpAINow(${D.k})`)), 'and are one of the players again');
  yes(G.D[0].eval('mpIsHost()'), 'the host is the host');
  await back(G, 'with a yes from all');
});
for (const w of WAYS) await test(`left: ${kind(w)}, the last player presses Leave`, async () => {
  const G = await stopped({ open: w[0], people: w[1] }); G.D[w[1] - 1].leave(); await G.run(2); await back(G, 'at once');
});
for (const w of WAYS) for (const who of ['the last player', 'the host']) await test(`alone: ${kind(w)}, on the page of ${who} only`, async () => {
  const at = who === 'the host' ? 0 : w[1] - 1, others = (G) => G.D.filter((D) => D.k !== at);
  const G = await game(Room, { page, Play, open: w[0], people: w[1] }); G.D.forEach(arm); await G.run(20);
  const D = G.D[at]; D.eval('S.boom = S.tick + 60');
  let since = 0, said = 0, most = 0, back = 0; const tick = others(G).map(() => [0, 0]), start = others(G).map((X) => X.eval('S.tick'));
  await G.run(60, () => {
    const now = G.now(), how = D.eval('mpBroken()');
    if (how && !since) since = now;
    if (how === 'here' && !said) said = now;
    if (since && now > since + 6e3 && !D.eval('mpAINow(MP.me)')) back++;
    others(G).forEach((X, k) => { const t = X.eval('S.tick'); if (t !== tick[k][0]) tick[k] = [t, now]; else most = Math.max(most, now - tick[k][1]); });
  });
  yes(since && said && said - since < 1500 && D.eval('mpBroken()') === 'here', `it says that the others play on, ${(said - since) / 1e3} s after it stopped`);
  yes(most < 5000, `the others never stood still for more than ${(most / 1e3).toFixed(1)} s`);
  yes(others(G).every((X, k) => X.eval('S.tick') - start[k] > 60 * 25 * 0.8), 'and play on: ' + JSON.stringify(G.info()));
  yes(!back, `it doesn't take its colony back while it stands still (${back} looks)`);
  D.reload(); arm(D); await G.run(25);
  yes(G.D.every((X) => X.eval('MP.on && !mpBroken() && !MP.humans.some(mpAINow)')), 'loaded again, it plays on with them: ' + JSON.stringify(G.info()));
  const a = G.turns(); await G.run(15); yes(G.turns().every((t, k) => t - a[k] > 15 * 8.5 * 0.8), 'at full pace'); yes(!G.odd.length, 'the same game for all: ' + JSON.stringify(G.odd));
});
for (const [broke, what] of [[2e5, 'far ahead'], ['turn', 'this one'], [-5, 'long gone'], ['"x"', 'no number']]) await test(`lied: a stranger gives somebody who comes back a game that runs, and says it stopped in a turn (${what})`, async () => {
  const G = await game(Room, { page, Play, open: true, people: 3 }), D = G.D[2]; G.D.forEach(arm); await G.run(20);
  G.D[0].eval(`{ const send = MP.send; MP.send = (m) => send(m.t === 'snap' && m.full ? { ...m, broke: ${broke === 'turn' ? 'm.turn' : broke} } : m); }`);
  const a = G.D[1].eval('S.tick');
  D.reload(); arm(D); D.eval('var SENT = 0; { const send = mpSend; mpSend = (m) => { SENT++; send(m); }; }'); await G.run(40);
  yes(D.eval('SENT') < 40 * 12, `their page sends no flood: ${D.eval('SENT')} messages in 40 s`);
  if (broke !== 'turn') yes(D.eval('MP.on && !MPJ.on && !mpBroken() && !mpAINow(2)'), 'and they play: ' + JSON.stringify(G.info()));
  yes(G.D[1].eval('!mpBroken() && !mpAINow(1) && S.tick') - a > 40 * 25 * 0.8, 'as does the other one: ' + JSON.stringify(G.info())); yes(!G.odd.length, 'the same game for all: ' + JSON.stringify(G.odd));
});
for (const people of [2, 3]) for (const stop of [true, false]) for (const paused of [false, true]) await test(`battle: ${people} players, ${stop ? 'stopped' : 'under way'}${paused ? ' and paused' : ''}, the last player loads the page again`, async () => {
  const G = await game(Room, { page, Play, people }), D = G.D[people - 1]; G.D.forEach(arm); await G.run(20);
  const T = Math.max(...G.D.map((X) => X.eval('S.tick'))) + 90;
  for (const X of G.D) X.eval(`S.contingency = { sides: [] }; ${stop ? `S.boom = ${T}` : ''}`);
  await G.run(12); if (paused) G.D[0].eval('mpPause(true)'); await G.run(2);
  yes(G.D.every((X) => X.eval('mpBroken()') === (stop ? 'all' : '') && X.eval('MP.paused') === paused), 'every page as said: ' + JSON.stringify(G.info()));
  D.reload(); arm(D); await G.run(40);
  if (stop) yes(D.eval('MPJ.on && !MP.on'), 'nobody sends them the battle that has stopped: ' + JSON.stringify(G.info()));
  else yes(D.eval('MP.on && !MPJ.on && !!S.contingency && MP.paused') === paused, 'they have the battle: ' + JSON.stringify(G.info()));
  yes(!G.odd.length, 'the same game for all: ' + JSON.stringify(G.odd));
});
console.log(bad ? `${bad} NOT RIGHT` : `net broken: all ${n} passed`);
process.exit(bad ? 1 : 0);

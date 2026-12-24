// A game under way with a stranger in it who changed their page: what the room passes on (relay/src/play.js), and what the
// page takes (js/lockstep.js), in whole games between make-believe devices (devices.mjs: the page's real net.js and
// lockstep.js, the real Room, a clock of the test's own). node relay/test/play.test.mjs [part of a test's name]
//   RELAY=folder  another relay's code (with relay/src): the page has to look after itself then (each test says what it can)
//   PAGE=folder  another page's code (with js/): one still open from before
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { game, virtual } from './devices.mjs';
import { roomState, connect, sleep } from './stand-in.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), relay = process.env.RELAY ? path.resolve(process.env.RELAY) : root, old = !!process.env.RELAY;
const pages = process.env.PAGE ? path.resolve(process.env.PAGE) : root;
const { Room } = await import(path.join(relay, 'relay/src/index.js'));
const { Play } = old ? {} : await import('../src/play.js');
let bad = 0, n = 0;
const is = (got, want, what) => { const a = JSON.stringify(got), b = JSON.stringify(want); if (a !== b) { bad++; console.log('  not right:', what, '\n    got', a, '\n    want', b); } };
const yes = (x, what) => { if (!x) { bad++; console.log('  not right:', what); } };
async function test(name, f) {
  if (process.argv[2] && !name.includes(process.argv[2])) return;
  const was = bad; n++;
  virtual();
  try { await f(); } catch (e) { bad++; console.log('  failed:', e); }
  virtual(false);
  console.log(bad > was ? 'BAD ' : 'ok  ', name);
}
const start = (o = {}) => game(Room, { page: pages, Play, open: true, ...o });
/** A minute of play, say: does it run at its pace, everyone in it, and the same for all? */
async function runs(G, s, what, { slow = 0.8, each } = {}) {
  const a = G.turns();
  await G.run(s, each);
  const b = G.turns(), pace = 8.5 * slow * s;
  G.D.forEach((D, k) => { if (!D.gone && !D.bad) yes(b[k] - a[k] >= pace, `${what}: device ${k} played ${b[k] - a[k]} turns in ${s} s`); });
  is(G.odd, [], what + ': everyone has the same game');
}
const every = (s, f) => { let at = -99; return (t) => { if (t - at >= s) { at = t; f(t); } }; };
const during = (G, ...fs) => { const t0 = G.now(); return () => { for (const f of fs) f((G.now() - t0) / 1000); }; };
/** Does the computer run player p's colony on device D? */
const covered = (D, p) => D.eval(`mpAINow(${p})`);

await test('a stranger says the other player has gone, twice, and goes quiet (finding 7)', async () => {
  const G = await start();
  await G.run(20);
  const [A, B] = G.D;
  B.raw({ t: 'drop', p: 0 }); await G.run(0.9); B.raw({ t: 'drop', p: 0 });
  await G.run(0.2);
  if (old) await G.run(1); // (an older relay passes it on, and my page takes the colony straight back)
  is(covered(A, 0), false, 'my colony is still mine');
  await runs(G, 30, 'the game goes on');
});

await test('...twice a second for a minute, with every start of the lockstep she can think of (finding 8)', async () => {
  const G = await start();
  await G.run(20);
  const [A, B] = G.D;
  let mine = 0, looks = 0;
  await runs(G, 60, 'the game goes on', { each: during(G, every(0.5, () => { B.raw({ t: 'drop', p: 0 }); B.raw({ t: 'drop', p: 0, e: 0 }); B.raw({ t: 'drop', p: 0, e: 1 }); }), every(1, () => { looks++; if (!covered(A, 0)) mine++; })) });
  if (old) yes(mine > looks / 2, `my colony was mine at ${mine} of ${looks} looks`); else is(mine, looks, 'my colony was mine at every look');
});

await test('a turn far ahead, then she leaves: her colony is the computer’s and the game goes on (finding 7)', async () => {
  for (const turn of [1e9, 400, 260, 2 ** 53, -1, 1.5, '300', null]) {
    const G = await start();
    await G.run(20);
    const [A, B] = G.D;
    B.raw({ t: 'turn', p: 1, turn, d: 3, e: 0, o: [] });
    await G.run(0.3);
    B.leave();
    await runs(G, 25, 'turn ' + turn, { slow: 0.4 });
    is(covered(A, 1), true, `turn ${turn}: the computer runs her colony`);
  }
});

await test('...and she stays, keeping the gap: she is out, and out for good if she goes on', async () => {
  const G = await start();
  await G.run(20);
  const [A, B] = G.D;
  B.bad = true; B.hide(true); // (her page plays no more: what comes from her is by hand)
  let T = B.eval('MP.sentTo');
  B.raw({ t: 'turn', p: 1, turn: T + 40, d: 3, e: 0, o: [] });
  await runs(G, 40, 'the game goes on', { slow: 0.55 });
  is(covered(A, 1), true, 'the computer runs her colony');
});

await test('a turn in somebody else’s name, or before its time', async () => {
  const G = await start({ people: 3 });
  await G.run(20);
  const [A, B, C] = G.D, T = A.eval('MP.last[0]');
  for (let k = 1; k < 9; k++) B.raw({ t: 'turn', p: 0, turn: T + k, d: 3, e: 0, o: [['x', [666], 1]] });
  await runs(G, 20, 'the game goes on', { each: () => { if (G.R() < 0.05) A.order(5); } });
  is([A, B, C].map((D) => covered(D, 0)), [false, false, false], 'nobody is out');
});

await test('a doctored game, whole or in pieces, sent to the other player (finding 8)', async () => {
  for (const pad of [0, 450000]) {
    const G = await start({ pad });
    await G.run(20);
    const [A, B] = G.D;
    // (from her own copy: just as the host's page would send it, but for what's in it)
    B.eval(`var S0 = serializeGame, was = MP.send; MP.send = (m) => { if (m.t === 'snap') { m.data = m.data.replace(/"x":-?\\d+/, '"x":777'); m.from = 0; } was(m); if (m.t === 'snap') { was({ ...m, from: 1 }); was({ ...m, from: 1, full: undefined }); } }`);
    const loads = () => A.eval('MP.fixed || 0');
    A.eval(`MP.fixed = 0; var d0 = deserializeGame; deserializeGame = (t) => { MP.fixed++; return d0(t); }`);
    await G.run(15, during(G, every(3, () => B.eval('mpSendSnapshot(MP.turn, [0], false, hashState())')), every(5, () => { B.eval('mpSendSnapshot(MP.turn, [0], true)'); })));
    is(loads(), 0, 'no game was loaded on my page');
    await runs(G, 20, 'the game goes on');
  }
});

await test('the whole game asked for over and over (finding 11)', async () => {
  for (const paused of [false, true]) {
    const G = await start({ pad: 30000 });
    await G.run(20);
    const [A, B] = G.D;
    if (paused) { A.eval('mpPause(true)'); await G.run(1); }
    const was = A.eval('MP.snaps');
    B.bad = true;
    await G.run(30, during(G, every(0.5, () => B.raw({ t: 'want', p: 1 })), every(0.5, () => B.raw({ t: 'want', p: 0 }))));
    const sent = A.eval('MP.snaps') - was;
    yes(sent <= (old ? 7 : 5), `${paused ? 'paused' : 'running'}: my page sent the game ${sent} times in half a minute, asked 60 times`);
    is(covered(A, 0), false, 'my colony is mine');
    if (paused) A.eval('mpPause(false)');
    await runs(G, 20, 'the game goes on');
  }
});

if (!old) await test('...or by coming back, again and again, as someone who has missed it all', async () => {
  for (const crash of [false, true]) {
    const G = await start(), [A, B] = G.D;
    await G.run(30);
    if (crash) { await G.sleep(true); await G.run(40); } else { A.eval('mpPause(true)'); await G.run(135); await G.sleep(false); A.eval('mpPause(false)'); await G.run(5); }
    B.gone = true; B.sock.onclose = null; B.close();
    const was = A.eval('MP.snaps'), a = A.eval('MP.turn');
    // (every 3 seconds: as often as one address may)
    for (let k = 0; k < 40; k++) { await connect(G.room, { id: B.id, name: 'P', v: 'v', since: '1' }, { code: 'GAMES', ip: '10.0.1.1' }); await G.run(3); }
    const sent = A.eval('MP.snaps') - was;
    yes(sent >= 1 && sent <= 9, `${crash ? 'restarted' : 'slept'}: my page made the whole game ${sent} times in two minutes`);
    yes(A.eval('MP.turn') - a > 120 * 8.5 * 0.7, `and played ${A.eval('MP.turn') - a} turns`);
  }
});

if (!old) await test('pausing without end, and in my name (finding 11)', async () => {
  const G = await start();
  await G.run(20);
  const [A, B] = G.D, by = [];
  A.c.by = (p) => by.push(p);
  A.eval(`{ const was = mpIn; mpIn = (m) => { if (m.t === 'pause' && m.on) by.push(m.p); return was(m); }; } `.replace('by.push', 'by'));
  let told = 0;
  B.c.told = () => told++; B.eval(`{ const was = netIn; netIn = (t) => { if (t.includes('"pauses"')) told(); return was(t); };}`);
  const a = G.turns()[0];
  await G.run(60, during(G, every(0.33, () => B.raw({ t: 'pause', p: 0, on: true })), every(0.5, () => { if (A.eval('MP.paused')) A.eval('mpPause(false)'); })));
  const t = G.turns()[0] - a;
  yes(t > 400, `with Resume pressed, ${t} of about 510 turns were played in the minute`);
  yes(by.length > 0 && by.length <= 6 && by.every((p) => p === 1), 'who paused: ' + by);
  yes(told > 0, 'she is told her pauses are used up');
  await runs(G, 20, 'the game goes on');
});

if (!old) await test('words only the room may say: hello, lobby, start, error, note, pong; and words nobody has', async () => {
  const G = await start({ people: 3 });
  await G.run(5);
  const [A, B] = G.D;
  B.bad = true;
  B.eval('MP.send = () => {}'); // (only what's forged comes from her now)
  await G.run(1);
  const heard = [];
  A.c.heard = (t) => heard.push(t); A.eval(`{ const was = netIn; netIn = (t) => { heard(t); return was(t); }; if (NET.ws) NET.ws.onmessage = (ev) => { heard(ev.data); }; }`);
  for (const m of [{ t: 'hello', seat: 1, host: 1, started: true, seq: 9e9 }, { t: 'lobby', seats: [], host: 1, players: [1, 0, 2] }, { t: 'start', settings: {}, players: [] }, { t: 'error', why: 'removed' }, { t: 'note', why: 'left' }, { t: 'pong' }, { t: 'cg', x: 1 }, { t: 'x' }, { t: 'constructor' }, { t: 'take', p: 0 }, { t: 'keep' }, { t: 'live' }, { t: '__proto__' }]) B.raw(m);
  await G.run(1);
  is(heard.map((t) => JSON.parse(t)).filter((m) => m.by === 1 || !['turn', 'pong', 'lobby'].includes(m.t)), [], 'nothing of it reaches anyone');
});

if (!old) await test('going back to a restore point: only the first player asks, once everyone has said yes', async () => {
  const G = await start({ people: 3 });
  await G.run(30);
  const [A, B, C] = G.D;
  const doctored = B.eval(`(() => { const o = JSON.parse(serializeGame()); o.players[0].x = 777; return JSON.stringify(o); })()`);
  B.raw({ t: 'rq', id: 'b1', who: [], time: 1, ago: 1 }); B.raw({ t: 'roll', id: 'b1', e: 1, data: doctored });
  await G.run(1);
  is(G.info().map((x) => x.e), [0, 0, 0], 'nobody went back for her');
  // The host asks: she answers for the others too, and sends a game of her own
  yes(A.eval('mpRollAsk(POINTS[3][1], POINTS[3][0])'), 'the host may ask');
  await G.run(0.5);
  const id = A.eval('MP.vote.id');
  B.raw({ t: 'rv', id, yes: true, p: 2 }); B.raw({ t: 'rv', id, yes: true });
  B.raw({ t: 'roll', id, e: 1, data: doctored });
  await G.run(1);
  is(G.info().map((x) => x.e), [0, 0, 0], 'her yes counts once, and her game not at all');
  C.eval('mpRollVote(true)');
  await G.run(2);
  is(G.info().map((x) => x.e), [1, 1, 1], 'the last yes takes everyone back');
  G.odd.length = 0;
  await runs(G, 30, 'the game goes on from there');
});

await test('...it can’t be asked past anyone: left out of the question, or while a restart forgot it', async () => {
  // (a host with a changed page names nobody to ask. The page works out for itself who has to say yes)
  const G = await start({ people: 3 });
  await G.run(30);
  const [A, B, C] = G.D;
  A.eval(`{ const was = MP.send; MP.send = (m) => was(m.t === 'rq' ? { ...m, who: [] } : m); }`);
  A.eval('mpRollAsk(POINTS[3][1], POINTS[3][0])');
  await G.run(3);
  is(G.info().map((x) => x.e), [0, 0, 0], 'nobody went back unasked');
  is([B, C].map((D) => D.eval('!!MP.vote && MP.vote.who.includes(MP.me)')), [true, true], 'the others are asked');
  await G.run(50);
  is([A, B, C].map((D) => D.eval('!!MP.vote')), [false, false, false], 'the question is over');
  if (old) return;
  // (the relay restarts with the question open, or once all have said yes and before the game went round)
  for (const all of [false, true]) {
    const H = await start({ people: 3, seed: 5 });
    await H.run(30);
    yes(H.D[0].eval('mpRollAsk(POINTS[3][1], POINTS[3][0])'), 'the host may ask');
    await H.run(0.5);
    H.D[1].eval('mpRollVote(true)');
    await H.run(0.5);
    if (all) { H.D[2].eval('mpRollVote(true)'); await H.run(0.02); }
    await H.sleep(true);
    await H.run(100);
    is(H.D.map((D) => D.eval('!!MP.vote')), [false, false, false], (all ? 'all agreed' : 'still asking') + ': the question is over for everyone');
    yes(new Set(H.info().map((x) => x.e)).size === 1, 'everyone is in the same start of the game');
    H.odd.length = 0;
    await runs(H, 30, 'the game goes on');
  }
});

await test('...nor while they look at another tab: in a public game nobody comes back to a game somebody changed', async () => {
  // (their page plays no more, but its line is whole. The stranger has the computer take over, asks nobody, and sends a game of
  // their own. Or their line really was gone as she asked, and she waits with the game till they are back)
  for (const [open, away, late] of [[true, 'hide'], [true, 'hide', true], [true, 'cut', true], [false, 'hide']]) {
    const G = await start({ people: 2, open }), what = [open ? 'public' : 'friends', away, late ? 'late' : ''].join(' ');
    await G.run(30);
    const [A, B] = G.D;
    if (away === 'hide') A.hide(true); else A.cut(17e3);
    await G.run(16, during(G, every(1, () => { if (!covered(B, 0)) B.raw({ t: 'drop', p: 0, e: 0 }); })));
    is(covered(B, 0), true, what + ': the computer has taken over');
    B.raw({ t: 'rq', id: 'b1', who: [], time: 1, ago: 1 }); await G.run(0.5);
    const doctored = B.eval(`(() => { const o = JSON.parse(serializeGame()); o.robbed = 1; return JSON.stringify(o); })()`), roll = () => B.raw({ t: 'roll', id: 'b1', e: 1, data: doctored });
    if (!late) roll();
    if (away === 'hide') A.hide(false);
    await G.run(away === 'hide' ? 3 : 12);
    if (late) roll();
    await G.run(3);
    // (friends may: whoever is still playing goes back at once, and the one who was away with them)
    if (!old) is(A.eval('[MP.epoch, S.robbed || 0]'), open ? [0, 0] : [1, 1], what + ': the game on my screen');
    if (!open || old) continue;
    await G.run(35); G.odd.length = 0;
    is(G.info().map((x) => x.ai), [[], []], what + ': everyone has their colony');
    await runs(G, 30, what + ', and the game goes on');
  }
  if (old) return;
  // (someone whose line is gone, or who left, stops nobody: the host goes back, and they come back to that)
  const G = await start({ people: 3 }), [A, B, C] = G.D; let told = 0;
  A.c.told = () => told++; A.eval(`{ const was = netIn; netIn = (t) => { if (t.includes('"away"')) told(); return was(t); };}`);
  await G.run(30); C.leave(); B.hide(true); await G.run(25);
  A.eval('mpRollAsk(POINTS[3][1], POINTS[3][0])'); await G.run(2);
  is([A.eval('MP.epoch'), told], [0, 1], 'not while someone who is only looking elsewhere can’t say no, and the host is told');
  B.hide(false); await G.run(15); B.close(); B.cut(60e3); await G.run(25);
  A.eval('mpRollAsk(POINTS[3][1], POINTS[3][0])'); await G.run(2);
  is([A.eval('MP.epoch'), told], [1, 1], 'gone, they stop nobody');
  await G.run(60); is([A, B].map((D) => D.eval('[MP.epoch, mpLive().length]')), [[1, 2], [1, 2]], 'and are back in the same game');
  G.odd.length = 0; await runs(G, 30, 'the game goes on');
});

await test('someone who says they are far ahead: nobody else’s game runs fast to catch up', async () => {
  // (my line is slow, so my turns go out well before I play them. Hers follow at once, as if she had played as far already)
  const G = await start({ lag: [280, 320] });
  await G.run(90);
  const [A, B] = G.D;
  B.bad = true; B.hide(true);
  let T = B.eval('MP.sentTo');
  const t0 = A.eval('MP.turn');
  await G.run(60, () => { while (T < B.eval('MP.last[0]') + 3) B.raw({ t: 'turn', turn: ++T, d: 2, e: 0, o: [] }); });
  const n = A.eval('MP.turn') - t0;
  is(covered(A, 1), false, 'she is still in it');
  yes(n > 60 * 8.5 * 0.8 && n < 60 * 8.5 * 1.3, `my game played ${n} turns in a minute (510 is its pace)`);
});

if (!old) await test('...a restore point nobody can load: everyone plays on as they were', async () => {
  const G = await start({ people: 3 });
  await G.run(30);
  yes(G.D[0].eval(`mpRollAsk(JSON.stringify({ bad: 1, tick: 30 }), 1)`), 'the host may ask');
  await G.run(0.5);
  G.D[1].eval('mpRollVote(true)'); G.D[2].eval('mpRollVote(true)');
  await G.run(12);
  is(G.info().map((x) => x.e), [0, 0, 0], 'nobody went back');
  await runs(G, 30, 'the game goes on');
});

await test('false fingerprints every second: the whole game isn’t sent every second', async () => {
  const G = await start({ pad: 20000 });
  await G.run(10);
  const [A, B] = G.D, was = A.eval('MP.snaps');
  B.eval('{ const h = hashState; hashState = () => (h() + 1) | 0; }'); B.bad = true; B.c.point = () => {};
  B.c.odd = () => {}; A.c.odd = () => {};
  await G.run(60);
  const sent = A.eval('MP.snaps') - was;
  yes(sent <= 12, `sent ${sent} times in a minute`);
  yes(sent >= 2, 'but it was sent');
  is(covered(A, 0) || covered(B, 1), false, 'and both play');
});

if (!old) await test('a player who holds everybody up, a little less than long enough each time, is out in the end', async () => {
  const G = await start();
  await G.run(20);
  const [A, B] = G.D;
  B.bad = true;
  // (her page answers after 8.5 seconds, every time)
  B.eval(`var held = [], out0 = MP.send; MP.send = (m) => { held.push(m); }`);
  let out = -1;
  const t0 = G.now();
  await G.run(150, during(G, every(8.5, () => B.eval('for (const m of held.splice(0)) out0(m)')), every(1, () => { if (out < 0 && covered(A, 1)) out = (G.now() - t0) / 1000; })));
  yes(out > 0 && out < 100, 'her colony went to the computer after ' + out + ' s');
  const a = A.eval('MP.turn'); await G.run(60, during(G, every(8.5, () => B.eval('for (const m of held.splice(0)) out0(m)'))));
  yes(A.eval('MP.turn') - a > 300, 'and the game runs: ' + (A.eval('MP.turn') - a) + ' turns in the next minute');
});

if (!old) await test('...in a game that was never public nobody is put out for being slow', async () => {
  const G = await start({ open: false });
  await G.run(20);
  const [A, B] = G.D;
  B.bad = true;
  B.eval(`var held = [], out0 = MP.send; MP.send = (m) => { held.push(m); }`);
  await G.run(150, during(G, every(5, () => B.eval('for (const m of held.splice(0)) out0(m)'))));
  is(covered(A, 1), false, 'she still has her colony');
});

if (!old) await test('...nor by a page that stands still and asks to come back again and again: in a friends’ game too the others play on', async () => {
  const G = await start({ people: 3, open: false });
  await G.run(20);
  const [A, B, C] = G.D;
  B.bad = true; B.hide(true); // (her page plays no more, but its line is whole and it takes its colony back whenever it can)
  const a = A.eval('MP.turn');
  await G.run(300, during(G, every(10, () => B.raw({ t: 'rejoin' }))));
  const n = A.eval('MP.turn') - a;
  yes(n > 300 * 8.5 * 0.7, `the others played ${n} turns in five minutes (2550 is their pace)`);
  is(G.odd, [], 'the others have the same game');
  // (a page loaded again is another page: it's let in at once)
  B.bad = false; B.hide(false); B.reload();
  await G.run(25);
  is([A, B, C].map((D) => covered(D, 1)), [false, false, false], 'reloaded, she is back in it');
  await runs(G, 20, 'the game goes on');
});

await test('someone who really is gone: the computer takes over, and they get it back when they return', async () => {
  const G = await start({ people: 3 });
  await G.run(20);
  const [A, B, C] = G.D;
  B.cut(40000);
  await G.run(25);
  is([covered(A, 1), covered(C, 1)], [true, true], 'the computer runs her colony');
  await G.run(45);
  is(G.info().map((x) => x.ai), [[], [], []], 'she has it back');
  await runs(G, 30, 'the game goes on');
});

await test('...of two people, whatever the other one was doing: a pause, another tab, a slow page. The computer takes over within the minute', async () => {
  // (the one who waits says their last turns again every 2 s. Taken for "alone, and on from somewhere else", the wait began anew each time)
  for (const open of [true, false]) for (const stays of [0, 1]) for (const [how, s] of [['paused', 4], ['paused', 10], ['paused', 60], ['elsewhere', 5], ['elsewhere', 120], ['slow', 0.2], ['slow', 0.5]]) {
    const G = await start({ open, seed: 2 }), M = G.D[stays], O = G.D[1 - stays];
    await G.run(30);
    if (how === 'paused') { M.eval('mpPause(true)'); await G.run(1); }
    if (how === 'elsewhere') M.hide(true);
    if (how === 'slow') M.hide(true); // (its frames are drawn by hand: a page counts 0.1 s a frame at most)
    const slow = during(G, how === 'slow' ? every(s, () => M.eval('netTick(); mpFrame(0.1)')) : () => {});
    await G.run(1, slow);
    O.gone = true; O.sock.onclose = null; O.close(); // (closed the page, or the line went and never comes back)
    if (how !== 'slow') await G.run(s);
    if (how === 'paused') M.eval('mpPause(false)');
    if (how === 'elsewhere') M.hide(false);
    const what = `${open ? 'public' : 'friends'}, ${stays ? 'the host' : 'the guest'} gone, ${how} ${s} s`;
    await G.run(how === 'slow' && s > 0.4 ? 120 : how === 'slow' ? 50 : 25, slow);
    is([covered(M, 1 - stays), covered(M, stays)], [true, false], what + ': the computer runs that colony, and only that');
    const a = M.eval('MP.turn'); await G.run(20, slow);
    yes(M.eval('MP.turn') - a > (how === 'slow' ? 25 : 130), `${what}: ${M.eval('MP.turn') - a} turns in 20 s`);
  }
});

await test('a second’s break in the line: what was sent into it is sent again (today’s page can wait for ever)', async () => {
  let fine = 0;
  for (let seed = 1; seed <= 8; seed++) {
    const G = await start({ seed });
    await G.run(10 + seed);
    G.D[seed % 2].close();
    await G.run(12);
    const a = G.turns(); await G.run(10); const b = G.turns();
    if (b.every((t, k) => t - a[k] > 60) && !G.info().some((x) => x.ai.length)) fine++;
  }
  is(fine, 8, 'all eight games go on, with nobody dropped');
});

await test('cut off, reloaded and back, paused, asleep: nobody who plays straight is ever put out for good', async () => {
  for (const seed of [3, 4, 5]) {
    const G = await start({ people: 3, seed, pad: seed === 5 ? 250000 : 0 });
    const [A, B, C] = G.D;
    await G.run(15);
    B.reload(); await G.run(20);
    A.eval('mpPause(true)'); await G.run(130);
    if (!old || seed !== 4) await G.sleep(false);
    C.close(); await G.run(5);
    A.eval('mpPause(false)'); await G.run(10);
    C.cut(4000); await G.run(20);
    A.reload(); await G.run(60);
    is(G.info().map((x) => x.ai), [[], [], []], 'everyone has their colony');
    await runs(G, 30, 'seed ' + seed);
  }
});

if (!old) await test('a page in the background for long: its line is let go as quiet, and it is back in the game as if nothing had been', async () => {
  for (const paused of [true, false]) for (const open of [true, false]) {
    const G = await start({ open, seed: paused ? 3 : 4 }), [A, B] = G.D;
    G.ctx.getWebSocketAutoResponseTimestamp = () => null; // (a page from before this one never pings in the background)
    const line = B.sock, alarm = () => { if (G.ctx.alarm && G.ctx.alarm <= Date.now()) { G.ctx.alarm = null; setTimeout(() => G.room.alarm(), 1); } };
    await G.run(20, alarm);
    if (paused) { A.eval('mpPause(true)'); await G.run(2, alarm); }
    B.hide(true);
    await G.run(25 * 60, alarm);
    yes(line.server.closed && B.sock !== line, 'the line was let go, and there is a new one');
    B.hide(false); await G.run(5, alarm);
    if (paused) A.eval('mpPause(false)');
    await G.run(40, alarm);
    is(G.info().map((x) => x.ai.length), [0, 0], 'everyone has their colony');
    await runs(G, 20, paused ? 'paused' : 'running');
  }
});

if (!old) await test('the relay restarts in the middle of a game (a deploy): everyone is back in the same game', async () => {
  for (let seed = 1; seed <= 6; seed++) {
    const G = await start({ people: 2 + (seed % 3), seed, lag: seed % 2 ? [20, 90] : [120, 400] });
    await G.run(seed * 13);
    await G.sleep(true);
    await G.run(60);
    is(G.info().map((x) => x.ai.length + (x.on ? 0 : 9)), G.D.map(() => 0), 'seed ' + seed + ': everyone has their colony');
    is(G.odd.length + G.info().reduce((n, x) => n + x.snaps, 0), 0, 'seed ' + seed + ': what some had heard and others hadn’t came again, and no whole game had to');
    await runs(G, 30, 'seed ' + seed);
  }
});

if (!old) await test('...and someone who was out as it restarted, and can’t know what they missed, gets the whole game', async () => {
  for (const seed of [1, 2, 3]) {
    const G = await start({ people: 3, seed, lag: [30, 90] }), A = G.D[seed % 3];
    await G.run(20); A.cut(50e3); await G.run(35); await G.sleep(true); await G.run(60);
    is(G.info().map((x) => [x.on, x.ai.length]), G.D.map(() => [true, 0]), 'seed ' + seed + ': everyone is in it');
    G.odd.length = 0;
    await runs(G, 30, 'seed ' + seed);
  }
});

if (!old) await test('back in the game right after the room woke, or after a restart and a long pause: the turns go on', async () => {
  for (const how of ['wakes', 'restarts, paused']) {
    const G = await start({ people: 3, seed: 35, lag: [60, 90] }), [A, B] = G.D;
    await G.run(40);
    if (how === 'wakes') {
      // (what's stored of the turns is up to a minute old, and the first word is someone coming back)
      B.cut(30000); await G.run(29.5);
      for (let k = 0; k < 200 && !(B.eval('MP.on ? MP.clock - MP.rejoinT : 9') < 0.06); k++) await G.run(0.034);
      const at = G.turns()[0];
      await G.sleep(false); await G.run(60);
      yes(G.turns()[0] - at > 480, 'and nobody is held up: ' + (G.turns()[0] - at) + ' turns in the minute after');
    } else {
      // (nobody's turns come for five minutes after the restart, and the room sleeps through them)
      A.eval('mpPause(true)'); await G.run(2); await G.sleep(true); await G.run(20);
      await G.sleep(false); await G.run(300); await G.sleep(false); await G.run(5);
      A.eval('mpPause(false)'); await G.run(40);
    }
    is(G.info().map((x) => x.ai), [[], [], []], how + ': everyone has their colony');
    G.odd.length = 0;
    await runs(G, 20, how);
  }
});

if (!old) await test('a game that has slept, or a relay that restarted: a turn too far on, or only "they are gone" over and over, and the game goes on', async () => {
  // (the room had old numbers after a sleep, and took a turn that left some out: everyone then waited for those for good)
  const back = async (G, B, crash) => {
    if (crash) { await G.sleep(true); await G.run(3); B.hide(true); return; }
    B.eval('mpPause(true)'); await G.run(135); B.hide(true); await G.sleep(false); G.D[0].eval('mpPause(false)'); await G.run(crash === 0 ? 3 : 0.1);
  };
  const plays = async (G, me, what) => {
    const a = G.turns(); await G.run(90);
    for (let k = 0; k < me; k++) yes(G.turns()[k] - a[k] > 450, `${what}: device ${k} played ${G.turns()[k] - a[k]} turns in the 90 seconds after (765 is their pace)`);
    is(G.D[0].eval('mpLive().length'), me, what + ': all but her have their colony'); is(G.odd, [], what + ': and the same game');
  };
  for (const people of [2, 3]) for (const [crash, gaps] of [[0, [3, 4, 5, 6, 7, 8, 9, 10]], [false, [2, 6, 500]], [true, [2, 6, 500]]]) for (const gap of gaps) {
    const G = await start({ people }), me = people - 1, B = G.D[me];
    await G.run(30); B.bad = true;
    if (crash) B.hide(true); // (her first word after it is the one)
    await back(G, B, crash);
    B.raw({ t: 'turn', turn: G.room.play.P[me].last + gap, d: 3, e: 0, o: [] });
    await plays(G, me, `${people} people, ${crash ? 'restarted' : 'asleep'}, ${gap} ahead`);
  }
  for (const people of [2, 3]) for (const crash of [false, true]) {
    const G = await start({ people }), me = people - 1, B = G.D[me];
    await G.run(30); B.bad = true; if (crash) B.hide(true);
    await back(G, B, crash);
    const say = every(0.2, () => { for (let k = 0; k < me; k++) B.raw({ t: 'drop', p: k, e: 0 }); });
    await G.run(45, during(G, say));
    await plays(G, me, `${people} people, ${crash ? 'restarted' : 'asleep'}, "gone"`);
  }
  // (and late: she has played on after the restart, and jumps while the room still isn't sure of it)
  const G = await start(), B = G.D[1];
  await G.run(30); await G.sleep(true); await G.run(85); B.hide(true); B.bad = true;
  B.raw({ t: 'turn', turn: G.room.play.P[1].last + 6, d: 3, e: 0, o: [] });
  await plays(G, 1, 'late');
});

if (!old) await test('...nor by saying she is back when she was never gone, or a turn now and then for as long as she likes: she is out within a minute', async () => {
  // (just after a restart the room can't tell. She moved its idea of the game on, not the pages', and everyone waited for her for good)
  for (const people of [2, 3]) for (const [from, gap, then] of [['back', 1.8, 'silent'], ['back', 1.8, 'leaves'], ['back', 1, 'on'], [-900, 1.9, 'on'], [3, 1.9, 'on'], [3, 1, 'on']]) {
    const G = await start({ people }), me = people - 1, B = G.D[me], what = `${people} people, ${from}, every ${gap} s, then ${then}`;
    await G.run(30); await G.sleep(true); B.hide(true); B.bad = true; await G.run(4);
    const q = () => G.room.play.P[me]; let T = q().last + from;
    if (from === 'back') { B.raw({ t: 'rejoin' }); await G.run(0.3); }
    const say = during(G, every(gap, () => { if (!q().out) B.raw({ t: 'turn', turn: from === 'back' ? q().last + 1 : T++, d: 15, e: 0, o: [] }); }));
    const a = G.turns()[0]; await G.run(100, say);
    if (then === 'leaves') B.leave();
    await G.run(20, then === 'on' ? say : undefined);
    yes(G.turns()[0] - a > 500, `${what}: ${G.turns()[0] - a} turns in two minutes`);
    is(G.D[0].eval('mpLive()'), [0, 1].slice(0, me), what + ': all but her have their colony'); is(G.odd, [], what + ': and the same game');
  }
});

if (!old) await test('...nor by standing still on purpose, or coming back after a while, and saying it is the others who have gone', async () => {
  for (const people of [2, 3]) for (const away of [35, 90]) {
    const G = await start({ people }), me = people - 1, B = G.D[me];
    await G.run(30); B.hide(true); B.bad = true;
    B.raw({ t: 'drop', p: me, e: 0 }); await G.run(away); B.raw({ t: 'rejoin' }); await G.run(0.2);
    const others = Array.from({ length: me }, (_, k) => k), gone = new Set();
    await G.run(10, during(G, every(0.5, () => { for (const k of others) B.raw({ t: 'drop', p: k, e: 0 }); }), () => { for (const k of others) if (G.room.play.P[k].out) gone.add(k); }));
    is([...gone], [], `${people} people, away ${away} s and back: nobody else is put out`);
  }
  // (the other one's page is slow, so it takes long to say who is gone)
  for (const evil of [0, 1]) {
    const G = await start(), B = G.D[evil], A = G.D[1 - evil];
    await G.run(30); B.hide(true); A.hide(true); B.bad = true;
    let gone = false;
    await G.run(120, during(G, every(0.5, () => A.eval('netTick(); mpFrame(0.1)')), every(2, () => B.raw({ t: 'drop', p: 1 - evil, e: 0 })), () => { gone = gone || G.room.play.P[1 - evil].out; }));
    is([gone, G.room.play.P[evil].out], [false, true], `the ${evil ? 'guest' : 'host'} stands still: they are out, not the one with the slow page`);
  }
});

if (!old) await test('...nor by naming a turn far away while the other one’s line is gone, and going quiet: they play on within two minutes', async () => {
  for (const open of [true, false]) for (const [what, T, e] of [['a thousand million', 1e9, 0], ['2000', 2000, 0], ['5', 5, 0], ['a later start', 0, 3]]) {
    const G = await start({ open }), [A, B] = G.D;
    await G.run(30); A.close(); A.cut(25e3); B.hide(true); B.bad = true;
    let said = false;
    await G.run(30, during(G, every(1, (t) => {
      if (t > 13 && t < 20) B.raw({ t: 'drop', p: 0, e: 0 });
      if (t > 21 && !said) { said = true; B.raw({ t: 'turn', turn: T || G.room.play.P[1].last + 1, d: 3, e, o: [] }); }
    })));
    await G.run(120); const a = G.turns()[0]; await G.run(20);
    yes(G.turns()[0] - a > 150, `${open ? 'public' : 'friends'}, turn ${what}: ${G.turns()[0] - a} turns in 20 s`);
  }
});

if (!old) await test('...the room sleeps with every turn stored, for one write a minute; and if that ever fails, the game still goes on', async () => {
  const G = await start({ people: 2, lag: [200, 400] }), [A, B] = G.D;
  let puts = 0;
  const put = G.ctx.storage.put; G.ctx.storage.put = function (...x) { puts++; return put.apply(this, x); };
  await G.run(600);
  yes(puts >= 9 && puts <= 11, 'ten minutes of play: ' + puts + ' writes');
  puts = 0; A.eval('mpPause(true)'); await G.run(70);
  const kept = () => G.ctx.data.get('room').play.P.map((x) => x[1]);
  is([kept(), puts <= 2, G.room.saveT], [G.D.map((D, k) => A.eval(`MP.last[${k}]`)), true, 0], 'paused: what was still on its way is stored too');
  // (as if nothing had been stored for a while before it slept)
  const at = G.ctx.data.get('room'); at.play.P.forEach((x) => { x[1] -= 300; });
  await G.run(65); await G.sleep(false);
  A.eval('mpPause(false)'); await G.run(30);
  is(G.info().map((x) => x.ai.length), [0, 0], 'the room had it wrong: everyone has their colony');
  await runs(G, 30, 'and the game goes on');
});

if (pages === root) await test('reloaded twice in a moment, while someone else comes back: in the same game as everyone', async () => {
  for (const [seed, gap] of [[7, 1.2], [8, 0.8], [9, 0.4]]) {
    const G = await start({ people: 3, seed, lag: [60, 250] }), [, B, C] = G.D;
    await G.run(20);
    C.reload(); await G.run(0.3 + (seed % 6) * 0.2);
    B.reload(); await G.run(gap);
    B.reload(); await G.run(60);
    is(G.info().map((x) => x.ai), [[], [], []], 'seed ' + seed + ': everyone has their colony');
    await runs(G, 20, 'seed ' + seed);
  }
});

await test('a restart, a pause, and the first player reloads: the others are never sent to them for the game (they have none)', async () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const G = await start({ people: 2 + seed % 2, seed, lag: [60, 250] }), [A, B] = G.D;
    await G.run(1.5 + seed * 0.1);
    A.cut(300); await G.run(0.2); await G.sleep(true); await G.run(2); // (A hadn't heard the last of it)
    A.hide(true); await G.run(6); B.eval('mpPause(true)'); await G.run(4); // (A's page is out of sight, so everything stands still)
    A.hide(false); A.reload(); await G.run(40);
    is(G.info().map((x) => [x.on, x.join, x.paused]), G.D.map(() => [true, false, true]), 'seed ' + seed + ': all have the game, and it is paused');
    G.seen.clear(); G.odd.length = 0; // (the turn it stood at is run again, from the one game they all have now)
    B.eval('mpPause(false)'); await G.run(15); is(G.info().map((x) => x.ai), G.D.map(() => []), 'seed ' + seed + ': and everyone their colony');
    await runs(G, 20, 'seed ' + seed);
  }
});

if (pages === root) await test('a device that has something else wrong than the game itself asks for all of it, and is right again', async () => {
  // (it takes someone's colony for the computer's: at once, so the games differ, or from some turns on, so it waits for good)
  for (const [who, on] of [[1, 0], [0, 5]]) {
    const G = await start({ people: 3, seed: 5 }), C = G.D[2];
    await G.run(20);
    C.eval(`MP.ctl.set(${who}, [{ from: MP.turn + ${on}, ai: true }])`);
    await G.run(90);
    is(G.info().map((x) => x.ai), [[], [], []], 'player ' + who + ': everyone has their colony');
    G.odd.length = 0;
    await runs(G, 30, 'after');
  }
});

/* ---- the rules by themselves, message by message ---- */

if (!old) await test('the rules, message by message', async () => {
  let t = 1e6;
  const P = (o = {}) => new Play([true, true, true], { now: t, open: true, ...o }), turn = (G, p, T, x = {}) => G.take({ t: 'turn', turn: T, d: 3, e: 0, o: [], ...x }, p, t);
  let G = P();
  is([turn(G, 0, 2), turn(G, 0, 4), !!turn(G, 0, 3), turn(G, 0, 3), !!turn(G, 0, 4)], [null, null, true, null, true], 'one turn after another, from the first');
  is([turn(G, 1, 3, { e: 1 }), turn(G, 1, 3, { d: 1 }), turn(G, 1, 3, { d: 16 }), turn(G, 1, 3, { d: 2.5 }), !!turn(G, 1, 3, { d: undefined })], [null, null, null, null, true], 'the start and the delay');
  for (let T = 5; T < 40; T++) turn(G, 0, T);
  is([G.P[0].last, G.P[2].last], [7, 2], 'no further than its delay past the others');
  is(G.take({ t: 'turn', turn: 4, d: 3, e: 0, p: 0, o: [] }, 1, t) && G.P[1].last, 4, 'a turn counts for who sent it, whatever name is on it');
  // Drops: of someone nobody has waited for, of the one everybody waits for, too early and in time, of oneself, of nobody
  const drop = (p, k, x) => G.take({ t: 'drop', p: k, e: 0, ...x }, p, t);
  is([drop(0, 1), drop(0, 2), drop(2, 0)], [null, null, null], 'nobody has waited yet');
  t += 13e3;
  is([drop(1, 0), drop(2, 0), drop(2, 2.5), drop(0, 9), drop(0, '1'), drop(0, undefined), drop(0, 2, { e: 3 })], [null, null, null, null, null, null, null], 'the one behind can drop nobody');
  is([!!drop(0, 2), G.P[2].out, turn(G, 2, 3), !!drop(2, 2)], [true, true, null, false], 'the one everyone waits for');
  is([!!G.take({ t: 'rejoin', p: 0 }, 2, t), G.P[2].out, G.P[2].last, G.take({ t: 'rejoin' }, 1, t)], [true, false, 7, null], 'back, from after everyone’s latest; someone who is in can’t come back');
  is([!!drop(1, 1), G.P[1].out], [true, true], 'anyone may leave');
  // Pauses
  is([!!G.take({ t: 'pause', on: false }, 0, t), G.take({ t: 'pause', on: false }, 0, t), !!G.take({ t: 'pause', on: true, p: 2 }, 0, t), G.take({ t: 'pause', on: true }, 2, t)], [true, null, true, null], 'only a change, and now and then that it goes on');
  t += 60e3;
  is(drop(0, 2), null, 'nobody is dropped in a pause');
  yes(G.take({ t: 'pause', on: false }, 2, t), 'and anyone may go on');
  t += 5e3;
  is(drop(0, 2), null, 'the wait counts from there');
  // Alone with an older game: the others played on while this one was away, and left with the later game. Not while anyone is here, nor at once
  G = P(); const on = new Set([0, 2]); G.here = (k) => on.has(k);
  for (let T = 3; T < 20; T++) for (const p of [0, 1, 2]) turn(G, p, T);
  G.goOut(2, t); for (let T = 20; T < 60; T++) for (const p of [0, 1]) turn(G, p, T);
  t += 60e3; G.gone(1, t - 60e3);
  is([!!G.take({ t: 'rejoin' }, 2, t), G.P[2].last, turn(G, 2, 20), turn(G, 2, 21)], [true, 59, null, null], 'the other one is here');
  on.delete(0); G.gone(0, t); t += 15e3; is([turn(G, 2, 20), G.P[0].last], [null, 59], 'they may be back any moment');
  t += 10e3; is([!!turn(G, 2, 20), !!turn(G, 2, 21), turn(G, 2, 25), G.P.map((q) => q.last), G.P.map((q) => !!q.anew)], [true, true, null, [19, 19, 21], [true, true, false]], 'gone for good: on from there');
  // (...and says those again every 2 s while it waits: that is no other game, and the wait for those who are gone goes on)
  for (let k = 0; k < 5; k++) { t += 2e3; for (const T of [20, 21]) turn(G, 2, T); }
  is([G.P.map((q) => q.last), !!G.take({ t: 'drop', p: 0 }, 2, t)], [[19, 19, 21], true], 'and the computer takes over for them');
  // Orders and fingerprints
  G = P();
  const big = { t: 'turn', turn: 3, d: 3, e: 0, o: Array(9999).fill(['x', [], 1]) };
  G.take(big, 0, t);
  is(big.o.length, 3000, 'orders in one turn');
  const h = { t: 'turn', turn: 4, d: 3, e: 0, o: [], h: [777, 5] }; G.take(h, 0, t);
  is(h.h, undefined, 'a fingerprint of a turn that isn’t now');
  // Whole games: nobody asked, somebody else was asked, the right one
  const snap = (p, to, x = {}) => G.take({ t: 'snap', from: p, to, turn: 1, e: 0, full: true, data: '{}', ...x }, p, t);
  is([snap(0, [1]), snap(1, [0]), snap(0, [1], { full: false })], [null, null, null], 'nobody asked');
  yes(G.take({ t: 'want', p: 0 }, 2, t), 'she asks, for herself only'); is([G.P[0].out, G.P[2].out], [false, true], 'and is out till she has it');
  is([snap(1, [2]), snap(0, [1]), snap(0, [1, 2]), snap(0, [2], { from: 1 }), !!snap(0, [2]), snap(0, [2])], [null, null, null, null, true, null], 'the first one still playing sends it, once');
  is([G.take({ t: 'want' }, 2, t + 7e3), !!G.take({ t: 'want' }, 2, t + 9e3)], [null, true], 'and not again at once');
  // Loaded again while the game was on its way: that one would leave a gap (what was said before their new line), so the next one it is
  G = P(); G.take({ t: 'want' }, 2, t); G.came(2, t + 1, 50); G.take({ t: 'want' }, 2, t + 2);
  is([snap(0, [2], { seen: 48 }), !!snap(0, [2], { seen: 51 })], [null, true], 'one made before they were loaded again');
  // Pieces: a snap somebody may send, one nobody may, and pieces that don't fit
  G = P(); G.take({ t: 'want' }, 2, t);
  const text = JSON.stringify({ t: 'snap', from: 0, to: [2], turn: 1, e: 0, full: true, data: 'y'.repeat(50) }), piece = (p, k, s, id = '0.1', n = 2) => { const m = { t: 'part', id, k, n, s }, r = G.part(m, p, 'room' + p, t); return r && m.id; };
  is([piece(1, 0, text.slice(0, 40)), piece(1, 1, text.slice(40))], [null, null], 'from someone whose job it isn’t');
  is([piece(0, 0, text.slice(0, 40)), piece(1, 1, text.slice(40)), piece(0, 1, text.slice(40), '0.2'), piece(0, 0, 'x', '0.1', 99999), piece(0, 1, text.slice(40))], ['room0', null, null, null, 'room0'], 'the pieces of one game, under the room’s name');
  piece(0, 0, text.slice(0, 40));
  is(piece(0, 1, '"nonsense'), null, 'and one that can’t be read never ends');
  // Woken with numbers that may be old (from a restart a while ago): a first turn may be further on, once; someone back is no surer of it than the others are
  G = Play.from({ e: 0, open: true, paused: false, P: [[1, 100, false, 40], [1, 100, false, 40], [1, 90, true, 40]] }, [true, true, true], true, false, t);
  is([!!turn(G, 2, 91).instead, !!G.take({ t: 'rejoin' }, 2, t), G.P[2].last, !!turn(G, 0, 300), turn(G, 0, 302), turn(G, 0, 200), turn(G, 1, 90)], [true, true, 100, true, null, null, null], 'woken');
  is([!!turn(G, 1, 301), !!turn(G, 2, 304), turn(G, 2, 306), !!turn(G, 2, 305)], [true, true, null, true], 'and from then on one after another');
  // After a restart either way, for a minute and a half of play: a pause in between doesn't count, nor a sleep
  const shut = { e: 0, open: true, paused: true, P: [[1, 100, false, 40], [1, 100, false, 40], [1, 100, false, 40]] };
  G = Play.from(shut, [true, true, true], true, true, t); t += 600e3;
  G = Play.from(G.keep(t), [true, true, true], true, false, t); t += 600e3;
  G.take({ t: 'pause', on: false }, 0, t);
  is([!!turn(G, 0, 95), turn(G, 0, 97), !!turn(G, 0, 96), !!turn(G, 1, 107), turn(G, 1, 109), G.loose(t + 80e3), G.loose(t + 100e3), turn(G, 0, 97 - 2000)], [true, null, true, true, null, true, false, null], 'restarted');
  t += 100e3;
  is([turn(G, 0, 99), turn(G, 0, 95), !!turn(G, 0, 96), turn(G, 0, 95), !!turn(G, 0, 97), 'loose' in G.keep(t)], [null, {}, true, {}, true, false], 'and that ends: only the next one, and while it stands still the ones they sent before');
  // Sent again after a restart, for whoever missed it: passed on, and whoever everyone waits for has waited no less for that
  G = Play.from({ ...shut, paused: false }, [true, true, true], true, true, t);
  for (const k of [0, 1]) for (const T of [101, 102, 103]) turn(G, k, T); turn(G, 2, 101);
  let again = 0; for (let k = 0; k < 6; k++) { t += 2e3; for (const T of [101, 102, 103]) again += +!!turn(G, 0, T) + !!turn(G, 1, T); again += !!turn(G, 2, 101); }
  is([again, !!drop(0, 2), !!drop(0, 1)], [42, true, false], 'turns sent again');
  // The room has it wrong after a restart: paused, and it runs; someone out is out, whatever they send
  G = Play.from({ e: 0, open: true, paused: true, P: [[1, 100, false, 40], [1, 100, false, 40], [1, 90, true, 40]] }, [true, true, true], true, true, t);
  for (let T = 101; T < 150; T++) { t += 116; turn(G, 0, T); if (T < 120) turn(G, 1, T); }
  is([G.paused, !!turn(G, 2, 91).instead, turn(G, 2, 92), G.live()], [true, true, null, [0, 1]], 'one who sends turns proves nothing');
  const G2 = G;
  G = Play.from({ e: 0, open: true, paused: true, P: [[1, 100, false, 40], [1, 100, false, 40]] }, [true, true], true, true, t);
  for (let T = 101; T < 150; T++) { t += 116; turn(G, 0, T); turn(G, 1, T); }
  is(G.paused, false, 'they all do: it runs');
  // ...and is told so: they were away when it was said, and may ask to come back (not at once: it may be on its way to them)
  t += 5e3; const word = turn(G2, 2, 91); is([word.instead, turn(G2, 2, 92), !!G2.take({ t: 'rejoin' }, 2, t), G2.live()], [{ t: 'drop', p: 2, e: 0 }, null, true, [0, 1, 2]], 'told');
  // Back to a restore point, and paused there: what somebody had said before they heard of it comes in with their line
  const back = (paused) => { G = P(); for (let T = 3; T < 40; T++) for (const k of [0, 1, 2]) { t += 40; turn(G, k, T); } G.vote = { id: 'v', p: 0, who: [1, 2], yes: [1, 2], at: t }; G.take({ t: 'roll', id: 'v', e: 1, data: '{"tick":30}' }, 0, t); G.take({ t: 'pause', on: paused }, 1, t); };
  const late = (k) => G.take({ t: 'turn', turn: 40, d: 3, e: 0, o: [] }, k, t);
  back(true); t += 60e3; late(2); is(G.e, 1, 'paused, and nobody has started it yet');
  G.take({ t: 'pause', on: false }, 1, t); t += 5e3; late(2); is(G.e, 1, '...just going on'); t += 5e3; G.came(2, t); late(2); is(G.e, 1, '...just back');
  t += 1e3; late(1); is(G.e, 0, 'someone who has been here all along says so: it came to nothing');
  // Who sends the game to someone who asks: the first player's job; in a game that stands still, the first who is connected
  G = P(); G.here = (k) => k !== 0;
  const give = (p, to) => !!G.take({ t: 'snap', from: p, to: [to], turn: 1, full: true, e: 0, data: '{}' }, p, t);
  G.take({ t: 'want' }, 2, t);
  is([give(1, 2), !!G.take({ t: 'pause', on: true }, 1, t), give(2, 2), give(1, 2), give(1, 2)], [false, true, false, true, false], 'paused, the first one away');
  G = P(); G.take({ t: 'want' }, 2, t);
  is([!!G.take({ t: 'pause', on: true }, 1, t), give(1, 2), give(0, 2)], [true, false, true], 'paused, the first one here');
  G = P(); G.here = (k) => k === 2; G.take({ t: 'drop', p: 2 }, 2, t); G.take({ t: 'want' }, 0, t); t += 10e3;
  is(give(2, 0), true, 'over, and only one whose colony the computer has is still there');
  G = P();
  // What the room stores of it: numbers only
  is(Object.keys(G.keep()).sort(), ['P', 'e', 'open', 'paused'], 'kept with the room');
  yes(JSON.stringify(G.keep()).length < 200, 'and small');
});

if (!old) await test('a campaign’s messages go as they are, and nothing else does', async () => {
  const G = new Play([true, true]); G.cg = true;
  is([!!G.take({ t: 'cg', x: 1 }, 0), G.take({ t: 'turn', turn: 3 }, 0), G.take({ t: 'snap' }, 0)], [true, null, null], 'cg');
});

if (!old) await test('a game stored by the relay before this one: it wakes and plays on', async () => {
  for (const crash of [false, true]) {
    const G = await start({ open: false });
    await G.run(40);
    // (as that relay stored it: no word of the turns)
    G.room.save();
    const kept = G.ctx.data.get('room'); delete kept.play; delete kept.past; delete kept.led;
    const save = G.room.save; G.room.save = () => {}; G.room.saveT = 0;
    await G.sleep(crash);
    void save;
    await G.run(60);
    is(G.info().map((x) => x.ai.length + (x.on ? 0 : 9)), [0, 0], (crash ? 'restarted' : 'asleep') + ': both play');
    G.odd.length = 0;
    await runs(G, 20, crash ? 'restarted' : 'asleep');
  }
});

if (!old) await test('cursors, pings on the map: a few a second, short ones, stamped', async () => {
  const room = new Room(roomState(), {}), A = await connect(room, { id: 'a', name: 'Ann', create: '1' }), B = await connect(room, { id: 'b', name: 'Bo' });
  A.say({ t: 'start', settings: { mode: 'versus' } });
  for (let k = 0; k < 100; k++) { B.say({ t: 'mark', p: 0, x: k, y: 1 }); B.say({ t: 'cur', x: k, y: 1 }); }
  B.say({ t: 'mark', x: 1, y: 1, s: 'z'.repeat(500) });
  await G0();
  is([A.all('mark').length, A.all('mark').every((m) => m.p === 1), A.all('cur').length <= 42], [10, true, true], 'pings and cursors');
  function G0() { return new Promise((r) => setImmediate(r)); }
});

void sleep;
console.log(bad ? `${bad} NOT RIGHT` : `play tests: all ${n} passed`);
process.exit(bad ? 1 : 0);

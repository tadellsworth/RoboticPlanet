#!/usr/bin/env node
// Multiplayer restore points, headless (js/mprestore.js, the vote and rollback in js/lockstep.js): three devices play a
// Versus game through a stand-in for the relay (every message to every device, in one numbered order), each its own
// colony, and the host's device keeps a restore point every game minute.
//  1. agree:   the host asks to go back two minutes; both others agree; every device loads the same point (same tick,
//              same fingerprint), an order in flight from before is let go, and play carries on in step for a minute
//              (an order given after it carried out alike), no desyncs.
//  2. refuse:  one refusal calls it off on every device; nobody goes back; still in step.
//  3. timeout: nobody answers; after 30 s the host calls it off; nobody goes back.
//  4. nonhost: a non-host can't ask (mpRollAsk refuses, and a forged question or rollback from another place is
//              ignored by every device; the relay's seat stamp, net.js, overrides a message's own claim).
//  5. resume:  the whole game drops. The host's latest point survives a reload (the device's storage only), about the
//              size of a single-player save; Resume starts with the same places; the second device rejoins its own
//              colony from the host's snapshot, and the fingerprints match over a minute of play.
//  6. (in 5)   the third place is unfilled at the start: the computer runs it; its person joins later and gets it back.
//  broken:     a step that throws (here, a robot of a kind there is none of) stops every device at the same tick; each
//              says so, nobody is dropped, and the host's restore point takes them all on from there. One that throws on
//              one device alone stops only that one: the others drop it and play on, and it says to reload.
//  reload:     the game stopped like that, a guest and then the host load their pages again: each gets the game as it stopped,
//              isn't left out of the asking, and the host still has its latest restore point (from its own storage) to go back to.
//  big:        a restore point on a Planetary map: the stored offer stays within a few KB of a single-player save.
// Usage: node tools/mp-restore-test.js [agree|refuse|timeout|nonhost|resume|broken|reload|big]
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8');
const grab = (src, head) => { const a = src.indexOf(head); if (a < 0) throw new Error('not found: ' + head); return src.slice(a, src.indexOf('\n}\n', a) + 3); };
const files = ['util.js', 'defs.js', 'world.js', 'path.js', 'sim.js', 'ai.js', 'missions.js', 'orders.js', 'lockstep.js', 'scenarios.js', 'net.js', 'mprestore.js'];
const ui = read('ui.js'), mpui = read('mpui.js');
const lobby = ui.split('\n').find((l) => l.startsWith('const docKeyOf')) + '\n' + grab(mpui, 'function mpGameOpts(') + grab(mpui, 'function mpWho(') + grab(mpui, 'function mpBrokenSay(') + grab(mpui, 'function mpBrokenPoint(') + mpui.split('\n').find((l) => l.startsWith('function mpBrokenBack(')) + '\n' + grab(ui, 'function checkpointAgo(');
// (the screens, as stand-ins: what the restore points' interface calls, doing nothing a test needs)
const stubs = `
  const UI = { inGame: true }; const $ = () => ({ hidden: true, style: {}, textContent: '', value: '', classList: { toggle() {}, remove() {} }, replaceChildren() {}, set onclick(f) {} });
  function toast(t, k) { (globalThis.__toasts || (globalThis.__toasts = [])).push(t); }
  function sfx() {} function bakeMap() {} function closeSheet() {} function updateHUD() {} function placeMinimap() {} function closePicker() {} function closeMulti() {}
  function openMulti() {} function mpView() {} function mpMsg() {} function enterGame() { UI.inGame = true; } function coopReset() {} function mpSnapLoaded() {} function mpEvent() {}
  function coopOrder() {} function coopPeer() {} function refreshSelection() {} function relayUrl() { return 'wss://relay'; }`;
const src = stubs + '\n' + files.map(read).join('\n') + '\n' + lobby +
  '\n;globalThis.__api = { newGame, simStep, getS: () => S, hashState, serializeGame, MP, MPJ, NET, MPR, mpStart, mpJoin, mpIn, mpFrame, mpRollAsk, mpRollVote, mpGameOpts, mprRead, mprOnStart, netIn, getME: () => ME, UI, run: (c) => eval(c) };';

/** A device: its own copy of the game, and its own storage (shared with itself after a reload). */
function device(store) {
  const mem = store || new Map();
  const localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  const ctx = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Uint16Array, Int8Array, Int16Array, Int32Array, Uint32Array, Float32Array, Float64Array, performance, localStorage, sessionStorage: localStorage, Date };
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  const api = ctx.__api;
  api.store = mem;
  api.toasts = () => ctx.__toasts || [];
  api.MP.onPoint = (T) => api.run('mprPoint()');
  api.MP.onVote = (kind, v, x) => { (api.events || (api.events = [])).push(kind); };
  return api;
}

/** The relay, as a stand-in: every message numbered, to every live device in that order. */
function relay() {
  const R = { log: [], seq: 0, devs: [] };
  R.send = (msg) => { R.log.push({ ...JSON.parse(JSON.stringify(msg)), seq: ++R.seq }); };
  R.deliver = () => { while (R.log.length) { const m = R.log.shift(); for (const d of R.devs) if (d.live) d.mpIn(JSON.parse(JSON.stringify(m))); } };
  return R;
}

const SETTINGS = { mode: 'versus', seed: 5150, diff: 'normal', size: 1, rough: 1, rich: 1, shape: 0, biome: 'desert', players: 3, style: 0, styles: [0, 0, 0, 0], nuke: false, mega: true, upWin: false, events: false, victory: 'capture', murmur: 'off', scars: 'off', teams: false, teamOf: null, mods: [], coop: [], gid: 'g5150' };
const NAMES = ['Ada', 'Bo', 'Cy'];
const DT = 1 / 30 / 0.85;

/** Three devices in a new game, the host's knowing the start (for its stored point). */
function start(R) {
  const opts = (d) => d.mpGameOpts(JSON.parse(JSON.stringify(SETTINGS)), [0, 1, 2]);
  for (let k = 0; k < 3; k++) {
    const d = device();
    d.newGame(opts(d));
    d.getS().players.forEach((P, q) => { P.name = NAMES[q]; });
    d.mpStart({ me: k, humans: [0, 1, 2], send: R.send });
    d.run(`NET.code = 'ABCDE'; NET.me = ${k}; NET.startMsg = ${JSON.stringify({ t: 'start', settings: SETTINGS, players: NAMES.map((n, q) => ({ seat: q, name: n })) })}; mprReset();`);
    d.live = true;
    R.devs.push(d);
  }
}

/** Run every live device for `sec` game seconds (device 0's clock), noting the fingerprints each whole second. */
function play(R, sec, prints, each) {
  const end = R.devs[0].getS().time + sec;
  for (let n = 0; n < sec * 60 && R.devs[0].getS().time < end - 1e-6; n++) {
    for (const d of R.devs) if (d.live) { try { d.mpFrame(DT); } catch (e) { d.threw = (d.threw || 0) + 1; } }
    R.deliver();
    if (each) each();
    if (prints) for (let k = 0; k < R.devs.length; k++) {
      const d = R.devs[k];
      if (!d.live || !d.MP.on || d.MPJ.on) continue;
      const t = d.getS().tick, key = d.MP.epoch + ':' + t;
      if (t % 30 === 0 && !prints[k].has(key)) prints[k].set(key, d.hashState());
    }
  }
}
/** Let the others catch up with device 0, then compare the fingerprints kept: [compared, differing]. */
function compare(R, prints) {
  for (let n = 0; n < 900; n++) {
    const t0 = R.devs[0].getS().tick;
    if (R.devs.every((d) => !d.live || !d.MP.on || d.getS().tick >= t0)) break;
    for (const d of R.devs.slice(1)) if (d.live) d.mpFrame(DT);
    R.deliver();
    for (let k = 1; k < R.devs.length; k++) { const d = R.devs[k]; const t = d.getS().tick, key = d.MP.epoch + ':' + t; if (d.live && d.MP.on && !d.MPJ.on && t % 30 === 0 && !prints[k].has(key)) prints[k].set(key, d.hashState()); }
  }
  let checks = 0, bad = 0;
  for (let k = 1; k < R.devs.length; k++) for (const [key, h] of prints[k]) {
    if (!prints[0].has(key)) continue;
    checks++;
    if (prints[0].get(key) !== h) { bad++; if (bad < 4) console.log(`  MISMATCH device ${k + 1} at ${key}`); }
  }
  return [checks, bad];
}
const fresh = (n) => Array.from({ length: n }, () => new Map());

function spotFor(d, p, type) {
  const S = d.getS(), L = d.run(`getE(S.players[${p}].lander)`);
  for (let r = 2; r < 12; r++) for (let j = L.y - r; j <= L.y + r; j++) for (let i = L.x - r; i <= L.x + r; i++) if (d.run(`canPlace(${p}, '${type}', ${i}, ${j}).ok`)) return [i, j];
  return null;
}

/** 1, 2, 3: a vote that everyone agrees to, one that's refused, one nobody answers. */
function vote(kind) {
  const R = relay(), prints = fresh(3);
  start(R);
  play(R, 185, prints);
  const H = R.devs[0], pts = H.MPR.points;
  console.log(`${kind}: map ${H.getS().W}x${H.getS().H}, at ${Math.round(H.getS().time)} s the host keeps ${pts.length} restore points (${pts.map((e) => Math.round(e.time)).join(', ')} s)`);
  let ok = pts.length === 3 && Math.round(pts[0].time) === 180 && Math.round(pts[2].time) === 60;
  const target = pts[1], before = H.getS().time;
  // (an order in flight from before: device 3 places a building just as the question goes out)
  const spot = spotFor(R.devs[2], 2, 'turret');
  if (spot) R.devs[2].MP.order('place', ['turret', spot[0], spot[1]]);
  ok = H.mpRollAsk(target.json, target.time) && ok;
  let voted = false, rolledAt = null, sameAtRoll = null;
  play(R, kind === 'timeout' ? 40 : 8, prints, () => {
    for (const k of [1, 2]) {
      const d = R.devs[k];
      if (!voted && d.MP.vote && kind !== 'timeout') {
        if (kind === 'agree' || k === 1) d.mpRollVote(true); else d.mpRollVote(false);
      }
    }
    if (R.devs.every((d) => d.MP.vote && d.MP.vote.yes.length === 2)) voted = true;
    if (!rolledAt && R.devs.every((d) => d.MP.epoch === 1)) {
      rolledAt = R.devs.map((d) => d.getS().time);
      sameAtRoll = R.devs.every((d) => d.MP.rolls === 1);
    }
  });
  const ev = R.devs.map((d) => (d.events || []).join(' '));
  console.log(`  events: ${ev.map((e, k) => `device ${k + 1}: ${e}`).join(' | ')}`);
  if (kind === 'agree') {
    // Every device switched at the same place in the relay's stream: the same game, from the point's turn.
    const order = spotFor(R.devs[1], 1, 'turret');
    if (order) R.devs[1].MP.order('place', ['turret', order[0], order[1]]);
    play(R, 62, prints);
    const [checks, bad] = compare(R, prints);
    const S0 = R.devs[0].getS();
    const mine = (d, p) => d.getS().buildings.filter((b) => !b.dead && b.owner === p && b.type === 'turret').length;
    const turrets = R.devs.map((d) => `${mine(d, 1)}/${mine(d, 2)}`);
    console.log(`  went back from ${Math.round(before)} s to ${Math.round(target.time)} s on every device (each was at ${rolledAt && rolledAt.map((t) => t.toFixed(1)).join(', ')} s just after); now ${Math.round(S0.time)} s, epoch ${R.devs.map((d) => d.MP.epoch).join(',')}`);
    console.log(`  fingerprints compared ${checks}, differing ${bad}; desyncs ${R.devs.map((d) => d.MP.desyncs).join(',')}; snaps ${R.devs.map((d) => d.MP.snaps).join(',')}; turrets (Bo's after / Cy's from before) ${turrets.join(' ')}`);
    ok = ok && !!rolledAt && sameAtRoll && rolledAt.every((t) => Math.abs(t - target.time) < 1) && checks > 60 && bad === 0 &&
      R.devs.every((d) => d.MP.desyncs === 0 && d.MP.epoch === 1 && !d.MP.vote) && turrets.every((t) => t === turrets[0]) && turrets[0].split('/')[1] === '0' && +turrets[0].split('/')[0] >= 1 &&
      ev.every((e) => /ask/.test(e) && /agreed/.test(e) && /rolled/.test(e)) && S0.time > target.time + 55;
    ok = ok && R.devs[0].MPR.points.every((e) => e.time <= R.devs[0].getS().time);
  } else {
    play(R, 20, prints);
    const [checks, bad] = compare(R, prints);
    const want = kind === 'refuse' ? 'refused' : 'timeout';
    console.log(`  fingerprints compared ${checks}, differing ${bad}; epochs ${R.devs.map((d) => d.MP.epoch).join(',')}; now ${Math.round(R.devs[0].getS().time)} s`);
    ok = ok && checks > 60 && bad === 0 && R.devs.every((d) => d.MP.epoch === 0 && !d.MP.vote && d.MP.desyncs === 0 && d.getS().time > before) && ev.every((e) => new RegExp(want).test(e) && !/rolled/.test(e));
    if (kind === 'timeout') ok = ok && R.devs.every((d) => !(d.events || []).includes('refused'));
  }
  console.log(`  ${ok ? 'OK' : 'FAILED'}`);
  return ok;
}

/** 4: only the host asks, and only the host's rollback counts. */
function nonhost() {
  const R = relay(), prints = fresh(3);
  start(R);
  play(R, 65, prints);
  const B = R.devs[1], pt = R.devs[0].MPR.points[0];
  let ok = !!pt && B.mpRollAsk(pt.json, pt.time) === false && R.devs[2].mpRollAsk(pt.json, pt.time) === false;
  // Forged: a question and a rollback claiming to be from place 1 (not the host), straight into the stream.
  R.send({ t: 'rq', p: 1, id: 'x', who: [0, 2], time: pt.time, ago: 1 });
  R.send({ t: 'rv', p: 0, id: 'x', yes: true }); R.send({ t: 'rv', p: 2, id: 'x', yes: true });
  R.send({ t: 'roll', p: 1, id: 'x', e: 1, data: pt.json });
  play(R, 5, prints);
  const none = R.devs.every((d) => !d.MP.vote && d.MP.epoch === 0 && !(d.events || []).length);
  // The relay's seat stamp (net.js): a message saying it's from the host but sent from seat 1 is taken as from place 1.
  const N = R.devs[2];
  N.run(`NET.players = [0, 1, 2]; globalThis.__mpIn0 = mpIn; mpIn = (m) => globalThis.__got.push(m);`);
  N.run('globalThis.__got = []');
  N.netIn(JSON.stringify({ t: 'rq', p: 0, by: 1, id: 'y', who: [2], time: 60, seq: R.seq + 1000 }));
  const stamped = N.run('globalThis.__got[0] && globalThis.__got[0].p');
  N.run('mpIn = globalThis.__mpIn0');
  play(R, 5, prints);
  const [checks, bad] = compare(R, prints);
  console.log(`nonhost: asks refused on devices 2 and 3: ${ok}; a forged question and rollback ignored everywhere: ${none}; the relay's stamp makes a claimed host message place ${stamped}; fingerprints ${checks}, differing ${bad}`);
  ok = ok && none && stamped === 1 && bad === 0 && checks > 20;
  console.log(`  ${ok ? 'OK' : 'FAILED'}`);
  return ok;
}

/** 5 and 6: the whole game drops; the host resumes from its stored point; one person rejoins at once, one later. */
function resume() {
  let R = relay();
  start(R);
  play(R, 125);
  const hostStore = R.devs[0].store, timeAt = R.devs[0].getS().time;
  // The whole game drops: every device gone. The host's page reloads (a new copy of the game, the same storage).
  for (const d of R.devs) d.live = false;
  const H = device(hostStore), rec = H.mprRead();
  let ok = !!rec && Math.round(rec.time) === 120 && rec.me === 0 && rec.gid === 'g5150' && rec.players.map((P) => P && P.name).join() === NAMES.join() && rec.what === '3-player Versus on Standard';
  const size = hostStore.get('terrafall.mpResume.v1').length + hostStore.get('terrafall.mpResume.v1.game').length;
  console.log(`resume: the game dropped at ${Math.round(timeAt)} s; after a reload the host's device holds the point at ${rec && Math.round(rec.time)} s (${rec && rec.what}), ${Math.round(size / 1024)} KB, the point itself ${Math.round(rec.json.length / 1024)} KB`);
  ok = ok && size - rec.json.length < 4096;
  // Resume: a new room, the host and Bo back in the lobby, Cy not yet. The start: places 0 and 1 seated, place 2 open.
  R = relay();
  const startMsg = { t: 'start', settings: { ...rec.settings, resume: { gid: rec.gid, me: rec.me, humans: [0, 1, 2], time: rec.time } }, players: [{ seat: 0, name: 'Ada' }, { seat: 1, name: 'Bo' }, null] };
  const B = device();
  const wire = (d) => d.run('(f) => { netSend = f; }')(R.send); // (each device's netSend: to the stand-in relay)
  H.run(`UI.mpResume = mprRead(); NET.me = 0; NET.code = 'ABCDE'; NET.startMsg = ${JSON.stringify(startMsg)};`);
  B.run(`NET.me = 1; NET.startMsg = ${JSON.stringify(startMsg)};`);
  wire(H); wire(B);
  const okH = H.mprOnStart(JSON.parse(JSON.stringify(startMsg))), okB = B.mprOnStart(JSON.parse(JSON.stringify(startMsg)));
  H.live = true; B.live = true;
  R.devs.push(H, B);
  const S = H.getS();
  ok = ok && okH && okB && Math.abs(S.time - 120) < 0.01 && H.MP.on && B.MPJ.on && S.players[1].ai && S.players[2].ai && !S.players[0].ai;
  console.log(`  resumed at ${Math.round(S.time)} s: the host runs place ${H.getME()}; the computer runs places 1 and 2 until their people are in: ${S.players[1].ai && S.players[2].ai}`);
  const prints = fresh(3);
  let joinedB = -1, joinedC = -1, C = null, aiC = false;
  play(R, 75, prints, () => {
    const t = H.getS().time;
    if (joinedB < 0 && B.MP.on && !B.MPJ.on && !H.run('mpAINow(1)')) joinedB = t;
    if (!C && t >= 140) {
      // Cy comes back twenty seconds in: the relay gives the open place (relay/src/index.js); a device with nothing asks for the game.
      aiC = H.getS().players[2].ai;
      C = device();
      C.run(`NET.me = 2; NET.startMsg = ${JSON.stringify({ ...startMsg, players: [...startMsg.players.slice(0, 2), { seat: 2, name: 'Cy' }] })};`);
      wire(C);
      C.mprOnStart(JSON.parse(JSON.stringify(startMsg)));
      C.live = true;
      R.devs.push(C);
    }
    if (C && joinedC < 0 && C.MP.on && !C.MPJ.on && !H.run('mpAINow(2)')) joinedC = t;
  });
  play(R, 62, prints);
  const [checks, bad] = compare(R, prints);
  const out = R.devs.map((d) => ({ me: d.getME(), ai: d.getS().players[d.getME()].ai, desyncs: d.MP.desyncs, t: Math.round(d.getS().time) }));
  console.log(`  Bo back in his own colony at ${joinedB.toFixed(1)} s; Cy's colony run by the computer while he was away: ${aiC}, back in it at ${joinedC.toFixed(1)} s`);
  console.log(`  devices: ${out.map((o) => `place ${o.me} (computer: ${o.ai}) at ${o.t} s, desyncs ${o.desyncs}`).join(' | ')}; fingerprints compared ${checks}, differing ${bad}`);
  ok = ok && joinedB > 0 && joinedB < 140 && aiC && joinedC > 140 && checks > 100 && bad === 0 && out.every((o, k) => o.me === k && !o.ai && o.desyncs === 0);
  // The offer stays on the host's device (a newer game would replace it), and the resumed game keeps its own points.
  const rec2 = H.mprRead();
  ok = ok && !!rec2 && rec2.gid === 'g5150' && rec2.time > 121;
  console.log(`  the host's stored point is now from ${rec2 && Math.round(rec2.time)} s; ${ok ? 'OK' : 'FAILED'}`);
  return ok;
}

/** A step that throws: on every device, then on one alone. */
function broken() {
  const R = relay(), prints = fresh(3), spoil = 'S.bots.find((u) => !u.dead).type = "nosuch"', say = (d) => d.run('mpBroken() ? mpBrokenSay().join(" | ") : ""');
  start(R);
  play(R, 65, prints);
  const at = R.devs[0].getS().tick;
  // (spoilt at the same tick on each)
  for (const d of R.devs) while (d.getS().tick < at + 30) { d.mpFrame(DT / 2); R.deliver(); }
  for (const d of R.devs) d.run(spoil);
  for (let n = 0; n < 60 * 25; n++) { for (const d of R.devs) { try { d.mpFrame(DT); } catch (e) { d.threw = (d.threw || 0) + 1; } } R.deliver(); }
  const ticks = R.devs.map((d) => d.getS().tick), words = R.devs.map(say);
  console.log(`broken: stopped at ticks ${ticks.join(', ')}, threw ${R.devs.map((d) => d.threw).join(', ')} times, 25 s ago; the host's banner: ${words[0]}; a guest's: ${words[1]}`);
  let ok = ticks.every((t) => t === ticks[0]) && R.devs.every((d) => d.threw === 1 && d.run('mpBroken()') === 'all' && d.MP.humans.every((p) => !d.run(`mpAINow(${p})`))) && /Ask to go back$/.test(words[0]) && /Ada \(host\)/.test(words[1]);
  R.devs[0].run('mpBrokenBack()'); R.deliver();
  for (const d of R.devs.slice(1)) d.mpRollVote(true);
  R.deliver();
  play(R, 30, prints);
  const [checks, bad] = compare(R, prints), on = R.devs.every((d) => d.MP.epoch === 1 && !d.run('mpBroken()') && d.threw === 1 && !d.MP.desyncs);
  console.log(`  back at the restore point and on to ${Math.round(R.devs[0].getS().time)} s; fingerprints compared ${checks}, differing ${bad}`);
  ok = ok && on && bad === 0 && R.devs[0].getS().time > 85;
  // One device alone.
  R.devs[2].run(spoil);
  const t0 = R.devs[0].getS().tick;
  for (let n = 0; n < 60 * 25; n++) { for (const d of R.devs) { try { d.mpFrame(DT); } catch (e) { d.threw++; } } R.deliver(); }
  const alone = say(R.devs[2]), others = R.devs.slice(0, 2).every((d) => !d.run('mpBroken()') && d.run('mpAINow(2)') && d.getS().tick > t0 + 200);
  console.log(`  on one device alone: it says: ${alone}; the others played on for ${Math.round((R.devs[0].getS().tick - t0) / 30)} s`);
  ok = ok && /Reload/.test(alone) && others;
  console.log(`  ${ok ? 'OK' : 'FAILED'}`);
  return ok;
}

/** Stopped by a step that throws, and pages loaded again: a guest's, then the host's. */
function reload() {
  const R = relay(), prints = fresh(3), say = (d) => d.run('mpBroken() ? mpBrokenSay().join(" | ") : ""');
  start(R);
  play(R, 65, prints);
  const at = R.devs[0].getS().tick + 45;
  for (const d of R.devs) d.run(`{ const bad = S, step = simStep; simStep = (dt) => { if (S === bad && S.tick >= ${at}) throw new Error('a step that fails (this test)'); step(dt); }; }`);
  const run = (sec) => { for (let n = 0; n < 60 * sec; n++) { for (const d of R.devs) { try { d.mpFrame(DT); } catch (e) { d.threw = (d.threw || 0) + 1; } } R.deliver(); } };
  run(8);
  let ok = R.devs.every((d) => d.run('mpBroken()') === 'all' && d.getS().tick === at);
  const again = (k) => {
    const d = device(R.devs[k].store);
    d.run(`NET.code = 'ABCDE'; NET.me = ${k}; NET.fresh = true; NET.startMsg = ${JSON.stringify({ t: 'start', settings: SETTINGS, players: NAMES.map((n, q) => ({ seat: q, name: n })) })}; mprNewGame(NET.startMsg.settings);`);
    R.devs[k] = d; d.live = true;
    d.mpJoin({ me: k, send: R.send, speed: 1 });
    run(8);
    return d;
  };
  for (const k of [2, 0]) {
    const d = again(k);
    const as = d.run('({ on: MP.on && !MPJ.on, how: mpBroken(), out: MP.humans.filter(mpAINow), tick: S.tick })');
    console.log(`reload: stopped at tick ${at}; place ${k} loads the page again: ${JSON.stringify(as)}, its banner: ${say(d)}`);
    ok = ok && as.on && as.how === 'all' && !as.out.length && as.tick === at && !d.threw;
  }
  const H = R.devs[0];
  ok = ok && /Ask to go back$/.test(say(H)) && H.MPR.points.length === 1 && Math.round(H.MPR.points[0].time) === 60 && R.devs.slice(1).every((d) => /Ada \(host\)/.test(say(d)));
  H.run('mpBrokenBack()'); R.deliver();
  for (const d of R.devs.slice(1)) d.mpRollVote(true);
  R.deliver();
  for (const m of prints) m.clear();
  play(R, 25, prints);
  const [checks, bad] = compare(R, prints);
  console.log(`  back at the restore point and on to ${Math.round(H.getS().time)} s; fingerprints compared ${checks}, differing ${bad}`);
  ok = ok && bad === 0 && checks > 30 && R.devs.every((d) => d.MP.epoch === 1 && !d.run('mpBroken()') && !d.MP.desyncs && !d.run('MP.humans.some(mpAINow)')) && H.getS().time > 80;
  console.log(`  ${ok ? 'OK' : 'FAILED'}`);
  return ok;
}

/** Big map: the stored offer is a single-player save and a few lines. */
function big() {
  const R = relay();
  const opts = { ...SETTINGS, size: 5, shape: 0, players: 2 };
  const d = device();
  d.newGame(d.mpGameOpts(JSON.parse(JSON.stringify(opts)), [0, 1]));
  d.mpStart({ me: 0, humans: [0, 1], send: R.send });
  d.run(`NET.code = 'ABCDE'; NET.me = 0; NET.startMsg = ${JSON.stringify({ t: 'start', settings: opts, players: [{ seat: 0, name: 'Ada' }, { seat: 1, name: 'Bo' }] })}; mprReset();`);
  d.run('S.time = 59.95; MPR.next = 60');
  for (let n = 0; n < 6; n++) d.simStep(1 / 30);
  d.run('mprPoint()');
  const rec = d.mprRead(), stored = (d.store.get('terrafall.mpResume.v1') || '') + (d.store.get('terrafall.mpResume.v1.game') || ''), save = d.serializeGame();
  const S = d.getS();
  console.log(`big: ${S.W}x${S.H} map, a single-player save ${Math.round(save.length / 1024)} KB, the stored offer ${Math.round(stored.length / 1024)} KB`);
  const ok = !!rec && stored.length - rec.json.length < 4096 && Math.abs(rec.json.length - save.length) < save.length * 0.01;
  console.log(`  ${ok ? 'OK' : 'FAILED'}`);
  return ok;
}

const only = process.argv[2];
let ok = true;
for (const k of ['agree', 'refuse', 'timeout']) if (!only || only === k) ok = vote(k) && ok;
if (!only || only === 'nonhost') ok = nonhost() && ok;
if (!only || only === 'resume') ok = resume() && ok;
if (!only || only === 'broken') ok = broken() && ok;
if (!only || only === 'reload') ok = reload() && ok;
if (!only || only === 'big') ok = big() && ok;
if (!ok) process.exitCode = 1;

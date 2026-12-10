// Replays (js/replay.js), headless: a game is recorded with the real game code in Node (a person's colony giving
// orders through the recorder, as act() in js/ui.js does, against the computer), then played back from the recording
// on a fresh "device" and checked against it: every fingerprint (hashState) on the way and the end the same; seeking
// from each checkpoint reaches the same end; a recording begun from a loaded mid-game save plays back too; a replay
// without the orders, or with a rule changed, is caught out of sync; a recording from another version is told apart
// (recVersion); the file format round-trips (recEncode / recDecode) and refuses a damaged file. Last, the size of a
// 60-minute recording (both colonies the computer's, a Medium map, plus an hour's worth of orders), reported.
// Run: node tools/replay-test.js   (about a minute)
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const modules = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'replay'];
const script = new vm.Script(modules.map((m) => fs.readFileSync(path.join(ROOT, 'js', m + '.js'), 'utf8')).join('\n'), { filename: 'terrafall.js' });
const mk = () => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Promise, Date, Uint8Array, Int8Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, DataView,
    TextEncoder, TextDecoder, Blob, Response, CompressionStream, DecompressionStream, sfx: () => {} };
  vm.createContext(c);
  script.runInContext(c);
  return c;
};
const run = (c, code) => vm.runInContext(`(() => { ${code} })()`, c);
const runA = (c, code) => vm.runInContext(`(async () => { ${code} })()`, c);

let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || x === undefined ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

// The person's orders, every 15 s: a building near the Command Base (the first spot that takes it), now and then a
// pause or unpause of one of theirs, and a few that fail (given all the same: they must fail the same way again).
const ORDERS = `globalThis.give = () => {
  const L = getE(S.players[0].lander); if (!L) return;
  const kinds = ['quarry', 'harvester', 'mine', 'grower', 'smelter', 'kiln', 'turret', 'charger'], k = (S.tick / 450 | 0);
  const order = (name, args) => { recNote(0, name, args); return applyOrder(0, name, args); };
  order('place', ['no-such-building', L.x, L.y]); // (refused)
  for (let r = 3; r < 14; r++) { let done = false;
    for (let a = 0; a < 16 && !done; a++) { const i = L.x + Math.round(Math.cos(a * 0.39 + k) * r), j = L.y + Math.round(Math.sin(a * 0.39 + k) * r);
      const res = order('place', [kinds[k % kinds.length], i, j]); if (res && res.ok) done = true; }
    if (done) break; }
  const mine = S.buildings.filter((b) => !b.dead && b.owner === 0 && b.built && b.type !== 'lander');
  if (mine.length && k % 3 === 0) { const b = mine[k % mine.length]; order('pause', [b.id, !b.paused]); }
};`;
const play = (c, ticks) => run(c, `const T = S.tick + ${ticks}; while (S.tick < T && S.winner < 0) { if (S.tick % 450 === 0 && REC.on && !REC.pend) give(); playStep(); } return S.tick;`);

(async () => {
  // 1. Record 7 minutes of a game: a person (colony 0, giving orders) against a computer Colonist.
  const A = mk();
  run(A, `newGame({ seed: 31, players: 2, mode: 'versus', difficulty: 'normal', murmur: 'off', shape: 0 }); ${ORDERS} recStart({ from: 'new' });`);
  play(A, 7 * 60 * 30);
  const end = run(A, 'return { tick: S.tick, h: hashState() >>> 0, orders: REC.r.orders.length, ok: REC.r.orders.filter((o) => o[2] === "place").length, cps: REC.r.cps.length, hashes: REC.r.hashes.length };');
  run(A, 'REC.r.endTick = S.tick;');
  const bytes = await runA(A, 'const b = await recEncode(REC.r); return Array.from(b);');
  check(`recorded 7 min: ${end.orders} orders, ${end.cps} checkpoints, ${end.hashes} fingerprints, ${(bytes.length / 1024).toFixed(0)} KB`, end.orders > 20 && end.cps === 3 && end.hashes === 42, end);

  // 2. Play it back on a fresh device: the same fingerprints all the way, and the same end.
  const B = mk();
  B.BYTES = new Uint8Array(bytes);
  const back = await runA(B, 'globalThis.REC1 = await recDecode(BYTES); const o = await rpRun(REC1); return { ...o, h: hashState() >>> 0 };');
  check('replay from the start: in sync to the end, the same end', back.desync === -1 && back.tick === end.tick && back.h === end.h && back.oi === end.orders, { back, end });

  // 3. From each checkpoint: the checkpoint's own fingerprint, and the same end.
  for (let k = 0; k < end.cps; k++) {
    const o = await runA(B, `const o = await rpRun(REC1, Infinity, REC1.cps[${k}]); return { ...o, h: hashState() >>> 0 };`);
    check(`replay from checkpoint ${k + 1}: in sync, the same end`, o.desync === -1 && o.tick === end.tick && o.h === end.h, o);
  }
  // A seek: to a tick between checkpoints, then on: in sync.
  const mid = await runA(B, 'const c = rpCheckpoint(REC1, 7000); const o = await rpRun(REC1, 7000, c); return { from: c && c.tick, ...o };');
  check('seek to tick 7000 (from the checkpoint at 3600, run on)', mid.from === 3600 && mid.tick === 7000 && mid.desync === -1, mid);

  // 4. The orders matter: without them the replay goes out of sync.
  const noOrders = await runA(B, 'const r = { ...REC1, orders: [] }; const o = await rpRun(r); return o;');
  check('without the orders it is caught out of sync', noOrders.desync > 0, noOrders);

  // 5. A changed rule (as a new version of the game might have): caught, and recVersion tells the versions apart.
  const C = mk();
  C.BYTES = new Uint8Array(bytes);
  const ver0 = run(C, 'return recVersion();');
  const changed = await runA(C, 'BOTS.worker.speed *= 1.07; _recVer = null; const r = await recDecode(BYTES); const o = await rpRun(r); return { ...o, ver: recVersion(), rec: r.meta.ver };');
  check('a rule changed since: out of sync, and the version differs', changed.desync > 0 && changed.ver !== changed.rec && changed.rec === ver0, changed);

  // 6. A recording begun from a loaded mid-game save (as Continue or Load does): it plays back in sync too.
  const save = run(A, 'return serializeGame();');
  const D = mk();
  D.SAVE = save;
  run(D, `deserializeGame(SAVE); ${ORDERS} recStart({ from: 'save' });`);
  play(D, 3 * 60 * 30);
  const dEnd = run(D, 'REC.r.endTick = S.tick; return { tick: S.tick, h: hashState() >>> 0, t0: (() => 0)(), orders: REC.r.orders.length };');
  const dBytes = await runA(D, 'const b = await recEncode(REC.r); return Array.from(b);');
  const E = mk();
  E.BYTES = new Uint8Array(dBytes);
  const dBack = await runA(E, 'const r = await recDecode(BYTES); const o = await rpRun(r); return { ...o, h: hashState() >>> 0, t0: r.t0, from: r.meta.from };');
  check(`a recording from a save (from tick ${dBack.t0}): in sync, the same end`, dBack.from === 'save' && dBack.t0 > 0 && dBack.desync === -1 && dBack.tick === dEnd.tick && dBack.h === dEnd.h, { dBack, dEnd });

  // 7. The file: a damaged one is refused.
  const bad = await runA(E, 'const b = BYTES.slice(0, 200); try { await recDecode(b); return "read"; } catch (e) { return e.message; }');
  const notOne = await runA(E, 'try { await recDecode(new TextEncoder().encode("{\\"terrafall\\":1}")); return "read"; } catch (e) { return e.message; }');
  check('a cut-off file and a save file are refused', bad !== 'read' && notOne === 'not a recording', { bad, notOne });

  // 8. Size: 60 minutes of a Colony game on a Medium map (no war to end it early: two colonies, both the computer's, that
  // grow all hour; the recorder runs all the same), with an order every 3 s of game time added (a busy player's hour).
  const F = mk();
  run(F, `newGame({ seed: 12, players: 2, mode: 'colony', difficulty: 'normal', size: 2, autoplay: true }); recStart({ from: 'new' });`);
  const t0 = Date.now();
  run(F, 'while (S.tick < 60 * 60 * 30 && S.winner < 0) { playStep(); if (S.tick % 90 === 0) REC.r.orders.push([S.tick, 0, "place", ["quarry", 40 + S.tick % 17, 52 + S.tick % 23]]); } REC.r.endTick = S.tick;');
  const fBytes = await runA(F, 'const b = await recEncode(REC.r); return b.length;');
  const fInfo = run(F, 'return { min: +(S.time / 60).toFixed(1), cps: REC.r.cps.length, orders: REC.r.orders.length, save: serializeGame().length, W: S.W, H: S.H, winner: S.winner };');
  console.log(`SIZE 60-min recording: ${(fBytes / 1e6).toFixed(2)} MB (${fInfo.min} game min, ${fInfo.W}×${fInfo.H} map, ${fInfo.cps} checkpoints, ${fInfo.orders} orders, a raw save ${(fInfo.save / 1e6).toFixed(2)} MB; ${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  check('a 60-minute recording stays well under the 20 MB cap', fBytes < 20e6, fBytes);

  console.log(fails ? `${fails} FAILED` : 'All replay checks passed.');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

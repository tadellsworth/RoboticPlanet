// The leaderboards' check (js/leaders.js, relay/src/leaders.js): plays the best few recordings of every board again, from their
// orders, with the game's own code of the version they were played in, and tells the server what came of it. Won at the very
// tick the time says: checked (a tick by the name). Anything else: set aside, off the board, with why. Also the owner's way
// to look at a board, take an entry off or keep someone off. Run every few hours, and by hand from the Actions page, by
// .github/workflows/boards.yml. Nothing here runs in the game or on the server.
//   node tools/boards-check.js                       the check (the best 3 of each board that aren't checked yet)
//   node tools/boards-check.js list <board> [n]      a board, with each entry's id: today, yesterday, week, lastweek, d:2026-12-23, w:2026-12-21
//   node tools/boards-check.js remove <entry>        take one entry off (its player can send another)
//   node tools/boards-check.js aside|back <entry>    set it aside, or back on the board
//   node tools/boards-check.js off <entry>           its player off every board, and kept off (their name and times are deleted)
//                                                    (<entry>: its id from the list, or a board and a place: today 3)
//   node tools/boards-check.js offs | on <who>       who is kept off; let one back
// On GitHub no player's name is ever asked for or written (privacy.html says so): what a run says there can be read by anyone for
// months, longer than a name is kept.
// Needs BOARDS_KEY (the relay's secret of that name); RELAY=<https address> for another relay than the game's own. For the check:
// git, with the history of main (each recording is played by the js/ of its own build, which must be a commit on main).
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const zlib = require('node:zlib');
const { spawn, execFileSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const BEST = 3, GAME_MS = 40 * 60e3, ALL_MS = 4 * 3600e3; // recordings of each board; the longest one may take; and all of them
const clock = (ticks) => { const s = Math.floor(ticks / 30 + 1e-6); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

/* ------------------------------------------------------------------ playing one again (in a process of its own: no key in it) */

/**
 * The files the game is played with, in index.html's order: everything a Daily's or a Weekly's steps, orders, saves and
 * fingerprints use, and nothing that only draws. A new simulation file goes in here (tools/lint.js asks for it, and
 * tools/boards-check-test.js fails when one of these uses something of a file that isn't here): without it the check would play
 * another game than the player did, and set honest times aside. A version that hasn't got one of them yet is played without it.
 */
const MODULES = ['util', 'defs', 'contingency-atlas', 'worldmap', 'ocean', 'forest', 'forest-ai', 'geode', 'geode-ai', 'salt', 'salt-ai', 'ocean-ice', 'ocean-subs', 'ocean-squid', 'ocean-hide', 'ocean-ai', 'world', 'path', 'sim', 'ai',
  'territories', 'skies', 'caves', 'hubs', 'deep', 'titanium', 'plate', 'parts', 'missions', 'orders', 'polish3', 'weekly', 'landmarks', 'city', 'walker', 'dam'];

/** The game in folder `js`, in a world of its own: its GAME.begin, load, save and play, as playRun uses them. */
function gameIn(js, each) {
  const store = {};
  const ctx = { console: { log() {}, warn() {}, error() {}, info() {} }, sfx: () => {}, performance: { now: () => 0 }, document: undefined, localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } } };
  vm.createContext(ctx);
  const src = MODULES.filter((f) => fs.existsSync(path.join(js, f + '.js'))).map((f) => fs.readFileSync(path.join(js, f + '.js'), 'utf8')).join('\n');
  vm.runInContext(`${src}
;var MP = { on: false }, UI = {};
function scarsPref() { return 'full'; }
globalThis.GAME = {
  begin(board, scars) { const date = board.slice(2); newGame({ ...(board[0] === 'w' ? weeklySetup(date) : dailySetup(date)), scars: scarsOk(scars) ? scars : 'full' }); },
  load(json) { deserializeGame(json); },
  save: () => serializeGame(),
  /** On from where it stands: to tick \`to\`, or until it's won; giving orders i, i + 1, ... before order \`upto\`. */
  play(json, i, upto, to) {
    const run = JSON.parse(json), O = run.orders, want = new Map(run.hashes), got = [], most = () => (run.all ? O.length : Math.min(upto, O.length));
    let out = null;
    const give = () => { while (i < most() && O[i][0] <= S.tick) { const [, p, name, args] = O[i++]; if (p === 0) applyOrder(0, name, args); } };
    while (S.tick < to && S.winner < 0) {
      give();
      ${each || ''}
      const t = S.tick;
      simStep(SIM_STEP);
      if (S.tick === t) break;
      if (want.has(S.tick)) { const h = hashState() >>> 0; got.push([S.tick, h]); if (h !== want.get(S.tick) && out === null) { out = S.tick; if (!run.all) break; } }
    }
    if (out === null) give(); // (the last orders, given after the last tick)
    return JSON.stringify({ winner: S.winner, tick: S.tick, hashes: got, out, i, ...(run.all ? { orders: O } : {}) });
  },
};`, ctx, { filename: 'terrafall.js' });
  return ctx.GAME;
}

/**
 * Play recording `run` with the game in folder `js` → { winner, tick, hashes (computed at the recording's ticks), out: the first
 * tick where the game isn't the recording's, or null }. A game that was saved and taken up again (its `parts`: after how many
 * orders, at which tick, by which version) is saved and taken up there again, by the game in js[1], js[2]... `each` is the tests' own: a
 * script run before every step; so is `all` in a recording: play on past a difference, and give back its orders too (`each` may
 * have added some).
 */
function playRun(run, js, each) {
  const dirs = [].concat(js), parts = run.parts || [], hashes = [];
  let json = JSON.stringify(run);
  let G = gameIn(dirs[0], each), dir = dirs[0], r = { i: 0 };
  G.begin(run.board, run.scars);
  for (let k = 0; k <= parts.length; k++) {
    const next = parts[k];
    r = JSON.parse(G.play(json, r.i, next ? next[0] : run.orders.length, next ? next[1] : run.end));
    hashes.push(...r.hashes);
    if (run.all) { json = JSON.stringify({ ...run, orders: r.orders }); if (next) next[0] = r.i; }
    if (!next || r.out !== null || r.winner >= 0 || r.tick !== next[1] || r.i !== next[0]) { if (next && r.out === null) r.out = r.tick; break; } // (it didn't get to where it was saved)
    const save = G.save(), to = dirs[k + 1] || dir;
    if (to !== dir) { G = gameIn(to, each); dir = to; }
    G.load(save);
  }
  return { ...r, hashes };
}

/** What a recording played again says of its time: { ok, note }. */
function verdict(run, r) {
  if (r.out !== null) return { ok: false, note: `not the same game from ${clock(r.out)} on` };
  if (r.winner !== 0) return { ok: false, note: r.winner > 0 ? `lost at ${clock(r.tick)}` : `not won by ${clock(run.end)}` };
  if (r.tick !== run.end) return { ok: false, note: `won at ${clock(r.tick)}, not ${clock(run.end)}` };
  return { ok: true, note: '' };
}

/** playRun in another process (`js`: a folder for the start and one for each of its parts), with none of this one's secrets, and stopped when it takes too long. */
function playApart(run, js, dir, ms) {
  const f = path.join(dir, 'run.json');
  fs.writeFileSync(f, JSON.stringify(run));
  return new Promise((done) => {
    const p = spawn(process.execPath, ['--max-old-space-size=3000', __filename, '--play', f, ...js], { env: { PATH: process.env.PATH }, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '', late = false;
    const t = setTimeout(() => { late = true; p.kill('SIGKILL'); }, ms);
    p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { err = (err + d).slice(-600); });
    p.on('close', () => { clearTimeout(t); try { done(JSON.parse(out)); } catch (e) { done({ failed: late ? 'took too long to play again' : 'could not be played again: ' + err.trim().split('\n').pop() }); } });
  });
}

/* ------------------------------------------------------------------ the game as it was */

const git = (...a) => execFileSync('git', a, { cwd: ROOT, maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] });
/** The js/ of build `b` (a commit's short hash, as the site is stamped with), written out under `dir`; null if it's no commit of main, or not one after build `was`. */
function gameAt(b, dir, was) {
  if (!/^[0-9a-f]{7,12}$/.test(b)) return null;
  if (was && was !== b) { try { git('merge-base', '--is-ancestor', was, b); } catch (e) { return null; } } // (a game goes on in a newer version than it began in, never an older one)
  const to = path.join(dir, b);
  if (fs.existsSync(to)) return to;
  try {
    const sha = String(git('rev-parse', '--verify', b + '^{commit}')).trim();
    git('merge-base', '--is-ancestor', sha, 'origin/main');
    const files = MODULES.map((f) => { try { return [f, git('show', `${sha}:js/${f}.js`)]; } catch (e) { return [f, null]; } }).filter((x) => x[1]);
    if (!files.some((x) => x[0] === 'sim')) return null;
    fs.mkdirSync(to, { recursive: true });
    for (const [f, s] of files) fs.writeFileSync(path.join(to, f + '.js'), s);
    return to;
  } catch (e) { return null; }
}

/* ------------------------------------------------------------------ the server */

function relayUrl() {
  if (process.env.RELAY) return process.env.RELAY.replace(/\/+$/, '');
  return /RELAY_DEFAULT = 'wss:(\/\/[^']+)'/.exec(fs.readFileSync(path.join(ROOT, 'js/net.js'), 'utf8')).slice(1).map((u) => 'https:' + u)[0];
}
/** An admin call (relay/src/leaders.js) → its answer, or, for `run`, the recording. */
async function ask(o) {
  const r = await fetch(relayUrl() + '/leaders/admin', { method: 'POST', headers: { authorization: 'Bearer ' + (process.env.BOARDS_KEY || '').trim() }, body: JSON.stringify(o) });
  if (o.op === 'run' && r.ok) return JSON.parse(zlib.gunzipSync(Buffer.from(await r.arrayBuffer()), { maxOutputLength: 8 << 20 }));
  const a = await r.json().catch(() => ({ ok: false, why: 'status ' + r.status }));
  if (!a.ok) throw new Error({ key: 'the server has another BOARDS_KEY', off: 'the server has no leaderboards, or no BOARDS_KEY, yet', none: 'there is no entry with that id (any more)', board: 'there is no such board', path: 'the server has no leaderboards yet' }[a.why] || 'the server said: ' + a.why);
  return a;
}

const say = (s) => { console.log(s); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, s + '\n'); };
const safe = (s) => String(s).replace(/[|<>`\\[\]\r\n]/g, ' '); // (a player's name in a table)
const named = !process.env.GITHUB_ACTIONS; // (names only on the owner's own computer)
const STATE = ['not checked yet', 'checked', 'set aside'];

/** The check. `at` gives the game a build was (the tests have their own). → how many were checked, set aside, left. */
async function check(at = gameAt, best = BEST) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'boards-')), until = Date.now() + ALL_MS, done = [], tried = new Set();
  try {
    // (one set aside brings the next into the best few: asked again until nothing new comes)
    for (let more = true; more && Date.now() < until;) {
      more = false;
      for (const e of (await ask({ op: 'todo', n: best })).rows) {
        if (tried.has(e.rid) || Date.now() > until) continue;
        tried.add(e.rid); more = true;
        const run = await ask({ op: 'run', rid: e.rid }).catch(() => null), js = run && at(e.build, dir);
        let v;
        if (!run) continue; // (gone meanwhile)
        const on = js ? (run.parts || []).map((q, k, l) => at(q[2], dir, k ? l[k - 1][2] : e.build)) : [];
        if (!js) v = { left: `its version (${safe(e.build)}) isn't one that was published` };
        else if (on.includes(null)) v = { ok: false, note: 'it was taken up again by a version that wasn\'t published after it began' };
        else if (run.end !== e.t || run.board !== e.board) v = { ok: false, note: 'the recording is of another time' };
        else { const r = await playApart(run, [js, ...on], dir, GAME_MS); v = r.failed ? { left: r.failed } : verdict(run, r); }
        done.push({ e, v });
        console.log(`${e.board} ${clock(e.t)} ${v.left ? 'left: ' + v.left : v.ok ? 'checked' : 'set aside: ' + v.note}`);
        if (v.ok) await ask({ op: 'checked', rid: e.rid });
      }
      // The times that didn't come out: set aside, unless that's nearly all of them, which says something is wrong with this
      // check (or a version that plays differently here), not with that many players.
      const bad = done.filter((x) => x.v.ok === false), good = done.filter((x) => x.v.ok).length;
      if (bad.length >= 4 && bad.length > 2 * good) break;
      for (const x of bad) if (!x.told) { x.told = true; await ask({ op: 'aside', rid: x.e.rid, note: x.v.note }); }
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  const bad = done.filter((x) => x.v.ok === false), held = bad.filter((x) => !x.told);
  const n = { checked: done.filter((x) => x.v.ok).length, aside: bad.length - held.length, left: done.filter((x) => x.v.left).length, held: held.length };
  say('### Leaderboards: the check\n');
  if (!done.length) say('Nothing new to check.');
  else {
    say('| Board | Place | Time | Result | Id |\n| --- | --- | --- | --- | --- |');
    for (const { e, v, told } of done) say(`| ${e.board} | ${e.place} | ${clock(e.t)} | ${v.ok ? 'checked' : v.left ? 'not checked: ' + v.left : (told ? 'set aside: ' : 'NOT the same, left on the board: ') + v.note} | ${e.rid} |`);
  }
  if (held.length) say(`\n**${held.length} times did not come out the same, which is too many to be cheats: nothing was set aside. Something may be wrong with this check or with that version of the game.**`);
  return n;
}

/** today, yesterday, week, lastweek, or a board's own name. */
function boardName(s, now = Date.now()) {
  const day = (t) => new Date(t).toISOString().slice(0, 10), mon = (t) => day(t - ((new Date(t).getUTCDay() + 6) % 7) * 864e5);
  return { today: 'd:' + day(now), yesterday: 'd:' + day(now - 864e5), week: 'w:' + mon(now), lastweek: 'w:' + mon(now - 7 * 864e5) }[String(s || 'today').replace(/[\s-]/g, '').toLowerCase()] || String(s);
}

async function main([op, a, b, ...more]) {
  if (op === '--play') { process.stdout.write(JSON.stringify(playRun(JSON.parse(fs.readFileSync(a, 'utf8')), [b, ...more]))); return; }
  if (!process.env.BOARDS_KEY) { say('The leaderboards\' key isn\'t set up yet: add the BOARDS_KEY secret (see the top of .github/workflows/relay.yml). Nothing was done.'); return; }
  if (!op || op === 'check') { if ((await check()).held) process.exitCode = 1; return; }
  if (op === 'list') {
    const id = boardName(a), rows = (await ask({ op: 'list', board: id, n: +b || 100, names: named })).rows;
    say(`### ${id}\n`);
    say(rows.length ? `| Place |${named ? ' Name |' : ''} Time | | Sent (UTC) | Id |\n| --- |${named ? ' --- |' : ''} --- | --- | --- | --- |\n` + rows.map((e) => `| ${e.place || '-'} |${named ? ` ${safe(e.name)} |` : ''} ${clock(e.t)} | ${STATE[e.state]}${e.note ? ': ' + safe(e.note) : ''} | ${new Date(e.at).toISOString().slice(0, 16).replace('T', ' ')} | ${e.rid} |`).join('\n') : 'Nobody is on it.');
    return;
  }
  if (op === 'offs') { const r = (await ask({ op: 'offs' })).rows; say(r.length ? 'Kept off the boards (a scrambled number each):\n\n' + r.map((x) => `- ${x.who}, since ${new Date(x.used).toISOString().slice(0, 10)}`).join('\n') : 'Nobody is kept off the boards.'); return; }
  if (!['remove', 'aside', 'back', 'off', 'on'].includes(op) || !a) throw new Error('what to do isn\'t clear: see the top of tools/boards-check.js');
  if (op !== 'on' && !/^[0-9a-f]{32}$/.test(a)) { // (a board and a place on it, as the board in the game shows it)
    const e = (await ask({ op: 'list', board: boardName(a), n: +b || 1 })).rows.find((x) => x.place === +b);
    if (!e) throw new Error('there is nobody at that place');
    say(`${boardName(a)}, place ${b}: ${clock(e.t)}, id ${e.rid}.`);
    a = e.rid;
  }
  await ask(op === 'on' ? { op, who: a } : { op, rid: a, note: op === 'aside' ? 'set aside by the owner' : '' });
  say({ remove: 'That entry is off its board.', aside: 'That entry is set aside.', back: 'That entry is back on its board, as checked.', off: 'Its player is off every board and kept off; their name and times are deleted.', on: 'They can join again.' }[op]);
}

if (require.main === module) main(process.argv.slice(2)).catch((e) => { console.error(e.message || e); process.exit(1); });
module.exports = { playRun, verdict, check, boardName, clock, MODULES };

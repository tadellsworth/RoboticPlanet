// The leaderboards' check (js/leaders.js, relay/src/leaders.js): plays the best few recordings of every board again, from their
// orders, with the game's own code of the version they were played in, and tells the server what came of it. Won at the very
// tick the time says: checked (a tick by the name). One that doesn't come out is played once more, in Chrome, by that version's
// own page, whole: only if it doesn't come out there either is it set aside, off the board. So a fault of this check's own (a
// file it forgot to load) costs nobody their time, and any number of false times are set aside, however many come at once.
// What can't be checked for now (the server, git or Chrome not answering, after a few tries) is left as it was, and the run
// fails, which GitHub writes to the owner about; the rest is checked all the same. It fails too when a time among the best can't be
// checked at all (its orders aren't kept any more, or it takes hours to play again): it's for a person to say what becomes of it.
// Also the owner's way to look at a board, take an entry off or keep someone off. Run every few hours, and by hand from the
// Actions page, by .github/workflows/boards.yml. Nothing here runs in the game or on the server.
//   node tools/boards-check.js                       the check (the best 3 of each board that aren't checked yet, and those that wait for it)
//   node tools/boards-check.js list <board> [n]      a board, with each entry's id: today, yesterday, week, lastweek, d:2026-12-23, w:2026-12-21
//   node tools/boards-check.js remove <entry>        take one entry off (its player can send another)
//   node tools/boards-check.js aside|back <entry>    set it aside, or back on the board (as checked: also for one that can't be)
//   node tools/boards-check.js off <entry>           its player off every board, and kept off (their name and times are deleted)
//                                                    (<entry>: its id from the list, or a board and a place: today 3)
//   node tools/boards-check.js offs | on <number>    who is kept off, a number each; let one back
// On GitHub no player's name is ever asked for or written (privacy.html says so): what a run says there can be read by anyone for
// months, longer than a name is kept. Nor is anybody's scrambled number, nor when a time was sent.
// Needs BOARDS_KEY (the relay's secret of that name); RELAY=<https address> for another relay than the game's own. For the check:
// git, with the history of main (each recording is played by the js/ of its own build, which must be a commit on main), and Chrome
// or Chromium (CHROME=<its program>, if it isn't found; GitHub's computers have it).
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const zlib = require('node:zlib');
const { spawn, spawnSync, execFileSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');

const ROOT = path.join(__dirname, '..');
const BEST = 3, LIMIT = { first: 8 * 60e3, game: 60 * 60e3, all: 4 * 3600e3 }; // recordings of each board; and how long (ms) one may take at first, the longest one, all of them
const WAITS = [3e3, 15e3, 60e3]; // before the server or git is asked again
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const clock = (ticks) => { const s = Math.floor(ticks / 30 + 1e-6); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

/* ------------------------------------------------------------------ playing one again (in a process of its own: no key in it) */

/**
 * The files the game is played with, in index.html's order: everything a Daily's or a Weekly's steps, orders, saves and
 * fingerprints use, and nothing that only draws. A new simulation file goes in here (tools/lint.js asks for it, and
 * tools/boards-check-test.js fails when one of these uses something of a file that isn't here): without it the check would play
 * another game than the player did, and set honest times aside. A version that hasn't got one of them yet is played without it.
 */
const MODULES = ['util', 'defs', 'contingency-atlas', 'worldmap', 'ocean', 'forest', 'forest-ai', 'geode', 'geode-ai', 'caldera', 'stormhold', 'stormhold-ai', 'salt', 'salt-ai', 'ocean-ice', 'ocean-reef', 'ocean-subs', 'ocean-squid', 'ocean-hide', 'ocean-ai', 'world', 'path', 'sim', 'ai', 'blackrock-ai',
  'territories', 'skies', 'caves', 'blackrock', 'bombtruck', 'hubs', 'deep', 'titanium', 'plate', 'parts', 'juggernaut', 'missions', 'orders', 'polish3', 'weekly', 'landmarks', 'city', 'walker', 'dam'];

/** What plays: put after the game's own code, here or in its page. */
const HANDS = (each) => `
globalThis.GAME = {
  begin(board, scars) { const date = board.slice(2); newGame({ ...(board[0] === 'w' ? weeklySetup(date) : dailySetup(date)), scars: scarsOk(scars) ? scars : 'full' }); },
  /** On from where it stands: to tick \`to\`, or until it's won; giving orders i, i + 1, ... before order \`upto\`. */
  play(run, i, upto, to) {
    const O = run.orders, want = new Map(run.hashes), got = [], most = () => (run.all ? O.length : Math.min(upto, O.length));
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
    return { winner: S.winner, tick: S.tick, hashes: got, out, i, ...(run.all ? { orders: O } : {}) };
  },
  /** One stretch of it: { run, save (or none: from its start), i, upto, to, keep (give back a save of where it ended) } as text → what play says, as text. */
  part(q) {
    q = JSON.parse(q);
    if (q.save) deserializeGame(q.save); else GAME.begin(q.run.board, q.run.scars);
    const r = GAME.play(q.run, q.i, q.upto, q.to);
    if (q.keep && r.out === null && r.winner < 0) r.save = serializeGame();
    return JSON.stringify(r);
  },
};`;

/** A stretch of a game (GAME.part), by the game in folder `js`, in a world of its own. */
function partHere(js, q, each) {
  const store = {};
  const ctx = { console: { log() {}, warn() {}, error() {}, info() {} }, sfx: () => {}, performance: { now: () => 0 }, document: undefined, localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } } };
  vm.createContext(ctx);
  const src = MODULES.filter((f) => fs.existsSync(path.join(js, f + '.js'))).map((f) => fs.readFileSync(path.join(js, f + '.js'), 'utf8')).join('\n');
  vm.runInContext(`${src}\n;var MP = { on: false }, UI = {};\nfunction scarsPref() { return 'full'; }${HANDS(each)}`, ctx, { filename: 'terrafall.js' });
  return JSON.parse(ctx.GAME.part(JSON.stringify(q)));
}

/** Chrome's program, or ''. */
function chrome() {
  for (const c of [process.env.CHROME, 'google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'].filter(Boolean)) {
    if (/[\\/]/.test(c) ? fs.existsSync(c) : (process.env.PATH || '').split(path.delimiter).some((d) => fs.existsSync(path.join(d, c)))) return c;
  }
  return '';
}
/** The same, by the page that version was: every file of it, in Chrome, without a network. */
function partInPage(js, q, each) {
  const at = path.dirname(js), dir = fs.mkdtempSync(path.join(at, 'page-')), run = path.basename(dir);
  const text = (s) => JSON.stringify(s).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, (c) => '\\u' + c.charCodeAt(0).toString(16));
  try {
    fs.writeFileSync(path.join(dir, 'part.js'), `${HANDS(each)}
;{ let s; try { s = GAME.part(${text(JSON.stringify(q))}); } catch (e) { s = JSON.stringify({ broke: String((e && e.message) || e).slice(0, 200) }); }
document.body.innerHTML = ''; const o = document.createElement('pre'); o.id = 'came-of-it'; o.textContent = btoa(unescape(encodeURIComponent(s))); document.body.append(o); }`);
    const page = fs.readFileSync(path.join(at, 'index.html'), 'utf8'), end = page.lastIndexOf('</body>');
    if (end < 0) throw new Error('that version has no page');
    fs.writeFileSync(path.join(at, run + '.html'), `${page.slice(0, end)}<script src="${run}/part.js"></script>${page.slice(end)}`);
    const got = spawnSync(chrome(), ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--no-first-run', '--mute-audio', '--host-resolver-rules=MAP * ~NOTFOUND', '--user-data-dir=' + path.join(dir, 'user'), '--dump-dom', pathToFileURL(path.join(at, run + '.html')).href], { maxBuffer: 256 << 20, encoding: 'utf8' });
    const m = /<pre id="came-of-it">([^<]+)<\/pre>/.exec(got.stdout || '');
    if (!m) throw new Error('Chrome said nothing' + (got.error ? ': ' + got.error.message : got.status ? ` (${got.status})` : ''));
    const o = JSON.parse(Buffer.from(m[1], 'base64').toString());
    if (o.broke) throw new Error(o.broke);
    return o;
  } finally { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); fs.rmSync(path.join(at, run + '.html'), { force: true }); }
}

/**
 * Play recording `run` with the game in folder `js` → { winner, tick, hashes (computed at the recording's ticks), out: the first
 * tick where the game isn't the recording's, or null }. A game that was saved and taken up again (its `parts`: after how many
 * orders, at which tick, by which version) is saved and taken up there again, by the game in js[1], js[2]... `page`: by those
 * versions' own pages, in Chrome (each folder's index.html is beside it). `each` is the tests' own: a script run before every
 * step; so is `all` in a recording: play on past a difference, and give back its orders too (`each` may have added some).
 */
function playRun(run, js, each, page) {
  const dirs = [].concat(js), parts = run.parts || [], hashes = [];
  let r = { i: 0 }, save = '', dir = dirs[0];
  for (let k = 0; k <= parts.length; k++) {
    const next = parts[k];
    dir = dirs[k] || dir;
    r = (page ? partInPage : partHere)(dir, { run, save, i: r.i, upto: next ? next[0] : run.orders.length, to: next ? next[1] : run.end, keep: !!next }, each);
    hashes.push(...r.hashes); save = r.save; delete r.save;
    if (run.all) { run = { ...run, orders: r.orders }; if (next) next[0] = r.i; }
    if (!next || r.out !== null || r.winner >= 0 || r.tick !== next[1] || r.i !== next[0]) { if (next && r.out === null) r.out = r.tick; break; } // (it didn't get to where it was saved)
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

const LATE = { left: 'there was no time left for it', lost: true };
/** How long recording `run` may take to play again: far longer than any did (a game at 3× takes its player two fifths of its time, and this a fifth of that). */
const longest = (run) => Math.min(LIMIT.game, 5 * 60e3 + (run.end / 30) * 4e3);
/** playRun in another process (`js`: a folder for the start and one for each of its parts), with none of this one's secrets, and stopped after `ms`, or at `until` → what it says, or { failed, late }. */
function playApart(run, js, dir, page, until = Infinity, ms = longest(run)) {
  const f = path.join(dir, 'run.json');
  fs.writeFileSync(f, JSON.stringify(run));
  return new Promise((done) => {
    const p = spawn(process.execPath, ['--max-old-space-size=3000', __filename, page ? '--page' : '--play', f, ...js], { detached: true, env: { PATH: process.env.PATH, HOME: dir, ...(process.env.CHROME ? { CHROME: process.env.CHROME } : {}) }, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '', late = false;
    const t = setTimeout(() => { late = true; try { process.kill(-p.pid, 'SIGKILL'); } catch (e) { p.kill('SIGKILL'); } }, Math.max(1, Math.min(ms, until - Date.now()))); // (and Chrome with it)
    p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { err = (err + d).slice(-600); });
    p.on('close', () => { clearTimeout(t); try { done(JSON.parse(out)); } catch (e) { done({ late, failed: late ? 'it took too long to play again' : 'it could not be played again: ' + (err.trim().split('\n').find((x) => /Error/.test(x)) || err.trim().split('\n').pop() || 'no word of why').slice(0, 200) }); } });
  });
}

/**
 * Recording `run`, looked at: { ok, note }, { ok: true, odd } (it came out in the game's own page only), { left, lost } (not for now),
 * { left, blind } (never by this check) or { slow } (`quick`: it takes longer than most, so it has its turn after the others).
 */
async function judge(run, js, dir, until, quick) {
  const r = await playApart(run, js, dir, false, until, quick ? Math.min(LIMIT.first, longest(run)) : longest(run)), v = r.failed ? null : verdict(run, r), over = () => Date.now() >= until;
  if (v && v.ok) return v;
  if (over()) return { ...LATE };
  if (quick && r.late && LIMIT.first < longest(run)) return { slow: true };
  if (!chrome()) return { left: `${v ? v.note : r.failed}, and there is no Chrome here to ask the game's own page`, lost: true };
  const r2 = await playApart(run, js, dir, true, until);
  if (!r2.failed) { const w = verdict(run, r2); return w.ok ? { ok: true, note: '', odd: v ? v.note : r.failed } : w; }
  if (over()) return { ...LATE };
  if (r2.late && longest(run) >= LIMIT.game) return { left: r2.failed, blind: true }; // (a very long game: perhaps an honest one)
  if (!r2.late) { // (is it Chrome, or this recording? Ten seconds of the same planet, with no orders)
    const c = await playApart({ ...run, parts: [], orders: [], hashes: [], end: 300 }, [js[0]], dir, true, until);
    if (over()) return { ...LATE };
    if (c.tick !== 300) return { left: `${v ? v.note : r.failed}, and the game's own page can't be asked (${c.failed})`, lost: true };
  }
  return { ok: false, note: v ? v.note : r2.failed };
}

/* ------------------------------------------------------------------ the game as it was */

const git = (env, ...a) => execFileSync('git', a, { cwd: ROOT, maxBuffer: 64 << 20, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'ignore'] });
/** What `f` gives, tried again a few times when it throws. */
async function again(f) {
  for (let k = 0; ; k++) { try { return await f(); } catch (e) { if (e.why || k >= WAITS.length) throw e; await sleep(WAITS[k]); } }
}
let asked = 0;
/** Main as it is now: the site may have been published again since this run began. (At most once a minute; it throws when git can't get it.) */
function renew() {
  if (Date.now() - asked < 60e3) return false;
  try { git({}, 'fetch', '--no-tags', 'origin', '+main:refs/remotes/origin/main'); } catch (e) { throw new Error('git could not get main'); }
  asked = Date.now();
  return true;
}
/**
 * The js/ of build `b` (a commit's short hash, as the site is stamped with), written out under `dir` with its index.html beside it,
 * whole or not at all: null if it's no commit of main, or not one after build `was`; it throws when git can't get it now (on
 * GitHub the files come over the network, when they're asked for).
 */
async function gameAt(b, dir, was) {
  if (!/^[0-9a-f]{7,12}$/.test(b)) return null;
  const no = (f) => { try { f(); return false; } catch (e) { if (e.status === 1 || e.status === 128) return true; throw e; } };
  let sha = '';
  const known = () => !no(() => { sha = String(git({}, 'rev-parse', '--verify', b + '^{commit}')).trim(); }) && !no(() => git({}, 'merge-base', '--is-ancestor', sha, 'origin/main'));
  if (!known() && !(await again(renew) && known())) return null;
  if (was && was !== b && no(() => git({}, 'merge-base', '--is-ancestor', was, b))) return null; // (a game goes on in a newer version than it began in, never an older one)
  const to = path.join(dir, b), part = to + '.part';
  if (!fs.existsSync(to)) {
    await again(() => {
      fs.rmSync(part, { recursive: true, force: true }); fs.mkdirSync(part, { recursive: true });
      try { git({ GIT_INDEX_FILE: path.join(dir, b + '.index') }, '--work-tree=' + part, 'checkout', '-f', sha, '--', 'js', 'index.html'); } catch (e) { throw new Error('git could not get the files of version ' + b); }
    });
    fs.renameSync(part, to);
  }
  return path.join(to, 'js');
}

/* ------------------------------------------------------------------ the server */

function relayUrl() {
  if (process.env.RELAY) return process.env.RELAY.replace(/\/+$/, '');
  return /RELAY_DEFAULT = 'wss:(\/\/[^']+)'/.exec(fs.readFileSync(path.join(ROOT, 'js/net.js'), 'utf8')).slice(1).map((u) => 'https:' + u)[0];
}
const SAID = { key: 'the server has another BOARDS_KEY', off: 'the server has no leaderboards, or no BOARDS_KEY, yet', none: 'there is no entry with that id (any more)', board: 'there is no such board', path: 'the server has no leaderboards yet' };
/** An admin call (relay/src/leaders.js) → its answer, or, for `run`, the recording. Tried again when it doesn't get through; what the server refuses throws, with its `why`. */
const ask = (o) => again(async () => {
  const r = await fetch(relayUrl() + '/leaders/admin', { method: 'POST', headers: { authorization: 'Bearer ' + (process.env.BOARDS_KEY || '').trim() }, body: JSON.stringify(o), signal: AbortSignal.timeout(60e3) });
  if (o.op === 'run' && r.ok) return JSON.parse(zlib.gunzipSync(Buffer.from(await r.arrayBuffer()), { maxOutputLength: 12 << 20 }));
  const a = await r.json().catch(() => ({ ok: false }));
  if (!a.ok) throw Object.assign(new Error(SAID[a.why] || `the server said: ${a.why || 'status ' + r.status}`), a.why && r.status < 500 && r.status !== 429 ? { why: a.why } : {});
  return a;
});

const say = (s) => { console.log(s); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, s + '\n'); };
const safe = (s) => String(s).replace(/[|<>`\\[\]\r\n]/g, ' '); // (a player's name in a table)
const named = !process.env.GITHUB_ACTIONS; // (names only on the owner's own computer)
const STATE = ['not checked yet', 'checked', 'set aside', 'waits for the check'];

/** One entry to check, on its own: what judge says of it, or null (it's gone: its player sent a better time, or left). */
async function look(e, at, dir, until, quick) {
  if (!e.run) return { left: 'its orders aren\'t kept any more (it was past the tenth place once)', blind: true };
  let run;
  try { run = await ask({ op: 'run', rid: e.rid }); } catch (x) {
    if (x.why === 'none') return null;
    if (/^Z_|^ERR_BUFFER/.test(x.code || '') || x instanceof SyntaxError) return { ok: false, note: 'its recording can\'t be opened' };
    throw x;
  }
  if (run.end !== e.t || run.board !== e.board) return { ok: false, note: 'the recording is of another time' };
  run.parts = e.parts || [];
  const js = [await at(e.build, dir)];
  if (!js[0]) return { left: `its version (${safe(e.build)}) isn't one that was published`, lost: true };
  for (const q of run.parts) js.push(await at(q[2], dir, js.length > 1 ? run.parts[js.length - 2][2] : e.build));
  if (js.includes(null)) return { ok: false, note: 'it was taken up again by a version that wasn\'t published after it began' };
  return judge(run, js, dir, until, quick);
}

/**
 * The check. `at` gives the game a build was (the tests have their own). → how many were checked, set aside, left as they were; of
 * those, how many for something that went wrong or for want of time (lost) and how many it can never check (blind); and how many
 * came out in the game's own page alone (odd).
 */
async function check(at = gameAt, best = BEST) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'boards-')), until = Date.now() + LIMIT.all, done = [], tried = new Set(), slow = new Set();
  let stopped = '', rows = [];
  try {
    // (one set aside brings the next into the best few: asked again until nothing new comes. Every one has a short turn first, and
    // those that take longer have theirs after all the others: a few of them can't keep the check from the rest, run after run)
    for (let more = true; more && Date.now() < until;) {
      more = false;
      try { ({ rows } = await ask({ op: 'todo', n: best })); } catch (x) { if (!tried.size) throw x; stopped = x.message; break; }
      const fresh = rows.filter((e) => !tried.has(e.rid)), turn = fresh.length ? fresh : rows.filter((e) => slow.has(e.rid)).slice(0, 1);
      for (const e of turn) {
        if (Date.now() > until) break;
        const quick = !slow.delete(e.rid);
        tried.add(e.rid); more = true;
        // (whatever goes wrong with one, the others have their turn)
        let v;
        try {
          v = await look(e, at, dir, until, quick);
          if (v && v.slow) { slow.add(e.rid); continue; }
          if (v && !v.left) await ask({ op: v.ok ? 'checked' : 'aside', rid: e.rid });
        } catch (x) { v = x.why === 'none' ? null : { left: 'something went wrong: ' + x.message, lost: true }; }
        if (!v) continue;
        done.push({ e, v });
        console.log(`${e.board} ${clock(e.t)} ${v.left ? 'left: ' + v.left : v.ok ? 'checked' + (v.odd ? ', in the page only: ' + v.odd : '') : 'set aside: ' + v.note}`);
      }
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); }
  for (const e of rows) if (!tried.has(e.rid) || slow.has(e.rid)) done.push({ e, v: LATE });
  const many = (f) => done.filter((x) => f(x.v)).length, n = { checked: many((v) => v.ok), aside: many((v) => v.ok === false), left: many((v) => v.left), lost: many((v) => v.lost) + +!!stopped, blind: many((v) => v.blind), odd: many((v) => v.odd) };
  say('### Leaderboards: the check\n');
  if (!done.length) say('Nothing new to check.');
  else {
    say('| Board | Place | Time | Result | Id |\n| --- | --- | --- | --- | --- |');
    for (const { e, v } of done) say(`| ${e.board} | ${e.place || 'waiting'} | ${clock(e.t)} | ${v.left ? 'not checked: ' + safe(v.left) : v.ok ? 'checked' : 'set aside: ' + safe(v.note)} | ${e.rid} |`);
  }
  if (n.lost) say(`\n**Not everything could be checked${stopped ? ` (${safe(stopped)})` : ''}. What wasn't stays as it was, and the next run tries again.**`);
  if (n.blind) say(`\n**${n.blind} of the best times can't be checked by this at all (the table says why), so ${n.blind === 1 ? 'it stands' : 'they stand'} until you decide. A time whose orders aren't kept was past the tenth place once, and the better ones have gone since: that can happen to an honest time, and it's also how somebody could hide a false one. Take it off with: remove, and its id. Or let it stay, as checked, with: back, and its id. Until then every run fails like this one.**`);
  if (n.odd) say(`\n**${n.odd} came out in the game's own page, but not in this check's own way of playing (${safe(done.find((x) => x.v.odd).v.odd)}). They count as checked. tools/boards-check.js needs mending: most likely a file is missing in its MODULES.**`);
  if (n.aside >= 4 && n.aside > 2 * n.checked) { n.many = 1; say(`\n**${n.aside} times were set aside and ${n.checked} came out. Somebody is sending false times, or the game records its orders wrongly since its last version: have a look. An entry goes back on the board with: back, and its id.**`); }
  return n;
}

/** today, yesterday, week, lastweek, or a board's own name. */
function boardName(s, now = Date.now()) {
  const day = (t) => new Date(t).toISOString().slice(0, 10), mon = (t) => day(t - ((new Date(t).getUTCDay() + 6) % 7) * 864e5);
  return { today: 'd:' + day(now), yesterday: 'd:' + day(now - 864e5), week: 'w:' + mon(now), lastweek: 'w:' + mon(now - 7 * 864e5) }[String(s || 'today').replace(/[\s-]/g, '').toLowerCase()] || String(s);
}

async function main([op, a, b, ...more]) {
  if (op === '--play' || op === '--page') { process.stdout.write(JSON.stringify(playRun(JSON.parse(fs.readFileSync(a, 'utf8')), [b, ...more], '', op === '--page'))); return; }
  if (!process.env.BOARDS_KEY) { say('The leaderboards\' key isn\'t set up yet: add the BOARDS_KEY secret (see the top of .github/workflows/relay.yml). Nothing was done.'); return; }
  if (!op || op === 'check') { const n = await check(); if (n.lost || n.blind || n.odd || n.many) process.exitCode = 1; return; }
  if (op === 'list') {
    const id = boardName(a), rows = (await ask({ op: 'list', board: id, n: +b || 100, names: named })).rows;
    say(`### ${id}\n`);
    say(rows.length ? `| Place |${named ? ' Name | Sent (UTC) |' : ''} Time | | Id |\n| --- |${named ? ' --- | --- |' : ''} --- | --- | --- |\n` + rows.map((e) => `| ${e.place || '-'} |${named ? ` ${safe(e.name)} | ${new Date(e.at).toISOString().slice(0, 16).replace('T', ' ')} |` : ''} ${clock(e.t)} | ${STATE[e.state]} | ${e.rid} |`).join('\n') : 'Nobody is on it.');
    return;
  }
  if (op === 'offs') { const r = (await ask({ op: 'offs' })).rows; say(r.length ? 'Kept off the boards (let one back with: on, and its number):\n\n' + r.map((x) => `- number ${x.n}, since ${new Date(x.used).toISOString().slice(0, 10)}`).join('\n') : 'Nobody is kept off the boards.'); return; }
  if (!['remove', 'aside', 'back', 'off', 'on'].includes(op) || !a) throw new Error('what to do isn\'t clear: see the top of tools/boards-check.js');
  if (op !== 'on' && !/^[0-9a-f]{32}$/.test(a)) { // (a board and a place on it, as the board in the game shows it)
    const e = (await ask({ op: 'list', board: boardName(a), n: +b || 1 })).rows.find((x) => x.place === +b);
    if (!e) throw new Error('there is nobody at that place');
    say(`${boardName(a)}, place ${b}: ${clock(e.t)}, id ${e.rid}.`);
    a = e.rid;
  }
  await ask(op === 'on' ? { op, n: a } : { op, rid: a });
  say({ remove: 'That entry is off its board.', aside: 'That entry is set aside.', back: 'That entry is back on its board, as checked.', off: 'Its player is off every board and kept off; their name and times are deleted.', on: 'They can join again.' }[op]);
}

if (require.main === module) main(process.argv.slice(2)).catch((e) => { console.error(e.message || e); process.exit(1); });
module.exports = { playRun, verdict, judge, check, gameAt, boardName, clock, chrome, MODULES, WAITS, LIMIT };

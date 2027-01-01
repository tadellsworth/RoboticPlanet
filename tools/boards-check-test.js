// The leaderboards' check (tools/boards-check.js): a Daily is played headless for two minutes with some orders and won (declared
// won: this isn't a test of winning), and then
//  0. (first) the check loads every file the game's steps use (MODULES);
//  1. its recording, played again from its orders, is the same game and won at the same tick, here and in the game's own page;
//     saved and taken up again on the way too, by the same version and by a newer one with another rule;
//  2. a time typed lower, an order changed, one left out, a game never won: none of them comes out;
//  3. a version's files come from git whole, or not at all;
//  4. against the relay's own code (relay/test/objects.mjs): the honest time gets its mark, the false one goes off the board
//     and the next comes up, a time of an unknown version is left; any number of false times go; a fault of the check's own
//     costs nobody their time; whatever goes wrong with one (a call lost, a better time sent meanwhile, a recording that can't
//     be opened, one that takes hours), the others have their turn; and what can't be checked at all is said, and fails the run.
// Run: node tools/boards-check-test.js [part]   (play: 1 and 2, git: 3, round and faults: the two halves of 4; all of them without a word.
//      Node 22.13+, git, Chrome or Chromium; about three minutes; port 8807, or BOARDS_PORT)
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { playRun, verdict, judge, check, gameAt, boardName, chrome, MODULES, WAITS, LIMIT } = require('./boards-check.js');

const JS = path.join(__dirname, '..', 'js'), PORT = +process.env.BOARDS_PORT || 8807;
const PART = process.argv[2] || '', part = (p) => !PART || PART === p;
let fails = 0;
const ok = (name, is, x) => { console.log((is ? 'PASS ' : 'FAIL ') + name + (is || x === undefined ? '' : '  ' + JSON.stringify(x))); if (!is) fails++; };

/* Files the check does without though one of its own calls something of theirs: they draw, speak or belong to a mode no board has. */
const DRAWS = ['audio', 'blueprint', 'caldera-ui', 'caves-ui', 'contingency', 'contingency-battle', 'contingency-units', 'contingency-mp-play', 'contingency-mp-ui', 'coop', 'daynight', 'forest-orders-ui', 'fx', 'goals', 'input', 'land-look', 'leaders', 'lockstep', 'main', 'mpui', 'nature', 'net', 'qol',
  'reedcane', 'render', 'scenarios', 'skies-draw', 'ui', 'wildlife', 'colorblind', 'murmur-voices', 'rematch', 'skins', 'buildsite-ui', 'fog-ui'];
{
  const read = (f) => fs.readFileSync(path.join(JS, f + '.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/[^\n]*/g, '$1'), fns = (s) => [...s.matchAll(/^(?:async )?function\*? (\w+)/gm)].map((m) => m[1]);
  const src = MODULES.map(read).join('\n'), mine = new Set(fns(src)), odd = [];
  for (const f of fs.readdirSync(JS).map((x) => x.slice(0, -3))) {
    const used = MODULES.includes(f) || DRAWS.includes(f) ? [] : fns(read(f)).filter((n) => !mine.has(n) && new RegExp(`typeof ${n} === 'function'|(?<![.\\w$])${n}\\(`).test(src));
    if (used.length) odd.push(`js/${f}.js (${used.slice(0, 4).join(', ')})`);
  }
  ok('every file the game\'s steps use is loaded to play one again: a new one goes in MODULES in tools/boards-check.js (or, if it only draws, in DRAWS here)', !odd.length, odd);
  const page = [...fs.readFileSync(path.join(JS, '../index.html'), 'utf8').matchAll(/<script src="js\/([\w-]+)\.js"/g)].map((m) => m[1]).filter((f) => MODULES.includes(f));
  ok('...in the order the page loads them', page.join() === MODULES.join(), page);
}

/** This version of the game in a folder of its own (as gameAt gives one: its js/, the page beside it), with `more` at the end of some of its files. */
const copy = (more = {}) => {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'boards-js-')), 'js');
  fs.mkdirSync(dir);
  for (const f of fs.readdirSync(JS)) if (f.endsWith('.js')) fs.copyFileSync(path.join(JS, f), path.join(dir, f));
  fs.copyFileSync(path.join(JS, '../index.html'), path.join(dir, '../index.html'));
  for (const f in more) fs.appendFileSync(path.join(dir, f), more[f]);
  return dir;
};
const gone = (dir) => fs.rmSync(path.dirname(dir), { recursive: true, force: true });

(async () => {
  WAITS.splice(0, 3, 1, 1, 1);
  const day = new Date().toISOString().slice(0, 10), board = 'd:' + day, END = 140 * 30;
  // Its orders: something built every ten seconds, near the Lander, where there's room for it (found as it's played the first time).
  const build = `if (S.tick % 300 === 5) {
    const L = getE(S.players[0].lander), type = ['depot', 'charger', 'barracks', 'fab'][(S.tick / 300 | 0) % 4];
    seek: for (let d = 3; d < 12; d++) for (let x = -d; x <= d; x++) for (const y of [-d, d]) if (applyOrder(0, 'place', [type, L.x + x, L.y + y]).ok) { O.push([S.tick, 0, 'place', [type, L.x + x, L.y + y]]); i++; break seek; }
  }`;
  const base = { v: 1, board, stamp: '', build: 'abc1234', scars: 'full', end: END, orders: [], hashes: [1800, 3600].map((t) => [t, 0]) };
  // (declared won: the test's own hand on the game, in the recording's play and in each play after it)
  const won = `if (S.tick === ${END - 1}) { const step = simStep; simStep = (dt) => { step(dt); S.winner = 0; simStep = step; }; }`;
  let t0 = Date.now();
  const first = playRun({ ...base, all: true }, JS, build + won), orders = base.orders = first.orders;
  base.hashes = first.hashes;
  ok(`the game: ${orders.length} orders, won at tick ${first.tick} (${Math.round((Date.now() - t0) / 1000)} s here)`, orders.length > 4 && first.winner === 0 && first.tick === END && first.hashes.length === 2 && new Set(first.hashes.map((h) => h[1])).size === 2, first);
  // Saved at 1:30 and taken up again; and by a newer version, one where Workers move faster from then on.
  const dir2 = copy({ 'weekly.js': '\n;BOTS.worker.speed *= 1.5;\n' }), n90 = orders.filter((o) => o[0] < 2700).length;
  if (part('play')) {
  ok('played again: the same game, the same tick', verdict(base, playRun(base, JS, won)).ok);
  t0 = Date.now();
  const dir1 = copy(), paged = playRun(base, dir1, won, true);
  ok(`...and in the game's own page, in Chrome (${Math.round((Date.now() - t0) / 1000)} s)`, !!chrome() && verdict(base, paged).ok && JSON.stringify(paged.hashes) === JSON.stringify(base.hashes), paged);
  const again = { ...base, parts: [[n90, 2700, 'abc1234']] };
  let x = playRun(again, [JS, JS], won);
  ok('saved and taken up again by the same version: the same game', verdict(again, x).ok, x);
  const two = playRun({ ...base, orders: [], parts: [[0, 2700, 'new5678']], all: true }, [JS, dir2], build + won), mixed = { ...base, orders: two.orders, hashes: two.hashes, parts: [[two.orders.filter((o) => o[0] < 2700).length, 2700, 'new5678']] };
  x = playRun(mixed, [JS, dir2], won);
  ok('...by a newer version with another rule: comes out in the two of them, and in neither alone', verdict(mixed, x).ok && JSON.stringify(two.hashes[0]) === JSON.stringify(base.hashes[0]) && JSON.stringify(two.hashes[1]) !== JSON.stringify(base.hashes[1]) &&
    !verdict(mixed, playRun(mixed, [JS, JS], won)).ok && !verdict(mixed, playRun(mixed, [dir2, dir2], won)).ok, [x, two.hashes, base.hashes]);
  ok('...in the two versions\' pages too', verdict(mixed, playRun(mixed, [dir1, dir2], won, true)).ok);
  const wrong = { ...again, parts: [[n90 + 1, 2700, 'abc1234']] };
  ok('...with an order too many before the save: not the same game', /^not the same game/.test(verdict(wrong, playRun(wrong, [JS, JS], won)).note));
  const low = { ...base, end: 3000, orders: orders.filter((o) => o[0] <= 3000), hashes: base.hashes.slice(0, 1) };
  ok('a time typed lower: not won by then', /^not won by 1:40/.test(verdict(low, playRun(low, JS, won)).note));
  const other = { ...base, orders: orders.map((o, i) => (i ? o : [o[0], 0, 'place', ['barracks', ...o[3].slice(1)]])) }, less = { ...base, orders: orders.slice(0, 4).concat(orders.slice(5)) };
  const a = verdict(other, playRun(other, JS, won)), b = verdict(less, playRun(less, JS, won));
  ok('another building in the first one\'s place, or one left out: not the same game', /^not the same game/.test(a.note) && /^not the same game/.test(b.note), [a, b]);
  ok('never won', /^not won by 2:20/.test(verdict(base, playRun(base, JS)).note));
  ok('a board by its everyday name', boardName('this', 0) === 'this' && boardName('today', Date.parse('2026-12-23T05:00Z')) === 'd:2026-12-23' && boardName('Last week', Date.parse('2026-12-27T23:00Z')) === 'w:2026-12-14' && boardName('week', Date.parse('2026-12-27T23:00Z')) === 'w:2026-12-21');
  gone(dir1);
  }

  /* A version as git has it: whole, or not at all. */
  if (part('git')) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'boards-git-')), git = (...q) => String(execFileSync('git', q, { cwd: path.join(__dirname, '..') })).trim(), PATH = process.env.PATH, GIT = String(execFileSync('sh', ['-c', 'command -v git'])).trim();
    ok('...a version that isn\'t one of main\'s: none', await gameAt('0123456', tmp) === null && await gameAt('zzz', tmp) === null);
    const b = git('rev-parse', '--short=8', 'origin/main'), all = git('ls-tree', '--name-only', 'origin/main:js').split('\n').join();
    // (a git that loses its connection the first `n` times it's asked for files, one of them on the disk already)
    fs.mkdirSync(path.join(tmp, 'bin'));
    const shim = (n) => { fs.writeFileSync(path.join(tmp, 'left'), String(n)); fs.writeFileSync(path.join(tmp, 'bin/git'), `#!/bin/sh
case "$*" in *checkout*) n=$(cat ${tmp}/left); if [ "$n" -gt 0 ]; then echo $((n - 1)) > ${tmp}/left; for a in "$@"; do case "$a" in --work-tree=*) mkdir -p "\${a#--work-tree=}/js"; echo 1 > "\${a#--work-tree=}/js/util.js";; esac; done; echo "fatal: Connection reset by peer" >&2; exit 128; fi;; esac
exec ${GIT} "$@"
`, { mode: 0o755 }); process.env.PATH = path.join(tmp, 'bin') + ':' + PATH; };
    shim(9);
    const out = await gameAt(b, path.join(tmp, 'a')).then((d) => d, (e) => e.message);
    ok('a version whose files don\'t come: an error, never a game with files missing', /^git could not get/.test(out) && !fs.existsSync(path.join(tmp, 'a', b)), out);
    shim(2);
    const at = await gameAt(b, path.join(tmp, 'b'));
    ok('...that come at the third try: every one of them, and the page', !!at && fs.readdirSync(at).join() === all && fs.existsSync(path.join(at, '../index.html')));
    process.env.PATH = PATH;
    ok('...one older than the version it was begun in: none', await gameAt(b, tmp, '0123456') === null);
    // Published while the check was running: main is asked for again before a version is called unknown.
    const src = path.join(tmp, 'src'), own = path.join(tmp, 'own'), at2 = (d, ...q) => String(execFileSync('git', ['-c', 'user.name=x', '-c', 'user.email=x@example.com', ...q], { cwd: d, stdio: ['ignore', 'pipe', 'ignore'] })).trim();
    fs.mkdirSync(path.join(src, 'js'), { recursive: true }); fs.mkdirSync(path.join(src, 'tools'));
    fs.copyFileSync(path.join(__dirname, 'boards-check.js'), path.join(src, 'tools/boards-check.js')); fs.writeFileSync(path.join(src, 'js/util.js'), '1'); fs.writeFileSync(path.join(src, 'index.html'), 'x');
    at2(src, 'init', '-q', '-b', 'main'); at2(src, 'add', '.'); at2(src, 'commit', '-qm', 'one'); at2(tmp, 'clone', '-q', src, own);
    fs.writeFileSync(path.join(src, 'js/util.js'), '2'); at2(src, 'commit', '-qam', 'two');
    const later = require(path.join(own, 'tools/boards-check.js')), two = await later.gameAt(at2(src, 'rev-parse', '--short=7', 'HEAD'), path.join(tmp, 'c'), at2(src, 'rev-parse', '--short=7', 'HEAD~1'));
    ok('a version published while the check was running is found', !!two && fs.readFileSync(path.join(two, 'util.js'), 'utf8') === '2', two);
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  /* The whole round, against the relay's code. The version they were "played in" is this one with the win built in. */
  const R = await import('../relay/test/objects.mjs'), env = R.objects(), relay = await R.serve(env, PORT), real = globalThis.fetch, clock = Date.now;
  // (each call to the check's side of the server goes through `trouble` first: the tests' own)
  let trouble = () => {};
  globalThis.fetch = async (u, o) => {
    if (String(u).startsWith('https://terrafall.app/')) return new Response('', { status: 404 });
    if (String(u).endsWith('/leaders/admin')) { const r = await trouble(JSON.parse(o.body)); if (r) return r; }
    return real(u, o);
  };
  const winAt = `\n;{ const step = simStep; simStep = (dt) => { step(dt); if (S.tick === ${END}) S.winner = 0; }; }\n`, dir = copy({ 'weekly.js': winAt }), at = async (b2) => (b2 === 'abc1234' ? dir : null);
  process.env.RELAY = relay.url; process.env.BOARDS_KEY = env.BOARDS_KEY;
  const call = async (p, body, token) => (await (await real(relay.url + '/leaders' + p, { method: body === undefined ? 'GET' : 'POST', headers: { origin: 'http://localhost', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body })).json());
  const admin = async (o) => (await real(relay.url + '/leaders/admin', { method: 'POST', headers: { authorization: 'Bearer ' + env.BOARDS_KEY }, body: JSON.stringify(o) })).json();
  const rows = async (name) => { const l = (await admin({ op: 'list', board, names: true })).rows; return name ? l.find((q) => q.name === name) || { gone: true } : l; };
  const said = async () => (await rows()).map((q) => [q.name, q.place, q.state].join()).join(' ');
  const toks = {};
  const send = async (name, run, build = 'abc1234') => {
    if (!toks[name]) { toks[name] = await R.person(env, 500 + Object.keys(toks).length); await call('/join', JSON.stringify({ name }), toks[name]); }
    const s = await call('/start', JSON.stringify({ board, build }));
    Date.now = () => clock() + 1800e3;
    const r = await call('/finish', R.packed({ ...run, stamp: s.stamp, build }), toks[name]);
    Date.now = clock;
    if (!r.ok) ok('sent ' + name, false, r);
    return r;
  };
  const upTo = (t) => ({ ...base, end: t, orders: orders.filter((o) => o[0] <= t) }); // (the same game, "won" sooner: false)
  let got;
  if (part('round')) {
  await send('Honest', base);
  await send('Typed', upTo(3900));
  await send('Elsewhere', upTo(4000), 'zzz');
  got = await check(at);
  const seen = await call(`?b=${board}&fresh=1`);
  ok('one checked, one set aside, one left, and the run says so', got.checked === 1 && got.aside === 1 && got.left === 1 && got.lost === 1 && !got.blind && !got.odd && !got.many, got);
  ok('the board: the false time is off it, the honest one has its mark', await said() === 'Elsewhere,1,0 Honest,2,1 Typed,0,2', await said());
  ok('...for its readers too', seen.boards[board].n === 2 && seen.boards[board].top[1].c === 1, seen.boards[board]);
  ok('a second time there is nothing new but the one it can\'t play', JSON.stringify(await check(at)) === JSON.stringify({ checked: 0, aside: 0, left: 1, lost: 1, blind: 0, odd: 0 }));
  await admin({ op: 'remove', rid: (await rows('Elsewhere')).rid });
  ok('...and with that one off, nothing', JSON.stringify(await check(at)) === JSON.stringify({ checked: 0, aside: 0, left: 0, lost: 0, blind: 0, odd: 0 }));

  // Many false times at once: every one goes, and the owner is told to look.
  for (let i = 0; i < 5; i++) await send('Many' + i, { ...upTo(3700 + i), hashes: [[1800, 5 + i], [3600, 6]] });
  got = await check(at);
  ok('five false times at once: all set aside', got.aside === 5 && got.many === 1 && !got.lost && await said() === 'Honest,1,1 ' + [0, 1, 2, 3, 4].map((i) => `Many${i},0,2`).join(' ') + ' Typed,0,2', [got, await said()]);
  // Sent again by the same: nobody sees it before it's checked.
  const re = await send('Typed', upTo(3890));
  ok('...one of them sent again waits for the check, and goes again', re.waits === 1 && (await check(at)).aside === 1 && (await rows('Typed')).state === 2, re);

  // Taken up again by a version that can't have been: set aside, whatever it plays like.
  await send('Backwards', { ...upTo(3910), parts: [[n90, 2700, 'fedcba9']] });
  got = await check(at);
  ok('a game taken up again by a version nobody published is set aside', got.aside === 1 && !got.lost, got);
  // Taken up again by this one, honestly: the check is told where.
  await send('Evenings', { ...base, parts: [[n90, 2700, 'abc1234']] });
  got = await check(at);
  ok('a game saved and taken up again is checked', got.checked === 1 && !got.aside && !got.lost, got);

  // Ten false times push the orders of every other off the board, and leave: what stands can't be checked, and the owner is told.
  await send('Late', { ...base, end: END + 1 }); // (honest or not: nobody can say)
  for (let i = 0; i < 10; i++) await send('Wave' + i, upTo(3600 + i));
  for (let i = 0; i < 10; i++) await call('/leave', '{}', toks['Wave' + i]);
  got = await check(at);
  ok('times whose orders are gone: left, and the run fails', got.blind === 1 && got.left === 1 && !got.lost && !got.checked && !got.aside, [got, await said()]);
  await admin({ op: 'back', rid: (await rows('Late')).rid });
  ok('...until the owner says they stay', JSON.stringify(await check(at)) === JSON.stringify({ checked: 0, aside: 0, left: 0, lost: 0, blind: 0, odd: 0 }));
  for (const q of await rows()) await admin({ op: 'remove', rid: q.rid }); // (the next part begins with an empty board, as when it's run alone)
  }
  if (part('faults')) {
  // A fault of the check's own: a file of the game that it doesn't know. The game's page has it, and there the honest time comes out.
  const more = copy({ 'weekly.js': winAt }), page = path.join(more, '../index.html');
  fs.writeFileSync(path.join(more, 'newer.js'), '\n;BOTS.worker.speed *= 1.5;\n');
  fs.writeFileSync(page, fs.readFileSync(page, 'utf8').replace('<script src="js/polish3.js">', '<script src="js/newer.js"></script><script src="js/polish3.js">'));
  const fast = playRun({ ...base, orders: [], all: true }, dir2, build + won), newer = { ...base, orders: fast.orders, hashes: fast.hashes };
  await send('Newer', newer);
  got = await check(async () => more);
  ok('a file of the game the check forgot: the time counts, set aside is nobody, and it says so', got.odd === 1 && got.checked === 1 && got.aside === 0 && (await rows('Newer')).state === 1, got);
  // Without Chrome there's nothing to ask: left as it is, and said.
  await send('Newer2', newer);
  const P = process.env.PATH; process.env.PATH = ''; process.env.CHROME = '';
  got = await check(async () => more);
  process.env.PATH = P; delete process.env.CHROME;
  ok('...nor is anybody without Chrome: left, and the run fails', got.lost === 1 && got.left === 1 && got.aside === 0 && (await rows('Newer2')).state === 0, got);
  gone(more);
  await admin({ op: 'remove', rid: (await rows('Newer2')).rid });

  // Whatever goes wrong with one, the others have their turn.
  for (const [name, t] of [['Better', 3801], ['Leaver', 3802], ['Lost', 3803], ['Torn', 3804]]) await send(name, { ...upTo(t), hashes: [[1800, 5], [3600, 6]] });
  await send('Honest2', base);
  const id = {};
  for (const q of await rows()) id[q.name] = q.rid;
  env.LEADERS.objs.get('leaders').state.db.prepare('UPDATE runs SET b = ? WHERE rid = ?').run(Buffer.from('not a recording'), id.Torn);
  let drops = 0, met = {};
  trouble = async (o) => {
    if (o.op === 'todo' && !drops++) throw new TypeError('fetch failed'); // (once)
    if (o.op === 'todo' && drops++ === 2) return new Response('busy', { status: 503 });
    if (o.rid === id.Lost) throw new TypeError('fetch failed'); // (never gets through)
    if (o.op === 'aside' && o.rid === id.Better && !met.b) { met.b = 1; await send('Better', { ...upTo(3790), hashes: [[1800, 5], [3600, 6]] }); }
    if (o.op === 'run' && o.rid === id.Leaver && !met.l) { met.l = 1; await call('/leave', '{}', toks.Leaver); }
  };
  got = await check(at, 6);
  trouble = () => {};
  ok('a call lost, a better time sent meanwhile, somebody gone, a recording torn: the rest is checked, and only the lost one is left',
    met.b === 1 && met.l === 1 && got.lost === 1 && got.left === 1 && got.checked === 1 && got.aside === 2 && (await rows('Honest2')).state === 1 && (await rows('Torn')).state === 2 && (await rows('Lost')).state === 0 && (await rows('Better')).state === 2 && (await rows('Leaver')).gone, [got, await said()]);
  got = await check(at, 6);
  ok('...and has its turn at the next check', got.aside === 1 && !got.lost && (await rows('Lost')).state === 2, got);

  // Two that take for ever, on the board's first places: the honest one behind them is checked, they are left, and it's said.
  const stuck = copy({ 'weekly.js': `${winAt};{ const step = simStep; simStep = (dt) => { while (S.tick === 3000 && S.run2) {} step(dt); }; const n2 = newGame; newGame = (o) => { n2(o); S.run2 = o.scars === 'light'; }; }\n` }), was2 = { ...LIMIT };
  for (let i = 0; i < 2; i++) await send('Stuck' + i, { ...upTo(3810 + i), scars: 'light', hashes: [[3700, 5]] });
  await send('Behind', base);
  Object.assign(LIMIT, { first: 25e3, game: 30e3 });
  got = await check(async () => stuck, 6);
  ok('two that never end, ahead of an honest time: it is checked, and they are left and said', got.checked === 1 && got.blind === 2 && got.left === 2 && !got.lost && !got.aside && (await rows('Behind')).state === 1, [got, await said()]);
  Object.assign(LIMIT, { first: 25e3, game: 600e3, all: 80e3 });
  await send('Behind2', base);
  const t1 = Date.now();
  got = await check(async () => stuck, 6);
  ok('no time for all of them: what wasn\'t looked at is said, and the check ends when it should', got.checked === 1 && got.left === 2 && got.lost === 2 && !got.blind && !got.aside && Date.now() - t1 < 120e3, [got, Date.now() - t1]);
  Object.assign(LIMIT, was2);
  gone(stuck);

  // A recording the game can't be played by, and a page that can't be played by at all.
  const bad = copy({ 'weekly.js': '\n;{ const step = simStep; simStep = (dt) => { if (S.tick > 600) throw new Error(\'no more\'); step(dt); }; }\n' }), none = copy({ 'weekly.js': '\n;simStep = () => { throw new Error(\'no more\'); };\n' }), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'boards-judge-'));
  const j1 = await judge(base, [bad], tmp), j2 = await judge(base, [none], tmp);
  ok('a recording that stops the game: set aside; a game that never plays: left, and said', j1.ok === false && /no more/.test(j1.note) && !!j2.left && j2.lost === true, [j1, j2]);
  for (const d of [bad, none]) gone(d);
  fs.rmSync(tmp, { recursive: true, force: true });
  }
  relay.close();
  for (const d of [dir, dir2]) gone(d);
  console.log(fails ? `${fails} failed` : 'all passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

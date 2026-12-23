// The leaderboards' check (tools/boards-check.js): a Daily is played headless for two minutes with some orders and won (declared
// won: this isn't a test of winning), and then
//  0. (first) the check loads every file the game's steps use (MODULES);
//  1. its recording, played again from its orders, is the same game and won at the same tick; saved and taken up again on the
//     way too, by the same version and by a newer one with another rule;
//  2. a time typed lower, an order changed, one left out, a game never won: none of them comes out;
//  3. against the relay's own code (relay/test/objects.mjs): the honest time gets its mark, the false one goes off the board
//     and the next comes up, a time of an unknown version is left; and a check where nothing comes out sets nobody aside.
// Run: node tools/boards-check-test.js   (Node 22.13+; about a minute; port 8807, or BOARDS_PORT)
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { playRun, verdict, check, boardName, MODULES } = require('./boards-check.js');

const JS = path.join(__dirname, '..', 'js'), PORT = +process.env.BOARDS_PORT || 8807;
let fails = 0;
const ok = (name, is, x) => { console.log((is ? 'PASS ' : 'FAIL ') + name + (is || x === undefined ? '' : '  ' + JSON.stringify(x))); if (!is) fails++; };

/* Files the check does without though one of its own calls something of theirs: they draw, speak or belong to a mode no board has. */
const DRAWS = ['audio', 'blueprint', 'caves-ui', 'contingency', 'contingency-battle', 'contingency-units', 'contingency-mp-play', 'contingency-mp-ui', 'coop', 'daynight', 'forest-orders-ui', 'fx', 'goals', 'input', 'lockstep', 'main', 'mpui', 'net', 'qol',
  'render', 'scenarios', 'skies-draw', 'ui'];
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

(async () => {
  const day = new Date().toISOString().slice(0, 10), board = 'd:' + day, END = 200 * 30;
  // Its orders: something built every ten seconds, near the Lander, where there's room for it (found as it's played the first time).
  const build = `if (S.tick % 300 === 5) {
    const L = getE(S.players[0].lander), type = ['depot', 'charger', 'barracks', 'fab'][(S.tick / 300 | 0) % 4];
    seek: for (let d = 3; d < 12; d++) for (let x = -d; x <= d; x++) for (const y of [-d, d]) if (applyOrder(0, 'place', [type, L.x + x, L.y + y]).ok) { O.push([S.tick, 0, 'place', [type, L.x + x, L.y + y]]); i++; break seek; }
  }`;
  const base = { v: 1, board, stamp: '', build: 'abc1234', scars: 'full', end: END, orders: [], hashes: [1800, 3600, 5400].map((t) => [t, 0]) };
  // (declared won: the test's own hand on the game, in the recording's play and in each play after it)
  const won = `if (S.tick === ${END - 1}) { const step = simStep; simStep = (dt) => { step(dt); S.winner = 0; simStep = step; }; }`;
  let t0 = Date.now();
  const first = playRun({ ...base, all: true }, JS, build + won), orders = base.orders = first.orders;
  base.hashes = first.hashes;
  ok(`the game: ${orders.length} orders, won at tick ${first.tick} (${Math.round((Date.now() - t0) / 1000)} s here)`, orders.length > 4 && first.winner === 0 && first.tick === END && first.hashes.length === 3 && new Set(first.hashes.map((h) => h[1])).size === 3, first);
  ok('played again: the same game, the same tick', verdict(base, playRun(base, JS, won)).ok);
  // Saved at 1:30 and taken up again; and by a newer version, one where Workers build twice as fast from then on.
  const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'boards-new-'));
  for (const f of fs.readdirSync(JS)) if (f.endsWith('.js')) fs.copyFileSync(path.join(JS, f), path.join(dir2, f));
  fs.appendFileSync(path.join(dir2, 'weekly.js'), '\n;BOTS.worker.speed *= 1.5;\n');
  const n90 = orders.filter((o) => o[0] < 2700).length, again = { ...base, parts: [[n90, 2700, 'abc1234']] };
  let x = playRun(again, [JS, JS], won);
  ok('saved and taken up again by the same version: the same game', verdict(again, x).ok, x);
  const two = playRun({ ...base, orders: [], parts: [[0, 2700, 'new5678']], all: true }, [JS, dir2], build + won), mixed = { ...base, orders: two.orders, hashes: two.hashes, parts: [[two.orders.filter((o) => o[0] < 2700).length, 2700, 'new5678']] };
  x = playRun(mixed, [JS, dir2], won);
  ok('...by a newer version with another rule: comes out in the two of them, and in neither alone', verdict(mixed, x).ok && JSON.stringify(two.hashes[0]) === JSON.stringify(base.hashes[0]) && JSON.stringify(two.hashes[1]) !== JSON.stringify(base.hashes[1]) &&
    !verdict(mixed, playRun(mixed, [JS, JS], won)).ok && !verdict(mixed, playRun(mixed, [dir2, dir2], won)).ok, [x, two.hashes, base.hashes]);
  const wrong = { ...again, parts: [[n90 + 1, 2700, 'abc1234']] };
  ok('...with an order too many before the save: not the same game', /^not the same game/.test(verdict(wrong, playRun(wrong, [JS, JS], won)).note));
  const low = { ...base, end: 3000, orders: orders.filter((o) => o[0] <= 3000), hashes: base.hashes.slice(0, 1) };
  ok('a time typed lower: not won by then', /^not won by 1:40/.test(verdict(low, playRun(low, JS, won)).note));
  const other = { ...base, orders: orders.map((o, i) => (i ? o : [o[0], 0, 'place', ['barracks', ...o[3].slice(1)]])) }, less = { ...base, orders: orders.slice(0, 4).concat(orders.slice(5)) };
  const a = verdict(other, playRun(other, JS, won)), b = verdict(less, playRun(less, JS, won));
  ok('another building in the first one\'s place, or one left out: not the same game', /^not the same game/.test(a.note) && /^not the same game/.test(b.note), [a, b]);
  ok('never won', /^not won by 3:20/.test(verdict(base, playRun(base, JS)).note));
  ok('a board by its everyday name', boardName('this', 0) === 'this' && boardName('today', Date.parse('2026-12-23T05:00Z')) === 'd:2026-12-23' && boardName('Last week', Date.parse('2026-12-27T23:00Z')) === 'w:2026-12-14' && boardName('week', Date.parse('2026-12-27T23:00Z')) === 'w:2026-12-21');

  /* The whole round, against the relay's code. The version they were "played in" is this one with the win built in. */
  const R = await import('../relay/test/objects.mjs'), env = R.objects(), relay = await R.serve(env, PORT), real = globalThis.fetch, clock = Date.now;
  globalThis.fetch = async (u, o) => (String(u).startsWith('https://terrafall.app/') ? new Response('', { status: 404 }) : real(u, o));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'boards-test-'));
  for (const f of fs.readdirSync(JS)) if (f.endsWith('.js')) fs.copyFileSync(path.join(JS, f), path.join(dir, f));
  fs.appendFileSync(path.join(dir, 'weekly.js'), `\n;{ const step = simStep; simStep = (dt) => { step(dt); if (S.tick === ${END}) S.winner = 0; }; }\n`);
  process.env.RELAY = relay.url; process.env.BOARDS_KEY = env.BOARDS_KEY;
  const call = async (p, body, token) => (await (await real(relay.url + '/leaders' + p, { method: body === undefined ? 'GET' : 'POST', headers: { origin: 'http://localhost', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body })).json());
  let n = 0;
  const send = async (name, run, build = 'abc1234') => {
    const t = await R.person(env, 500 + n++);
    await call('/join', JSON.stringify({ name }), t);
    const s = await call('/start', JSON.stringify({ board, build }));
    Date.now = () => clock() + 1800e3;
    const r = await call('/finish', R.packed({ ...run, stamp: s.stamp, build }), t);
    Date.now = clock;
    if (!r.ok) ok('sent ' + name, false, r);
  };
  await send('Honest', base);
  await send('Typed', { ...base, end: 5500, orders: orders.filter((o) => o[0] <= 5500) });
  await send('Elsewhere', { ...base, end: 5800, orders: orders.filter((o) => o[0] <= 5800) }, 'zzz');
  const got = await check((b2) => (b2 === 'abc1234' ? dir : null));
  const seen = await call(`?b=${board}&fresh=1`), rows = await (await real(relay.url + '/leaders/admin', { method: 'POST', headers: { authorization: 'Bearer ' + env.BOARDS_KEY }, body: JSON.stringify({ op: 'list', board, names: true }) })).json();
  ok('one checked, one set aside, one left', got.checked === 1 && got.aside === 1 && got.left === 1 && !got.held, got);
  ok('the board: the false time is off it, the honest one has its mark', rows.rows.map((x) => [x.name, x.place, x.state].join()).join(' ') === 'Elsewhere,1,0 Honest,2,1 Typed,0,2' && /not won by 3:03/.test(rows.rows[2].note), rows.rows);
  ok('...for its readers too', seen.boards[board].n === 2 || seen.boards[board].n === 3, seen.boards[board]);
  ok('a second time there is nothing new but the one it can\'t play', JSON.stringify(await check((b2) => (b2 === 'abc1234' ? dir : null))) === JSON.stringify({ checked: 0, aside: 0, left: 1, held: 0 }));
  // Taken up again by a version that can't have been: set aside, whatever it plays like.
  await send('Backwards', { ...base, end: 5700, orders: orders.filter((o) => o[0] <= 5700), parts: [[n90, 2700, 'fedcba9']] });
  const back = await check((b2) => (b2 === 'abc1234' ? dir : null));
  ok('a game taken up again by a version nobody published is set aside', back.aside === 1 && !back.held, back);
  for (let i = 0; i < 4; i++) await send('Many' + i, { ...base, end: 5400 + i, orders: orders.filter((o) => o[0] <= 5400) });
  const many = await check((b2) => (b2 === 'abc1234' ? dir : null), 6);
  ok('four in a row that don\'t come out: a fault of the check\'s, nobody set aside', many.held === 4 && many.aside === 0, many);
  relay.close();
  for (const d of [dir, dir2]) fs.rmSync(d, { recursive: true, force: true });
  console.log(fails ? `${fails} failed` : 'all passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

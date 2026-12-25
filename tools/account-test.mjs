// Sign in with Google's sync (js/account.js), headless: the merge rules, then two "devices" (each js/account.js in a
// sandbox of its own, with its own storage) syncing through the real relay code (relay/src/index.js, accounts.js) with
// its Durable Objects in memory. Google Identity Services isn't loaded: each device is handed a Google ID token signed
// by a key made here, and the relay's fetch of Google's keys gets that key's public half.
// Usage: node tools/account-test.mjs   (Node 22.13 or later: the Durable Objects' storage is node:sqlite)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { DatabaseSync } from 'node:sqlite';
import worker from '../relay/src/index.js';
import { Accounts } from '../relay/src/accounts.js';
import { GOOGLE_CLIENT_ID, GOOGLE_CERTS } from '../relay/src/google.js';

const SRC = fs.readFileSync(new URL('../js/account.js', import.meta.url), 'utf8') + '\n' + fs.readFileSync(new URL('../js/stats.js', import.meta.url), 'utf8');
let now = Date.UTC(2026, 11, 2, 12);
const realNow = Date.now;
Date.now = () => now;

/* ---- the relay, in memory ---- */
function fakeState() {
  const db = new DatabaseSync(':memory:');
  const sql = { exec(q, ...b) { const st = db.prepare(q); const rows = /^\s*SELECT/i.test(q) ? st.all(...b) : (st.run(...b), []); return { toArray: () => rows }; } };
  return { storage: { sql, setAlarm: async () => {}, getAlarm: async () => null, deleteAlarm: async () => {} } };
}
const objs = new Map();
const env = { ACCOUNTS: { idFromName: (n) => n, get: (n) => { if (!objs.has(n)) objs.set(n, new Accounts(fakeState())); const o = objs.get(n); return { fetch: (u, i) => o.fetch(new Request(u, i)) }; } } };
let relayUp = true, requests = 0;

/* ---- Google, played ---- */
const kp = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const pub = await crypto.subtle.exportKey('jwk', kp.publicKey);
globalThis.fetch = async (url) => {
  if (String(url) === GOOGLE_CERTS) return new Response(JSON.stringify({ keys: [{ ...pub, kid: 'k1', alg: 'RS256' }] }));
  throw new Error('no network: ' + url);
};
const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
async function idToken(sub = '1101', name = 'Ada') {
  const t = Math.floor(now / 1000), head = enc({ alg: 'RS256', kid: 'k1' }) + '.' + enc({ iss: 'accounts.google.com', aud: GOOGLE_CLIENT_ID, sub, given_name: name, iat: t, exp: t + 3600 });
  return head + '.' + Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', kp.privateKey, new TextEncoder().encode(head))).toString('base64url');
}

/* ---- a device: js/account.js in a sandbox, with its own storage ---- */
class Store {
  getItem(k) { return Object.prototype.hasOwnProperty.call(this, k) ? this[k] : null; }
  setItem(k, v) { this[k] = String(v); }
  removeItem(k) { delete this[k]; }
}
function device(name) {
  const ls = new Store(), ss = new Store();
  const dev = { name, ls, reloads: 0, inGame: false };
  const ctx = vm.createContext({
    localStorage: ls, sessionStorage: ss, console, setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 0,
    location: { protocol: 'https:', reload: () => { dev.reloads++; } },
    relayUrl: () => 'wss://relay.test',
    fetch: async (url, init = {}) => {
      requests++;
      if (!relayUp) throw new TypeError('Failed to fetch');
      const h = { ...(init.headers || {}), origin: 'https://terrafall.app' };
      return worker.fetch(new Request(url, { method: init.method || 'GET', headers: h, body: init.body }), env);
    },
    AbortController, TextEncoder, TextDecoder, Response, Blob, CompressionStream, DecompressionStream, btoa, atob,
    $: () => null, document: { querySelectorAll: () => [], querySelector: () => null, addEventListener() {} }, window: { addEventListener() {} },
    UI: { get inGame() { return dev.inGame; }, menuView: 'home' },
    sfx() {}, toast() {}, esc: (s) => s, syncContinue() {}, renderSaves() {},
    SLOT_PREFIX: 'terrafall.slot.', SAVE_META_KEY: 'terrafall.saveMeta.v1', SAVE_KEY: 'botfall.save.v1', SAVE_BACKUP_KEY: 'botfall.save.bak',
  });
  vm.runInContext(SRC + '\nDate.now = () => __now(); function acctMenuIdle() { return !UI.inGame; }', Object.assign(ctx, { __now: () => now }));
  dev.run = (code) => vm.runInContext(code, ctx);
  dev.signIn = async (sub, nm) => { await dev.run(`acctSignIn(${JSON.stringify(await idToken(sub, nm))})`); dev.run('ACCT.reload = false'); };
  dev.sync = async (pull = true) => { await dev.run(`acctSync(${pull}, 'now')`); dev.run('ACCT.reload = false'); };
  dev.save = (slot, game, at, nm = 'Slot ' + slot) => {
    ls.setItem(slot ? 'terrafall.slot.' + slot : 'botfall.save.v1', game);
    const m = JSON.parse(ls.getItem('terrafall.saveMeta.v1') || '{"slots":{}}');
    const meta = { name: nm, at, map: 'Planet #42', mode: 'Versus', time: 600 };
    if (slot) m.slots[slot] = meta; else m.auto = meta;
    ls.setItem('terrafall.saveMeta.v1', JSON.stringify(m));
  };
  // A Contingency campaign in slot id (as js/contingency.js contStore keeps it: the run, and its line in the index).
  dev.camp = (id, seed, turn, extra = '', iron = false) => {
    ls.setItem('terrafall.contingency.slot.' + id, JSON.stringify({ k: 'terrafall-contingency', v: 1, run: `{"seed":${seed},"turn":${turn}${extra}}` }));
    const ix = JSON.parse(ls.getItem('terrafall.contingency.slots') || '{"active":0,"list":[]}');
    ix.list = ix.list.filter((x) => x.id !== id).concat([{ id, seed, cs: 1, diff: 'normal', turn, held: 3, iron, playing: false, at: now }]).sort((a, b) => a.id - b.id);
    ix.active = id;
    ls.setItem('terrafall.contingency.slots', JSON.stringify(ix));
  };
  dev.campDel = (id) => {
    ls.removeItem('terrafall.contingency.slot.' + id);
    const ix = JSON.parse(ls.getItem('terrafall.contingency.slots'));
    ix.list = ix.list.filter((x) => x.id !== id);
    if (ix.active === id) ix.active = 0;
    ls.setItem('terrafall.contingency.slots', JSON.stringify(ix));
  };
  dev.campRun = (id) => { const s = ls.getItem('terrafall.contingency.slot.' + id); return s && JSON.parse(JSON.parse(s).run); };
  dev.campIx = () => JSON.parse(ls.getItem('terrafall.contingency.slots') || 'null');
  return dev;
}

const tests = [];
const test = (n, fn) => tests.push([n, fn]);

test('merge rules: missions (either level), records (faster time, higher count), achievements (earliest), lists joined', () => {
  const d = device('x'), m = (id, a, b) => JSON.parse(d.run(`acctMergeText(${JSON.stringify(id)}, ${JSON.stringify(JSON.stringify(a))}, ${JSON.stringify(JSON.stringify(b))})`));
  assert.deepEqual(m('botfall.campaign', { lv: 5, unlocked: 30, done: { m1: [true, false, false, false, false], m2: [false, true, false, false, false] } }, { lv: 5, unlocked: 30, done: { m1: [false, false, true, false, false], m3: [true, false, false, false, false] } }),
    { lv: 5, unlocked: 30, done: { m1: [true, false, true, false, false], m2: [false, true, false, false, false], m3: [true, false, false, false, false] } });
  assert.deepEqual(m('terrafall.records', { fast: { Standard: { easy: { t: 900, at: 1 }, hard: { t: 2000, at: 1 } } }, wins: 4, shapes: { Standard: 1 }, beaten: { turtle: 1 }, mods: { fragile: { n: 2, best: 'easy' } } },
    { fast: { Standard: { easy: { t: 700, at: 2 } }, Rift: { normal: { t: 1500 } } }, wins: 6, shapes: { Rift: 1 }, beaten: { rusher: 1 }, mods: { fragile: { n: 5, best: 'hard' } }, horde: { hard: { t: 3000 } } }),
    { fast: { Standard: { easy: { t: 700, at: 2 }, hard: { t: 2000, at: 1 } }, Rift: { normal: { t: 1500 } } }, wins: 6, shapes: { Standard: 1, Rift: 1 }, beaten: { turtle: 1, rusher: 1 }, mods: { fragile: { n: 5, best: 'hard' } }, horde: { hard: { t: 3000 } } });
  assert.deepEqual(m('terrafall.achievements', { win: 500, nest: 900 }, { win: 300, ropeway: 100 }), { win: 300, nest: 900, ropeway: 100 });
  assert.deepEqual(m('terrafall.hordeBest', { hard: 12, coop: { easy: 3 } }, { hard: 9, normal: 4, coop: { easy: 7 } }), { hard: 12, normal: 4, coop: { easy: 7 } });
  assert.deepEqual(m('terrafall.logs', ['a', 'b'], ['b', 'c']), ['a', 'b', 'c']);
  // The Daily and the Weekly Planet, by day and by week: the faster best time, the more tries, one won on one device only.
  for (const [id, d1, d2, d3] of [['terrafall.daily', '2026-12-22', '2026-12-23', '2026-12-24'], ['terrafall.weekly', '2026-12-14', '2026-12-21', '2026-12-28']]) {
    assert.deepEqual(m(id, { [d1]: { tries: 2, wins: 1, best: 1900, at: 5 }, [d2]: { tries: 3, wins: 0, best: null, at: 8 } }, { [d1]: { tries: 1, wins: 1, best: 2400, at: 9 }, [d2]: { tries: 1, wins: 1, best: 1500, at: 7 }, [d3]: { tries: 1, wins: 0, best: null, at: 9 } }),
      { [d1]: { tries: 2, wins: 1, best: 1900, at: 9 }, [d2]: { tries: 3, wins: 1, best: 1500, at: 8 }, [d3]: { tries: 1, wins: 0, best: null, at: 9 } });
  }
  const p = (seed, at) => ({ seed, shape: 0, size: 1, rough: 1, rich: 1, biome: 0, players: 2, at });
  assert.deepEqual(m('terrafall.planets', [p(1, 10), p(2, 30)], [p(2, 40), p(3, 20)]).map((x) => x.seed), [2, 3, 1]);
  assert.deepEqual(m('terrafall.games', [{ k: 'a', born: 1, t: 50 }, { k: 'b', born: 3, t: 5 }], [{ k: 'a', born: 1, t: 80 }, { k: 'c', born: 2 }]), [{ k: 'b', born: 3, t: 5 }, { k: 'c', born: 2 }, { k: 'a', born: 1, t: 80 }]);
  // An unreadable side gives way to the other.
  assert.equal(d.run(`acctMergeText('terrafall.records', '{bad', '{"wins":2}')`), '{"wins":2}');
  assert.equal(d.run(`acctMergeText('terrafall.records', '{"wins":2}', null)`), '{"wins":2}');
});

test('the plan for one item: which side changed decides; settings by the newer change; saves changed on both: ask', () => {
  const d = device('x'), plan = (kind, sig, base, remote) => d.run(`acctPlan(${JSON.stringify(kind)}, ${JSON.stringify(sig)}, ${JSON.stringify(base)}, ${JSON.stringify(remote)}, 0)`);
  const B = { h: 'old', rev: 3, dt: 100 };
  assert.equal(plan('set', 'old', B, null), 'none');
  assert.equal(plan('set', 'new', B, null), 'send');
  assert.equal(plan('set', 'old', B, { sig: 'theirs', t: 5, rev: 4 }), 'take');
  assert.equal(plan('set', 'new', B, { sig: 'new', t: 5, rev: 4 }), 'same');
  assert.equal(plan('set', 'new', B, { sig: 'theirs', t: 50, rev: 4 }), 'send'); // (mine at 100 is newer)
  assert.equal(plan('set', 'new', B, { sig: 'theirs', t: 150, rev: 4 }), 'take');
  assert.equal(plan('set', 'mine', null, { sig: 'theirs', t: 1, rev: 1 }), 'take'); // (first sync here: the account's)
  assert.equal(plan('merge', 'new', B, { sig: 'theirs', t: 5, rev: 4 }), 'merge');
  assert.equal(plan('save', 'new', B, { sig: 'theirs', t: 5, rev: 4 }), 'ask');
  assert.equal(plan('save', 'mine', null, { sig: 'theirs', t: 5, rev: 4 }), 'ask'); // (two different games, never synced: ask)
  assert.equal(plan('save', '', B, { sig: 'theirs', t: 5, rev: 4 }), 'take'); // (deleted here, changed there: kept)
  assert.equal(plan('save', 'new', B, { sig: '', t: 5, rev: 4 }), 'send');
});

test('two devices: settings, progress and saves go across; first sign-in takes the account\'s settings, merges progress', async () => {
  objs.clear();
  const a = device('A'), b = device('B');
  a.ls.setItem('botfall.audio', '{"music":0.2,"fx":0.8,"amb":0.5}');
  a.ls.setItem('tf-wallclock', '0');
  a.ls.setItem('botfall.campaign', JSON.stringify({ lv: 5, unlocked: 30, done: { first: [true, false, false, false, false] } }));
  a.ls.setItem('terrafall.weekly', JSON.stringify({ '2026-11-30': { tries: 2, wins: 1, best: 3100, at: 1 } }));
  a.save(1, '{"v":1,"seed":42,"long":"' + 'x'.repeat(20000) + '"}', now - 1000, 'Base on the ridge');
  a.save(0, '{"v":1,"seed":7}', now - 500);
  a.ls.setItem('terrafall.relay', 'wss://elsewhere'); // (not synced)
  await a.signIn('1101', 'Ada');
  assert.equal(a.run('ACCT.state'), 'ok');
  const base = JSON.parse(a.ls.getItem('terrafall.sync'));
  assert.ok(base.items['botfall.audio'] && base.items['save.slot.1'] && base.items['save.auto']);
  assert.ok(!('terrafall.relay' in base.items) && !('terrafall.account' in base.items));

  b.ls.setItem('botfall.audio', '{"music":1,"fx":1,"amb":1}');
  b.ls.setItem('botfall.campaign', JSON.stringify({ lv: 5, unlocked: 30, done: { second: [false, true, false, false, false] } }));
  await b.signIn('1101', 'Ada');
  assert.equal(b.ls.getItem('botfall.audio'), a.ls.getItem('botfall.audio'));
  assert.equal(b.ls.getItem('tf-wallclock'), '0');
  assert.deepEqual(JSON.parse(b.ls.getItem('botfall.campaign')).done, { second: [false, true, false, false, false], first: [true, false, false, false, false] });
  assert.deepEqual(JSON.parse(b.ls.getItem('terrafall.weekly')), { '2026-11-30': { tries: 2, wins: 1, best: 3100, at: 1 } });
  assert.equal(b.ls.getItem('terrafall.slot.1'), a.ls.getItem('terrafall.slot.1'));
  assert.equal(JSON.parse(b.ls.getItem('terrafall.saveMeta.v1')).slots[1].name, 'Base on the ridge');
  assert.equal(b.ls.getItem('botfall.save.v1'), '{"v":1,"seed":7}');
  assert.equal(b.ls.getItem('terrafall.relay'), null);
  assert.ok(b.reloads >= 1, 'B restarts on the menu to take its new settings in');
  // A learns B's missions on its next sync.
  await a.sync();
  assert.deepEqual(Object.keys(JSON.parse(a.ls.getItem('botfall.campaign')).done).sort(), ['first', 'second']);
  // Saves went gzipped: the account's copy is smaller than the save.
  const stored = [...objs.values()][0].sql.exec("SELECT size FROM items WHERE k = 'save.slot.1'").toArray()[0].size;
  assert.ok(stored < 5000, 'slot 1 is gzipped: ' + stored);
});

test('a save changed on both devices is never overwritten: the player is asked, and the choice goes across', async () => {
  const a = device('A2'), b = device('B2');
  objs.clear();
  a.save(2, '{"v":1,"g":"start"}', now);
  await a.signIn('2202', 'Bo');
  await b.signIn('2202', 'Bo');
  assert.equal(b.ls.getItem('terrafall.slot.2'), '{"v":1,"g":"start"}');
  now += 60e3;
  a.save(2, '{"v":1,"g":"A played on"}', now, 'A');
  b.save(2, '{"v":1,"g":"B played on"}', now + 5, 'B');
  await a.sync();
  await b.sync();
  assert.equal(b.ls.getItem('terrafall.slot.2'), '{"v":1,"g":"B played on"}', 'B\'s is untouched');
  assert.equal(b.run('ACCT.asks.length'), 1);
  assert.equal(b.run('ACCT.asks[0].item.id'), 'save.slot.2');
  // Still A's on the account (B's write clashed and wasn't made).
  await a.sync();
  assert.equal(a.ls.getItem('terrafall.slot.2'), '{"v":1,"g":"A played on"}');
  // B keeps its own: it goes up, and A takes it (A hadn't changed it since).
  await b.run(`acctKeep(0, "here")`);
  await b.sync();
  assert.equal(b.run('ACCT.asks.length'), 0);
  await a.sync();
  assert.equal(a.ls.getItem('terrafall.slot.2'), '{"v":1,"g":"B played on"}');
  assert.equal(JSON.parse(a.ls.getItem('terrafall.saveMeta.v1')).slots[2].name, 'B');
  // The other way: both change again; A keeps the account's.
  now += 60e3;
  b.save(2, '{"v":1,"g":"B2"}', now, 'B');
  a.save(2, '{"v":1,"g":"A2"}', now + 1, 'A');
  await b.sync();
  await a.sync();
  assert.equal(a.run('ACCT.asks.length'), 1);
  await a.run('acctKeep(0, "account")');
  assert.equal(a.ls.getItem('terrafall.slot.2'), '{"v":1,"g":"B2"}');
  // An Autosave from A replaces B's (unchanged since the last sync), which is kept as the backup.
  b.save(0, '{"v":1,"g":"auto-B"}', now);
  await b.sync();
  now += 60e3;
  await a.sync();
  assert.equal(a.ls.getItem('botfall.save.v1'), '{"v":1,"g":"auto-B"}');
  a.save(0, '{"v":1,"g":"auto-A"}', now);
  await a.sync();
  await b.sync();
  assert.equal(b.ls.getItem('botfall.save.v1'), '{"v":1,"g":"auto-A"}');
  assert.equal(b.ls.getItem('botfall.save.bak'), '{"v":1,"g":"auto-B"}');
});

test('on the menu it looks for the other devices\' changes every few minutes, but not in the background', async () => {
  objs.clear();
  const a = device('A9');
  await a.signIn('9909', 'Cy');
  await a.sync();
  const hour = async () => { const was = requests; for (let k = 0; k < 360; k++) { now += 10e3; a.run('acctTick()'); do await new Promise((r) => setTimeout(r, 1)); while (a.run('!!ACCT.busy')); } return requests - was; };
  a.run('document.hidden = true');
  assert.equal(await hour(), 0, 'hidden: not once');
  a.run('document.hidden = false');
  const n = await hour();
  assert.ok(n >= 5 && n <= 21, 'looked at: ' + n);
});

test('settings: the newer change wins when both devices changed one; in a game nothing comes in, it waits for the menu', async () => {
  objs.clear();
  const a = device('A3'), b = device('B3');
  await a.signIn('3303', 'Cy');
  await b.signIn('3303', 'Cy');
  a.ls.setItem('terrafall.menubg', 'saver');
  a.ls.setItem('terrafall.graphics', 'saver'); // (the Graphics level stays on its device: the owner's call)
  a.run('acctTick()');
  now += 30e3;
  b.ls.setItem('terrafall.menubg', 'high');
  b.run('acctTick()');
  now += 30e3;
  await a.sync();
  await b.sync();
  assert.equal(b.ls.getItem('terrafall.menubg'), 'high', 'B\'s change is newer: it stays');
  await a.sync();
  assert.equal(a.ls.getItem('terrafall.menubg'), 'high');
  assert.equal(b.ls.getItem('terrafall.graphics'), null, 'the Graphics level does not sync');
  // In a game: B's change goes up, but A takes nothing in until it's back on the menu.
  a.inGame = true;
  b.ls.setItem('botfall.voice', '0');
  await b.sync();
  await a.sync();
  assert.equal(a.ls.getItem('botfall.voice'), null);
  a.inGame = false;
  await a.sync();
  assert.equal(a.ls.getItem('botfall.voice'), '0');
});

test('offline: changes wait and go when the relay is back; signing out keeps everything here; an ended session signs out', async () => {
  objs.clear();
  const a = device('A4'), b = device('B4');
  await a.signIn('4404', 'Di');
  await b.signIn('4404', 'Di');
  relayUp = false;
  a.ls.setItem('terrafall.hpbars', '0');
  await a.sync();
  assert.equal(a.run('ACCT.state'), 'off');
  assert.ok(a.run('ACCT.due') > now);
  relayUp = true;
  now += 400e3;
  a.run('acctTick()');
  await new Promise((r) => setTimeout(r, 50));
  for (let i = 0; i < 20 && a.run('ACCT.busy'); i++) await new Promise((r) => setTimeout(r, 20));
  assert.equal(a.run('ACCT.state'), 'ok');
  await b.sync();
  assert.equal(b.ls.getItem('terrafall.hpbars'), '0');
  await b.run('acctSignOut()');
  assert.equal(b.ls.getItem('terrafall.account'), null);
  assert.equal(b.ls.getItem('terrafall.hpbars'), '0');
  // A deletes the account's data: A is signed out; B's session (signed in again) ends too.
  await b.signIn('4404', 'Di');
  a.run('document.querySelector = () => null; $ = (id) => id === "ac-forget-yes" ? { checked: true } : null');
  await a.run('acctForget()');
  assert.equal(a.ls.getItem('terrafall.account'), null);
  await b.sync();
  assert.equal(b.ls.getItem('terrafall.account'), null, 'B\'s session ended with the account');
});

test('Ironman campaigns changed on two devices: no choice, the copy played further stays', async () => {
  objs.clear();
  const a = device('A9'), b = device('B9');
  a.camp(1, 444, 4, '', true);
  await a.signIn('9909', 'Iris');
  await b.signIn('9909', 'Iris');
  assert.equal(b.campRun(1).turn, 4);
  // Played further on A (turn 9) than on B (turn 6): B takes A's without asking.
  now += 60e3;
  a.camp(1, 444, 9, '', true);
  b.camp(1, 444, 6, '', true);
  await a.sync();
  await b.sync();
  assert.equal(b.run('ACCT.asks.length'), 0, 'an Ironman campaign is never offered as a choice');
  assert.equal(b.campRun(1).turn, 9);
  // Played further on B this time: B's goes up and A takes it.
  now += 60e3;
  a.camp(1, 444, 10, '', true);
  b.camp(1, 444, 12, '', true);
  await a.sync();
  await b.sync();
  assert.equal(b.run('ACCT.asks.length'), 0);
  await a.sync();
  assert.equal(a.campRun(1).turn, 12);
});

test('Contingency campaigns: go across gzipped; changed on both: asked (or both kept); deleted never beats changed', async () => {
  objs.clear();
  const a = device('A5'), b = device('B5');
  a.camp(1, 111, 4, ',"pad":"' + 'y'.repeat(30000) + '"');
  await a.signIn('5505', 'Eve');
  await b.signIn('5505', 'Eve');
  assert.equal(b.campRun(1).seed, 111);
  assert.equal(b.campIx().list[0].turn, 4);
  const stored = [...objs.values()][0].sql.exec("SELECT size FROM items WHERE k = 'camp.slot.1'").toArray()[0].size;
  assert.ok(stored < 5000, 'campaign 1 is gzipped: ' + stored);
  // Played on A only: B takes it. Not while B has the Contingency screen open.
  now += 60e3;
  a.camp(1, 111, 5);
  await a.sync();
  b.run('var CG = { on: true }');
  await b.sync();
  assert.equal(b.campRun(1).turn, 4, 'not put in while Contingency is open');
  b.run('CG.on = false');
  await b.sync();
  assert.equal(b.campRun(1).turn, 5);
  // Played on both: never overwritten, B is asked; the line says which campaign and when.
  now += 60e3;
  a.camp(1, 111, 6);
  b.camp(1, 111, 7);
  await a.sync();
  await b.sync();
  assert.equal(b.campRun(1).turn, 7);
  assert.equal(b.run('ACCT.asks.length'), 1);
  assert.equal(b.run('ACCT.asks[0].item.id'), 'camp.slot.1');
  assert.match(b.run('acctCampLine(acctContLine(1))'), /T\+7/);
  assert.equal(b.run('acctCanKeepBoth(ACCT.asks[0])'), false, 'the same campaign: one or the other');
  await b.run('acctKeep(0, "here")');
  await a.sync();
  assert.equal(a.campRun(1).turn, 7);
  // Deleted on A (the run ended), played on B: B's comes back to A.
  now += 60e3;
  a.campDel(1);
  b.camp(1, 111, 8);
  await a.sync();
  await b.sync();
  await a.sync();
  assert.equal(a.campRun(1).turn, 8, 'deleted never beats changed');
  // Deleted on A, untouched on B: B deletes it too.
  now += 60e3;
  a.campDel(1);
  await a.sync();
  await b.sync();
  assert.equal(b.campRun(1), null);
  assert.equal(b.campIx().list.length, 0);
  // Two different campaigns in slot 2: keep both; B's moves to a free slot (and its battle in the Autosave follows it).
  now += 60e3;
  a.camp(2, 222, 3);
  b.camp(2, 333, 9);
  b.save(0, '{"v":1,"contingency":{"run":333,"battle":4,"slot":2}}', now);
  await a.sync();
  await b.sync();
  assert.equal(b.run('ACCT.asks.length'), 1);
  assert.equal(b.run('acctCanKeepBoth(ACCT.asks[0])'), true);
  await b.run('acctKeep(0, "both")');
  assert.equal(b.campRun(2).seed, 222);
  assert.equal(b.campRun(1).seed, 333);
  assert.deepEqual(b.campIx().list.map((x) => [x.id, x.seed]), [[1, 333], [2, 222]]);
  assert.equal(b.campIx().active, 1, 'the campaign B was playing stays the active one');
  assert.equal(b.ls.getItem('botfall.save.v1'), '{"v":1,"contingency":{"run":333,"battle":4,"slot":1}}');
  await b.sync();
  await a.sync();
  assert.equal(a.campRun(1).seed, 333);
  assert.equal(a.campRun(2).seed, 222);
  assert.equal(a.run('ACCT.asks.length'), 0);
});

test('lifetime stats: what a device played signed out joins the account once; two devices add up, and syncing again counts nothing twice', async () => {
  objs.clear();
  const a = device('SA'), b = device('SB');
  const rec = (seq, w, l, bots, ms) => ({ seq, at: now, ms, pm: { 'vs:hard': ms }, g: { 'vs:hard': { w, l, d: 0, q: 0 } }, bots, blds: 3, hq: w, maps: { Standard: w + l }, long: { t: 900, map: 'Standard', mode: 'vs:hard' }, fast: null });
  a.ls.setItem('terrafall.stats', JSON.stringify({ v: 1, dev: { deva: rec(4, 2, 1, 30, 3600e3) } }));
  b.ls.setItem('terrafall.stats', JSON.stringify({ v: 1, dev: { devb: rec(2, 1, 0, 12, 1200e3) } }));
  await a.signIn('3303', 'Cy');
  await b.signIn('3303', 'Cy');
  await a.sync();
  const sum = (d) => d.run(`statsSum(JSON.parse(localStorage.getItem('terrafall.stats')))`);
  for (const d of [a, b]) { const T = sum(d); assert.equal(T.played, 4); assert.equal(T.won, 3); assert.equal(T.bots, 42); assert.equal(T.ms, 4800e3); }
  assert.equal(b.reloads, 0, 'stats coming in need no restart');
  // A plays on (its own counts go further), syncs; both syncing over and over still count each game once.
  now += 60e3;
  a.ls.setItem('terrafall.stats', JSON.stringify({ v: 1, dev: { ...JSON.parse(a.ls.getItem('terrafall.stats')).dev, deva: rec(5, 3, 1, 40, 4000e3) } }));
  for (let i = 0; i < 3; i++) { await a.sync(); await b.sync(); }
  for (const d of [a, b]) { const T = sum(d); assert.equal(T.played, 5); assert.equal(T.won, 4); assert.equal(T.bots, 52); }
});

test('lifetime stats: a reset reaches every device, and a device still holding the old counts can\'t bring them back', async () => {
  objs.clear();
  const a = device('RA'), b = device('RB');
  const rec = (seq, w, bots, ep = 0) => ({ seq, at: now, ep, ms: 600e3, pm: { 'vs:hard': 600e3 }, g: { 'vs:hard': { w, l: 0, d: 0, q: 0 } }, bots, blds: 1, hq: 0, maps: { Standard: w }, long: null, fast: null });
  a.ls.setItem('terrafall.stats', JSON.stringify({ v: 1, dev: { deva: rec(3, 2, 20) } }));
  b.ls.setItem('terrafall.stats', JSON.stringify({ v: 1, dev: { devb: rec(2, 1, 10) } }));
  await a.signIn('4404', 'Di');
  await b.signIn('4404', 'Di');
  await a.sync();
  const sum = (d) => d.run(`statsSum(JSON.parse(localStorage.getItem('terrafall.stats')))`);
  assert.equal(sum(a).played, 3); assert.equal(sum(b).played, 3);
  const idle = async (d) => { for (let i = 0; i < 200 && d.run('ACCT.busy'); i++) await new Promise((r) => setTimeout(r, 5)); };
  now += 60e3;
  a.run('statsReset()');
  await idle(a);
  await a.sync();
  assert.equal(sum(a).played, 0, 'reset here');
  // B hadn't heard: it plays on under the old counts (its rec further on) and syncs: the reset still wins.
  now += 60e3;
  b.ls.setItem('terrafall.stats', JSON.stringify({ v: 1, dev: { ...JSON.parse(b.ls.getItem('terrafall.stats')).dev, devb: rec(7, 5, 50) } }));
  for (let i = 0; i < 3; i++) { await b.sync(); await a.sync(); }
  assert.equal(sum(b).played, 0, 'the reset reached B'); assert.equal(sum(a).played, 0, 'B\'s old counts did not come back to A');
  // Played after the reset (under its epoch) counts, on both.
  const ep = b.run(`statsEpoch(JSON.parse(localStorage.getItem('terrafall.stats')))`);
  assert.ok(ep > 0);
  now += 60e3;
  b.ls.setItem('terrafall.stats', JSON.stringify({ v: 1, reset: ep, dev: { ...JSON.parse(b.ls.getItem('terrafall.stats')).dev, devb: rec(9, 1, 4, ep) } }));
  for (let i = 0; i < 2; i++) { await b.sync(); await a.sync(); }
  assert.equal(sum(a).played, 1); assert.equal(sum(b).played, 1); assert.equal(sum(a).bots, 4);
});

let failed = 0;
for (const [n, fn] of tests) {
  try { await fn(); console.log('ok   ' + n); } catch (e) { failed++; console.log('FAIL ' + n + '\n     ' + (e && e.stack || e)); }
}
Date.now = realNow;
console.log(failed ? `${failed} of ${tests.length} failed` : `all ${tests.length} passed`);
process.exit(failed ? 1 : 0);

'use strict';
/*
 * Terrafall — Sign in with Google: your settings, progress and saves on every device you sign in on (#screen-account
 * in index.html, the account tile on the main menu's rail).
 *
 * Signed out, nothing here runs and the game keeps everything on the device as it always has. Sign in loads Google
 * Identity Services (accounts.google.com/gsi/client) only when the dialog asks for it, shows Google's own button, and
 * sends the ID token Google gives to the relay's /account/signin (relay/src/accounts.js, whose header has the
 * contract), which checks it and answers with a session token of its own (ACCT_KEY). Google is not asked again until
 * the player signs in on another device or after signing out.
 *
 * What syncs (ACCT_ITEMS), each item by its own rule when two devices both changed it since they last synced:
 * - settings ('set'): the newer change wins (the time this device first saw its change, against the account's);
 * - progress ('merge'): merged, nothing lost: missions finished at each level (either), records (the faster time,
 *   the higher count), achievements (all of them), saved planets, blueprints, Daily and Weekly Planet results, logs found,
 *   lifetime stats (js/stats.js: each device's own counts, so a device's games count once however often it merges);
 * - saves ('save'): the five save slots and the Autosave (Continue), each with its line (map, mode, time played, when
 *   saved), gzipped. Never overwritten silently: if both devices changed the same one, the player picks which to keep
 *   (the account dialog's "Choose which to keep"). A save brought in replaces this device's only when this device
 *   hadn't changed it since the last sync; the Autosave it replaces is kept as the backup (as Load a save file does).
 * - Contingency campaigns ('save' too, 'camp.slot.1'..5): each campaign slot (js/contingency.js: its run and its line
 *   in the Campaigns index), gzipped, by the same rules as saves. When both devices changed a slot and they are two
 *   different campaigns, the player can also keep both (this device's moves to a free slot). A battle kept beside a
 *   campaign stays on its device (the battle under way is in the Autosave, which syncs). Not put in while the
 *   Contingency screen is open (it holds the campaign it shows).
 * Not synced: restore points, multiplayer and relay settings, cloud-save codes.
 *
 * How: each item's last-synced state is kept (ACCT_BASE_KEY: its signature and the account's revision of it), so a
 * sync knows which side changed (a three-way merge). It runs on sign-in, when the page opens, when it comes back into
 * view, every few minutes on the main menu, and a few seconds after a change is seen (checked every 10 s; a save at
 * most every 2 minutes). Offline, it waits and tries again (and on the browser's `online`). Changes from the account
 * are only put in on the main menu, not during a game; settings and progress need the page to start again to take
 * hold, so it reloads itself the moment the main menu is idle (a toast says why).
 *
 * It is only interface: it sends no order, reads no simulation state and is never part of a game's hash.
 */

const ACCT_CLIENT_ID = '108641087540-22v6g1t3jd0dd30dkpdtj3a5sem12if4.apps.googleusercontent.com'; // (public)
const ACCT_GSI = 'https://accounts.google.com/gsi/client';
const ACCT_KEY = 'terrafall.account';      // this device's session: { token, name, expires }
const ACCT_BASE_KEY = 'terrafall.sync';    // what was last synced: { sub, rev, at, items: { id: { h, rev, dt } } }
const ACCT_RELOADED = 'terrafall.syncReload'; // (sessionStorage: a reload to take in synced changes, and when)
const ACCT_ITEM_MAX = 768 << 10;           // characters (the relay's limit)
const ACCT_CONT_KEY = 'terrafall.contingency'; // (js/contingency.js CONT.saveKey: '.slots' the index, '.slot.<id>' each run)
const ACCT_CONT_SLOTS = 5;                 // (CONT.slots)
const ACCT_TICK = 10e3, ACCT_SETTLE = 4e3, ACCT_SAVE_GAP = 120e3, ACCT_PULL_GAP = 180e3;

/** The settings that sync: the newer change wins. (Not the Graphics level: each device keeps its own, the owner's call.) */
const ACCT_SETTINGS = ['botfall.audio', 'botfall.cursor', 'botfall.daynight', 'botfall.haptics', 'terrafall.menubg', 'terrafall.photo', 'terrafall.hpbars', 'terrafall.colorblind',
  'tf-wallclock', 'terrafall.chatMute', 'botfall.minimap', 'botfall.voice', 'botfall.weather', 'terrafall.fullscreen', 'botfall.scars', 'terrafall.scouts', 'terrafall.blueprints.on',
  'terrafall.name', 'terrafall.friends', 'terrafall.keys', 'terrafall.medal', 'terrafall.skin', 'terrafall.cardHide', 'terrafall.role', 'terrafall.wfPresets', 'botfall.settings', 'terrafall.watch', 'terrafall.contingency.coach'];

/* ------------------------------------------------------------------ merging (pure: tools/account-test.js runs these) */

/**
 * Two copies of a piece of progress made one, nothing lost: numbers the higher (`low`: the lower, as for when an
 * achievement was first earned), true if either is, lists joined, objects key by key; a record row (an object with a
 * time `t`) the faster one, a badge (a count `n`) the bigger one; a list of true/false (missions finished at each
 * level) true where either is.
 */
function acctDeep(a, b, low) {
  if (a == null) return b;
  if (b == null) return a;
  if (typeof a === 'number' && typeof b === 'number') return low ? Math.min(a, b) : Math.max(a, b);
  if (typeof a === 'boolean' && typeof b === 'boolean') return a || b;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.every((x) => typeof x === 'boolean') && b.every((x) => typeof x === 'boolean')) return Array.from({ length: Math.max(a.length, b.length) }, (_, i) => !!a[i] || !!b[i]);
    const seen = new Set(a.map((x) => JSON.stringify(x)));
    return a.concat(b.filter((x) => !seen.has(JSON.stringify(x))));
  }
  if (typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
    if (typeof a.t === 'number' && typeof b.t === 'number') return b.t < a.t ? b : a;
    if (typeof a.n === 'number' && typeof b.n === 'number') return b.n > a.n ? b : a;
    const o = { ...a };
    for (const k of Object.keys(b)) o[k] = acctDeep(a[k], b[k], low);
    return o;
  }
  return a;
}

/** The Daily and the Weekly Planet's results, by day or week: the more tries and wins, and the faster of two best times. */
function acctPlanets(a, b) {
  const o = acctDeep(a, b);
  if (a && b) for (const k of Object.keys(o)) if (a[k] && b[k] && typeof a[k].best === 'number' && typeof b[k].best === 'number') o[k].best = Math.min(a[k].best, b[k].best);
  return o;
}

/** Two lists of things with a name (id) joined: this device's first, then the others'; `keep` picks between two. */
function acctUnion(a, b, id, keep, max) {
  const out = [], at = new Map();
  for (const x of [...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])]) {
    if (!x || typeof x !== 'object') continue;
    const k = id(x);
    if (!at.has(k)) { at.set(k, out.length); out.push(x); } else if (keep) out[at.get(k)] = keep(out[at.get(k)], x);
  }
  return max ? out.slice(0, max) : out;
}

/** How each piece of progress merges: text in, text out (either side unreadable: the other side). */
const ACCT_MERGE = {
  'botfall.campaign': (a, b) => acctDeep(a, b),
  'terrafall.records': (a, b) => acctDeep(a, b),
  'terrafall.achievements': (a, b) => acctDeep(a, b, true),
  'terrafall.hordeBest': (a, b) => acctDeep(a, b),
  'terrafall.daily': (a, b) => acctPlanets(a, b),
  'terrafall.weekly': (a, b) => acctPlanets(a, b),
  'terrafall.logs': (a, b) => acctDeep(a, b),
  'terrafall.games': (a, b) => acctUnion(a, b, (g) => g.k, (x, y) => ((y.t || 0) > (x.t || 0) ? y : x)).sort((x, y) => (y.born || 0) - (x.born || 0)).slice(0, 12),
  'terrafall.planets': (a, b) => acctUnion(a, b, (p) => [p.seed, p.shape, p.size, p.rough, p.rich, p.biome, p.biome2, p.players].join(':')).sort((x, y) => (y.at || 0) - (x.at || 0)).slice(0, 40),
  'terrafall.blueprints': (a, b) => acctUnion(a, b, (p) => String(p.name) + JSON.stringify(p.b), null, 8),
  // (lifetime stats, js/stats.js: each device's own counts, the one further on; nothing counts twice)
  'terrafall.stats': (a, b) => (typeof statsMerge === 'function' ? statsMerge(a, b) : a),
};
/** Progress that needs no restart to take in (read from storage each time it's shown): no reload when it comes in. */
const ACCT_QUIET = new Set(['terrafall.stats']);
function acctMergeText(id, local, remote) {
  const parse = (s) => { try { return s == null ? null : JSON.parse(s); } catch (e) { return undefined; } };
  const a = parse(local), b = parse(remote);
  if (a === undefined) return remote;
  if (b === undefined || b === null) return local;
  if (a === null) return remote;
  return JSON.stringify(ACCT_MERGE[id](a, b));
}

/** A short signature of a text (cyrb53), to tell whether it changed. '' for nothing. */
function acctHash(s) {
  if (s == null) return '';
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36) + ':' + s.length;
}

/**
 * What to do with one item, given this device's signature now (sig), the last synced one (base: { h, rev, dt }) and
 * the account's copy if it changed since (remote: { sig, t, rev }, or null). Pure: tools/account-test.js checks it.
 *   'none'   nothing changed                       'take'  the account's copy comes in (only it changed)
 *   'send'   this device's goes up (only it changed, or it is the newer setting)
 *   'same'   both changed, to the same thing: only the base moves on
 *   'merge'  progress: merge the two                'ask'   a save changed on both: the player chooses
 */
function acctPlan(kind, sig, base, remote, now) {
  const b = base || { h: '', rev: 0 };
  const mine = sig !== b.h;
  if (!remote) return mine ? 'send' : 'none';
  if (!mine) return 'take';
  if (remote.sig === sig) return 'same';
  if (kind === 'merge') return 'merge';
  if (kind === 'set') return (remote.t || 0) > (b.dt || 0) ? 'take' : 'send';
  // A save: one side deleted it and the other changed it → keep the one that still has it (nothing is lost).
  if (remote.sig === '') return 'send';
  if (sig === '') return 'take';
  return 'ask';
}

/* ------------------------------------------------------------------ the items */

function acctLS(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
/** Is there anything under this key? (Without reading it: a save can be a megabyte, and this runs every 10 s.) */
function acctHas(k) { try { return k in localStorage; } catch (e) { return false; } }
function acctSet(k, v) {
  try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); return true; } catch (e) { return false; }
}

/** A save item's two parts: its line (in the save meta) and the save itself. slot 0: the Autosave (Continue). */
function acctSaveMeta(slot) {
  let m = null;
  try { m = JSON.parse(acctLS(SAVE_META_KEY) || 'null'); } catch (e) { m = null; }
  if (!m || typeof m !== 'object') m = {};
  return slot ? (m.slots && m.slots[slot]) || null : m.auto || null;
}
function acctSaveKey(slot) { return slot ? SLOT_PREFIX + slot : SAVE_KEY; }

/** The Contingency campaigns' index ({ active, list: [{ id, seed, cs, diff, turn, held, iron, playing, at }] }). */
function acctContIndex() {
  let ix = null;
  try { ix = JSON.parse(acctLS(ACCT_CONT_KEY + '.slots') || 'null'); } catch (e) { ix = null; }
  if (!ix || typeof ix !== 'object' || !Array.isArray(ix.list)) ix = { active: 0, list: [] };
  ix.list = ix.list.filter((x) => x && Number.isInteger(x.id) && x.id > 0);
  return ix;
}
/** Campaign slot id's line in the index (null: no campaign there). */
function acctContLine(id) { return acctContIndex().list.find((x) => x.id === id) || null; }
function acctContKey(id) { return ACCT_CONT_KEY + '.slot.' + id; }
/** A free campaign slot on this device (0: all taken). */
function acctContFree() {
  const ix = acctContIndex();
  for (let id = 1; id <= ACCT_CONT_SLOTS; id++) if (!ix.list.some((x) => x.id === id) && !acctHas(acctContKey(id))) return id;
  return 0;
}
/** Campaign slot `from` moved to slot `to` on this device (Keep both: the account's then comes into `from`). */
function acctContMove(from, to) {
  const ix = acctContIndex(), line = ix.list.find((x) => x.id === from), run = acctLS(acctContKey(from));
  if (!line || run == null || !acctSet(acctContKey(to), run)) return false;
  const kept = acctLS(acctContKey(from) + '.battle');
  if (kept != null) { acctSet(acctContKey(to) + '.battle', kept); acctSet(acctContKey(from) + '.battle', null); }
  ix.list = ix.list.filter((x) => x.id !== from).concat([{ ...line, id: to }]).sort((a, b) => a.id - b.id);
  if (ix.active === from) ix.active = to;
  if (!acctSet(ACCT_CONT_KEY + '.slots', JSON.stringify(ix))) return false;
  acctSet(acctContKey(from), null);
  // (the Autosave holding its battle names the slot: it follows the campaign)
  const auto = acctLS(SAVE_KEY);
  if (auto && Number.isInteger(line.seed) && new RegExp('"contingency":\\{"run":' + line.seed + ',').test(auto)) {
    acctSet(SAVE_KEY, auto.replace(/("contingency":\{[^{}]*?"slot":)(\d+)/, (m, a, n) => (+n === from ? a + to : m)));
  }
  return true;
}

/**
 * Everything that syncs: { id, kind, sig() (cheap: a save's is its line, which changes with every save), read()
 * (the text to send, async: saves are gzipped), write(text) (false if it didn't fit), label }.
 */
function acctItems() {
  if (ACCT.items) return ACCT.items;
  const plain = (id, kind) => ({ id, kind, sig: () => acctHash(acctLS(id)), read: async () => acctLS(id), write: async (v) => acctSet(id, v) });
  const save = (slot) => ({
    id: slot ? 'save.slot.' + slot : 'save.auto', kind: 'save', slot,
    sig: () => (acctHas(acctSaveKey(slot)) ? acctHash(JSON.stringify(acctSaveMeta(slot))) : ''),
    read: async () => {
      const s = acctLS(acctSaveKey(slot));
      return s == null ? null : JSON.stringify({ meta: acctSaveMeta(slot), z: await acctPack(s) });
    },
    write: async (v) => {
      const k = acctSaveKey(slot);
      let o = null;
      try { o = v == null ? null : JSON.parse(v); } catch (e) { return false; }
      const s = o ? await acctUnpack(o.z) : null;
      if (o && s == null) return false;
      if (!slot && o) { const old = acctLS(k); if (old) acctSet(SAVE_BACKUP_KEY, old); } // (the Autosave it replaces is the backup)
      if (!acctSet(k, s)) return false;
      let m = null;
      try { m = JSON.parse(acctLS(SAVE_META_KEY) || 'null'); } catch (e) { m = null; }
      if (!m || typeof m !== 'object') m = {};
      if (!m.slots || typeof m.slots !== 'object') m.slots = {};
      if (slot) { if (o) m.slots[slot] = o.meta; else delete m.slots[slot]; } else m.auto = o ? o.meta : null;
      return acctSet(SAVE_META_KEY, JSON.stringify(m));
    },
  });
  const camp = (id) => ({
    id: 'camp.slot.' + id, kind: 'save', camp: id,
    sig: () => { const l = acctHas(acctContKey(id)) ? acctContLine(id) : null; return l ? acctHash(JSON.stringify(l)) : ''; },
    read: async () => {
      const s = acctLS(acctContKey(id)), l = acctContLine(id);
      return s == null || !l ? null : JSON.stringify({ meta: l, z: await acctPack(s) });
    },
    write: async (v) => {
      let o = null;
      try { o = v == null ? null : JSON.parse(v); } catch (e) { return false; }
      const s = o ? await acctUnpack(o.z) : null;
      if (o && (s == null || !o.meta || typeof o.meta !== 'object' || o.meta.id !== id)) return false;
      const ix = acctContIndex();
      if (o) { if (!acctSet(acctContKey(id), s)) return false; } else { acctSet(acctContKey(id), null); acctSet(acctContKey(id) + '.battle', null); }
      ix.list = ix.list.filter((x) => x.id !== id);
      if (o) ix.list = ix.list.concat([o.meta]).sort((a, b) => a.id - b.id);
      else if (ix.active === id) ix.active = 0;
      return acctSet(ACCT_CONT_KEY + '.slots', JSON.stringify(ix));
    },
    // (not while the Contingency screen is open: it holds the campaign it shows, and would save it over the new one)
    hold: () => typeof CG !== 'undefined' && !!CG && !!CG.on,
  });
  ACCT.items = [
    ...ACCT_SETTINGS.map((k) => plain(k, 'set')),
    ...Object.keys(ACCT_MERGE).map((k) => ({ ...plain(k, 'merge'), quiet: ACCT_QUIET.has(k) })),
    save(1), save(2), save(3), save(4), save(5), save(0),
    ...Array.from({ length: ACCT_CONT_SLOTS }, (_, i) => camp(i + 1)),
  ];
  return ACCT.items;
}
/** The signature of the account's copy of an item (a save's: its line, which travels unpacked beside it). */
function acctRemoteSig(item, v) {
  if (v == null) return '';
  if (item.kind !== 'save') return acctHash(v);
  try { return acctHash(JSON.stringify(JSON.parse(v).meta || null)); } catch (e) { return '?'; }
}

/** A save as gzipped base64 ('gz:...'), or as it is where the browser can't gzip. */
async function acctPack(s) {
  if (typeof CompressionStream === 'undefined') return s;
  const buf = new Uint8Array(await new Response(new Blob([s]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  return 'gz:' + btoa(bin);
}
async function acctUnpack(z) {
  if (typeof z !== 'string') return null;
  if (!z.startsWith('gz:')) return z;
  try {
    const bin = atob(z.slice(3)), buf = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    return await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  } catch (e) { return null; }
}

/* ------------------------------------------------------------------ state */

/**
 * busy: a sync on its way; due: when the next one may run (a failed one waits longer each time: wait); seen: id → when
 * this device's change was first seen (the settle before sending); sentAt: id → when a save last went; asks: saves
 * changed on both sides, for the player ({ item, remote: { v, t, rev } }); held: id → the signature of something the
 * account refused (too big), not offered again until it changes; reload: changes came in, the page starts again when
 * the menu is idle; state: 'ok' | 'off' (offline) | 'busy'; at: the last good sync.
 */
const ACCT = { busy: false, due: 0, wait: 0, seen: {}, sentAt: {}, asks: [], held: {}, reload: false, started: false, state: '', at: 0, pullAt: 0, items: null, gis: null, gisInit: false, timer: 0, msg: '' };

function acctMe() {
  try { const o = JSON.parse(acctLS(ACCT_KEY) || 'null'); return o && typeof o.token === 'string' && /^[0-9A-Za-z_-]{1,64}\.[0-9a-f]{32}$/.test(o.token) ? o : null; } catch (e) { return null; }
}
function acctBase() {
  const me = acctMe();
  let b = null;
  try { b = JSON.parse(acctLS(ACCT_BASE_KEY) || 'null'); } catch (e) { b = null; }
  const sub = me ? me.token.split('.')[0] : '';
  return b && typeof b === 'object' && b.sub === sub && b.items && typeof b.items === 'object' ? b : { sub, rev: 0, at: 0, items: {} };
}
function acctKeepBase(b) { acctSet(ACCT_BASE_KEY, JSON.stringify(b)); }

/** The relay's address for accounts ('' where there's none, or the game is opened from a file: Google needs a site). */
function acctBaseUrl() {
  if (!/^https?:$/.test(location.protocol)) return '';
  const u = typeof relayUrl === 'function' ? relayUrl() : '';
  return u ? u.replace(/^wss:/i, 'https:').replace(/^ws:/i, 'http:') + '/account' : '';
}

async function acctFetch(path, init = {}, ms = 20e3) {
  const me = acctMe(), ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
  const headers = { ...(init.headers || {}) };
  if (me && path !== '/signin') headers.authorization = 'Bearer ' + me.token;
  if (init.body) headers['content-type'] = 'application/json';
  try {
    // (a CORS request, so the browser sends Origin, which the relay requires on every /account call: accounts.js)
    const r = await fetch(acctBaseUrl() + path, { ...init, headers, signal: ctl.signal, credentials: 'omit', mode: 'cors' });
    const o = await r.json().catch(() => ({ ok: false, why: 'reply' }));
    o.status = r.status;
    if (r.status === 401 && path !== '/signin') acctSignedOut('Your sign-in on this device ended. Sign in again to keep syncing.');
    return o;
  } finally { clearTimeout(t); }
}

/* ------------------------------------------------------------------ syncing */

/** Can changes from the account be put in now? (Not in a game: they wait for the main menu.) */
function acctCanApply() { return !UI.inGame; }

/**
 * One sync: with `pull`, fetch what changed on the account since the last sync; then each item by acctPlan. Changes
 * in a game only go up (anything that would come in waits for the menu).
 */
async function acctSync(pull, why) {
  const me = acctMe();
  if (!me || !acctBaseUrl() || ACCT.busy || ACCT.reload) return;
  ACCT.busy = true;
  ACCT.state = 'busy';
  acctPaint();
  let live = 0, saves = 0, camps = 0, settled = false;
  try {
    for (let round = 0; round < 3 && !settled; round++) {
      const base = acctBase(), apply = acctCanApply(), now = Date.now();
      let remote = {}, rev = -1, skipped = false;
      if (pull || round > 0) {
        const r = await acctFetch('/sync?since=' + (base.rev || 0));
        if (!r.ok) throw new Error(r.why || 'sync');
        remote = r.items || {};
        rev = r.rev || 0;
        if (typeof medalsGot === 'function') medalsGot(r.medals);
        if (r.name != null && r.name !== me.name) { me.name = r.name; acctSet(ACCT_KEY, JSON.stringify(me)); }
        ACCT.pullAt = now;
        if (apply) ACCT.asks = [];
      }
      const send = {};
      for (const item of acctItems()) {
        const sig = item.sig(), b = base.items[item.id] || { h: '', rev: 0 };
        if (sig !== b.h && !b.dt && base.items[item.id]) b.dt = ACCT.seen[item.id] || now; // (no base: never synced here, so the account's setting wins)
        const r0 = remote[item.id], R = r0 && r0.rev > (b.rev || 0) ? { ...r0, sig: acctRemoteSig(item, r0.v) } : null; // (newer than what we synced)
        const plan = acctPlan(item.kind, sig, base.items[item.id] ? b : null, R, now);
        if (plan === 'none') { if (!base.items[item.id] && (pull || round > 0)) base.items[item.id] = { h: '', rev: 0 }; continue; } // (known to be on neither side)
        if (plan === 'same') { base.items[item.id] = { h: sig, rev: R.rev }; continue; }
        if (plan === 'send') {
          if (ACCT.held[item.id] === sig) continue;
          if (item.kind === 'save' && !pull && now - (ACCT.sentAt[item.id] || 0) < ACCT_SAVE_GAP && why !== 'now') continue;
          if (!pull && now - (ACCT.seen[item.id] || 0) < ACCT_SETTLE && why !== 'now') continue;
          send[item.id] = { item, sig, b: R ? R.rev : b.rev, t: b.dt || now };
          continue;
        }
        if (!apply || (item.hold && item.hold())) { skipped = true; continue; } // (in a game, or Contingency open: wait for the menu)
        if (plan === 'take') {
          if (await item.write(R.v) && item.sig() === R.sig) { base.items[item.id] = { h: R.sig, rev: R.rev }; if (item.camp) camps++; else if (item.kind === 'save') saves++; else if (!item.quiet) live++; }
          else { ACCT.held[item.id] = item.sig(); skipped = true; } // (it didn't fit here: storage full)
          continue;
        }
        if (plan === 'merge') {
          const local = await item.read(), m = acctMergeText(item.id, local, R.v);
          if (m !== local && !(await item.write(m))) { skipped = true; continue; }
          if (m !== local && !item.quiet) live++;
          if (acctHash(m) === R.sig) base.items[item.id] = { h: item.sig(), rev: R.rev };
          else send[item.id] = { item, sig: item.sig(), b: R.rev, t: now };
          continue;
        }
        if (plan === 'ask' && item.camp) {
          // (an Ironman campaign: no choice, the copy played further stays, so two devices can't undo a turn: the owner's
          // call, Dec 3 2026)
          const pick = acctIronPick(item.camp, R);
          if (pick === 'account') {
            if (await item.write(R.v) && item.sig() === R.sig) { base.items[item.id] = { h: R.sig, rev: R.rev }; camps++; }
            else { ACCT.held[item.id] = item.sig(); skipped = true; }
            continue;
          }
          if (pick === 'here') { base.items[item.id] = { h: '\u0000', rev: R.rev }; send[item.id] = { item, sig, b: R.rev, t: now }; continue; }
        }
        if (plan === 'ask') { ACCT.asks.push({ item, remote: R }); skipped = true; }
      }
      // (the next pull asks only for what's newer than this: unless something here still waits, the menu or a choice)
      if (rev >= 0 && !skipped) base.rev = rev;
      acctKeepBase(base);
      settled = true;
      const ids = Object.keys(send);
      if (ids.length) settled = !(await acctSend(send, base));
    }
    ACCT.state = 'ok';
    ACCT.at = Date.now();
    ACCT.wait = 0;
    ACCT.due = 0;
    if (ACCT.asks.length && acctCanApply()) acctAskSoon();
  } catch (e) {
    if (acctMe()) {
      ACCT.state = 'off';
      ACCT.wait = Math.min(300e3, (ACCT.wait || 7.5e3) * 2);
      ACCT.due = Date.now() + ACCT.wait;
    }
  } finally {
    ACCT.busy = false;
    if (camps && typeof renderCampaignHub === 'function' && $('m-contingency-prog')) { try { renderCampaignHub(); } catch (e) { /* the hub isn't up */ } }
    if (live) acctReloadWhenIdle();
    else if (saves) { if (typeof syncContinue === 'function') syncContinue(); if (typeof renderSaves === 'function' && $('screen-saves') && !$('screen-saves').hidden) renderSaves(); }
    acctPaint();
  }
}

/** Send these items up; true if any clashed (the account had a newer copy: sync again, with it). */
async function acctSend(send, base) {
  const items = {}, sigs = {};
  let size = 0;
  for (const [id, s] of Object.entries(send)) {
    const v = await s.item.read();
    if (v != null && v.length > ACCT_ITEM_MAX) { ACCT.held[id] = s.sig; continue; }
    if (size + (v ? v.length : 0) > (3 << 20)) continue; // (the rest go next time: a request stays under the relay's 4 MB)
    size += v ? v.length : 0;
    items[id] = { v, t: Math.floor(s.t), b: s.b };
    sigs[id] = s.item.sig(); // (read now: the signature of what is sent)
  }
  if (!Object.keys(items).length) return false;
  const r = await acctFetch('/sync', { method: 'POST', body: JSON.stringify({ items }), keepalive: size < 60e3 });
  if (!r.ok) throw new Error(r.why || 'send');
  const now = Date.now();
  for (const [id, rev] of Object.entries(r.done || {})) {
    base.items[id] = { h: sigs[id], rev };
    ACCT.sentAt[id] = now;
    delete ACCT.seen[id];
  }
  for (const id of Object.keys(r.refused || {})) ACCT.held[id] = sigs[id];
  acctKeepBase(base);
  return Object.keys(r.clash || {}).length > 0;
}

/** Every 10 s: note what changed here, and sync when something has settled (or now and then on the menu). */
function acctTick() {
  if (!acctMe() || !acctBaseUrl() || ACCT.busy) return;
  if (ACCT.reload) { acctReloadWhenIdle(); return; }
  const now = Date.now();
  if (ACCT.due && now < ACCT.due) return;
  const base = acctBase();
  let ready = false;
  for (const item of acctItems()) {
    const b = base.items[item.id], sig = item.sig();
    if (sig === (b ? b.h : '') || ACCT.held[item.id] === sig) { delete ACCT.seen[item.id]; continue; }
    if (!ACCT.seen[item.id]) ACCT.seen[item.id] = now;
    if (now - ACCT.seen[item.id] >= ACCT_SETTLE && (item.kind !== 'save' || now - (ACCT.sentAt[item.id] || 0) >= ACCT_SAVE_GAP)) ready = true;
  }
  const pull = acctCanApply() && !document.hidden && now - ACCT.pullAt > ACCT_PULL_GAP; // (not in the background: looking at the page again pulls: acctStart)
  if (ready || pull || ACCT.state === 'off') acctSync(pull || ACCT.state === 'off');
}

/* ------------------------------------------------------------------ taking changes in */

/** Is the main menu idle (Home, nothing open over it but this dialog)? */
function acctMenuIdle() {
  if (UI.inGame || $('screen-menu').hidden || UI.menuView !== 'home') return false;
  for (const el of document.querySelectorAll('.screen')) if (!el.hidden && el.id !== 'screen-menu' && el.id !== 'screen-account') return false;
  return !document.querySelector('#m-picker:not([hidden])');
}

/**
 * Settings and progress came in: the game reads them as it starts, so it starts again, the moment the menu is idle
 * (once a minute at most: a change that won't stay put doesn't make it loop).
 */
function acctReloadWhenIdle() {
  ACCT.reload = true;
  let last = 0;
  try { last = +sessionStorage.getItem(ACCT_RELOADED) || 0; } catch (e) { last = 0; }
  if (Date.now() - last < 60e3) { ACCT.reload = false; return; }
  if (!acctMenuIdle()) { clearTimeout(ACCT.timer); ACCT.timer = setTimeout(acctReloadWhenIdle, 2000); return; }
  try { sessionStorage.setItem(ACCT_RELOADED, String(Date.now())); } catch (e) { /* no session storage: still fine */ }
  location.reload();
}

/* ------------------------------------------------------------------ signing in and out */

function acctGis() {
  if (ACCT.gis) return ACCT.gis;
  ACCT.gis = new Promise((ok, no) => {
    if (window.google && google.accounts && google.accounts.id) { ok(); return; }
    const s = document.createElement('script');
    s.src = ACCT_GSI; s.async = true;
    s.onload = () => (window.google && google.accounts && google.accounts.id ? ok() : no(new Error('gsi')));
    s.onerror = () => no(new Error('gsi'));
    document.head.appendChild(s);
  }).catch((e) => { ACCT.gis = null; throw e; });
  return ACCT.gis;
}

/** The signed-out dialog: Google's own button (its script loaded now, not before). */
async function acctShowButton() {
  const box = $('ac-gbtn');
  if (box.childElementCount) return;
  acctSay('Loading Google sign-in…');
  try { await acctGis(); } catch (e) {
    acctSay('Google sign-in couldn\'t load. Check the connection (an ad or tracker blocker can stop it too), then try again.', 'bad');
    $('ac-retry').hidden = false;
    return;
  }
  $('ac-retry').hidden = true;
  if (!ACCT.gisInit) {
    google.accounts.id.initialize({ client_id: ACCT_CLIENT_ID, callback: (r) => acctSignIn(r && r.credential), ux_mode: 'popup', auto_select: false, cancel_on_tap_outside: true, itp_support: true, use_fedcm_for_button: true });
    ACCT.gisInit = true;
  }
  box.textContent = '';
  google.accounts.id.renderButton(box, { type: 'standard', theme: 'filled_black', size: 'large', text: 'signin_with', shape: 'pill', logo_alignment: 'left', width: 260 });
  acctSay('');
}

async function acctSignIn(credential) {
  if (!credential) return;
  acctSay('Signing in…');
  let r;
  try { r = await acctFetch('/signin', { method: 'POST', body: JSON.stringify({ credential }) }); } catch (e) { r = { ok: false, why: 'net' }; }
  if (!r.ok) {
    acctSay(r.why === 'net' ? 'Couldn\'t reach the game\'s server. Check the connection and try again.' : r.why === 'often' ? 'Too many sign-ins today. Try again tomorrow.' : r.status === 503 ? 'Accounts are not available on the game\'s server yet.' : 'Google could not confirm this sign-in. Try again.', 'bad');
    return;
  }
  const sub = r.token.split('.')[0], was = acctBase();
  acctSet(ACCT_KEY, JSON.stringify({ token: r.token, name: r.name || '', expires: r.expires }));
  if (was.sub !== sub) acctKeepBase({ sub, rev: 0, at: 0, items: {} }); // (another account than before: start afresh)
  sfx('complete');
  acctSay('');
  acctPaint();
  acctStart();
  await acctSync(true, 'now');
  if (ACCT.state === 'ok' && !ACCT.reload) acctSay('Signed in. Everything here is now kept with your account too.', 'good');
}

/** Signed out (by choice, or the session ended): this device keeps everything it has. */
function acctSignedOut(msg) {
  acctSet(ACCT_KEY, null);
  acctSet(ACCT_BASE_KEY, null);
  ACCT.asks = []; ACCT.state = ''; ACCT.at = 0; ACCT.seen = {}; ACCT.held = {};
  if (typeof frForget === 'function') { acctSet(FR_KEY, null); frForget(); frPaint(); } // (js/friends.js)
  try { if (window.google && google.accounts && google.accounts.id) google.accounts.id.disableAutoSelect(); } catch (e) { /* not loaded */ }
  acctPaint();
  if (msg) acctSay(msg, 'warn');
}

async function acctSignOut() {
  try { await acctFetch('/signout', { method: 'POST' }, 8e3); } catch (e) { /* offline: the session ends by itself in time */ }
  acctSignedOut('');
  acctSay('Signed out. Everything stays on this device.', 'good');
}

async function acctForget() {
  if (!$('ac-forget-yes').checked) { acctSay('Tick the box first.', 'warn'); return; }
  let r;
  try { r = await acctFetch('/', { method: 'DELETE' }); } catch (e) { r = { ok: false }; } // (/account/: the relay takes it with or without the slash)
  if (!r.ok) { acctSay('Couldn\'t reach the game\'s server: nothing was deleted. Try again when online.', 'bad'); return; }
  acctSignedOut('');
  // (one the owner keeps off the leaderboards stays off: a scrambled number is all that's kept, for a year. privacy.html)
  const rest = r.kept ? 'the server keeps nothing for your account now but a scrambled number, for a year, as it was taken off the leaderboards' : 'the server no longer has any of your account\'s data, nor your name and times on the leaderboards';
  if (typeof ldForgot === 'function') ldForgot(); // (its name and times on the leaderboards went with it: js/leaders.js)
  acctSay(`Deleted: ${rest}. Everything on this device stays.`, 'good');
}

/* ------------------------------------------------------------------ the dialog */

function acctSay(text, kind) {
  ACCT.msg = text || '';
  const el = $('ac-msg');
  if (!el) return;
  el.textContent = ACCT.msg;
  el.className = 'cl-msg' + (kind ? ' ' + kind : '');
}

function acctAgo(at) {
  const s = Math.max(0, (Date.now() - at) / 1000);
  return s < 60 ? 'just now' : s < 3600 ? Math.floor(s / 60) + ' min ago' : s < 86400 ? Math.floor(s / 3600) + ' h ago' : 'a while ago';
}

/** The tile's round picture: the medal you wear once signed in, else the G of Google; the initial if the picture won't load. */
function acctFace(letter, me) {
  const av = $('m-acct-av'), id = me ? medalMine() : '', key = id + ':' + letter;
  if (av.dataset.k === key) return;
  av.dataset.k = key;
  av.classList.toggle('is-g', !me); av.classList.toggle('is-md', !!id);
  if (!id) { av.textContent = letter; return; }
  av.innerHTML = medalHtml(id);
  (av.querySelector('img')).onerror = () => { av.classList.remove('is-md'); av.textContent = letter; };
}

/** The menu tile and the dialog as things are. */
function acctPaint() {
  const me = acctMe(), on = !!acctBaseUrl();
  const tile = $('m-acct');
  if (!tile) return;
  tile.hidden = !on;
  const initial = me ? ((me.name || '?').trim()[0] || '?').toUpperCase() : '';
  const line = !me ? 'Google · any device' : ACCT.asks.length ? 'Choose a save' : ACCT.state === 'busy' ? 'Syncing…' : ACCT.state === 'off' ? 'Offline: will sync' : ACCT.at ? 'Synced ' + acctAgo(ACCT.at) : 'Signed in', short = !me ? 'With Google' : ACCT.at && line.startsWith('Synced') ? 'Synced' : line === 'Offline: will sync' ? 'Offline' : line; // (short: on the menu, beside Friends)
  acctFace(me ? initial : 'G', !!me);
  $('m-acct-name').textContent = me ? me.name || 'Signed in' : 'Sign in';
  $('m-acct-sub').textContent = short;
  tile.classList.toggle('is-ask', !!(me && ACCT.asks.length));
  tile.title = me ? `Signed in with Google${me.name ? ' as ' + me.name : ''}: your settings, progress and saves sync to every device you sign in on` : 'Sign in with Google to keep your settings, progress and saves on every device';
  if ($('screen-account').hidden) return;
  medalShow(); // (js/medals.js)
  $('ac-out').hidden = !!me;
  $('ac-foot').hidden = !me; $('ac-btns').hidden = !me;
  if (!me) { $('ac-name').textContent = 'Not signed in'; $('ac-state').textContent = 'Medals and progress are kept on this device'; $('ac-asks').hidden = true; acctShowButton(); return; }
  $('ac-name').textContent = me.name || 'Signed in';
  $('ac-state').textContent = line;
  $('ac-sync').disabled = ACCT.busy;
  const asks = $('ac-asks');
  asks.hidden = !ACCT.asks.length;
  if (!ACCT.asks.length) $('ac-ask-list').textContent = '';
  else {
    $('ac-ask-list').innerHTML = ACCT.asks.map((a, i) => {
      let rm = null;
      try { rm = JSON.parse(a.remote.v).meta; } catch (e) { rm = null; }
      if (a.item.camp) {
        const lm = acctContLine(a.item.camp), both = acctCanKeepBoth(a);
        return `<li class="ac-ask"><b>Contingency campaign ${a.item.camp}</b><span>This device: ${acctCampLine(lm)}</span><span>Your account: ${acctCampLine(rm)}</span>` +
          `<span class="cl-btns"><button type="button" class="btn" data-keep="here" data-i="${i}">Keep this device's</button><button type="button" class="btn" data-keep="account" data-i="${i}">Keep the account's</button>` +
          (both ? `<button type="button" class="btn" data-keep="both" data-i="${i}" title="This device's moves to free campaign slot ${acctContFree()}">Keep both</button>` : '') + '</span></li>';
      }
      const lm = acctSaveMeta(a.item.slot);
      const name = a.item.slot ? `Slot ${a.item.slot}` : 'Autosave (Continue)';
      const say = (m) => (m && typeof metaLine === 'function' ? esc((a.item.slot && m.name ? `“${m.name}” · ` : '') + metaLine(m)) : 'a saved game');
      return `<li class="ac-ask"><b>${name}</b><span>This device: ${say(lm)}</span><span>Your account: ${say(rm)}</span>` +
        `<span class="cl-btns"><button type="button" class="btn" data-keep="here" data-i="${i}">Keep this device's</button><button type="button" class="btn" data-keep="account" data-i="${i}">Keep the account's</button></span></li>`;
    }).join('');
  }
}

/** A Contingency campaign's line for the choice: callsign, year, territories, difficulty, when last played. */
function acctCampLine(m) {
  if (!m || typeof m !== 'object') return 'a campaign';
  const cs = typeof CONT_CS_NAMES !== 'undefined' && CONT_CS_NAMES[m.cs] ? CONT_CS_NAMES[m.cs] : 'Campaign';
  const line = typeof cgSlotLine === 'function' ? cgSlotLine(m) : esc(`T+${m.turn}`);
  const when = m.at ? (typeof cgWhen === 'function' ? cgWhen(m.at) : new Date(m.at).toLocaleString()) : '';
  return `${esc(cs)} · ${line}${when ? ' · last played ' + esc(when) : ''}`;
}
/**
 * An Ironman campaign changed on two devices: which copy stays, with no choice offered ('here', 'account'; '' when
 * either isn't Ironman or they're different campaigns). The one played further (more turns, then more territories
 * held), then the one played last.
 */
function acctIronPick(id, R) {
  let rm = null;
  try { rm = JSON.parse(R.v).meta; } catch (e) { rm = null; }
  const lm = acctContLine(id);
  if (!rm || !lm || !rm.iron || !lm.iron || rm.seed !== lm.seed) return '';
  const k = (m) => [m.turn || 0, m.held || 0, m.at || 0];
  const a = k(lm), b = k(rm);
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i] ? 'here' : 'account';
  return 'here';
}
/** Can both campaigns stay (two different runs, and a free slot here for this device's)? */
function acctCanKeepBoth(a) {
  if (!a.item.camp) return false;
  let rm = null;
  try { rm = JSON.parse(a.remote.v).meta; } catch (e) { rm = null; }
  const lm = acctContLine(a.item.camp);
  return !!(rm && lm && rm.seed !== lm.seed && acctContFree());
}

/**
 * A choice made: the other copy is replaced (this device's goes up, or the account's comes down); for two different
 * Contingency campaigns, 'both': this device's moves to a free slot (and goes up from there), the account's comes in.
 */
async function acctKeep(i, which) {
  const a = ACCT.asks[i];
  if (!a || ACCT.busy) return;
  if (which === 'both' && !(acctCanKeepBoth(a) && acctContMove(a.item.camp, acctContFree()))) return;
  ACCT.asks.splice(i, 1);
  const base = acctBase();
  if (which === 'account' || which === 'both') {
    if (await a.item.write(a.remote.v)) base.items[a.item.id] = { h: a.item.sig(), rev: a.remote.rev };
    acctKeepBase(base);
    if (typeof syncContinue === 'function') syncContinue();
  } else {
    base.items[a.item.id] = { h: '\u0000', rev: a.remote.rev }; // (this device's counts as changed since the account's)
    acctKeepBase(base);
    ACCT.sentAt[a.item.id] = 0;
  }
  acctPaint();
  await acctSync(false, 'now');
}

function openAccount() {
  if (!acctBaseUrl()) return;
  $('screen-account').hidden = false;
  acctSay(ACCT.msg);
  medalSel = ''; $('ac-say').textContent = ''; metaCampaign(); metaMulti(false);
  acctPaint();
  document.querySelector('#screen-account .ac-card').scrollTop = 0;
  if (acctMe() && !ACCT.busy && Date.now() - ACCT.pullAt > 15e3) acctSync(true, 'now');
}
function closeAccount() { $('screen-account').hidden = true; }

/** Saves changed on both devices: the dialog opens to ask, the moment the menu is idle. */
function acctAskSoon() {
  acctPaint();
  if (!$('screen-account').hidden) return;
  if (acctMenuIdle()) openAccount(); else setTimeout(() => { if (ACCT.asks.length && acctMenuIdle()) openAccount(); }, 3000);
}

function initAccount() {
  if (!$('m-acct')) return;
  $('m-acct').onclick = () => { sfx('click'); openAccount(); };
  $('ac-close').onclick = () => { sfx('click'); closeAccount(); };
  $('ac-sync').onclick = () => { sfx('click'); acctSync(true, 'now'); };
  $('ac-signout').onclick = () => { sfx('click'); acctSignOut(); };
  $('ac-forget').onclick = () => { sfx('click'); acctForget(); };
  $('ac-retry').onclick = () => { sfx('click'); acctShowButton(); };
  $('ac-ask-list').addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-keep]');
    if (b) { sfx('click'); acctKeep(+b.dataset.i, b.dataset.keep); }
  });
  $('screen-account').addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape' && !e.isComposing) { e.preventDefault(); closeAccount(); }
  });
  acctPaint();
  let back = 0;
  try { back = +sessionStorage.getItem(ACCT_RELOADED) || 0; } catch (e) { back = 0; }
  if (back && Date.now() - back < 30e3 && acctMe()) setTimeout(() => toast('Loaded your settings and progress from your Google account.', 'good'), 600);
  if (!acctMe() || !acctBaseUrl()) return;
  acctStart();
  setTimeout(() => acctSync(true), 300);
}

/** The sync's clock and listeners (once): from the page's start when signed in, or from signing in. */
function acctStart() {
  if (ACCT.started) return;
  ACCT.started = true;
  setInterval(acctTick, ACCT_TICK);
  window.addEventListener('online', () => { ACCT.due = 0; acctSync(true); });
  document.addEventListener('visibilitychange', () => {
    if (!acctMe()) return;
    if (document.visibilityState === 'visible') { if (acctCanApply() && Date.now() - ACCT.pullAt > 30e3) acctSync(true); }
    else acctSync(false, 'now'); // (going away: what changed goes up now)
  });
}

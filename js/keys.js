'use strict';
/*
 * Terrafall — custom keys: the map's keys (MAP_KEYS and SHIFT_KEYS in js/ui.js, W A S D, Photo mode, Boosts) can be changed on the
 * shortcut sheet (Change keys; also Settings on the pause and the main menu). Interface only: a key never reaches the game's state.
 *  - An action's id is the key it comes with: 'b', 'shift+f', 'tab'. keyOf(e) says which action a press means now, and every
 *    listener asks it instead of the letter. What isn't an action (Esc, Space, arrows, 1–9...) comes back as itself.
 *  - The letters on an open panel's buttons and on the Build menu's cards are not changed: with a panel open they come first, as ever.
 *    Only a letter the player gave to moving the map does that alone (keyPans).
 *  - Taking another action's key swaps the two. Kept in KEYS_AT { id: key }, only what was changed ('' : no key), and with the
 *    account (js/account.js).
 *  - The keys named in hints, How to play and on buttons follow (keyDress): the texts are written with the keys as they come. Nothing of
 *    that runs until a key has been changed.
 */
const KEYS_AT = 'terrafall.keys';
const KEYS_NAMED = { tab: 'Tab', home: 'Home', end: 'End', pageup: 'Page Up', pagedown: 'Page Down', insert: 'Insert', capslock: 'Caps Lock' };
const KB = { own: {}, fwd: new Map(), acts: null, edit: false, wait: '', msg: '', held: new Map(), was: new Map(), seen: new WeakSet(), eye: null };

/** Every action that can have another key: { id, group, label, more (keys it also has) }. */
function keyActs() {
  if (KB.acts) return KB.acts;
  const pan = { w: 'up', s: 'down', a: 'left', d: 'right' };
  const L = Object.keys(pan).map((id) => ({ id, group: 'camera', label: `Move the map ${pan[id]}`, pan: true, more: [] }));
  for (const b of MAP_KEYS) L.push({ id: b.keys[0], more: b.keys.slice(1), group: b.group, label: b.label });
  for (const k in SHIFT_KEYS) L.push({ id: 'shift+' + k, more: [], group: SHIFT_KEYS[k].group, label: SHIFT_KEYS[k].label });
  L.push({ id: 'shift+p', more: [], group: 'game', label: 'Photo mode' }, { id: '`', more: [], group: 'game', label: 'Boosts' });
  return (KB.acts = L);
}
function keyNow(id) { return id in KB.own ? KB.own[id] : id; }
/** A key's name for the player. */
function keyName(c, small) {
  if (!c) return small ? '–' : 'no key';
  const sh = c.startsWith('shift+'), k = sh ? c.slice(6) : c, n = KEYS_NAMED[k] || (k === '-' ? '−' : k.toUpperCase());
  return (sh ? (small ? '⇧' : 'Shift+') : '') + n;
}
/** The keys as they stand: from what is pressed to the action. */
function keysBuild() {
  const F = KB.fwd = new Map(), A = keyActs();
  for (const a of A) if (a.id in KB.own && KB.own[a.id]) F.set(KB.own[a.id], a.id);
  for (const a of A) if (!(a.id in KB.own) && !F.has(a.id)) F.set(a.id, a.id);
  for (const a of A) for (const k of a.more) if (!F.has(k)) F.set(k, a.id); // (Home, =, _: until something else has them)
}
/** The key pressed, as it is kept: Shift is part of it for letters and named keys (with the others it makes another sign). */
function keyChord(e) {
  const k = (e.key || '').toLowerCase();
  return e.shiftKey && (/^[a-z]$/.test(k) || KEYS_NAMED[k] || (k.length === 1 && k !== k.toUpperCase())) ? 'shift+' + k : k;
}
/** The action a press means ('' : none any more; not an action: the key itself). plain: as if Shift were up. */
function keyOf(e, plain) {
  if (!KB.fwd.size) keysBuild();
  const c = keyChord(e), k = (e.key || '').toLowerCase();
  if (!plain && KB.fwd.has(c)) return KB.fwd.get(c);
  if (KB.fwd.has(k)) return KB.fwd.get(k);
  return keyActs().some((a) => a.id === k) ? '' : k;
}
/** Has the player given this letter to moving the map? */
function keyPans(k) { if (!KB.fwd.size) keysBuild(); const id = KB.fwd.get(k); return !!id && id !== k && !!PAN_KEYS[id] && id.length === 1; }
/** Has this press a Shift shortcut of its own? */
function keyShifted(e) { if (!KB.fwd.size) keysBuild(); const c = keyChord(e); return c.startsWith('shift+') && KB.fwd.has(c); }
/** Do what the action does. false: nothing, or not now. */
function keyRun(id) {
  const s = id.startsWith('shift+') && SHIFT_KEYS[id.slice(6)];
  if (s) { if (s.when && !s.when()) return false; s.run(); return true; }
  const b = MAP_KEYS.find((q) => q.keys[0] === id);
  return !!b && b.run() !== false;
}

function keysLoad() {
  KB.own = {};
  try {
    const o = JSON.parse(localStorage.getItem(KEYS_AT) || '{}'), used = new Set();
    for (const a of keyActs()) { // (only what is an action today, on a key that may be used, each key once)
      const v = o && o[a.id];
      if (typeof v !== 'string' || v === a.id || (v && (keyNo(v, a) || used.has(v)))) continue;
      KB.own[a.id] = v; used.add(v);
    }
  } catch (e) { KB.own = {}; }
  keysBuild();
}
function keysSave() {
  for (const id in KB.own) if (KB.own[id] === id) delete KB.own[id];
  try { if (Object.keys(KB.own).length) localStorage.setItem(KEYS_AT, JSON.stringify(KB.own)); else localStorage.removeItem(KEYS_AT); } catch (e) { /* this visit only */ }
  keysBuild(); keyDressAll();
}
/** Why a key can't be had by this action ('' : it can). */
function keyNo(c, a) {
  const k = c.replace(/^shift\+(?=.)/, '');
  if (/^[0-9]$/.test(k)) return 'Numbers pick your groups and armies.';
  if (k === '/') return '/ opens this sheet.';
  if (!(k.length === 1 && k !== ' ') && !KEYS_NAMED[k]) return 'That key can\'t be used.';
  if (a.pan && c !== k) return 'Moving the map takes a key without Shift. Shift makes it faster.';
  if (a.pan && KEYS_NAMED[k] === 'Tab') return 'That key can\'t be used for moving the map.';
  return '';
}
/** What else has this key now. A key that moves the map has it with Shift too. */
function keyClash(c, a) {
  const plain = c.replace(/^shift\+(?=.)/, '');
  return keyActs().filter((b) => { const n = b !== a && keyNow(b.id); return n && (n === c || (a.pan && n === 'shift+' + c) || (b.pan && n === plain)); });
}
/** Give an action a key; who had it takes the old one if it can. Returns what to say. */
function keySet(id, c) {
  const a = keyActs().find((b) => b.id === id), old = keyNow(id), no = keyNo(c, a);
  if (no) return no;
  if (c === old) return '';
  const them = keyClash(c, a);
  if (c.startsWith('shift+') && them.some((b) => b.pan)) return `${keyName(c.slice(6))} moves the map, with Shift too. Pick another key.`;
  KB.own[id] = c;
  const said = [];
  for (const b of them) {
    const had = keyNow(b.id), want = had.startsWith('shift+') && old && !old.startsWith('shift+') ? 'shift+' + old : old;
    KB.own[b.id] = '';
    if (want && !keyNo(want, b) && !keyClash(want, b).length) KB.own[b.id] = want;
    said.push(KB.own[b.id] ? `${keyShort(b)} is now ${keyName(KB.own[b.id])}.` : `${keyShort(b)} has no key now.`);
  }
  keysSave();
  return `${keyShort(a)}: ${keyName(c)}. ${said.join(' ')}`.trim();
}
/** An action in a few words: its label up to the first bracket, colon or comma. */
function keyShort(a) { if (a.id === 'shift+z') return 'Give an army a commander'; const s = a.label.split(/[:(]|, /)[0].replace(/^Toggle (the )?/, '').trim(); return s[0].toUpperCase() + s.slice(1); }

/* ---- changing them, on the shortcut sheet */

const KEY_GROUPS = [['camera', 'Camera'], ['selection', 'Selection'], ['army', 'Army'], ['build', 'Build and Paths'], ['paths', 'Build and Paths'], ['panels', 'Panels'], ['game', 'Game']];
function keysEdit(on) { KB.edit = on; KB.wait = ''; KB.msg = ''; renderKeys(); $('keys-body').scrollTop = 0; }
/** The sheet's head: Change keys, or Reset all and Done. */
function keysHead() {
  const n = Object.keys(KB.own).length;
  $('keys-title').textContent = KB.edit ? 'Change keys' : 'Keyboard shortcuts';
  $('keys-hint').innerHTML = KB.edit ? (KB.msg ? esc(KB.msg) : 'Click a key, then press the new one. Letters on panel buttons and Build cards stay as they are.') : '<kbd>/</kbd> toggles this sheet · <kbd>Esc</kbd> closes it';
  $('keys-edit').textContent = KB.edit ? 'Done' : 'Change keys';
  $('keys-reset').hidden = !KB.edit; $('keys-reset').disabled = !n;
}
function keysEditBody() {
  const seen = new Set();
  return KEY_GROUPS.filter(([, t]) => !seen.has(t) && seen.add(t)).map(([, title]) => {
    const gs = KEY_GROUPS.filter((q) => q[1] === title).map((q) => q[0]), L = keyActs().filter((a) => gs.includes(a.group));
    return `<section class="ks-group ke-group"><h3>${title}</h3><ul>${L.map((a) => {
      const c = keyNow(a.id), own = a.id in KB.own, w = KB.wait === a.id;
      return `<li class="${w ? 'wait' : ''}"><span title="${esc(a.label)}">${esc(keyShort(a))}</span>${own ? `<button type="button" class="ke-back" data-ke-back="${esc(a.id)}" title="Back to ${esc(keyName(a.id))}" aria-label="${esc(keyShort(a))}: back to ${esc(keyName(a.id))}">↺</button>` : ''}`
        + `<button type="button" class="ke-key${own ? ' own' : ''}${c ? '' : ' none'}" data-ke="${esc(a.id)}" aria-label="${esc(keyShort(a))}: ${w ? 'press a key' : esc(keyName(c))}">${w ? 'Press a key' : c ? esc(keyName(c)) : 'No key'}</button></li>`;
    }).join('')}</ul></section>`;
  }).join('');
}
function keysPaint(focus) {
  renderKeys();
  const b = focus && $('keys-body').querySelector(`[data-ke="${CSS.escape(focus)}"]`);
  if (b) b.focus({ preventScroll: true });
}
/** Before every other listener: the key being picked; and Esc on the sheet over the main menu. */
function keysPress(e) {
  if ($('screen-keys').hidden) return;
  const k = (e.key || '').toLowerCase(), stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
  if (KB.wait) {
    if (['shift', 'control', 'alt', 'meta', 'altgraph'].includes(k)) return;
    stop();
    if (e.repeat) return;
    const id = KB.wait;
    KB.wait = '';
    if (k !== 'escape') KB.msg = e.ctrlKey || e.metaKey || e.altKey ? 'Only Shift can be part of a key here.' : keySet(id, keyChord(e));
    keysPaint(id);
  } else if (KB.edit && k === 'escape') { stop(); if (!e.repeat) keysEdit(false); $('keys-edit').focus({ preventScroll: true }); }
  else if (!UI.inGame && (k === 'escape' || k === SHORTCUT_SHEET_KEY)) { stop(); closeKeys(); }
}

/* ---- the keys named in texts and on buttons */

const KEY_WORDS = { // what a key's action is called where a text says "Name (key)" or "key Name"
  b: /^Build\b/, p: /^(Paths|Roads)\b/, r: /^(Paths|Roads)\b/, g: /^Bridges?\b/, v: /^Ramps?\b/, e: /^Pave\b/, o: /^Arrows\b/, l: /^Junctions?\b/, x: /^Walls?\b/, n: /^Rail(?! Station)\b/, k: /^Pipes?\b/,
  z: /^Route to\b/, t: /^Traffic\b/, q: /^Army\b/, c: /^(Recall|recall|calls)\b/, h: /^Base\b/, m: /^[Mm]inimap\b/, y: /^(Economy|Alloy|Ore)\b/, i: /^Statistics\b/, ',': /^Idle\b/, '.': /^Ping\b/, '[': /×/, ']': /×/, u: /^(Underground|SURFACE)/, tab: /^[Cc]ommand/, f: /^(your next army|steps|then)\b/,
};
const KEY_BUTTONS = '.tool, #banner-seg button, #banner-route, #banner-traffic, #banner-goods, #banner-railnet';
/** The action a <kbd> names, or '' when it is a panel's letter, a number or a key of its own. */
function keyNamed(el) {
  let t = el.textContent.trim().toLowerCase();
  if (t === '−') t = '-';
  if (/^(⇧|shift\+)./.test(t)) return 'shift+' + t.replace(/^(⇧|shift\+)/, '');
  if (!keyActs().some((a) => a.id === t)) return '';
  const btn = el.closest('button');
  if (btn) return btn.matches(KEY_BUTTONS) ? t : '';
  let P = '', N = '';
  for (let n = el.previousSibling; n && P.length < 70; n = n.previousSibling) P = n.textContent + P;
  for (let n = el.nextSibling; n && N.length < 60; n = n.nextSibling) N += n.textContent;
  P = P.replace(/\s+/g, ' '); N = N.replace(/\s+/g, ' ');
  if (el.parentNode.tagName === 'SPAN' && el.parentNode.classList.contains('keys') && el.parentNode.previousSibling) { const q = el.parentNode.previousSibling; P = q.textContent.replace(/\s+/g, ' ').slice(-60) + P; } // (How to play wraps "(Q)" in a span of its own: helpMarkKeys)
  P = P.replace(/ $/, ' ');
  if (/(Ctrl|⌘|Alt|⌥)\/?(⌘|Ctrl)?\+$/.test(P) || /(Ctrl|⌘) \+ $/.test(P)) return '';
  if (/Shift ?\+ ?$/.test(P)) return PAN_KEYS[t] ? t : 'shift+' + t;
  if (/\bShift\+[WASD]+$/.test(P)) return t;
  if (PAN_KEYS[t]) return /^[WASD]/.test(N) || /[WASD]$/.test(P) ? t : '';
  if (t === '[' || t === ']') return /tiles across; ?(\[ and )?$/.test(P) ? '' : t;
  if (t === '+' || t === '-') return /resize/.test(N) ? '' : t;
  if (t === 'tab') return /^ (steps through|goes from)|^\) picks/.test(N) ? '' : t;
  if (';?`.,j'.includes(t)) return t;
  if (t === 'b' && (/^ ?[1-6]/.test(N) || /^ (R lays|X walls)/.test(N))) return t;
  if (/[0-9] $/.test(P) || /→ \(?$/.test(P)) return '';
  const lab = el.previousElementSibling && el.previousElementSibling.tagName === 'B' ? el.previousElementSibling : el.parentNode.classList.contains('keys') && el.parentNode.previousElementSibling, tail = P.slice(P.lastIndexOf(lab ? lab.textContent : '\n') + (lab ? lab.textContent.length : 0));
  if (lab && lab.tagName === 'B' && /^,? ?\(?$/.test(tail)) return KEY_WORDS[t] && KEY_WORDS[t].test(lab.textContent.trim()) ? t : '';
  if (KEY_WORDS[t] && KEY_WORDS[t].test(N.trim()) && !/Inside it: [^.;]*$|panel: [^.;]*$/.test(P)) return t;
  if (t === 'u') return /^ (looks|shows|turns|the|goes)|^,|^ first|^\)( and| looks| turns)?/.test(N) && !/panel( opens)?,? $|top \($/.test(P) && !/^ on a/.test(N) ? t : '';
  if (t === 'y') return /adds a container/.test(N) ? '' : t;
  if (t === 'i') return /^, or Statistics/.test(N) || /opens and closes|panel/.test(P + N) && !/[;,] $/.test(P) ? t : '';
  if (t === 'q') return /(Army panel(?:'s Space tab)?|Army|warbot) \($/.test(P) ? t : '';
  if (t === 'c') return /(selected, |press |right-click, |anywhere, |group\. )$/.test(P) ? t : '';
  if (t === 'h') return /^ or Home|^, J/.test(N) ? t : '';
  if (t === 'j') return t;
  if (t === 'm') return /chip \(or $/.test(P) ? t : '';
  if (t === 'f') return /^ (does the same|to select|stops)|^ then/.test(N) || /^F$/.test(P + 'F') && !!el.closest('.ar-keys') ? t : '';
  if (t === 'v') return /Ramps, \(?$/.test(P) ? t : '';
  if (t === 'n') return /in Paths \($/.test(P) ? t : '';
  if (t === 'z') return /Route to \($/.test(P) ? t : '';
  if (t === 'r' || t === 'x') return /B $/.test(P) || t === 'x' ? '' : /^ Paths/.test(N) ? t : '';
  return '';
}
/** Put the player's keys in every <kbd> under root that names a map key. */
function keyDress(root) {
  const L = [];
  for (const el of root.tagName === 'KBD' ? [root] : root.querySelectorAll('kbd')) {
    if (KB.seen.has(el) || el.closest('#screen-keys')) continue;
    KB.seen.add(el);
    const id = keyNamed(el);
    if (id && id in KB.own) L.push([el, id]);
  }
  for (const [el, id] of L) {
    const orig = el.textContent, pre = [], gap = el.previousSibling, sh = gap && gap.previousSibling;
    if (id.startsWith('shift+') && !/^(⇧|Shift\+)/.test(orig) && gap.nodeType === 3 && /^ ?\+ ?$/.test(gap.data) && sh && sh.tagName === 'KBD') { pre.push([gap, gap.data], [sh.firstChild, 'Shift'], [sh, null]); gap.data = ''; sh.firstChild.data = ''; sh.hidden = true; }
    el.textContent = keyName(KB.own[id], !!el.closest('button'));
    KB.was.set(el, { orig, now: el.textContent, pre });
  }
}
function keyDressAll() {
  for (const [el, w] of KB.was) { // (as the texts were written, then the keys of now)
    if (el.textContent === w.now) el.textContent = w.orig;
    for (const [n, d] of w.pre) if (d === null) n.hidden = false; else n.data = d;
  }
  KB.was.clear(); KB.seen = new WeakSet();
  const any = Object.keys(KB.own).length > 0;
  if (any) keyDress(document.body);
  if (any && !KB.eye) {
    KB.eye = new MutationObserver((L) => {
      for (const m of L) for (const n of m.addedNodes) if (n.nodeType === 1 && n.isConnected) keyDress(n);
      if (KB.was.size > 400) for (const el of KB.was.keys()) if (!el.isConnected) KB.was.delete(el);
    });
    KB.eye.observe(document.body, { childList: true, subtree: true });
  } else if (!any && KB.eye) { KB.eye.disconnect(); KB.eye = null; }
}

function initKeys() {
  keysLoad();
  window.addEventListener('keydown', keysPress, true);
  $('keys-edit').onclick = () => { sfx('click'); keysEdit(!KB.edit); };
  $('keys-reset').onclick = () => { sfx('click'); KB.own = {}; keysSave(); KB.wait = ''; KB.msg = 'Every key is back to how it came.'; renderKeys(); };
  $('p-changekeys').onclick = () => { sfx('click'); if (openKeys(true)) keysEdit(true); };
  $('keys-body').addEventListener('click', (e) => {
    const b = e.target.closest('[data-ke]'), r = e.target.closest('[data-ke-back]');
    if (!b && !r) { if (KB.wait) { KB.wait = ''; renderKeys(); } return; }
    sfx('click');
    if (r) { KB.wait = ''; const id = r.dataset.keBack; KB.msg = keySet(id, id); keysPaint(id); return; }
    KB.wait = KB.wait === b.dataset.ke ? '' : b.dataset.ke; KB.msg = ''; keysPaint(b.dataset.ke);
  });
  // (a tooltip that names a Shift shortcut or a tool's key: written anew as the mouse gets there)
  window.addEventListener('pointerover', (e) => {
    const el = KB.eye && e.target.closest && e.target.closest('[title]');
    if (!el || el.dataset.kt === el.title || el.closest('#screen-keys')) return;
    const tool = el.matches(KEY_BUTTONS) || /^(mm-|btn-)/.test(el.id);
    el.title = el.title.replace(/\((Shift\+)?([A-Z])\)/g, (m, s, k) => { const id = (s ? 'shift+' : '') + k.toLowerCase(); return (s || tool) && id in KB.own ? `(${keyName(KB.own[id])})` : m; });
    el.dataset.kt = el.title;
  }, true);
}
initKeys();

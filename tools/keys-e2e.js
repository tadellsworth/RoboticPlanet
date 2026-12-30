// Browser check for custom keys (js/keys.js), on index.html from file:// (no server): the keys as they come do what they did;
// a key changed on the sheet works and its old one doesn't; a taken key swaps; the map moves with a changed key and stops as it is
// let go; what can't be a key is refused; panels' and Build cards' letters stay; Photo mode and Boosts; the keys named in How to
// play and on the toolbar follow; kept over a reload; junk in the store is dropped; Reset all; from the main menu's Settings.
// Usage: node tools/keys-e2e.js [outDir]   (outDir: screenshots)
const path = require('node:path'), fs = require('node:fs');
const { chromium } = require('playwright');
const out = process.argv[2] || '';
if (out) fs.mkdirSync(out, { recursive: true });
const url = 'file://' + path.join(__dirname, '..', 'index.html') + '?relay=ws://127.0.0.1:1';
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x ?? ''))); if (!ok) fails++; };

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: out ? 2 : 1 });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.addInitScript(() => { window.BOTFALL_NO_SW = true; });
  const ev = (f, a) => p.evaluate(f, a), shot = (n) => out && p.screenshot({ path: path.join(out, n + '.png') });
  const load = async () => { await p.goto(url); await p.waitForFunction(() => typeof KB !== 'undefined' && !document.getElementById('screen-menu').hidden, null, { timeout: 60000 }); await p.waitForTimeout(800); };
  const start = async () => {
    await ev(() => startNewGame({ difficulty: 'easy', mode: 'colony', size: 1, biome: 'desert', seed: 7 }));
    await p.waitForFunction(() => UI.inGame, null, { timeout: 60000 });
    for (let i = 0; i < 40 && await ev(() => !!UI.briefing || topScreen() !== null && topScreen() !== undefined && !!topScreen()); i++) { await p.keyboard.press('Enter'); await p.waitForTimeout(400); }
    await ev(() => { closeSheet(); });
  };
  const press = async (k) => { await p.keyboard.press(k); await p.waitForTimeout(120); };
  const sheet = async () => { await ev(() => openKeys()); await p.click('#keys-edit'); };
  const set = async (id, k) => { await p.click(`[data-ke="${id}"]`); await press(k); return p.textContent('#keys-hint'); };
  const buildOpen = () => ev(() => UI.sheetKind === 'build');

  await load();
  await start();
  check('in a game, nothing over it', await ev(() => UI.inGame && !topScreen()), await ev(() => String(topScreen())));

  // As they come: every key is its own action.
  check('every key as it comes is its own action', await ev(() => keyActs().every((a) => { const s = a.id.startsWith('shift+'), k = s ? a.id.slice(6) : a.id; return keyOf({ key: s ? k.toUpperCase() : k, shiftKey: s }) === a.id; })));
  check('no two actions come with one key', await ev(() => { const L = keyActs().flatMap((a) => [a.id, ...a.more]); return new Set(L).size === L.length; }));
  await ev(() => { window.ran = []; for (const m of MAP_KEYS) { const f = m.run; m.run = (...a) => { ran.push(m.keys[0]); return f(...a); }; } for (const k in SHIFT_KEYS) { const f = SHIFT_KEYS[k].run; SHIFT_KEYS[k].run = (...a) => { ran.push('shift+' + k); return f(...a); }; } });
  const ran = () => ev(() => ran.splice(0).join(' '));
  await press('h'); check('H: the base', await ran() === 'h');
  await press('Home'); check('Home: the base too', await ran() === 'h');
  await press('Shift+B'); check('Shift+B', await ran() === 'shift+b'); await ev(() => closeSheet());
  await ran();

  // Changing one.
  await sheet(); await shot('1-change');
  await p.click('[data-ke="h"]'); await shot('2-press');
  await press('Escape');
  check('Esc while a key is picked keeps the old key', await ev(() => !KB.wait && KB.edit && !('h' in KB.own)));
  let say = await set('h', ';'); // (; belongs to the front's robots)
  check('a taken key swaps, and says so', await ev(() => KB.own.h === ';' && KB.own[';'] === 'h'), say);
  check('what it says names both', /;/.test(say) && /is now H/.test(say), say);
  await shot('3-swapped');
  say = await set('b', '3'); check('a number is refused', /Numbers/.test(say) && await ev(() => !('b' in KB.own)), say);
  say = await set('b', 'F5'); check('F5 is refused', /can't be used/.test(say), say);
  say = await set('b', '/'); check('/ is refused', /opens this sheet/.test(say), say);
  say = await set('b', 'Shift+W'); check('Shift + a map key is refused', /moves the map/.test(say) && await ev(() => !('b' in KB.own)), say);
  say = await set('w', 'Shift+K'); check('moving the map takes no Shift', /without Shift/.test(say), say);
  say = await set('w', 'e'); check('E moves the map up; Pave has W, and Shift+E gave way', await ev(() => KB.own.w === 'e' && KB.own.e === 'w' && KB.own['shift+e'] === 'shift+w'), [say, await ev(() => KB.own)]);
  await set('shift+p', 'Shift+Q').catch(() => 0);
  check('Photo mode moved', await ev(() => KB.own['shift+p'] === 'shift+q'), await ev(() => KB.own));
  await press('Escape'); check('Esc leaves Change keys, the sheet stays', await ev(() => !KB.edit && !document.getElementById('screen-keys').hidden));
  check('the sheet shows the new key', /;/.test(await ev(() => [...document.querySelectorAll('#keys-body li, #keys-body .ks-row, #keys-body tr')].map((e) => e.textContent).find((t) => /base/i.test(t)) || document.getElementById('keys-body').textContent)));
  await press('Escape'); check('Esc closes it', await ev(() => document.getElementById('screen-keys').hidden));
  await ran();

  await press(';'); check('; goes to the base now', await ran() === 'h');
  await press('h'); check('H does the other one', await ran() === ';');
  const y0 = await ev(() => R.cam.y);
  await p.keyboard.down('e'); await p.waitForTimeout(500);
  const y1 = await ev(() => R.cam.y), held = await ev(() => [...R.keys].join());
  await p.keyboard.up('e'); await p.waitForTimeout(80);
  check('E held moves the map up', held === 'w' && y1 < y0, [held, y0, y1]);
  check('let go: it stops', await ev(() => R.keys.size === 0));
  await p.keyboard.down('Shift'); await p.keyboard.down('E'); await p.waitForTimeout(150);
  const fast = await ev(() => [...R.keys].join() + R.panFast); await p.keyboard.up('Shift'); await p.keyboard.up('e'); await p.waitForTimeout(80);
  check('Shift+E: faster, and it stops though Shift went up first', fast === 'wtrue' && await ev(() => R.keys.size === 0), fast);
  await ran(); await press('w'); check('W is Pave', /^e$/.test(await ran())); await press('Escape'); await press('Escape');
  await ev(() => { const o = topScreen(); if (o) o.hidden = true; UI.paused = false; });
  await press('Shift+Q'); check('Shift+Q: Photo mode', await ev(() => document.body.className.includes('photo') || (typeof PHOTO !== 'undefined' && !!PHOTO.on)), await ev(() => document.body.className)); await press('Escape');

  // Texts.
  check('the toolbar shows the key', await ev(() => document.querySelector('#btn-home kbd').textContent) === ';', await ev(() => document.querySelector('#btn-home kbd').textContent));
  const help = await ev(() => { const H = document.getElementById('screen-help').textContent.replace(/\s+/g, ' '); return { home: /; or Home your base/.test(H), pan: /Pan with EASD/.test(H), pave: /W Pave/.test(H), army: /Q Army panel/.test(H), hold: /H Hold, G Defend/.test(H), photo: /Shift\+Q/.test(H) }; });
  check('How to play names the new keys, and panel letters stay', Object.values(help).every(Boolean), help);

  // Kept.
  await load();
  check('kept over a reload', await ev(() => KB.own.h === ';' && keyOf({ key: ';' }) === 'h'));
  check('goes with the account', await ev(() => ACCT_SETTINGS.includes('terrafall.keys')));
  await p.click('#m-settings'); await p.waitForTimeout(300); await shot('4-settings');
  await p.click('#p-changekeys'); await p.waitForTimeout(200);
  check('from the main menu\'s Settings', await ev(() => !document.getElementById('screen-keys').hidden && KB.edit)); await shot('5-from-menu');
  await p.click('[data-ke-back="h"]');
  check('one key back: the other comes back too', await ev(() => !('h' in KB.own) && !(';' in KB.own)), await ev(() => KB.own));
  await p.click('#keys-reset');
  check('Reset all', await ev(() => !Object.keys(KB.own).length && localStorage.getItem('terrafall.keys') === null && document.querySelector('#btn-home kbd').textContent === 'H' && !KB.eye));
  check('How to play is as it was written', await ev(() => { const H = document.getElementById('screen-help').textContent.replace(/\s+/g, ' '); return /H or Home your base/.test(H) && /Pan with WASD/.test(H) && !document.querySelector('#screen-help kbd[hidden]'); }));
  await press('Escape'); await press('Escape');
  check('Esc twice: back in Settings', await ev(() => document.getElementById('screen-keys').hidden && !document.getElementById('screen-pause').hidden && !UI.inGame && !UI.paused));
  await ev(() => localStorage.setItem('terrafall.keys', '{"h":"5","b":"q","q":"q","zz":"k","t":7,"r":"q"}'));
  await load();
  check('junk is dropped, one key has one action', await ev(() => JSON.stringify(KB.own)) === '{"b":"q"}', await ev(() => KB.own));

  // The Build menu: its letters stay, unless one moves the map.
  await ev(() => { KB.own = {}; keysSave(); }); await start();
  await press('b'); await p.waitForTimeout(300);
  const card = await ev(() => { const c = document.querySelector('#sheet [data-key]'); return c && c.dataset.key; });
  if (!card) await shot('x-build');
  check('the Build menu has its letters', !!card, card);
  await ev(() => { closeSheet(); keySet('w', 'e'); keySet('s', 'r'); });
  await press('b'); await p.waitForTimeout(200); await p.keyboard.down('r'); await p.waitForTimeout(150);
  check('R given to the map: in the Build menu it moves the map', await ev(() => [...R.keys].join()) === 's' && await buildOpen(), await ev(() => [...R.keys].join() + R.mode)); await p.keyboard.up('r');
  check('and its card shows no letter', await ev(() => ![...document.querySelectorAll('#sheet .bcard kbd')].some((e) => e.textContent === 'E')), await ev(() => [...document.querySelectorAll('#sheet .bcard')].filter((c) => [...c.querySelectorAll('kbd')].some((e) => e.textContent === 'E')).map((c) => c.outerHTML.slice(0, 300))));
  check('no errors on the page', !errs.length, errs);
  await b.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();

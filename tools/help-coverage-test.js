#!/usr/bin/env node
// Keeps the in-game How to play (#screen-help in index.html) current with the game: every building a player can
// build and every robot they can make is named in it, every contents link has its section, every section ends with
// a "Back to top" link, and nothing quotes a fixed number of missions. And what the map picker needs of every map
// (SHAPE_PRESETS in js/defs.js), and Recent updates and What's new, the main menu's row of pictures (both js/news.js),
// below. Run: node tools/help-coverage-test.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const ctx = { console, Math, JSON, Set, Map, Array, Object, Number, String };
vm.createContext(ctx);
vm.runInContext(['util.js', 'defs.js', 'news.js'].map((f) => fs.readFileSync(path.join(root, 'js', f), 'utf8')).join('\n') +
  '\n;this.__ = { BDEFS, BOTS, BUILD_MENU, NEWS, NEWS_CARD, newsCards, SHAPE_PRESETS, MAP_KINDS, MAP_GROUPS };', ctx);
const { BDEFS, BOTS, BUILD_MENU, NEWS, NEWS_CARD, newsCards, SHAPE_PRESETS, MAP_KINDS, MAP_GROUPS } = ctx.__;

const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const a = html.indexOf('<div id="screen-help"'), b = html.indexOf('id="h-close"', a);
if (a < 0 || b < 0) { console.log('FAIL could not find #screen-help in index.html'); process.exit(1); }
const help = html.slice(a, b);
const text = help.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').toLowerCase();

let fails = 0;
const check = (name, ok, info) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || info === undefined ? '' : '  ' + JSON.stringify(info))); };

// Every building in the build menu, and every robot that isn't switched off, by name.
const missingB = BUILD_MENU.filter((t) => BDEFS[t] && !(BDEFS[t].sea && SHAPE_PRESETS.some((p) => p.ocean && p.hidden)) && !(BDEFS[t].rock && SHAPE_PRESETS.some((p) => p.rock && p.hidden)) && !text.includes(BDEFS[t].name.toLowerCase())).map((t) => BDEFS[t].name);
check('every building in the build menu is named', !missingB.length, missingB);
const missingR = Object.keys(BOTS).filter((k) => !BOTS[k].wild && !(BOTS[k].btruck && SHAPE_PRESETS.some((p) => p.rock && p.hidden)) && !(BOTS[k].sub && SHAPE_PRESETS.some((p) => p.ocean && p.hidden)) && !text.includes(BOTS[k].name.toLowerCase())).map((k) => BOTS[k].name);
check('every robot and vehicle you can make is named', !missingR.length, missingR);

// Contents links and sections.
const ids = new Set([...help.matchAll(/<section[^>]*\sid="([^"]+)"/g)].map((m) => m[1]));
const jumps = [...help.matchAll(/data-jump="([^"]+)"/g)].map((m) => m[1]);
const toc = (help.match(/<nav class="help-toc"[^>]*>([\s\S]*?)<\/nav>/) || [])[1] || '';
const tocIds = [...toc.matchAll(/data-jump="([^"]+)"/g)].map((m) => m[1]);
check('there is a contents list with links', tocIds.length >= 8, tocIds.length);
const broken = jumps.filter((j) => j !== 'hs-top' && !ids.has(j));
check('every jump link has its section', !broken.length, broken);
check('the top of the help has its anchor (hs-top)', /id="hs-top"/.test(help));
const notInToc = [...ids].filter((id) => !tocIds.includes(id));
check('every section is in the contents', !notInToc.length, notInToc);
const sections = [...help.matchAll(/<section[^>]*\sid="([^"]+)"[^>]*>([\s\S]*?)<\/section>/g)];
const noTop = sections.filter((m) => !/data-jump="hs-top"/.test(m[2])).map((m) => m[1]);
check('every section ends with a Back to top link', !noTop.length, noTop);

// No fixed count of missions (the campaign grows).
check('no fixed number of missions is quoted', !/\b(eight|8) (set )?(missions|challenges)\b/.test(text));

/** A WebP picture's width and height, from its first bytes. */
function webpSize(b) {
  const k = b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' ? b.toString('latin1', 12, 16) : '';
  if (k === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  if (k === 'VP8L') { const v = b.readUInt32LE(21); return [(v & 0x3fff) + 1, ((v >>> 14) & 0x3fff) + 1]; }
  return k === 'VP8X' ? [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1] : [0, 0];
}

// The map picker (js/ui.js) shows a map by its kind, group, line, picture and date: the comment over MAP_KINDS in js/defs.js says
// what each is. A map still being built (hidden) is in no picker, so it needs none of it before it goes live.
const PIC = { w: 800, h: 450, most: 60000 }, lacks = [], dated = SHAPE_PRESETS.findIndex((P) => P.added && P.kind === 'special'), pics = path.join(root, 'art/maps');
SHAPE_PRESETS.forEach((P, k) => {
  if (P.removed || P.hidden) return;
  const no = (what) => lacks.push(`${P.name} (SHAPE_PRESETS in js/defs.js) ${what}`), special = P.kind === 'special', f = path.join(pics, `${P.pic}.webp`);
  if (!MAP_KINDS[P.kind]) no(`has no kind: write kind: 'classic' (terrain only, any biome) or 'special' (a rule or setting of its own).`);
  else if (!MAP_GROUPS.some((g) => g.key === P.group && g.kind === P.kind)) no(`has no group of its tab: write one of ${MAP_GROUPS.filter((g) => g.kind === P.kind).map((g) => `'${g.key}'`).join(', ')} (MAP_GROUPS).`);
  if (!P.line) no('has no line: say what sets it apart in 60 characters at most.');
  else if (P.line.length > 60 || !/[^.]\.$/.test(P.line)) no(`has a line of ${P.line.length} characters: 60 at most, with a full stop at its end.`);
  if (k >= dated && !/^20\d\d-\d\d-\d\d$/.test(P.added || '')) no(`has no date: write added: 'YYYY-MM-DD', the day it goes live (Eastern time), so that it is marked New.`);
  if (!special) return P.pic && no('has a picture, and a Classic map shows its drawn map: take pic out.');
  if (!P.pic || !fs.existsSync(f)) return no(`has no picture: write pic: '<name>', give it a row of that name in tools/map-cards.js and run node tools/map-cards.js <name>.`);
  const b = fs.readFileSync(f), [w, h] = webpSize(b);
  if (w !== PIC.w || h !== PIC.h || b.length > PIC.most) no(`has a picture of ${w} x ${h} and ${(b.length / 1000).toFixed(1)} KB, not a WebP of ${PIC.w} x ${PIC.h} and ${PIC.most / 1000} KB at most: take it again with node tools/map-cards.js ${P.pic}.`);
});
for (const f of fs.readdirSync(pics)) if (!SHAPE_PRESETS.some((P) => f === P.pic + '.webp')) lacks.push(`art/maps/${f} is no map's picture: delete it, or name it as a map's pic.`);
check('the map picker: every map has its kind, group, line, picture and date', !lacks.length);
for (const t of lacks) console.log('  -> ' + t);

// Recent updates (js/news.js, on the About screen): newest first, every entry whole, each line short enough to skim.
check('Recent updates: newest first, each day once', NEWS.length > 0 && NEWS.every((n, k) => /^20\d\d-\d\d-\d\d$/.test(n.at) && !isNaN(Date.parse(n.at)) && (!k || n.at < NEWS[k - 1].at)), NEWS.map((n) => n.at));
const badNews = NEWS.flatMap((n) => (n.when && n.title && n.items.length ? n.items : [[n.at, '']])).filter((i) => i.length < 2 || i.length > 3 || !i[0] || !/[.!?]$/.test(i[1]) || i[1].length > 170 || /[<>]/.test(i[0] + i[1])).map((i) => i[0]);
check('Recent updates: every line has a name and one or two short sentences', !badNews.length, badNews);

// What's new, the row of pictures on the main menu (js/whatsnew.js), shows the newest cards of that list and nothing else.
// Each thing wrong says what to do about it.
const todo = [], marked = NEWS.flatMap((n) => n.items.map((i) => ({ at: n.at, title: i[0], text: i[1], mark: i[2] })));
const early = (s) => /early version/i.test(s.replace(/(no longer|was) an early version/gi, ''));
for (const { at, title, text, mark } of marked) {
  if (mark === undefined) { todo.push(`"${title}" (${at}) in js/news.js has no mark: write 'small' after its text or, if it is a big addition, a card for the main menu, as the top of js/news.js shows.`); continue; }
  if (mark === 'small') continue;
  const c = mark || {}, first = String(c.line).split(', ')[0], odd = Object.keys(c).filter((k) => !['card', 'name', 'line', 'focus'].includes(k));
  if (!/^[a-z0-9-]+$/.test(c.card || '') || !c.name || !c.line || odd.length) { todo.push(`The mark of "${title}" in js/news.js is neither 'small' nor { card: 'its-picture', name: '...', line: '...' }${odd.length ? ` (what is ${odd.join(', ')}?)` : ''}: put it right.`); continue; }
  if (c.name.length > NEWS_CARD.name || c.name.split(' ').some((w) => w.length > NEWS_CARD.word)) todo.push(`The card "${c.name}" does not fit its tile: make its name shorter in js/news.js (${NEWS_CARD.name} characters at most, no word over ${NEWS_CARD.word}).`);
  if (c.line.length > NEWS_CARD.line || first.length > NEWS_CARD.first) todo.push(`The line of the card "${c.name}" does not fit its tile: make it shorter in js/news.js (${NEWS_CARD.line} characters at most, ${NEWS_CARD.first} up to its first comma).`);
  if (/[<>]/.test(c.name + c.line)) todo.push(`The card "${c.name}" has a < or > in it: take it out in js/news.js.`);
  if (early(`${title}. ${text}`) && !early(c.line)) todo.push(`The card "${c.name}" is of an early version ("${title}" says so): say it in its line too, in js/news.js. If it is finished, take it out of the item, or write "no longer an early version".`);
  if (early(c.line) && !early(`${title}. ${text}`)) todo.push(`The line of the card "${c.name}" says it is an early version, its item "${title}" doesn't: put "(early version)" after the item's name in js/news.js or, if it is finished, take it out of the line.`);
  if (c.focus !== undefined && !/^(\d\d?|100)% (\d\d?|100)%$/.test(c.focus)) todo.push(`The focus of the card "${c.name}" in js/news.js is not like '80% 50%' (0 to 100 each): put it right or leave it out.`);
}
const cards = newsCards(), all = newsCards(Infinity), shots = path.join(root, 'art/news'), cut = (c) => `node tools/news-card.js <a screenshot of it> ${c}`;
cards.forEach((c, k) => {
  const f = path.join(shots, c.card + '.webp');
  const twin = cards.slice(0, k).find((d) => d.card === c.card || d.name.toLowerCase() === c.name.toLowerCase());
  if (twin) todo.push(`Two of the ${cards.length} cards on the main menu have the ${twin.card === c.card ? `picture ${c.card}` : `name "${c.name}"`}, "${twin.title}" and "${c.title}": keep the newer card and mark the older item 'small' in js/news.js. (If they are two different things, give each a name and a picture of its own.)`);
  if (!fs.existsSync(f)) { todo.push(`The card "${c.name}" has no picture: make art/news/${c.card}.webp with ${cut(c.card)}, or bring the old one back from git if it had one (git log --all --oneline -- art/news/${c.card}.webp).`); return; }
  const b = fs.readFileSync(f), [w, h] = webpSize(b);
  if (w !== NEWS_CARD.w || h !== NEWS_CARD.h || b.length > NEWS_CARD.kb * 1024) todo.push(`art/news/${c.card}.webp is ${w} x ${h} and ${Math.ceil(b.length / 1024)} KB, not a WebP of ${NEWS_CARD.w} x ${NEWS_CARD.h} and ${NEWS_CARD.kb} KB at most: make it with ${cut(c.card)}.`);
});
for (const f of fs.existsSync(shots) ? fs.readdirSync(shots) : []) if (!cards.some((c) => f === c.card + '.webp')) todo.push(all.some((c) => f === c.card + '.webp') ? `art/news/${f} dropped off the main menu, which shows the newest ${NEWS_CARD.n} cards: delete it.` : `No card in js/news.js names art/news/${f}: give its item the card (if the item was lost in a join, put it back first), or delete the picture.`);
check("What's new: every item marked, every card whole, its picture there, and no old picture left", !todo.length);
for (const t of todo) console.log('  -> ' + t);
// (Said every time: only a person can tell a big addition marked 'small'.)
const day = (at) => new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }), since = marked.slice(0, marked.findIndex((i) => i.mark && i.mark.card)).filter((i) => i.mark === 'small').map((i) => i.title);
console.log(`\nThe main menu now shows: ${cards.map((c) => `${c.name} (${day(c.at)}${early(c.line) ? ', early version' : ''})`).join(', ')}.`);
if (since.length) console.log(`Marked small since the newest of them: ${since.slice(0, 12).join('; ')}${since.length > 12 ? `; and ${since.length - 12} more` : ''}. Is one of these big? Give it a card: the top of js/news.js says how.`);

console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
process.exit(fails ? 1 : 0);

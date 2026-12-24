#!/usr/bin/env node
// Keeps the in-game How to play (#screen-help in index.html) current with the game: every building a player can
// build and every robot they can make is named in it, every contents link has its section, every section ends with
// a "Back to top" link, and nothing quotes a fixed number of missions. Run: node tools/help-coverage-test.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const ctx = { console, Math, JSON, Set, Map, Array, Object, Number, String };
vm.createContext(ctx);
vm.runInContext(['util.js', 'defs.js', 'news.js'].map((f) => fs.readFileSync(path.join(root, 'js', f), 'utf8')).join('\n') +
  '\n;this.__ = { BDEFS, BOTS, BUILD_MENU, NEWS, SHAPE_PRESETS };', ctx);
const { BDEFS, BOTS, BUILD_MENU, NEWS, SHAPE_PRESETS } = ctx.__;

const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const a = html.indexOf('<div id="screen-help"'), b = html.indexOf('id="h-close"', a);
if (a < 0 || b < 0) { console.log('FAIL could not find #screen-help in index.html'); process.exit(1); }
const help = html.slice(a, b);
const text = help.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').toLowerCase();

let fails = 0;
const check = (name, ok, info) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || info === undefined ? '' : '  ' + JSON.stringify(info))); };

// Every building in the build menu, and every robot that isn't switched off, by name.
const missingB = BUILD_MENU.filter((t) => BDEFS[t] && !(BDEFS[t].sea && SHAPE_PRESETS.some((p) => p.ocean && p.hidden)) && !text.includes(BDEFS[t].name.toLowerCase())).map((t) => BDEFS[t].name);
check('every building in the build menu is named', !missingB.length, missingB);
const missingR = Object.keys(BOTS).filter((k) => !BOTS[k].wild && !(BOTS[k].sub && SHAPE_PRESETS.some((p) => p.ocean && p.hidden)) && !text.includes(BOTS[k].name.toLowerCase())).map((k) => BOTS[k].name);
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

// Recent updates (js/news.js, on the About screen): newest first, every entry whole, each line short enough to skim.
check('Recent updates: newest first, each day once', NEWS.length > 0 && NEWS.every((n, k) => /^20\d\d-\d\d-\d\d$/.test(n.at) && !isNaN(Date.parse(n.at)) && (!k || n.at < NEWS[k - 1].at)), NEWS.map((n) => n.at));
const badNews = NEWS.flatMap((n) => (n.when && n.title && n.items.length ? n.items : [[n.at, '']])).filter((i) => i.length !== 2 || !i[0] || !/[.!?]$/.test(i[1]) || i[1].length > 170 || /[<>]/.test(i.join(''))).map((i) => i[0]);
check('Recent updates: every line has a name and one or two short sentences', !badNews.length, badNews);

console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
process.exit(fails ? 1 : 0);

#!/usr/bin/env node
'use strict';
/*
 * American English in every text a player reads (the owner, Dec 26 2026: "this is an American made game so keep all
 * English as American English"). Run from anywhere: `node tools/american-test.js`: it names the file, line and word of
 * each British spelling left and exits with code 1. `node tools/american-test.js --fix` puts the American word in its place
 * (look at the changes afterwards: "round" and "around" above all). A few seconds, no browser.
 *
 * What is read: the string literals of js/*.js (not comments, names or keys, nor js/land-small.js, which is pictures), the text and the title, aria-label, alt,
 * placeholder and data-info attributes of index.html, tools/guide/template.html and privacy.html, and the words of the
 * docs below. How to play and the rest of the guide come from the template (tools/guide/build.py).
 */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), FIX = process.argv.includes('--fix');
const PAGES = ['index.html', 'tools/guide/template.html', 'privacy.html'];
const DOCS = ['README.md', 'LORE.md', 'ART_GUIDE.md', 'CONTINGENCY.md', 'IDEAS.md', 'CAMPAIGN.md'];

// ---------------------------------------------------------------- the words
/** Any word with this in it: [British, American] (a longer one before a shorter one in it). */
const PARTS = [
  ...['arm', 'col', 'fav', 'flav', 'harb', 'neighb', 'behavi', 'lab', 'vap', 'rum', 'hum', 'sav', 'endeav', 'parl', 'vig', 'rig', 'clam', 'od', 'cand', 'ferv', 'splend', 'val', 'tum', 'ard', 'succ', 'demean'].map((w) => [`${w}our`, `${w}or`]),
  ['honour', 'honor'], ['saviour', 'savior'], ['defence', 'defense'], ['offence', 'offense'], ['pretence', 'pretense'], ['licence', 'license'], ['grey', 'gray'],
  ['centred', 'centered'], ['centring', 'centering'], ['centre', 'center'], ['metre', 'meter'], ['litre', 'liter'], ['fibre', 'fiber'], ['sombre', 'somber'], ['spectre', 'specter'], ['lustre', 'luster'],
  ['calibre', 'caliber'], ['sabre', 'saber'], ['theatre', 'theater'], ['meagre', 'meager'], ['sceptre', 'scepter'], ['sepulchre', 'sepulcher'], ['plough', 'plow'], ['smoulder', 'smolder'], ['mould', 'mold'],
  ['moult', 'molt'], ['tyre', 'tire'], ['kerb', 'curb'], ['sulph', 'sulf'], ['aluminium', 'aluminum'], ['manoeuvring', 'maneuvering'], ['manoeuvre', 'maneuver'], ['sceptic', 'skeptic'], ['catalogued', 'cataloged'], ['cataloguing', 'cataloging'], ['catalogue', 'catalog'],
  ['draught', 'draft'], ['artefact', 'artifact'], ['jewellery', 'jewelry'], ['jewell', 'jewel'], ['marvell', 'marvel'], ['woollen', 'woolen'], ['judgement', 'judgment'], ['acknowledgement', 'acknowledgment'], ['skilful', 'skillful'], ['wilful', 'willful'],
  ['instalment', 'installment'], ['aeroplane', 'airplane'], ['practis', 'practic'], ['pyjama', 'pajama'],
];
/** Whole words. */
const WORDS = {
  programme: 'program', programmes: 'programs', tonne: 'ton', tonnes: 'tons', storey: 'story', storeys: 'stories', cheque: 'check', cheques: 'checks', ageing: 'aging', fulfil: 'fulfill', fulfils: 'fulfills', fulfilment: 'fulfillment', enrol: 'enroll',
  instal: 'install', distil: 'distill', learnt: 'learned', spelt: 'spelled', spoilt: 'spoiled', leant: 'leaned', dreamt: 'dreamed', whilst: 'while', amongst: 'among', gaol: 'jail', cosy: 'cozy', cosier: 'cozier', mitre: 'miter', lorry: 'truck', lorries: 'trucks',
  spanner: 'wrench', spanners: 'wrenches', petrol: 'gas', mend: 'repair', mends: 'repairs', mended: 'repaired', mending: 'repairing', unmended: 'unrepaired', 'per cent': 'percent', 'different to': 'different from', 'at the weekend': 'on the weekend',
  ...Object.fromEntries(['to', 'after', 'for', 'back', 'up', 'down', 'out', 'in', 'on', 'home', 'sky', 'sea', 'land', 'north', 'south', 'east', 'west'].map((w) => [`${w}wards`, `${w}ward`])),
};
/** Verbs that keep one l: leveled, traveling, fueled, leveler. */
const ONE_L = 'level|travel|fuel|refuel|cancel|label|model|signal|channel|tunnel|marshal|panel|counsel|quarrel|shovel|swivel|total|dial|unravel|equal|funnel|barrel|pedal|rival|gravel|duel|initial|spiral|stencil|pencil|parcel|chisel|bevel|revel|shrivel|snivel|grovel|trowel|dishevel|enamel|laurel';
/** Verbs in -ize (their stems, before the "is"), and the ones in -yze. */
const IZE = 'organ|reorgan|recogn|real|apolog|special|priorit|minim|maxim|stabil|destabil|neutral|mobil|demobil|immobil|custom|optim|terror|civil|colon|decolon|crystall|fossil|energ|standard|memor|summar|author|central|decentral|material|dematerial|vapor|pressur|depressur|steril|synchron|util|visual|final|normal|equal|galvan|harmon|industrial|initial|local|modern|monopol|pulver|random|rational|scrutin|symbol|tranquil|urban|weapon|winter|ion|oxid|magnet|capital|categor|character|jeopard|legal|motor|revolution|theor|familiar|fertil|patron|penal|personal|popular|sensit|social|subsid|sympath|vandal|emphas|synthes|hypothes|general|digit|fantas|liberal|mechan|mineral|moral|national|natural|ostrac|plagiar|polar|stigmat|token|traumat|western|antagon|brutal|canon|cauter|compartmental|conceptual|dramat|econom|evangel|formal|global|hybrid|ideal|idol|immun|individual|internal|italic|marginal|metabol|miniatur|philosoph|privat|public|acclimat|sanit|satir|serial|solar|solemn|sovereign|styl|systemat|territorial|trivial|tyrann|vector|verbal|victim|vital|vulcan|critic|agon|union';
const RULES = [
  ...PARTS.map(([b, a]) => [new RegExp(b, 'gi'), () => a]),
  [new RegExp(`\\b(${Object.keys(WORDS).sort((a, b) => b.length - a.length).join('|')})\\b`, 'gi'), (m) => WORDS[m[0].toLowerCase()]],
  [new RegExp(`\\b((?:un|re|mis|out)?(?:${ONE_L}))l(ed|ing|ings|er|ers)\\b`, 'gi'), (m) => m[1] + m[2]],
  [new RegExp(`\\b((?:un|re|de|over|dis)?(?:${IZE}))is(e|es|ed|er|ers|ing|ation|ations|able)\\b`, 'gi'), (m) => m[1] + 'iz' + m[2]],
  [/\b((?:over|psycho)?(?:anal|paral|catal|electrol|hydrol))ys(e|es|ed|er|ers|ing)\b/gi, (m) => m[1] + 'yz' + m[2]],
  // "round" for "around": before what it goes around, and in the usual sayings (a round town, a round of parts and "round the clock" are right, and so is rounding a number)
  [/(?<!\b(?:a|an|the|each|every|this|that|one|two|per|next|last|big|small|low|all the way|another|same|whole|dark|bright|other|to|not|don't|doesn't|never) )\bround (?=(?:it|them|you|us|him|her|me|your|their|its|our|his|the (?!clock\b)|an?|each|every|this|that|these|those|one|two|both|here|there|what|where|any|some|to|in|behind)\b)/gi, () => 'around '],
  [/\b(all|way|ways|half|turn|turns|turned|go|goes|going|gone|look|looks|walk|walks|move|moves|wrap|wraps|wrapped|swing|swings|other way|third of the way|right|left|come|comes|coming) round(?=[.,;:!?)<]|$| (?:and|or|on|from|by|at|with|again)\b)/gi, (m) => m[1] + ' around'],
  [/\bany more(?=[.,;:!?)<]|$)/gi, () => 'anymore'],
  [/\bround about\b/gi, () => 'around'],
];
/** Right as it stands: [file, a piece of the text], for a name, a quote or the one word a rule gets wrong. */
const ALLOW = [
  ['js/orders.js', 'wreck|mend on'], // (the fields of an order, not words)
];

// ---------------------------------------------------------------- the texts
const blank = (s) => s.replace(/[^\n]/g, ' ');
/** The string literals of a script: [start, end] of what is between the quotes (a template's pieces, without its ${...}). */
function strings(s) {
  const out = [], n = s.length; let i = 0;
  const quoted = (q) => { let a = ++i; for (; i < n && s[i] !== q; i++) if (s[i] === '\\') i++; out.push([a, i]); i++; };
  const template = () => { let a = ++i; for (; i < n; i++) { if (s[i] === '\\') { i++; continue; } if (s[i] === '`') break; if (s[i] === '$' && s[i + 1] === '{') { out.push([a, i]); i += 2; code(true); a = i--; i = a - 1; } } out.push([a, i]); i++; };
  /** Code up to the end, or up to the bracket that closes a ${...}. */
  function code(inner) {
    let deep = 0, last = '', word = ''; // (last: what stood before, to tell a regex from a division)
    while (i < n) {
      const c = s[i];
      if (c === '/' && s[i + 1] === '/') { while (i < n && s[i] !== '\n') i++; continue; }
      if (c === '/' && s[i + 1] === '*') { i = s.indexOf('*/', i + 2) + 2; if (i < 2) i = n; continue; }
      if (c === "'" || c === '"') { quoted(c); last = 'x'; word = ''; continue; }
      if (c === '`') { template(); last = 'x'; word = ''; continue; }
      if (c === '/' && (!last || '(,=:[!&|?{};+-*%<>~^'.includes(last) || /^(return|typeof|case|in|of|do|else|void|delete|throw|new)$/.test(word))) {
        let set = false; for (i++; i < n; i++) { if (s[i] === '\\') { i++; continue; } if (s[i] === '[') set = true; else if (s[i] === ']') set = false; else if (s[i] === '/' && !set) break; else if (s[i] === '\n') break; } i++; while (/[a-z]/.test(s[i] || '')) i++; last = 'x'; word = ''; continue;
      }
      if (inner && c === '{') deep++; else if (inner && c === '}') { if (!deep) { i++; return; } deep--; }
      if (/[\w$]/.test(c)) { const m = /[\w$]+/y; m.lastIndex = i; word = m.exec(s)[0]; i += word.length; last = 'x'; continue; }
      if (!/\s/.test(c)) { last = c; word = ''; } i++;
    }
  }
  code(false); return out;
}
/** A page's or a string's words: the tags blanked, but for the attributes people read or hear. */
const TAG = /<!--[\s\S]*?-->|<(style|script)\b[\s\S]*?<\/\1>|<\/?[a-zA-Z][^>]*>/g, READ = /\b(?:title|aria-label|alt|placeholder|data-info|content)=("[^"]*"|'[^']*')/g;
const words = (s) => s.replace(TAG, (t) => { if (/^<(!--|style|script)/.test(t)) return blank(t); let o = blank(t); for (const m of t.matchAll(READ)) { const a = m.index + m[0].length - m[1].length + 1; o = o.slice(0, a) + t.slice(a, a + m[1].length - 2) + o.slice(a + m[1].length - 2); } return o; });
/** What a player can read of a file: its text, all else blanked (so every place and line stays). */
function readable(f, s) {
  if (f.endsWith('.md')) return s.replace(/```[\s\S]*?```|`(?:[^`\n]|\n(?!\s*\n))*`|\]\([^)\s]*\)|<[^>\n]*>|https?:\S+/g, blank);
  if (f.endsWith('.html')) { // (its own scripts too: the loading lines are there a second time)
    let o = words(s);
    for (const m of s.matchAll(/(<script>)([\s\S]*?)<\/script>/g)) { const i = m.index + m[1].length; o = o.slice(0, i) + readable('.js', m[2]) + o.slice(i + m[2].length); }
    return o;
  }
  let out = '', at = 0;
  for (const [a, b] of strings(s)) {
    let t = s.slice(a, b); if (a < at) continue;
    const plain = t.trim();
    if (!plain || /^[a-z][\w-]*$/.test(plain) || /\b(uniform|varying|attribute) \w+ \w+|gl_|void main/.test(t)) t = blank(t); // (a key or a class, a shader)
    else t = words(t.replace(/\\[nrt'"`]/g, '  ').replace(/[\w-]*[.#=]['"]?[a-z][\w-]*['"]?\]?/g, (m) => (/^\w+\./.test(m) && !/['"\]]/.test(m) ? m : blank(m)))); // (a selector's names)
    out += blank(s.slice(at, a)) + t; at = b;
  }
  return out + blank(s.slice(at));
}

// ---------------------------------------------------------------- go through them
const cased = (from, to) => (from.length > 1 && from === from.toUpperCase() ? to.toUpperCase() : /^[A-Z]/.test(from) ? to[0].toUpperCase() + to.slice(1) : to);
const files = [...fs.readdirSync(path.join(ROOT, 'js')).filter((f) => f.endsWith('.js') && f !== 'land-small.js').sort().map((f) => 'js/' + f), ...PAGES, ...DOCS];
let bad = 0, read = 0; const t0 = Date.now();
for (const f of files) {
  const p = path.join(ROOT, f); if (!fs.existsSync(p)) { console.log(`not there: ${f}`); bad++; continue; }
  const s = fs.readFileSync(p, 'utf8'), t = readable(f, s), rows = s.split('\n'), hits = []; if (t.length !== s.length) throw new Error(`${f}: lost its place`);
  read += (t.match(/[a-z]{2,}/gi) || []).length;
  for (const [rx, to] of RULES) for (const m of t.matchAll(rx)) {
    if (hits.some((h) => m.index < h.b && h.a < m.index + m[0].length)) continue; // (counted already, by a longer word)
    const line = s.slice(0, m.index).split('\n').length, row = rows[line - 1];
    if (ALLOW.some(([af, piece]) => af === f && row.includes(piece))) continue;
    hits.push({ a: m.index, b: m.index + m[0].length, line, from: m[0], to: cased(m[0], to(m)), near: t.slice(Math.max(0, m.index - 40), m.index + m[0].length + 30).replace(/\s+/g, ' ').trim() });
  }
  hits.sort((a, b) => a.a - b.a);
  for (const h of hits) { if (!FIX) bad++; console.log(`${f}:${h.line} ${h.from.trim()} -> ${h.to.trim()}   (${h.near})`); }
  if (FIX && hits.length) { let o = '', at = 0; for (const h of hits) { if (h.a < at) continue; o += s.slice(at, h.a) + h.to; at = h.b; } fs.writeFileSync(p, o + s.slice(at)); }
}
if (read < 100000) { console.log(`only ${read} words read: the texts were not found`); bad++; }
console.log(bad ? `\n${bad} British spellings in text a player reads. Put the American word there, or run: node tools/american-test.js --fix` : `PASS: American English in ${files.length} files, ${read} words read (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
process.exit(bad ? 1 : 0);

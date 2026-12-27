#!/usr/bin/env node
'use strict';
/*
 * Terrafall lint: the mechanical mistakes this project keeps making, found without a model. Run from the repository
 * root: `node tools/lint.js`. Exit code 1 if anything is found.
 *
 *  1. A global name defined twice. All the scripts share one scope, so the second definition silently replaces the first.
 *  2. Hidden randomness or clocks in the simulation files (util, defs, world, path, sim, ai, missions, orders, and
 *     Contingency's engine, whose runs replay from their seed): every
 *     device in a multiplayer game must compute the same thing. Use the seeded helpers (rnd/hash2/dsin...) there.
 *     So are Math.sin, cos, tan, atan2, hypot, pow, exp and log (engines differ in the last bit: util.js's dsin, dcos,
 *     datan2, dhypot are exact). A line that says `lint-ok` in a comment is let through (a display-only use).
 *  3. A sound that isn't there: sfx('name') plays nothing, and says nothing, when js/audio.js's sfx has no case for the name.
 *  4. A simulation file the leaderboards' check doesn't play with (MODULES in tools/boards-check.js): it would play another
 *     game than the player did, and set honest times aside. (But for the co-op scenarios and Contingency: no board has those.)
 */
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..', 'js');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.js')).sort();
const SIM = new Set(['util.js', 'defs.js', 'world.js', 'path.js', 'sim.js', 'ai.js', 'territories.js', 'skies.js', 'caves.js', 'hubs.js', 'deep.js', 'titanium.js', 'plate.js', 'parts.js', 'missions.js', 'orders.js', 'scenarios.js', 'contingency-atlas.js', 'contingency-orders.js', 'contingency.js', 'worldmap.js', 'ocean.js', 'ocean-subs.js', 'ocean-squid.js', 'ocean-hide.js', 'ocean-ice.js', 'ocean-ai.js', 'forest.js', 'forest-ai.js', 'geode.js', 'geode-ai.js', 'salt.js', 'salt-ai.js', 'landmarks.js']);
const BANNED = [[/\bMath\.random\s*\(/, 'Math.random'], [/\bDate\.now\s*\(/, 'Date.now'], [/\bperformance\.now\s*\(/, 'performance.now'], [/\bnew Date\s*\(/, 'new Date'],
  // (the engine's own sin, cos, hypot, pow...: only approximated by the language, so they differ by a bit between browsers; util.js's dsin, dcos, datan2, dhypot don't)
  [/\bMath\.(sin|cos|tan|atan2|hypot|pow|exp|log)\s*\(/, 'Math.sin/cos/tan/atan2/hypot/pow/exp/log']];
const KNOWN_DUPLICATES = new Set(['roundRect']); // (two harmless copies, one per canvas helper)
const problems = [];
const seen = new Map();
const AUDIO_SRC = fs.readFileSync(path.join(dir, 'audio.js'), 'utf8'), SFX_AT = AUDIO_SRC.indexOf('\nfunction sfx(');
const SOUNDS = new Set([...AUDIO_SRC.slice(SFX_AT, AUDIO_SRC.indexOf('\n}\n', SFX_AT)).matchAll(/\bcase '([^']+)'/g)].map((m) => m[1]));
/** The names in the first argument of a call to sfx, from just after its bracket ('flareDown' and 'flare' of `tone === 'loss' ? 'flareDown' : 'flare'`). */
function soundNames(rest) {
  let deep = 0, q = '', k = 0;
  for (; k < rest.length; k++) { const c = rest[k]; if (q) { if (c === q) q = ''; } else if (c === "'" || c === '"' || c === '`') q = c; else if ('([{'.includes(c)) deep++; else if (c === ',' && !deep) break; else if (')]}'.includes(c) && --deep < 0) break; }
  return [...rest.slice(0, k).replace(/[=!]==?\s*'[^']*'|\[[^\]]*\]|'[^']*'\s*[=!]==?/g, '').matchAll(/'([^']+)'/g)].map((m) => m[1]);
}

for (const f of files) {
  const lines = fs.readFileSync(path.join(dir, f), 'utf8').split('\n');
  lines.forEach((line, i) => {
    const m = /^(?:async\s+)?(?:function\*?\s+([A-Za-z0-9_$]+)|(?:const|let|var)\s+([A-Za-z0-9_$]+))/.exec(line);
    if (m) {
      const name = m[1] || m[2];
      if (seen.has(name) && !KNOWN_DUPLICATES.has(name)) problems.push(`duplicate global "${name}": ${f}:${i + 1} and ${seen.get(name)}`);
      else seen.set(name, `${f}:${i + 1}`);
    }
    for (const c of line.replace(/(^|\s)(\/\*|\/\/).*$|^\s*\*.*$/, '').matchAll(/\bsfx\(/g)) for (const n of soundNames(line.slice(c.index + 4))) if (!SOUNDS.has(n)) problems.push(`no sound "${n}" in js/audio.js: ${f}:${i + 1}`);
    if (!SIM.has(f) || /lint-ok/.test(line) || /^\s*(\/\*|\*)/.test(line)) return; // (and a block comment's lines)
    const code = line.replace(/\/\/.*$/, '').replace(/'[^']*'|"[^"]*"|`[^`]*`/g, '""');
    for (const [re, label] of BANNED) if (re.test(code)) problems.push(`${label} in a simulation file: ${f}:${i + 1}: ${line.trim().slice(0, 100)}`);
  });
}
const CHECKED = require('./boards-check.js').MODULES, NO_BOARD = /^(scenarios|contingency(-(orders|battle|units))?)$/;
for (const f of SIM) { const n = f.slice(0, -3); if (!NO_BOARD.test(n) && !CHECKED.includes(n)) problems.push(`${f} is a simulation file: add '${n}' to MODULES in tools/boards-check.js too, in index.html's order (the leaderboards' check plays recordings with those)`); }
if (problems.length) { console.log(problems.join('\n')); console.log(`\n${problems.length} problem${problems.length > 1 ? 's' : ''}.`); process.exit(1); }
console.log(`lint: ${files.length} files, no problems.`);

// Contingency's atlas (js/contingency-atlas.js, js/contingency-globe.js; made by tools/atlas/make.py): redrawing the planet moves
// places on the globe, never the rules. The territories, their order, names and regions, the land borders, sea crossings, the
// Hollow, the orbit links and the regions are byte for byte what saved campaigns were dealt from; every marker stands on its own
// territory, and a tap (cglPick, the outlines) picks what the ground under it is (CONT_CELLS).
// Run: node tools/contingency-atlas-test.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
const root = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, 'js', f), 'utf8');
let bad = 0;
const ok = (c, what) => { console.log((c ? 'ok   ' : 'FAIL ') + what); if (!c) bad++; };

const src = read('contingency-atlas.js');
const line = (k) => src.split('\n').find((l) => l.startsWith('const ' + k + ' = '));
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 16);
const RULES = { CONT_LAND: '5b24f4b9409a718b', CONT_SEA: 'e6ed7f48e85bf99a', CONT_BELOW: '4b159b343607abfa', CONT_ORBIT: '45b93c8acd11577c', CONT_REGIONS: '73f61dc2a359fbf8' };
// (The Gray Sound was spelled The Grey Sound until Dec 2026: a label, nothing is looked up by it)
for (const k in RULES) ok(sha((line(k) || '').replace('the Gray Sound', 'the Grey Sound')) === RULES[k], k + ' is as it always was, byte for byte');

const draw = read('contingency-draw.js'), pick = /function cglShapes\([\s\S]*?\n}\n/.exec(draw)[0] + /function cglPick\([\s\S]*?\n}\n/.exec(draw)[0];
const G = vm.runInNewContext(src.replace(/^const /gm, 'var ') + read('contingency-globe.js').replace(/^const /gm, 'var ') +
  '\nvar CGS = {};\n' + pick + '\n({ CONT_TERR, CONT_LAND, CONT_SEA, CONT_CELLS, CONT_RINGS, cglPick })', { Math, Float32Array, Float64Array, Array, JSON });
ok(sha(JSON.stringify(G.CONT_TERR.map((t) => t.slice(0, 3)))) === '05b7909c72999c38', 'the 28 territories: ids, names, regions and order');

// the ground: cells, markers, taps
const { w, h, rows } = G.CONT_CELLS, A = 'abcdefghijklmnopqrstuvwxyzAB', cells = rows.map((r) => { const o = []; for (const m of r.matchAll(/([a-zA-Z.])(\d+)/g)) for (let i = 0; i < +m[2]; i++) o.push(m[1] === '.' ? -1 : A.indexOf(m[1])); return o; });
ok(rows.length === h && cells.every((r) => r.length === w), 'the territory map is ' + w + ' x ' + h);
const at = (lon, lat) => cells[Math.min(h - 1, Math.floor((90 - lat) / 180 * h))][Math.floor((lon + 180) / 360 * w) % w];
const off = G.CONT_TERR.slice(0, 25).filter((t, i) => at(t[3], t[4]) !== i || G.cglPick(t[3], t[4]) !== i).map((t) => t[1]);
ok(!off.length, "every marker stands on its own territory, and a tap on it picks it" + (off.length ? ': not ' + off.join(', ') : ''));
let land = 0, same = 0; const seen = new Set();
cells.forEach((r, j) => r.forEach((t, i) => { if (t < 0) return; land++; seen.add(t); if (G.cglPick((i + .5) / w * 360 - 180, 90 - (j + .5) / h * 180) === t) same++; }));
ok(seen.size === 25, 'all 25 territories on the ground are on the map');
ok(same / land > 0.985, 'a tap picks the ground under it on ' + (same / land * 100).toFixed(1) + '% of the land cells');
// the land borders of the rules are the ones on the ground
const id = (s) => G.CONT_TERR.findIndex((t) => t[0] === s), touch = new Set(), add = (a, b) => { if (a >= 0 && b >= 0 && a !== b) touch.add(Math.min(a, b) + ' ' + Math.max(a, b)); };
cells.forEach((r, j) => r.forEach((t, i) => { add(t, r[(i + 1) % w]); if (j + 1 < h) add(t, cells[j + 1][i]); }));
const need = G.CONT_LAND.map(([a, b]) => [id(a), id(b)]).filter(([a, b]) => a < 25 && b < 25), gone = need.filter(([a, b]) => !touch.has(Math.min(a, b) + ' ' + Math.max(a, b)));
ok(!gone.length, 'every land border in the rules is a border on the ground' + (gone.length ? ': not ' + gone.map((x) => x.map((i) => G.CONT_TERR[i][1]).join(' - ')).join(', ') : ''));
console.log(bad ? bad + ' failed' : 'all passed');
process.exit(bad ? 1 : 0);

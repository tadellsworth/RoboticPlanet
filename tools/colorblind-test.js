'use strict';
/*
 * node tools/colorblind-test.js: the colors of js/colorblind.js as they look with each kind of color blindness (Machado
 * et al. 2009, full strength; how far apart two colors are: OKLab x 100). Fails if two sides, or good and bad, come too close,
 * or if the switch leaves anything behind when it goes off again.
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const box = { console };
vm.createContext(box);
vm.runInContext(`const PLAYER_COLORS = ['#38d4ff', '#ff5a6e', '#5be06c', '#b36bff'], RIVAL_NAMES = ['Blue', 'Red', 'Green', 'Purple'];
const document = {}, localStorage = { m: {}, getItem(k) { return k in this.m ? this.m[k] : null; }, setItem(k, v) { this.m[k] = v; } }, $ = () => null;`, box);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js/colorblind.js'), 'utf8') + '\nthis.CB = CB; this.set = setColorblind; this.cols = PLAYER_COLORS; this.names = RIVAL_NAMES;', box);

const KIND = {
  normal: [1, 0, 0, 0, 1, 0, 0, 0, 1],
  protanopia: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  deuteranopia: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
  tritanopia: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
};
const mul = (m, v) => [0, 3, 6].map((r) => m[r] * v[0] + m[r + 1] * v[1] + m[r + 2] * v[2]);
const lin = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
const lab = (v) => mul([0.2104542553, 0.793617785, -0.0040720468, 1.9779984951, -2.428592205, 0.4505937099, 0.0259040371, 0.7827717662, -0.808675766],
  mul([0.4122214708, 0.5363325363, 0.0514459929, 0.2119034982, 0.6806995451, 0.1073969566, 0.0883024619, 0.2817188376, 0.6299787005], v.map((c) => Math.min(1, Math.max(0, c)))).map(Math.cbrt));
const far = (a, b, kind) => { const x = lab(mul(KIND[kind], lin(a))), y = lab(mul(KIND[kind], lin(b))); return 100 * Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
const least = (list, kind) => { let m = 1e9; list.forEach((a, i) => list.slice(i + 1).forEach((b) => { m = Math.min(m, far(a, b, kind)); })); return m; };

let bad = 0;
const check = (name, ok, more) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${more ? ': ' + more : ''}`); if (!ok) bad++; };
const T = box.CB.tones, [off, on] = box.CB.sets;
for (const k of Object.keys(KIND)) {
  const v = least(on.colors, k);
  check(`the four sides, ${k}`, v >= 18, `${v.toFixed(1)} apart (the usual colors ${least(off.colors, k).toFixed(1)})`);
  check(`health bars, ${k}`, least([T['#7bea6b'], T['#ffd166'], T['#ff5a5a']], k) >= 18, least([T['#7bea6b'], T['#ffd166'], T['#ff5a5a']], k).toFixed(1));
  check(`placing, ${k}`, far(T['#9dffb8'], T['#ff6b6b'], k) >= 18, far(T['#9dffb8'], T['#ff6b6b'], k).toFixed(1));
}
box.set(true); check('on: the sides change', box.cols.join() === on.colors.join() && box.names[1] === 'Orange');
box.set(false); check('off: the usual colors are back', box.cols.join() === off.colors.join() && box.names[1] === 'Red');
process.exit(bad ? 1 : 0);

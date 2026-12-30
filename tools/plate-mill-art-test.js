// The Plate Mill's press (ART_GUIDE Batch 75; millPose and millDraw in js/plate.js): it works only while the mill does,
// stands where it stopped when paused or out of goods, never jumps, comes down only on a table that has run all the way in,
// and is drawn from pictures that are there. Run: node tools/plate-mill-art-test.js
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const ROOT = path.join(__dirname, '..');
const files = ['art/art-manifest.js', 'art/emitters.js', 'art/tod/tod-keys.js', ...['util', 'defs', 'world', 'path', 'sim', 'ai', 'titanium', 'plate', 'parts', 'juggernaut', 'missions', 'orders', 'render', 'daynight'].map((f) => `js/${f}.js`)];
const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int16Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, performance, sfx: () => {} };
vm.createContext(c);
vm.runInContext(files.map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n;\n'), c);
const run = (code) => JSON.parse(vm.runInContext(`(() => JSON.stringify((() => { ${code} })()))()`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

const r = run(`
  newGame({ seed: 5, mode: 'versus', shape: 0, advanced: true });
  if (typeof UI === 'undefined') globalThis.UI = { inGame: true, paused: false };
  UI.inGame = true; UI.paused = false; R.time = 100;
  const b = { id: 7, built: true, working: false }, at = () => millPose(b) || { in: 0, down: 0, lit: 0 };
  const go = (s) => { const got = []; for (let k = 0; k < s * 60; k++) { R.time += 1 / 60; got.push(at()); } return got; };
  const top = (l, f) => l.reduce((m, p) => Math.max(m, f(p)), 0), kinds = (l) => new Set(l.map((p) => JSON.stringify(p))).size;
  const idle = go(3); b.working = true;
  const work = go(30), M = MILL, round = M.rest + 2 * M.run + 2 * M.gap + M.n * (M.down + M.hold + M.up + M.wait);
  let stepIn = 0, stepDown = 0, lands = 0;
  for (let k = 1; k < work.length; k++) { stepIn = Math.max(stepIn, Math.abs(work[k].in - work[k - 1].in)); stepDown = Math.max(stepDown, Math.abs(work[k].down - work[k - 1].down)); if (work[k].down === 1 && work[k - 1].down < 1) lands++; }
  const early = work.filter((p) => p.down > 0 && p.in < 1).length;
  while (!(go(1 / 60)[0].down > 0.4)) { /* till the ram is on its way */ }
  const was = at().down; b.working = false; const stopped = go(5);
  b.working = true; UI.paused = true; const paused = go(5); UI.paused = false;
  const on = kinds(go(1));
  const calls = [], ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : (...a) => { calls.push([k, ...a.filter((v) => typeof v === 'number')]); }), set: (o, k, v) => { o[k] = v; return true; } });
  for (const k of ['platemill-bed@0', 'platemill-die', 'platemill-ram']) ART[k] = { img: {}, scale: 1, anchor: [0.5, 0.5], w: 64, h: 64, key: k };
  glowDisc = () => ({}); // (no page here to draw it on)
  const drawn = []; drawArt = (x, art) => drawn.push(art.key);
  millDraw(ctx, b, 0, 100, 100, 47); const usual = drawn.length, clip = calls.some((q) => q[0] === 'clip'); drawn.length = 0;
  millDraw(ctx, b, 0, 100, 100, MILL.from - 1); const far = drawn.length;
  const src = (k) => { const e = ART_MANIFEST[k]; return e && e.src; }, keys = Object.keys(ART_MANIFEST).filter((k) => /^platemill/.test(k));
  return { idle: kinds(idle), most: [top(work, (p) => p.in), top(work, (p) => p.down), top(work, (p) => p.lit)], stepIn, stepDown, lands, want: Math.floor(30 / round) * M.n, early, was, stopped: [kinds(stopped), stopped[0].down], paused: [kinds(paused), paused[0].down], on, usual, clip, far,
    files: keys.flatMap((k) => ['', 'tod/morning/', 'tod/evening/', 'tod/night/'].map((t) => 'art/' + t + src(k))), keys, tod: ADV_TOD_KEYS.filter((k) => /^platemill/.test(k)), mill: MILL };
`);
check('The press stands still till the mill works, then goes all its way: the table in, the ram down, the glow', r.idle === 1 && r.most[0] === 1 && r.most[1] === 1 && r.most[2] > 0.9, r);
check('It never jumps, and the ram comes down only on a table that is all the way in', r.stepIn < 0.05 && r.stepDown < 0.2 && r.early === 0, { in: r.stepIn, down: r.stepDown, early: r.early });
check('Three strokes a round', r.lands >= r.want && r.lands <= r.want + 3, { lands: r.lands, want: r.want });
check('Out of goods or paused it stands where it was, and goes on from there', r.stopped[0] === 1 && r.stopped[1] === r.was && r.paused[0] === 1 && r.paused[1] === r.was && r.on > 10, r);
check('Drawn as the empty pit, the table and the ram, inside the opening; far out nothing is drawn over the mill', r.usual === 3 && r.clip && r.far === 0, { usual: r.usual, clip: r.clip, far: r.far });
check('Every picture is there, by day and at the other times', r.keys.length === 6 && r.tod.slice().sort().join() === r.keys.slice().sort().join() && r.files.every((f) => fs.existsSync(path.join(ROOT, f))), { keys: r.keys, tod: r.tod, missing: r.files.filter((f) => !fs.existsSync(path.join(ROOT, f))) });
console.log(fails ? fails + ' FAILED' : 'all good');
process.exit(fails ? 1 : 0);

// Titanium's art (ART_GUIDE Batches 74 to 77): it loads only in a game with Titanium on (ensureAdvArt in js/render.js), its sets for
// the time of day with it; every picture in the lists is there; the one-file build keeps it in a bundle of its own; and the
// Machine Shop's arm works only while the shop does, standing where it stopped when paused or out of goods.
// The two looks drawn in code (Batch 77): every robot that can wear Plate has its chest's shape and shows it, and every
// building that can run by itself has its place for the cog, which stands still while the building does.
// Run: node tools/titanium-art-test.js
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const ROOT = path.join(__dirname, '..');
const files = ['art/art-manifest.js', 'art/emitters.js', 'art/tod/tod-keys.js', ...['util', 'defs', 'world', 'path', 'sim', 'ai', 'titanium', 'plate', 'parts', 'missions', 'orders', 'render', 'daynight', 'landmarks', 'space'].map((f) => `js/${f}.js`)];
const source = files.filter((f) => fs.existsSync(path.join(ROOT, f))).map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n;\n');
const mk = () => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int16Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, performance, sfx: () => {} };
  vm.createContext(c);
  vm.runInContext(source, c);
  return c;
};
const run = (c, code) => JSON.parse(vm.runInContext(`(() => JSON.stringify((() => { ${code} })()))()`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

// 1. Only with the switch on
const art = (on) => run(mk(), `
  const got = [], srcs = [];
  loadArtKey = (k) => got.push(k); loadImg = (src) => srcs.push(src);
  newGame({ seed: 5, mode: 'versus', shape: 0${on ? ', advanced: true' : ''} });
  loadArt(null); applyBiome(); todLoadSet('night');
  const todWant = ADV_TOD_KEYS.map((k) => todSrc('night', k)).filter(Boolean);
  return { on: advOn(), want: Object.keys(ART_MANIFEST).filter(advArtKey), got: got.filter(advArtKey), todWant: todWant.length, tod: srcs.filter((s) => todWant.includes(s)).length, other: got.filter((k) => !advArtKey(k)).length, regex: String(ADV_ART) };
`);
const off = art(false), on = art(true);
check('With Titanium off none of its art is loaded, nor its sets for the time of day (the rest as ever)', !off.on && off.got.length === 0 && off.tod === 0 && off.other > 500, { got: off.got, tod: off.tod, other: off.other });
check('With it on all of it is, once each', on.on && on.want.length > 0 && on.got.slice().sort().join() === on.want.slice().sort().join() && on.todWant > 0 && on.tod === on.todWant, { want: on.want.length, got: on.got.length, todWant: on.todWant, tod: on.tod });

// 2. Every picture is there, by day and at the other times
const files2 = run(mk(), `
  const src = (k) => { const e = ART_MANIFEST[k]; return e && (typeof e === 'string' ? e : e.src); };
  return { day: Object.keys(ART_MANIFEST).filter(advArtKey).map((k) => [k, src(k)]), tod: ADV_TOD_KEYS.map((k) => [k, ...['morning', 'evening', 'night'].map((t) => todSrc(t, k))]) };
`);
const there = (f) => !!f && fs.existsSync(path.join(ROOT, f.startsWith('art/') ? f : 'art/' + f));
check('Every picture in the list is a file', files2.day.every(([, f]) => there(f)), files2.day.filter(([, f]) => !there(f)));
check('And so is each one for morning, evening and night', files2.tod.every(([, ...f]) => f.every(there)), files2.tod.filter(([, ...f]) => !f.every(there)));

// 3. The one-file build
const build = fs.readFileSync(path.join(__dirname, 'build-single.js'), 'utf8');
check('The one-file build puts the same pictures in a bundle of their own (titanium-art.js, ADV_BUNDLE)', build.includes(on.regex.slice(1, -1)) && /titanium-art\.js/.test(build) && /ADV_BUNDLE = true/.test(build), on.regex);

// 4. The arm
const arm = run(mk(), `
  newGame({ seed: 5, mode: 'versus', shape: 0, advanced: true });
  if (typeof UI === 'undefined') globalThis.UI = { inGame: true, paused: false };
  R.time = 100;
  const b = { id: 7, built: true, working: false }, go = (s) => { const got = []; for (let k = 0; k < s * 60; k++) { R.time += 1 / 60; got.push(mshopPose(b)); } return got; };
  const idle = go(3); b.working = true;
  const work = go(30); let step = 0; for (let k = 1; k < work.length; k++) step = Math.max(step, Math.abs(work[k] - work[k - 1]));
  let on5 = 0; while (Math.abs((on5 = go(1 / 60)[0]) - 5) > 0.2) { /* till it is on its way */ }
  b.working = false; const stopped = go(5);
  b.working = true; UI.paused = true; const paused = go(5); UI.paused = false;
  const on = go(1);
  // where the light strip's ends are halfway between two poses, moved there from the one before and from the one after
  const [P, Q] = MSHOP.swing, to = (k, r, x, y) => { const m = P.map((v, i) => r * (v + Q[i] * (k + r / 2))); return [x + m[0] + m[1] * x + m[2] * y, y + m[3] + m[4] * x + m[5] * y]; };
  let gap = 0; for (let k = 1; k < MSHOP.poses - 1; k++) for (const e of [0, 2]) { const a = MSHOP.strip[k], c = MSHOP.strip[k + 1], p = to(k, 0.5, a[e], a[e + 1]), q = to(k + 1, -0.5, c[e], c[e + 1]); gap = Math.max(gap, Math.hypot(p[0] - q[0], p[1] - q[1])); }
  const pics = [...new Set(work.filter((u) => u > 0).map(mshopFrame))].sort((x, y) => x - y);
  return { idle: Math.max(...idle), least: Math.min(...work), pics, max: Math.max(...work), step: +step.toFixed(3), gap: +gap.toFixed(4), on5, stopped: [...new Set(stopped)], paused: [...new Set(paused)], on: [...new Set(on)].length, poses: MSHOP.poses, strip: MSHOP.strip.length, frames: Object.keys(ART_MANIFEST).filter((k) => /^machineshop-work-/.test(k)).length, tip: MSHOP.tip };
`);
check('The arm rests at the table till the shop works, then turns to the belt and back by every picture', arm.idle === 0 && arm.least === 0 && arm.max === arm.poses - 1 && arm.pics.length === arm.poses - 1 && arm.pics[0] === 1, arm);
check('It turns without a step: at 60 frames a second never more than a fifth of the way from one picture to the next', arm.step > 0.1 && arm.step <= 0.2, arm);
check('Halfway between two pictures the one before and the one after put it in the same place (MSHOP.swing: within 0.01 tile)', arm.gap < 0.01, arm);
check('Out of goods or paused it stands where it was, and goes on from there', arm.stopped.length === 1 && arm.stopped[0] === arm.on5 && arm.paused.length === 1 && arm.paused[0] === arm.on5 && arm.on > 1, arm);
check('Each pose has its picture and the ends of its light strip', arm.frames === arm.poses - 1 && arm.strip === arm.poses && arm.tip.every((v) => v !== 0), arm);
// 5. The Plate on a robot (js/plate.js: PLATE_AT) and the cog on a building that runs by itself (js/parts.js: PARTS_COG)
const look = run(mk(), `
  newGame({ seed: 5, mode: 'versus', shape: 0, advanced: true });
  if (typeof UI === 'undefined') globalThis.UI = { inGame: true, paused: false, sel: [] };
  const pic = (k) => { const e = ART_MANIFEST[k + '@0'] || ART_MANIFEST[k + '@0-f0'] || ART_MANIFEST[k]; return typeof e === 'string' ? { src: e } : e || {}; }, within = (l, m) => l.every((v) => Number.isFinite(v) && Math.abs(v) < m);
  const chest = PLATE.who.filter((t) => !(PLATE_AT[t] && PLATE_AT[t].length >= 3 && within(PLATE_AT[t].flat(), 0.5) && pic(t).src));
  const cog = PARTS.types.filter((t) => { const p = PARTS_COG.at[t], a = pic(t); return !(p && within([p[0] - 0.5, p[1] - 0.5], 0.4) && a.scale === 1.4 && a.anchor && a.anchor[0] === 0.5 && a.anchor[1] === 0.615); });
  // drawBot with a pen that draws nothing: who gets a plate and who a blue piece on the health bar
  const pen = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => ({ addColorStop() {} })), set: (o, k, v) => { o[k] = v; return true; } });
  const plates = [], bars = [];
  artFor = () => ({ shadow: false, scale: 1 }); driveFrame = () => null; drawArt = drawDriveOverlays = drawShieldArc = drawTorchPilot = drawSpecialistHeadlights = drawArmyLights = drawHeadlights = hpBar = () => {};
  plateDraw = (g, u) => plates.push(u.type + u.pl); plateBar = (g, u) => bars.push(u.type + u.pl);
  UI.sel = UI.sel || []; R.cam = R.cam || { x: 0, y: 0, z: 47 };
  for (const t of PLATE.who) for (const pl of [0, 3]) { const u = addBot(1, t, 5, 5); u.pl = pl; u.hp *= 0.5; drawBot(pen, u, 50, 50, 47); }
  // the cog: when it is drawn, and how it turns
  let drawn = 0; partsCog = () => { drawn++; };
  const b = { id: 9001, type: 'smelter', owner: 0, built: true, working: true, mpOn: 1, mpT: 250, stock: { mparts: 1 }, inc: {} }, shows = (z) => { drawn = 0; partsDraw(pen, b, 50, 50, z); return drawn; };
  const when = [shows(47), shows(PARTS_COG.from), shows(PARTS_COG.from - 1)]; R.clean = 2; when.push(shows(47)); R.clean = 0; b.mpOff = 1; when.push(shows(47)); delete b.mpOff; b.mpT = 0; when.push(shows(47)); b.mpT = 250;
  R.time = 100; const go = (low) => { const l = [partsTurn(b, low)]; for (let k = 0; k < 120; k++) { R.time += 1 / 60; l.push(partsTurn(b, low)); } const d = l.slice(1).map((v, k) => (v - l[k] + 7) % (Math.PI * 2) - 7 % (Math.PI * 2)); return [d.reduce((x, y) => x + y, 0), Math.min(...d) * 60, Math.max(...d) * 60].map((v) => +v.toFixed(3)); };
  const turn = { on: go(false), low: go(true) }; b.working = false; turn.still = go(false); b.working = true; UI.paused = true; turn.paused = go(false); UI.paused = false; turn.again = go(false);
  return { who: PLATE.who, types: PARTS.types, chest, cog, plates, bars, when, turn, speed: PARTS_COG.turn };
`);
check('Every robot that can wear Plate has the shape of its chest, inside its picture', look.who.length === 6 && look.chest.length === 0, look.chest);
check('drawBot puts the plate and its piece of the health bar on each of them that wears it, and on no other', look.plates.join() === look.who.map((t) => t + 3).join() && look.bars.join() === look.plates.join(), look);
check('Every building that can run by itself has a place for its cog, on a picture of the size and middle it was measured on', look.types.length === 11 && look.cog.length === 0, look.cog);
check('The cog shows from its zoom on; not in photo mode, switched off, or with no Part begun', look.when.join() === '1,1,0,0,0,0', look.when);
check('It turns evenly at work, catches at the end of its last Part, and stands while the building does or the game is paused', Math.abs(look.turn.on[0] - 2 * look.speed) < 0.01 && look.turn.on[1] > 0 && look.turn.low[1] < 0.1 && look.turn.low[2] > 0.6 && look.turn.still.every((v) => v === 0) && look.turn.paused.every((v) => v === 0) && look.turn.again[0] > 1, look.turn);
console.log(fails ? fails + ' FAILED' : 'all good');
process.exit(fails ? 1 : 0);

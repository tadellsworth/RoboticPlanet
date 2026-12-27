#!/usr/bin/env node
/*
 * Every still picture that shows the game's land, taken again from the game: the regions' (the Lore guide, the menus'
 * backdrops, the mission cards), What's new's, the menu's cards, the link's, and the How to play guide's. Run it when the
 * land, the water, the plants, the deposits, the roads or the buildings are drawn anew, a part at a time (each is a few
 * minutes at most), then look at every picture: <out>/<name>-old-new.jpg has today's left of or over the new one.
 *
 *   node tools/retake-pictures.js                          what there is, by part
 *   node tools/retake-pictures.js <what>[,<what>...]       takes those: parts or single names ('all': everything)
 *       --out dir      where the pictures go (dist/retake, if left out)
 *       --install      and puts them in the place of today's; the guide's go into tools/guide/assets.json and
 *                      how-to-play.html is built again. (With --from: those taken before, without taking them again.)
 *       --from         takes nothing: finishes and installs the raw pictures that lie in the out folder
 *
 * Each is written at the size and, at most, the weight of the file it takes the place of (w, h and kb below). Places and
 * light are in this file, those of the regions in tools/region-shots.js. All of it is the real game, played or laid out in
 * the page by its own functions; the frame clock and the dice are set, so a picture comes out the same again.
 * Needs playwright, and python3 with Pillow.
 */
'use strict';
const fs = require('node:fs'), path = require('node:path');
const { spawnSync } = require('node:child_process');
const { SHOTS, kit } = require('./region-shots.js');
const ROOT = path.join(__dirname, '..'), DPR = 1.25, VIEW = { width: 1280, height: 900 };
const argv = process.argv.slice(2), has = (k) => argv.includes('--' + k), opt = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv[i + 1]; };
const OUT = path.resolve(opt('out', path.join(ROOT, 'dist/retake')));

/* ------------------------------------------------------------------ in the page */

/** What the pictures below are laid out with, on top of region-shots' kit. */
function stagecraft() {
  /** A new game with options o, its land and colony changed by edit(L, G) (L: your Command Base) before anything is drawn. */
  window.rtStage = (o, edit, arg) => {
    const shape = SHAPE_PRESETS.findIndex((s) => s.name === (o.shape || 'Standard'));
    newGame({ seed: 7, difficulty: 'normal', mode: 'colony', size: 1, rough: 0, rich: 0, nuke: false, mega: false, biome: 'desert', players: 2, style: 'balanced', murmur: 'off', victory: 'capture', scars: 'off', caves: false, ...o, shape });
    const L = getE(S.players[0].lander);
    if (edit) { edit(L, rtG, arg); terrainChanged(); computeTerritory(); if (!o.asIs) makeDecor(); for (const [x0, y0, x1, y1] of rtG.noPlants) rtG.each(x0, y0, x1, y1, (t) => { S.decor[t] = 0; }); rtG.noPlants = []; }
    enterGame(true);
    if (UI.briefing) closeBriefing();
    UI.paused = true; R.terrOff = !o.borders; R.clean = o.marks ? 0 : 2; R.mode = 'normal'; R.traffic = false; $('toasts').innerHTML = '';
    TOD.over = 209;
  };
  window.rtG = {
    noPlants: [],
    each(x0, y0, x1, y1, fn) { for (let j = Math.max(1, y0); j <= Math.min(S.H - 2, y1); j++) for (let i = Math.max(1, x0); i <= Math.min(S.W - 2, x1); i++) fn(tIdx(i, j), i, j); },
    /** Open level ground from corner to corner. */
    clear(x0, y0, x1, y1, e) {
      const e0 = e ?? S.elev[tIdx(getE(S.players[0].lander).x, getE(S.players[0].lander).y)];
      rtG.each(x0, y0, x1, y1, (t) => { if (S.bAt[t]) return; S.terrain[t] = T_GROUND; S.res[t] = 0; S.amt[t] = 0; S.ramp[t] = 0; S.fert[t] = 0; S.elev[t] = e0; if (S.lava) S.lava[t] = 0; if (S.ford) S.ford[t] = 0; if (S.tidal) S.tidal[t] = 0; });
    },
    ground(k, x0, y0, x1, y1) { rtG.each(x0, y0, x1, y1, (t) => { S.terrain[t] = k; S.res[t] = 0; S.amt[t] = 0; S.ramp[t] = 0; S.fert[t] = 0; }); },
    level(e, x0, y0, x1, y1) { rtG.each(x0, y0, x1, y1, (t) => { S.elev[t] = e; }); },
    put(k, tiles, part = 1) { for (const [i, j] of tiles) { const t = tIdx(i, j); S.res[t] = k; S.amt[t] = Math.round(RES[k].amount * part); S.grow[t] = 1; } },
    /** A finished road along the corners given: tier 1 road, 2 asphalt; way: true, one-way along it. */
    road(pts, tier = 1, way = false, owner = 0) {
      const at = [];
      for (let k = 1; k < pts.length; k++) { let [x, y] = pts[k - 1]; const [X, Y] = pts[k]; for (;;) { at.push([x, y]); if (x === X && y === Y) break; x += Math.sign(X - x); y += Math.sign(Y - y); } }
      at.forEach(([x, y], k) => {
        setRoad(x, y, true, owner); if (tier > 1) setPave(x, y, tier);
        if (way) { const q = at.slice(k + 1).find(([a, b]) => a !== x || b !== y) || at.slice(1).find(([a, b]) => a !== x || b !== y); setRoadDir(x, y, q[0] > x ? 2 : q[0] < x ? 4 : q[1] > y ? 3 : 5); }
      });
    },
    build: (type, x, y, owner = 0) => addBuilding(owner, type, x, y, true),
    /** A robot at (x, y) (tiles; .5 is a tile's middle), looking the way a (degrees; 0 east, 90 south), carrying good g. */
    bot(type, x, y, a = 0, g, owner = 0, n = 1) { const u = addBot(owner, type, Math.floor(x), Math.floor(y)); u.x = x; u.y = y; u.face = a * Math.PI / 180; if (g) { u.carry = g; u.carryN = n; } return u; },
    /** The game played on for `min` minutes. */
    play(min) { const n = Math.round(min * 60 * 30); for (let k = 0; k < n; k++) simStep(1 / 30); return S.time; },
  };
  /** The night's light on the ground in view, worked out now: in a game it follows a little a frame, long after the map (js/land-look.js landStep). */
  const glowNow = () => {
    const G = R.land, rx = R.w / R.cam.z / 2 + 1, ry = R.h / R.cam.z / 2 + 1;
    for (let b = Math.max(0, Math.floor((R.cam.y - ry) / 8)); b * 8 < Math.min(G.H, R.cam.y + ry); b++) for (let a = Math.max(0, Math.floor((R.cam.x - rx) / 8)); a * 8 < Math.min(G.W, R.cam.x + rx); a++) { const id = b * 4096 + a; if (G.blocks.has(id) && !G.dim.has(id) && !G.later.has(id)) continue; landReady(a, b, Infinity); G.dim.delete(id); glowTiles(a * 8, b * 8, Math.min(G.W, a * 8 + 8) - 1, Math.min(G.H, b * 8 + 8) - 1); }
  };
  window.rtQuiet = () => artPending() === 0 && !LANDR.hold && !LANDR.job && !LANDR.fresh.size;
  /** The picture: x, y the middle (tiles), z px a tile, hour the light (209 noon), run the seconds the scene stands before the shutter. */
  window.rtFrame = (s) => {
    if (s.seed) { aim(s); sharpen(); aim(s); return; } // (a row of region-shots')
    window.clampCam = () => {}; WX_ON = !!s.weather; MM.builtAt = -9; window.watchFrameRate = () => {}; if (R.budget) { R.budget = 0; resizeRender(); }
    TOD.over = s.hour ?? 209; R.time = s.clock ?? 100; dice(s.dice || 1); diceOn(true); if (typeof faunaReset === 'function' && !s.keepAnimals) faunaReset();
    R.cam.z = s.z / window.devicePixelRatio; centerOn(s.x, s.y); R.dirty = true;
    if (s.whole) landFinish(Infinity, Infinity); if (R.land && R.glowMap) glowNow(); sharpen();
    R.cam.z = s.z / window.devicePixelRatio; centerOn(s.x, s.y);
  };
  /** What is drawn over a picture (its name is a row's `over`): the menu cards' marks. */
  const line = (g, x0, y0, x1, y1, c, w, dash) => { g.strokeStyle = c; g.lineWidth = w; g.setLineDash(dash || []); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.setLineDash([]); };
  const dim = (g, w, h) => { const v = g.createRadialGradient(w / 2, h / 2, w * 0.3, w / 2, h / 2, w * 0.72); v.addColorStop(0, 'rgba(10,12,20,0)'); v.addColorStop(1, 'rgba(10,12,20,0.6)'); g.fillStyle = v; g.fillRect(0, 0, w, h); };
  window.rtOver = {
    /** A Worker's way to its goal. */
    goal(g, w, h) {
      dim(g, w, h); const x = w * 0.75, y = h * 0.27, u = w / 640, ring = (a, b, c, t) => { g.strokeStyle = c; g.lineWidth = t * u; g.beginPath(); g.ellipse(x, y, a * u, b * u, 0, 0, 7); g.stroke(); };
      line(g, w * 0.58, h * 0.5, x - 34 * u, y + 34 * u, 'rgba(56,212,255,0.95)', 8 * u, [18 * u, 16 * u]);
      g.shadowColor = 'rgb(56,212,255)'; g.shadowBlur = 26 * u; ring(54, 33, 'rgb(120,230,255)', 7); g.shadowBlur = 0;
      g.fillStyle = 'rgba(56,212,255,0.85)'; g.beginPath(); g.ellipse(x, y, 21 * u, 13 * u, 0, 0, 7); g.fill();
      g.fillStyle = 'rgb(255,211,107)'; g.beginPath(); g.moveTo(x - 23 * u, y - 94 * u); g.lineTo(x + 23 * u, y - 94 * u); g.lineTo(x, y - 57 * u); g.fill();
    },
    /** Two Commands, one landing: goods on their way from one to the other. */
    share(g, w, h) {
      dim(g, w, h); const u = w / 640, a = [w * 0.37, h * 0.63], b = [w * 0.63, h * 0.37], x = w / 2, y = h / 2;
      g.shadowColor = 'rgb(255,211,107)'; g.shadowBlur = 24 * u; line(g, ...a, ...b, 'rgba(255,211,107,0.95)', 9 * u, [18 * u, 16 * u]); g.shadowBlur = 0;
      g.fillStyle = 'rgb(196,140,72)'; g.strokeStyle = 'rgb(255,226,160)'; g.lineWidth = 5 * u; g.beginPath(); g.roundRect(x - 27 * u, y - 27 * u, 54 * u, 54 * u, 6 * u); g.fill(); g.stroke();
      line(g, x - 25 * u, y, x + 25 * u, y, 'rgb(120,80,36)', 4 * u); line(g, x, y - 25 * u, x, y + 25 * u, 'rgb(120,80,36)', 4 * u);
    },
  };
  /** w x h px out of the middle of what's on the screen. */
  window.rtCut = (w, h, over) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d').drawImage(R.canvas, Math.round((R.canvas.width - w) / 2), Math.round((R.canvas.height - h) / 2), w, h, 0, 0, w, h);
    if (over) rtOver[over](c.getContext('2d'), w, h);
    diceOn(false); return c.toDataURL('image/png');
  };
}

let browser = null;
/** A fresh page of the game, its frame clock and dice ours. */
async function open(view = VIEW, dpr = DPR, init) {
  if (!browser) browser = await require('playwright').chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
  const p = await (await browser.newContext({ viewport: view, deviceScaleFactor: dpr })).newPage();
  p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await p.addInitScript(kit); await p.addInitScript(stagecraft); if (init) await p.addInitScript(init);
  await p.goto('file://' + path.join(ROOT, 'index.html'), { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new') && artPending() === 0, null, { timeout: 180000, polling: 200 });
  p.setDefaultTimeout(600000);
  const P = {
    p, run: (fn, a) => p.evaluate(fn, a),
    /** Frames till the land and its pictures are all in. */
    async settle() { for (let k = 0; k < 900; k++) { if (await p.evaluate(() => { tick(16); return rtQuiet(); })) break; await p.waitForTimeout(60); } await p.evaluate(() => { tick(16); tick(16); }); },
    async stage(o, edit, arg) { await p.evaluate(({ o, src, arg }) => rtStage(o, src ? new Function('return (' + src + ')')() : null, arg), { o, src: edit ? edit.toString() : '', arg }); await P.settle(); },
    base: () => p.evaluate(() => { const L = getE(S.players[0].lander); return { x: L.x, y: L.y, W: S.W, H: S.H }; }),
    /** Take s (window.rtFrame's) as <name>.png in the out folder, w x h px. */
    async take(name, s, w, h) {
      await p.evaluate((q) => rtFrame(q), s);
      if (!(await p.evaluate(() => { tick(16); tick(16); return rtQuiet(); }))) await P.settle(); // (the night's own pictures are sent for when it is night)
      await p.evaluate((q) => rtFrame(q), s);
      const n = Math.max(2, Math.round((s.run ?? 1) * 15));
      for (let k = 0; k < n; k += 5) await p.evaluate((m) => { for (let i = 0; i < m; i++) tick(1000 / 15); }, Math.min(5, n - k));
      P.save(name, await p.evaluate(([w, h, over]) => rtCut(w, h, over), [w, h, s.over]));
    },
    /** A picture the page made (a data URL) as <name>.png. */
    save(name, url) { fs.writeFileSync(raw(name), Buffer.from(url.split(',')[1], 'base64')); },
    /** The page as it is, its panels and bars with it: x, y the corner, w, h (css px). */
    screen: (name, x, y, w, h) => p.screenshot({ path: raw(name), clip: { x, y, width: w, height: h }, timeout: 120000 }),
    close: () => p.context().close(),
  };
  return P;
}
const raw = (n) => path.join(OUT, `raw-${n}.png`);

/* ------------------------------------------------------------------ finishing (Pillow) */

const FINISH = `
import sys, json, io, os, base64
from PIL import Image, ImageDraw
J = json.load(sys.stdin)
def fit(im, w, h):
    if im.size == (w, h): return im
    k = max(w / im.width, h / im.height); a, b = w / k, h / k; x, y = (im.width - a) / 2, (im.height - b) / 2
    return im.resize((w, h), Image.LANCZOS, (x, y, x + a, y + b))
def old(o):
    if o.get('key'):
        u = json.load(open(J['assets']))[o['key']]; return Image.open(io.BytesIO(base64.b64decode(u.split(',', 1)[1])))
    return Image.open(o['file']) if o.get('file') and os.path.exists(o['file']) else None
for o in J['list']:
    w, h, kind = o['w'], o['h'], o['kind']
    if len(o['raw']) == 1 and not o.get('boxes'): im = fit(Image.open(o['raw'][0]), w, h)
    else: # (panels side by side, or in the boxes given: x, y, w, h)
        im = Image.new('RGB', (w, h), o.get('bg', '#0b0e18')); n = len(o['raw']); gap = o.get('gap', 0)
        cols = o.get('cols', n); rows = (n + cols - 1) // cols; pw, ph = (w - gap * (cols - 1)) / cols, (h - gap * (rows - 1)) / rows
        for k, f in enumerate(o['raw']):
            c, r = k % cols, k // cols
            x, y, a, b = o['boxes'][k] if o.get('boxes') else (round(c * (pw + gap)), round(r * (ph + gap)), round(c * (pw + gap) + pw) - round(c * (pw + gap)), round(r * (ph + gap) + ph) - round(r * (ph + gap)))
            p = Image.open(f).convert('RGB')
            if o.get('contain'): p.thumbnail((a, b), Image.LANCZOS); im.paste(p, (x + (a - p.width) // 2, y + (b - p.height) // 2))
            else: im.paste(fit(p, a, b), (x, y))
    im = im.convert('RGBA' if o.get('alpha') else 'RGB'); top = o['kb'] * 1024
    for q in ([0] if kind == 'png' else range(o.get('q', 86), 39, -2)):
        b = io.BytesIO()
        if kind == 'webp': im.save(b, 'WEBP', quality=q, method=6)
        elif kind == 'jpeg': im.save(b, 'JPEG', quality=q, optimize=True, progressive=True, subsampling='4:2:0')
        else: im.save(b, 'PNG', optimize=True)
        if b.tell() <= top: break
    if kind == 'png' and b.tell() > top: # (fewer colours, no more than it takes)
        for n in (256, 192, 128, 96, 64):
            b = io.BytesIO(); (im.quantize(n, method=Image.Quantize.FASTOCTREE) if o.get('alpha') else im.quantize(n)).save(b, 'PNG', optimize=True); q = -n
            if b.tell() <= top: break
    open(o['out'], 'wb').write(b.getvalue())
    print(f"{o['name']}: {w} x {h}, {b.tell()} bytes of {int(top)}" + (f", quality {q}" if q > 0 else f", {-q} colours" if q < 0 else '') + ('' if b.tell() <= top else '  TOO HEAVY'))
    p = old(o)
    if p:
        p = p.convert('RGBA'); m = Image.open(o['out']).convert('RGBA'); side = w < h * 2.2; g = 12
        t = Image.new('RGB', (p.width + g + m.width, max(p.height, m.height)) if side else (max(p.width, m.width), p.height + g + m.height), '#3a3f4c')
        t.paste(p, (0, 0), p); t.paste(m, (p.width + g, 0) if side else (0, p.height + g), m); t.save(o['sheet'], quality=88)
if J['install']:
    A = None
    for o in J['list']:
        d = open(o['out'], 'rb').read()
        if o.get('key'):
            A = A or json.load(open(J['assets'])); A[o['key']] = f"data:image/{o['kind']};base64," + base64.b64encode(d).decode()
        else: open(o['file'], 'wb').write(d)
        print('installed', o.get('key') or o['file'])
    if A: json.dump(A, open(J['assets'], 'w'))
`;

/* ------------------------------------------------------------------ the pictures */

const PICS = [];
/**
 * One picture: name; part; file (from the game's folder) or key (the guide's); w, h, kb (its weight at most); kind; and
 * shoot(P, take): lays it out and takes its panels, take(k, s, w, h) for panel k. n: how many. landmark: true if one of
 * the landmarks (js/landmarks.js) shows in it, so that it is to be taken again when those are redrawn. own: opens its own
 * page; near: a page of its own that comes twice as close.
 */
const pic = (part, name, o) => PICS.push({ part, name, n: 1, kind: o.key ? 'jpeg' : path.extname(o.file).slice(1).replace('jpg', 'jpeg'), ...o });

/* The regions: tools/region-shots.js has the places. */
const REGION_KB = { alien: 93, autumn: 146, desert: 90, jungle: 163, lunar: 62, polar: 47, savanna: 163, springs: 88, swamp: 139, tropical: 106, volcanic: 162 };
const land = (m) => startNewGame({ seed: m.seed, difficulty: 'easy', mode: 'colony', size: m.size, rough: m.rough, rich: m.rich, shape: SHAPE_PRESETS.findIndex((s) => s.name === m.shape), nuke: false, mega: false, biome: m.biome, players: 2, style: 'balanced', murmur: 'off', victory: 'capture', scars: 'off', caves: false });
/** The land as it lies at m, a row like region-shots' SHOTS: nothing on it, photo mode. */
const bare = async (P, m) => { await P.run(`(${land})(${JSON.stringify(m)}); if (UI.briefing) closeBriefing(); photoEnter(); $('photo-bar').hidden = true;`); await P.settle(); };
Object.keys(REGION_KB).forEach((biome, k) => pic(k < 6 ? 'regions-1' : 'regions-2', `region-${biome}`, {
  file: `art/lore/region-${biome}.webp`, w: 1280, h: 720, kb: REGION_KB[biome], q: 70,
  async shoot(P, take) { await bare(P, { ...SHOTS[biome], biome }); await take(0, SHOTS[biome], 1280, 720); },
}));

/* The guide: roads. Each is laid out round the Command Base (L) on ground cleared for it. */
pic('guide-roads', 'surfaces', { key: 'shot_surfaces', w: 640, h: 400, kb: 47.5,
  async shoot(P, take) {
    await P.stage({ biome: 'jungle', seed: 12 }, (L, G) => {
      G.clear(L.x - 3, L.y - 6, L.x + 11, L.y + 4); G.noPlants.push([L.x - 1, L.y - 5, L.x + 8, L.y + 3]);
      G.road([[L.x + 2, L.y], [L.x + 7, L.y]], 2); G.road([[L.x + 2, L.y - 3], [L.x + 7, L.y - 3]], 1);
      G.put(R_BOULDER, [[L.x + 9, L.y - 3], [L.x + 9, L.y - 2], [L.x + 10, L.y - 2]]); G.put(R_CRYSTAL, [[L.x + 4, L.y - 5]]);
    });
    const L = await P.base(); await take(0, { x: L.x + 4.7, y: L.y - 1.2, z: 60 }, 640, 400);
  } });
pic('guide-roads', 'paving', { key: 'shot_paving', w: 613, h: 300, kb: 28.2,
  async shoot(P, take) {
    await P.stage({ biome: 'desert', seed: 12 }, (L, G) => {
      G.clear(L.x - 4, L.y - 4, L.x + 8, L.y + 4); G.road([[L.x + 1, L.y - 1], [L.x + 2, L.y - 1]]);
      for (let i = 3; i <= 5; i++) setPlan(tIdx(L.x + i, L.y - 1), 0);
      G.bot('worker', L.x + 2.4, L.y - 0.5, 0); G.bot('worker', L.x + 3.5, L.y - 0.5, 0, 'cement'); G.bot('worker', L.x + 4.4, L.y - 0.5, 180);
    });
    const L = await P.base(); await take(0, { x: L.x + 2, y: L.y + 0.4, z: 96 }, 613, 300);
  } });
pic('guide-roads', 'oneway', { key: 'shot_oneway', w: 640, h: 400, kb: 55.4,
  async shoot(P, take) {
    await P.stage({ biome: 'savanna', seed: 12 }, (L, G) => {
      G.clear(L.x - 8, L.y - 10, L.x + 9, L.y + 2); G.noPlants.push([L.x - 4, L.y - 6, L.x + 6, L.y + 2]);
      G.road([[L.x - 3, L.y - 5], [L.x + 4, L.y - 5], [L.x + 4, L.y - 3], [L.x - 3, L.y - 3], [L.x - 3, L.y - 5]], 1, true); G.road([[L.x, L.y - 2], [L.x, L.y - 2]]);
      G.build('quarry', L.x + 5, L.y - 4); G.put(R_BOULDER, [[L.x + 7, L.y - 4], [L.x + 7, L.y - 3], [L.x + 6, L.y - 3], [L.x + 7, L.y - 5], [L.x + 7, L.y - 2]]);
      G.put(R_ORE, [[L.x - 4, L.y - 8], [L.x - 3, L.y - 8], [L.x - 3, L.y - 7]]); G.put(R_CRYSTAL, [[L.x + 2, L.y - 8], [L.x + 3, L.y - 8], [L.x + 3, L.y - 7]]); G.put(R_STALK, [[L.x - 5, L.y - 5], [L.x - 5, L.y - 4], [L.x - 5, L.y - 3], [L.x - 6, L.y - 4]]);
      for (const [x, y, a, g] of [[-1, -4.5, 0], [1, -4.5, 0], [3, -4.5, 0], [4.5, -3.5, 90], [3, -2.5, 180, 'stone'], [1.9, -2.5, 180, 'stone'], [-1, -2.5, 180, 'stone'], [-2.5, -3.5, 270, 'stone']]) G.bot('hauler', L.x + x, L.y + y, a, g);
    });
    const L = await P.base(); await take(0, { x: L.x + 0.9, y: L.y - 3.2, z: 46 }, 640, 400);
  } });
pic('guide-roads', 'lights', { key: 'shot_lights', w: 580, h: 306, kb: 24.2,
  async shoot(P, take) {
    await P.stage({ biome: 'desert', seed: 12, marks: true }, (L, G) => {
      const x = L.x + 5, y = L.y - 7; G.clear(x - 7, y - 6, x + 7, y + 5);
      G.road([[x - 4, y], [x + 4, y]]); G.road([[x, y - 3], [x, y + 3]]); S.lights[tIdx(x, y)] = { owner: 0, ph: 0, tm: 0, clr: 0 };
      G.put(R_BOULDER, [[x + 2, y - 1], [x + 3, y - 1], [x + 3, y - 2]]);
      G.bot('hauler', x - 1.5, y + 0.5, 0); G.bot('truck', x + 2.4, y + 0.5, 180); G.bot('worker', x + 0.5, y + 2.4, 270, 'stone');
    });
    const L = await P.base(); await take(0, { x: L.x + 5.5, y: L.y - 6.6, z: 82 }, 580, 306);
  } });
const crossings = (L, G) => {
  const y = L.y - 5; G.clear(L.x - 17, L.y - 12, L.x + 17, L.y + 3);
  for (let j = L.y - 12; j <= L.y + 3; j++) {
    const a = j === y ? 0 : Math.round(Math.sin(j * 1.3) * 0.7), b = j === y ? 0 : Math.round(Math.sin(j * 0.9 + 2) * 0.8);
    G.ground(T_ROCK, L.x - 8 + a, j, L.x - 6 + a, j); G.ground(T_WATER, L.x + 4 + b, j, L.x + 6 + b, j);
  }
  G.road([[L.x - 11, y], [L.x + 7, y]]); G.road([[L.x + 7, y], [L.x + 11, y]], 2); G.road([[L.x, L.y - 1], [L.x, L.y - 11]]); S.over[tIdx(L.x, y)] = { owner: 0 }; overpassChanged(tIdx(L.x, y));
  G.build('depot', L.x - 3, y - 1); G.build('depot', L.x + 9, y + 1); G.put(R_ORE, [[L.x + 9, L.y - 1], [L.x + 10, L.y - 1], [L.x + 10, L.y - 2]]);
  G.noPlants.push([L.x - 12, y - 1, L.x + 12, y + 1], [L.x - 1, L.y - 11, L.x + 1, L.y]);
  G.bot('truck', L.x - 3.4, y + 0.5, 0, 'ore', 0, 4); G.bot('truck', L.x + 2.6, y + 0.5, 180, 'alloy', 0, 4); G.bot('truck', L.x + 8.4, y + 0.5, 0, 'cement', 0, 4); G.bot('hauler', L.x + 0.5, y + 2.6, 90, 'stone');
};
pic('guide-roads', 'crossings', { key: 'shot_crossings', w: 961, h: 378, kb: 67.1,
  async shoot(P, take) { await P.stage({ biome: 'autumn', seed: 12 }, crossings); const L = await P.base(); await take(0, { x: L.x + 0.5, y: L.y - 3, z: 40 }, 961, 378); } });
pic('guide-roads', 'traffic', { key: 'shot_traffic', w: 961, h: 378, kb: 70.3,
  async shoot(P, take) {
    await P.stage({ biome: 'autumn', seed: 12, marks: true }, crossings); const L = await P.base();
    await P.run(({ x, y }) => { // (the traffic there: quiet at the ends, packed by the bridge)
      const N = S.W * mapRows(); Object.assign(HEAT, { n: N, of: S, flow: S.heat = new Float32Array(N), jam: new Float32Array(N) }); S.tdel = new Uint32Array(N * 4);
      const busy = (t, k) => { HEAT.flow[t] = TRAFFIC_BUSY * (0.25 + 0.75 * k); S.tdel[t * 4] = Math.round(k * TDELAY.red * TDELAY.fade * 1000 / 60); };
      for (let i = x - 11; i <= x + 11; i++) busy(tIdx(i, y - 5), Math.max(0, 1 - Math.abs(i - x - 3) / 9));
      for (let j = y - 11; j < y; j++) if (j !== y - 5) busy(tIdx(x, j), 0.05);
      HEAT.jam[tIdx(x + 3, y - 5)] = TRAFFIC_JAM * 3; R.mode = 'road'; UI.roadMode = 'road'; R.traffic = true;
    }, L);
    await take(0, { x: L.x + 0.5, y: L.y - 3, z: 40, clock: 100.2 }, 961, 378);
  } });
pic('guide-roads', 'pave', { key: 'shot_pave', w: 1020, h: 200, kb: 43.5,
  async shoot(P, take) {
    await P.stage({ biome: 'desert', seed: 12, marks: true }, (L, G) => {
      const x = L.x - 4, y = L.y - 7; G.clear(x - 5, y - 5, x + 20, y + 4); G.level(S.elev[tIdx(L.x, L.y)] + 1, x + 2, y + 1, x + 6, y + 3); G.level(S.elev[tIdx(L.x, L.y)] + 1, x + 8, y - 4, x + 12, y - 1); G.noPlants.push([x - 2, y - 1, x + 18, y + 1]);
      G.road([[x - 3, y], [x + 7, y]], 1); G.road([[x + 8, y], [x + 18, y]], 2);
      for (let i = x - 3; i <= x + 10; i++) S.paveMark[tIdx(i, y)] = 1;
      for (let i = x + 11; i <= x + 18; i++) S.wear[tIdx(i, y)] = 900;
      G.put(R_BOULDER, [[x + 12, y + 1], [x + 13, y + 1]]); G.bot('paver', x + 2.4, y + 0.5, 0); G.bot('paver', x + 3.3, y + 0.5, 0);
    });
    const L = await P.base(); await P.run(() => { R.mode = 'road'; UI.roadMode = 'pave'; }); await take(0, { x: L.x + 3.5, y: L.y - 6.5, z: 68, clock: 100.4 }, 1020, 200);
  } });

/* The guide: the land, a farm and the war on it. */
pic('guide-land', 'terrain', { key: 'shot_terrain', w: 720, h: 640, kb: 63.4,
  async shoot(P, take) {
    await P.stage({ biome: 'desert', seed: 335, shape: 'Grand Canyon', size: 3, rough: 4, difficulty: 'easy' });
    await take(0, { x: 63.5, y: 49, z: 80, hour: 235 }, 720, 640);
  } });
pic('guide-land', 'farm', { key: 'shot_farm', w: 640, h: 400, kb: 51.1,
  async shoot(P, take) {
    await P.stage({ biome: 'savanna', seed: 12 }, (L, G) => {
      const x = L.x + 3, y = L.y - 9; G.clear(x - 7, y - 5, x + 7, y + 6); G.noPlants.push([x - 3, y - 2, x + 3, y + 3]);
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1], [-2, 1], [2, 1], [-1, 2], [0, 2], [1, 2], [2, 2], [0, -1]]) S.fert[tIdx(x + a, y + b)] = 1;
      G.build('farm', x, y); G.put(R_CROP, [[x - 1, y + 1], [x, y + 1], [x + 1, y + 1], [x - 1, y]]); G.put(R_CROP, [[x - 1, y + 2], [x, y + 2], [x + 2, y + 1]]);
      for (const [a, b] of [[-1, 2], [0, 2], [2, 1]]) S.grow[tIdx(x + a, y + b)] = 0.45;
      G.road([[x, y - 1], [x, y - 1]]); S.fert[tIdx(x, y - 1)] = 0; G.road([[x, y - 1], [x + 7, y - 1]]);
      G.bot('agribot', x + 1.5, y + 2.4, 200); G.bot('hauler', x + 3.4, y - 0.5, 180); G.put(R_ORE, [[x - 4, y + 2], [x - 4, y + 3], [x - 3, y + 3]]); G.put(R_CRYSTAL, [[x + 4, y + 2], [x + 5, y + 2]]);
    });
    const L = await P.base(); await take(0, { x: L.x + 3.6, y: L.y - 8, z: 66, dice: 3 }, 640, 400);
  } });
pic('guide-land', 'rally', { key: 'shot_rally', w: 720, h: 465, kb: 48.5,
  async shoot(P, take) {
    await P.stage({ biome: 'desert', seed: 12, marks: true, mode: 'versus' }, (L, G) => {
      const x = L.x - 2, y = L.y - 9; G.clear(x - 7, y - 5, x + 9, y + 5); G.noPlants.push([x - 2, y - 2, x + 2, y + 2]);
      G.road([[x + 3, y + 4], [x + 3, y - 4]]); G.road([[x + 4, y], [x + 8, y]]);
      G.build('smelter', x + 4, y - 1); G.build('fab', x + 4, y + 1); G.build('turret', x + 1, y - 3); G.build('turret', x - 3, y + 2); G.build('barracks', x + 2, y + 2); 
      G.put(R_ORE, [[x - 3, y - 3], [x - 2, y - 3]]); G.put(R_STALK, [[x - 4, y], [x - 4, y - 1]]); G.put(R_CRYSTAL, [[x + 5, y - 3], [x + 6, y - 3]]); G.put(R_BOULDER, [[x - 5, y + 3], [x - 4, y + 3]]);
      const r = { id: S.nextId++, owner: 0, x: x + 0.5, y: y + 0.5 }; S.rallies.push(r);
      [[0.5, -1, 270], [-0.7, 0.2, 200], [1.7, 0.3, 340], [-0.2, 1.7, 120], [1.3, 1.6, 60]].forEach(([a, b, f], k) => { const u = G.bot('warbot', x + a, y + b, f); u.task = { type: 'hold', rally: r.id, slot: k }; });
      G.bot('hauler', x + 3.5, y - 1.4, 90, 'alloy'); G.bot('worker', x + 3.5, y + 3, 270);
    });
    const L = await P.base(); await take(0, { x: L.x - 1.4, y: L.y - 8.6, z: 74 }, 720, 465);
  } });
pic('guide-land', 'wall', { key: 'shot_wall', w: 760, h: 450, kb: 68.1,
  async shoot(P, take) {
    await P.stage({ biome: 'jungle', seed: 12, mode: 'versus' }, (L, G) => {
      const x = L.x + 1, y = L.y - 9; G.clear(x - 9, y - 6, x + 9, y + 6); G.noPlants.push([x - 2, y - 5, x + 2, y + 3]);
      // (a pass that narrows to the wall: the rock closes in just above and below its ends, so no grass shows beside them)
      for (let j = y - 6; j <= y + 3; j++) { const d = Math.abs(j - y), a = d < 2 ? -d : Math.round(Math.sin(j * 1.7) * 0.6); G.ground(T_ROCK, x - 9, j, x - 3 - (d < 2 ? a : Math.max(0, a)), j); G.ground(T_ROCK, x + 3 + (d < 2 ? a : Math.max(0, -a)), j, x + 9, j); }
      G.road([[x, y - 6], [x, y + 5]]);
      for (const i of [-2, -1, 1, 2]) G.build('wall', x + i, y); const g = G.build('gate', x, y);
      for (const [a, b] of [[0.5, -0.9], [0.5, -1.9], [0.5, -2.9], [0.5, -3.9]]) G.bot('warbot', x + a, y + b, 90, null, 1);
      window.rtGate = g.id;
    });
    // (the game's own attack on the Gate, till it has lost a third of its strength; the picture is of a moment with a shot in the air)
    await P.run(() => { const g = getE(rtGate), us = S.bots.filter((u) => u.owner === 1 && u.type === 'warbot' && dist2(u.x, u.y, g.x, g.y) < 40); orderAttack(1, us.map((u) => u.id), g); });
    await P.run(() => {
      const g = getE(rtGate), a = g.armor, shots = () => S.fx.filter((f) => f.type === 'tracer' && f.t >= 0 && f.t < f.life * 0.6).length;
      for (let n = 0; n < 1200 && (g.armor > a * 0.65 || shots() < 2); n++) simStep(1 / 30);
    });
    const L = await P.base();
    await take(0, { x: L.x + 1.5, y: L.y - 9.3, z: 88 }, 760, 450);
  } });
const NINE = ['desert', 'jungle', 'polar', 'autumn', 'savanna', 'swamp', 'volcanic', 'springs', 'tropical', 'alien', 'lunar', 'hollow'];
pic('guide-biomes', 'biomes', { key: 'shot_biomes', w: 900, h: 900, kb: 186.8, n: 12, cols: 3,
  async shoot(P, take) {
    for (const [k, biome] of NINE.entries()) {
      await P.stage({ biome, seed: 69, rough: 2, size: 1, shape: biome === 'hollow' ? 'The Hollow' : 'Lakes' }); // (a base by a lake and a cliff; the same planet in every region)
      const L = await P.base(); await take(k, { x: L.x + 3.6, y: L.y - 1.65, z: 30 }, 300, 225);
    }
  } });

pic('guide-war', 'nuke', { key: 'shot_nuke', w: 900, h: 240, kb: 36.6, n: 3,
  async shoot(P, take) {
    await P.stage({ biome: 'desert', seed: 41, shape: 'Lakes', mode: 'versus', nuke: true, marks: true, scars: 'full', autoplay: true }, (L, G) => { G.play(7); }, null);
    const at = await P.run(() => { // (at the colony's edge: its fields and roads burn, the Command Base stands)
      const L = getE(S.players[0].lander), own = S.buildings.filter((b) => !b.dead && b.owner === 0 && b.type !== 'lander' && dist2(b.x, b.y, L.x, L.y) > 90).sort((a, b) => dist2(b.x, b.y, L.x, L.y) - dist2(a.x, a.y, L.x, L.y))[0] || { x: L.x, y: L.y - 10 };
      S.missiles.push({ owner: 1, from: 0, nuke: true, t: 15, dur: NUKE.flight, x0: own.x, y0: 1, x1: own.x + 0.5, y1: own.y + 0.5 }); return { x: own.x + 0.5, y: own.y + 0.5 };
    });
    await take(0, { ...at, z: 18 }, 300, 240);
    await P.run(() => { const m = S.missiles.find((q) => q.nuke); S.missiles = []; nukeImpact(m); for (let k = 0; k < 24; k++) simStep(1 / 30); });
    await take(1, { x: at.x, y: at.y - 1.5, z: 18, run: 0.2 }, 300, 240);
    await P.run(() => { for (let k = 0; k < 30 * 70; k++) simStep(1 / 30); });
    await take(2, { ...at, z: 18 }, 300, 240);
  } });

pic('guide-war', 'events', { key: 'shot_events', w: 1576, h: 420, kb: 121.8, n: 3, boxes: [[0, 0, 520, 420], [528, 0, 520, 420], [1056, 0, 520, 420]],
  async shoot(P, take) {
    await P.stage({ biome: 'desert', seed: 41, shape: 'Lakes', marks: true, autoplay: true, events: true }, (L, G) => { G.play(7); }, null);
    for (const [k, type] of ['dust', 'meteor', 'trader'].entries()) {
      const at = await P.run((type) => {
        S.recentEvents = EVENT_ORDER.filter((q) => q !== type).slice(-2); S.event = null; S.nextEvent = 0; let n = 0;
        while (!(S.event && S.event.type === type && S.event.started) && n++ < 9000) { if (S.event && S.event.type !== type) { S.event = null; S.nextEvent = 0; } simStep(1 / 30); }
        const go = (sec) => { for (let i = 0; i < sec * 30; i++) simStep(1 / 30); }; let at = getE(S.players[0].lander);
        if (type === 'meteor') { // (one on its way down, by the colony)
          go(6); at = S.event.hits.filter((h) => h.at > S.time + 2 && S.owner[tIdx(h.x, h.y)] === 0).sort((a, b) => dist2(a.x, a.y, at.x, at.y) - dist2(b.x, b.y, at.x, at.y))[0] || S.event.hits.find((h) => h.at > S.time + 2); go(at.at - S.time - 0.5);
        } else go(12);
        updateHUD(); $('toasts').innerHTML = ''; $('objective').style.visibility = 'hidden'; return { x: at.x + 0.5, y: at.y + 0.5 };
      }, type);
      // (the corner of the page with the event's card in it; what it is about, right of the middle and below the card)
      await P.take('events-map', { x: at.x + 6.6, y: at.y + 0.9, z: 66, run: 0.2 }, 100, 100); await P.screen(`events-${k}`, 0, 104, 440, 355);
    }
  } });

pic('guide-war', 'wild', { key: 'shot_wild', w: 1316, h: 340, kb: 80, n: 3, boxes: [[0, 0, 480, 340], [488, 0, 480, 340], [976, 0, 340, 340]],
  async shoot(P, take) {
    await P.stage({ biome: 'desert', seed: 41, shape: 'Lakes', marks: true, borders: true, autoplay: true, murmur: 'active', upgrades: 'lab' }, (L, G) => { G.play(7); }, null);
    const at = await P.run(() => {
      const L = getE(S.players[0].lander), near = (a, b) => dist2(a.x, a.y, L.x, L.y) - dist2(b.x, b.y, L.x, L.y), nest = S.buildings.filter((b) => !b.dead && isNestB(b) && b.y < S.H).sort(near)[0];
      nest.level = 3; for (const u of S.bots) if (u.nest === nest.id) u.dead = true; S.bots = S.bots.filter((u) => !u.dead);
      const by = (type, x, y, a) => { const u = spawnCritter(nest, type); u.x = x; u.y = y; u.face = a; return u; };
      by('scuttler', nest.x + 1.9, nest.y + 0.9, 0.4); by('scuttler', nest.x - 1.1, nest.y + 1.5, 2.6); by('scuttler', nest.x + 1.3, nest.y - 0.9, 5.4); by('brute', nest.x + 0.4, nest.y + 2.1, 1.2);
      // (the edge of the colony: a building of its own with nothing past it)
      const dry = (q) => [1, 2, 3].every((n) => { const m = Math.hypot(q.x - L.x, q.y - L.y), i = Math.round(q.x + (q.x - L.x) / m * n), j = Math.round(q.y + (q.y - L.y) / m * n); return inMap(i, j) && S.terrain[tIdx(i, j)] === T_GROUND && !S.bAt[tIdx(i, j)]; });
      const b = S.buildings.filter((q) => !q.dead && q.owner === 0 && q.type !== 'lander' && dry(q)).sort(near).pop(), k = Math.hypot(b.x - L.x, b.y - L.y), dx = (b.x - L.x) / k, dy = (b.y - L.y) / k;
      by('brute', b.x + 0.5 + dx * 1.7, b.y + 0.5 + dy * 1.7, Math.atan2(-dy, -dx)); by('scuttler', b.x + 0.5 + dx * 2.3 - dy, b.y + 0.5 + dy * 2.3 + dx, Math.atan2(-dy, -dx)); by('scuttler', b.x + 0.5 + dx * 2.6 + dy * 0.9, b.y + 0.5 + dy * 2.6 - dx * 0.9, Math.atan2(-dy, -dx));
      const lab = preBuild(0, 'lab', L.x + 4, L.y - 3, { road: true, reach: 8 }); for (const g in TECHS.cargo.cost) L.stock[g] = (L.stock[g] || 0) + TECHS.cargo.cost[g] * 2; S.techWhy = startResearch(0, 'cargo'); if (S.players[0].research) S.players[0].research.t = 40; for (let i = 0; i < 10; i++) simStep(1 / 30);
      return { nest: { x: nest.x + 0.9, y: nest.y + 1 }, edge: { x: b.x + 0.5 + dx, y: b.y + 0.5 + dy }, lab: lab && { id: lab.id, x: lab.x + 0.5, y: lab.y + 0.5 }, why: S.techWhy };
    });
    await take(0, { ...at.nest, z: 68 }, 480, 340); await take(1, { ...at.edge, z: 60 }, 480, 340);
    await P.run((id) => { openBuildingSheet(getE(id)); $('toasts').innerHTML = ''; }, at.lab.id); await P.p.setViewportSize({ width: 560, height: 900 }); await P.take('wild-map', { x: at.lab.x, y: at.lab.y, z: 66 }, 100, 100); 
    await P.run(() => { // (its panel rolled down to the research)
      const h = [...document.querySelectorAll('#sheet *')].find((e) => /^research$/i.test(e.textContent.trim())); let e = h; while (e && !(e.scrollHeight > e.clientHeight + 20 && /auto|scroll/.test(getComputedStyle(e).overflowY))) e = e.parentElement;
      if (e) e.scrollTop += h.getBoundingClientRect().top - e.getBoundingClientRect().top - 6;
    });
    await P.screen('wild-2', 0, 250, 560, 560);
  } });

/* The guide: whole planets, played for a while by the computer on both sides. */
/** The whole map, as large as it fits the page. */
const whole = async (P, take, k) => {
  const L = await P.base(), z = Math.min(VIEW.width * DPR / L.W, VIEW.height * DPR / L.H);
  await take(k, { x: L.W / 2, y: L.H / 2, z, whole: true }, Math.floor(L.W * z), Math.floor(L.H * z));
};
/** A game with options o played for min minutes, in which your Command Base still stands: the next planet number, if it has fallen. */
const played = async (P, o, min) => {
  for (let k = 0; k < 4; k++) {
    await P.stage({ mode: 'versus', autoplay: true, size: 1, rough: 2, rich: 1, borders: true, difficulty: 'easy', ...o, seed: (o.seed || 21) + k }, (L, G, min) => { window.rtMine = L.id; if (min) G.play(min); }, min);
    if (await P.run(() => { S.fx = []; const L = getE(rtMine); return !!L && L.owner === 0 && getE(S.players[0].lander) === L; })) return;
  }
};
pic('guide-maps', 'shapes', { key: 'shot_shapes', w: 1200, h: 592, kb: 157.6, n: 3, boxes: [[0, 0, 332, 592], [343, 0, 423, 592], [777, 0, 423, 592]], // (whole maps, both bases in view)
  async shoot(P, take) { for (const [k, o] of [{ shape: 'Islands', biome: 'jungle', seed: 21 }, { shape: 'Crater', biome: 'desert', seed: 37 }, { shape: 'Plateaus', biome: 'polar', seed: 21 }].entries()) { await played(P, o, 9); await whole(P, take, k); } } });
pic('guide-maps', 'newmaps', { key: 'shot_newmaps', w: 600, h: 300, kb: 54.6, n: 2,
  async shoot(P, take) {
    await played(P, { shape: 'Volcano', biome: 'desert', seed: 21 }, 0); await P.run(() => { S.time = S.volcano.next - 1; for (let k = 0; k < 30 * 9; k++) simStep(1 / 30); });
    const V = await P.run(() => ({ x: S.volcano.x, y: S.volcano.y })); await P.settle(); await take(0, { ...V, z: 26, whole: true }, 600, 600);
    await played(P, { shape: 'Tidal flats', biome: 'tropical', seed: 21 }, 0); await P.run(() => { for (let k = 0; k < 9000 && (S.tide.high || !k); k++) simStep(1 / 30); for (let k = 0; k < 90; k++) simStep(1 / 30); }); await P.settle();
    const L = await P.base(); await take(1, { x: L.W / 2, y: L.H / 2, z: 22, whole: true }, 600, 600);
  } });
pic('guide-maps', 'maps34', { key: 'shot_maps34', w: 1224, h: 300, kb: 126, n: 4, gap: 8, contain: true,
  async shoot(P, take) { for (const [k, o] of [{ shape: 'The Wheel', biome: 'desert', players: 3 }, { shape: 'Three Mesas', biome: 'savanna', players: 3 }, { shape: 'Four Isles', biome: 'tropical', players: 4, teams: true }, { shape: 'Twin Valleys', biome: 'polar', players: 4, teams: true }].entries()) { await played(P, { seed: 21, ...o }, 0); await whole(P, take, k); } } });
pic('guide-maps', 'ffa', { key: 'shot_ffa', w: 900, h: 882, kb: 165.3,
  async shoot(P, take) { await played(P, { shape: 'The Wheel', biome: 'desert', players: 3, seed: 21 }, 10); await whole(P, take, 0); } });

/* The guide: the Missions menu, two chapters in. Its cards have the regions' pictures, so those are put in place first. */
pic('guide-missions', 'missions', { key: 'shot_missions', w: 1008, h: 576, kb: 74.3, own: true,
  async shoot() {
    const P = await open({ width: 1218, height: 696 }, 1.25); // (tall enough for all eight chapters)
    await P.run(() => {
      const done = {}; MISSIONS.slice(0, 6).forEach((m, k) => { done[m.id] = [0, 1, 2, 3, 4].map((d) => d < [5, 5, 4, 4, 3, 4][k]); });
      saveCampaign({ lv: 5, unlocked: MISSIONS.length - 1, done }); openMissions(); tick(16);
    });
    await P.p.waitForTimeout(1500); await P.run(() => { for (let k = 0; k < 10; k++) tick(16); }); await P.screen('missions-0', 0, 0, 1218, 696); await P.close();
  } });

/* The guide: the deposits' little pictures, as the map draws them, on nothing. */
const icon = (name, kb, draw) => pic('icons', name, { key: name, w: 96, h: 96, kb, kind: 'png', alpha: true,
  async shoot(P) {
    if (!(await P.run(() => window.rtIcons))) { await P.stage({ biome: 'desert', seed: 12 }, (L, G) => { G.clear(L.x - 6, L.y - 8, L.x + 6, L.y - 2); G.put(R_OIL, [[L.x, L.y - 5]]); G.put(R_CROP, [[L.x + 3, L.y - 5]]); G.put(R_BOULDER, [[L.x - 3, L.y - 5]]); G.put(R_ORE, [[L.x - 3, L.y - 3]]); G.put(R_CRYSTAL, [[L.x + 3, L.y - 3]]); G.put(R_STALK, [[L.x + 5, L.y - 3]]); }); await P.run(() => { window.rtIcons = true; }); }
    P.save(`${name}-0`, await P.run(`((draw) => {
      const c = document.createElement('canvas'), big = 384, L = getE(S.players[0].lander), h = document.createElement('canvas'); c.width = c.height = h.width = h.height = big; draw(h.getContext('2d'), big, L);
      const d = h.getContext('2d').getImageData(0, 0, big, big).data; let x0 = big, y0 = big, x1 = 0, y1 = 0; // (what is there, with a hair's breadth round it)
      for (let y = 0; y < big; y++) for (let x = 0; x < big; x++) if (d[(y * big + x) * 4 + 3] > 40) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      const n = Math.max(x1 - x0, y1 - y0) * 1.1, q = 192; c.width = c.height = q; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(h, (x0 + x1 - n) / 2, (y0 + y1 - n) / 2, n, n, 0, 0, q, q); return c.toDataURL('image/png');
    })(${draw})`));
  } });
icon('boulder', 11.2, (g, n, L) => drawResource(g, R_BOULDER, 60, 1, n / 2, n / 2, n * 0.6, L.x - 3, L.y - 5));
icon('ore', 12, (g, n, L) => drawResource(g, R_ORE, 120, 1, n / 2, n / 2, n * 0.6, L.x - 3, L.y - 3));
icon('crystal', 12.5, (g, n, L) => drawResource(g, R_CRYSTAL, 100, 1, n / 2, n / 2, n * 0.6, L.x + 3, L.y - 3));
icon('stalk', 11, (g, n, L) => drawResource(g, R_STALK, 3, 1, n / 2, n / 2, n * 0.6, L.x + 5, L.y - 3));
icon('crop', 11, (g, n, L) => drawResource(g, R_CROP, 3, 1, n / 2, n / 2, n * 0.6, L.x + 3, L.y - 5));
icon('oil', 11, (g, n, L) => { seepIndexBuild(); const sp = SEEP.byTile.get(tIdx(L.x, L.y - 5))[0], o = landSeepArt(sp, 128).day, k = Math.min(n / o.width, n / o.height); g.drawImage(o, (n - o.width * k) / 2, (n - o.height * k) / 2, o.width * k, o.height * k); });

/* The menu's cards (320 x 320): a landing on the Rust, with marks drawn over it (rtOver). */
pic('menu', 'menu-missions', { file: 'art/menu/missions.webp', w: 320, h: 320, kb: 26.5, near: true,
  async shoot(P, take) {
    await P.stage({ biome: 'desert', seed: 12 }, (L, G) => { G.clear(L.x - 4, L.y - 6, L.x + 7, L.y + 4); G.bot('worker', L.x + 1.9, L.y, -58); });
    const L = await P.base(); await take(0, { x: L.x + 1.74, y: L.y - 0.22, z: 325, hour: 290, over: 'goal' }, 860, 860); // (close: the Worker is what the card is about)
  } });
pic('menu', 'menu-coop', { file: 'art/menu/coop.webp', w: 320, h: 320, kb: 27, near: true,
  async shoot(P, take) {
    await P.stage({ biome: 'desert', seed: 12 }, (L, G) => { G.clear(L.x - 4, L.y - 9, L.x + 9, L.y + 4); G.build('lander', L.x + 3, L.y - 3, 1); G.road([[L.x + 2, L.y - 4], [L.x + 4, L.y - 4], [L.x + 4, L.y - 2], [L.x + 2, L.y - 2], [L.x + 2, L.y - 4]], 1, false, 1); });
    const L = await P.base(); await take(0, { x: L.x + 2, y: L.y - 1.2, z: 150, hour: 290, over: 'share' }, 880, 880);
  } });

/* What's new. (The pictures of later entries are made as the head of js/news.js says.) */
pic('news', 'news-land', { file: 'art/news/land.webp', w: 720, h: 450, kb: 70,
  async shoot(P, take) {
    const m = { biome: 'savanna', seed: 108, shape: 'Sky islands', size: 3, rough: 4, rich: 0, x: 59.04, y: 97.93, z: 96, hour: 330, wx: 0, run: 2, dice: 1 };
    await bare(P, m); await take(0, m, 823, 514);
  } });

/* A colony that has been played for a quarter of an hour. */
pic('colony', 'region-colony', { file: 'art/lore/region-colony.webp', w: 1600, h: 900, kb: 97.1,
  async shoot(P, take) { await played(P, { mode: 'colony', difficulty: 'warlord', biome: 'autumn', seed: 31, rich: 2, size: 2, borders: false }, 16); const L = await P.base(); await take(0, { x: L.x + 0.5, y: L.y - 2, z: 62, hour: 600 }, 1600, 900); } });
pic('colony', 'preview', { file: 'art/preview.png', w: 640, h: 400, kb: 141,
  async shoot(P, take) { await played(P, { mode: 'colony', difficulty: 'warlord', biome: 'jungle', seed: 69, rich: 2, borders: false }, 14); const L = await P.base(); await take(0, { x: L.x + 1.5, y: L.y - 2, z: 56, hour: 250 }, 1280, 800); } });
pic('colony', 'og-image', { file: 'icons/og-image.jpg', w: 1200, h: 630, kb: 99, own: true, // (what a link to the game shows: the title over a colony)
  async shoot() {
    const P = await open({ width: 1200, height: 630 }, 1);
    await played(P, { mode: 'colony', difficulty: 'warlord', biome: 'jungle', seed: 69, rich: 2, borders: false }, 14); const L = await P.base();
    await P.run(() => { photoEnter(); $('photo-bar').hidden = true; }); // (no panels and bars)
    await P.take('og-image-0', { x: L.x - 3.6, y: L.y - 1.2, z: 56, hour: 300 }, 1200, 630);
    await P.run(() => {
      const f = getComputedStyle($('screen-menu')), v = (k) => f.getPropertyValue(k);
      document.body.insertAdjacentHTML('beforeend', `<div style="position:fixed;inset:0;z-index:99999;background:linear-gradient(90deg,rgba(6,8,18,.94) 0,rgba(6,8,18,.78) 36%,rgba(6,8,18,0) 72%);display:flex;flex-direction:column;justify-content:center;padding-left:64px">
        <div style="font:700 128px/.94 ${v('--mdisp')};letter-spacing:.06em;background:linear-gradient(180deg,#fff6ec 10%,#ffb08f 60%,#ff6b4a);-webkit-background-clip:text;background-clip:text;color:transparent">TERRA<br>FALL</div>
        <div style="height:3px;width:520px;margin:22px 0 18px;background:linear-gradient(90deg,#ff6b4a,rgba(255,107,74,0))"></div>
        <div style="font:400 21px/1.4 ${v('--mmono')};letter-spacing:.24em;text-transform:uppercase;color:#f1e4d3">Build. Expand. Annihilate.</div></div>`);
    });
    await P.screen('og-image-0', 0, 0, 1200, 630); await P.close();
  } });

const main = async () => {
  const want = argv.filter((a, i) => !a.startsWith('--') && argv[i - 1] !== '--out');
  if (!want.length) {
    for (const part of new Set(PICS.map((p) => p.part))) { console.log(part); for (const p of PICS.filter((q) => q.part === part)) console.log(`   ${p.name.padEnd(18)} ${`${p.w} x ${p.h}, at most ${p.kb} KB`.padEnd(32)} ${p.file || 'guide: ' + p.key}${p.landmark ? '   (a landmark in it)' : ''}`); }
    return;
  }
  const names = want.flatMap((a) => a.split(',')), list = PICS.filter((p) => names.includes('all') || names.includes(p.part) || names.includes(p.name));
  for (const n of names) if (n !== 'all' && !PICS.some((p) => p.part === n || p.name === n)) { console.log('No such part or picture:', n); process.exit(1); }
  fs.mkdirSync(OUT, { recursive: true });
  let P = null, used = 0;
  if (!has('from')) for (const o of list) {
    const t0 = Date.now();
    if (P && (o.own || o.near || ++used >= 5)) { await P.close(); P = null; } // (a page through all of them would run out of memory)
    if (!o.own && !o.near && !P) { P = await open(); used = 0; }
    if (o.near) P = await open({ width: 512, height: 360 }, 2.5);
    await o.shoot(P, (k, s, w, h) => P.take(`${o.name}-${k}`, s, w, h));
    if (o.near) { await P.close(); P = null; }
    console.log(`taken ${o.name}, ${Math.round((Date.now() - t0) / 1000)} s`);
  }
  if (browser) await browser.close();
  const J = { assets: path.join(ROOT, 'tools/guide/assets.json'), install: has('install'), list: list.map((o) => ({
    name: o.name, w: o.w, h: o.h, kb: o.kb, q: o.q, kind: o.kind, alpha: o.alpha, contain: o.contain, gap: o.gap, cols: o.cols, bg: o.bg, boxes: o.boxes, key: o.key, file: o.file && path.join(ROOT, o.file),
    raw: Array.from({ length: o.n }, (_, k) => raw(`${o.name}-${k}`)), out: path.join(OUT, `${o.name}.${o.kind === 'jpeg' ? 'jpg' : o.kind}`), sheet: path.join(OUT, `${o.name}-old-new.jpg`) })) };
  const r = spawnSync('python3', ['-c', FINISH], { input: JSON.stringify(J), encoding: 'utf8', maxBuffer: 1 << 26 });
  process.stdout.write(r.stdout); if (r.status) { process.stderr.write(r.stderr); process.exit(1); }
  if (J.install && list.some((o) => o.key)) process.stdout.write(spawnSync('python3', [path.join(ROOT, 'tools/guide/build.py')], { encoding: 'utf8' }).stdout);
};

if (require.main === module) main().catch((e) => { console.log('ERR', e.message); process.exit(1); });

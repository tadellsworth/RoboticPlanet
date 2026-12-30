'use strict';
/*
 * The Gray Sound's screen (display and orders only; the rules are in js/ocean.js): the glass of the domes over their
 * buildings (whole, cracked from half its strength, broken), the water standing round a flooded factory, the ring a
 * Pressure Dome would put up while you choose its place, and what a dome's or a flooded factory's panel offers.
 */

const SEA_LOOK = {
  glass: '150,214,226', rim: '206,240,244', warn: '255,176,84',
  over: 0.4,       // the glass stands this much (tiles) outside the last tile it covers
  foot: 32.2,      // that glass in the pictures' own units, the middle of the floor at 0 (art/sea/sea-art.js)
  wall: 40,        // the ring's outer edge, in the same units
  floor: [0.2, -0.8, 28.3], // the floor you see inside the ring's foot: its middle and how far it reaches, in the same units
  lamp: [0.43, -0.47], // where the lamp of an Airlock's picture is (tiles from the middle of its tile)
};
// How what stands under whole glass is lit (its day picture, by warm lamps), and a flooded factory (the sea in it, its lamps out): seaLight.
Object.assign(TOD_TIMES, {
  dome: { ...TOD_TIMES.day, mul: [1.0, 0.93, 0.8], add: [0.03, 0.015, 0] },
  drowned: { ...TOD_TIMES.night, mul: [0.26, 0.42, 0.48], add: [0.008, 0.03, 0.04] },
});

/* ------------------------------------------------------------------ the art */

/*
 * art/sea: the Pressure Dome in four states (renderer/tools/render_pdome.sh): dome-<whole|crack|flood>@<0|1> (its ring, and
 * the floor inside), glass-<whole|crack|worse|flood> (the glass and its lattice, over what stands under it), gate-… and
 * gateoff-<e|s|w|n>@<0|1> (its locks). sea-art.js (window.SEA_ART) lists them. In the one-file build it's a bundle beside
 * the page (sea-art.js, with the pictures in it).
 */
const _seaArt = { state: '', img: new Map(), first: null };
// What is in view all at once as a game starts, in the order it's sent for: whole domes and their locks; the trenches, bridges, caves
// and vents, the kelp and the fish; the first robots' suits; the submarines, their pens and turrets; then the menus' small pictures, the domes hurt and a fight's own.
const SEA_FIRST = [/^(dome-whole|glass-whole|gate-)/, /^(deep-|bridge-|cave-|vent|kelp-(h|\d-\d[ab]?(-|$))|life-(?!.*dead))/, /^(airlock-whole|suit-(worker|hauler|warbot|tools|silt))/, /^(pike|barge|sledge|pen-|torp)/, /^(icon-|dome|glass|gateoff|airlock|sea-burst|sea-jet)/];

function ensureSeaArt() {
  if (_seaArt.state || typeof document === 'undefined') return;
  _seaArt.state = 'loading';
  const go = () => {
    if (!window.SEA_ART) { _seaArt.state = 'failed'; return; }
    _seaArt.state = 'in'; _seaArt.first = [];
    if (S && S.ocean) for (const b of S.buildings) { // (a game loaded with cracked or broken domes: theirs before all)
      const st = !b.dead && b.gl ? domeLook(b) : 'whole', t = artTeam(b.owner) & 1;
      if (st !== 'whole') for (const n of [`dome-${st === 'worse' ? 'crack' : st}@${t}`, `glass-${st}`, ...(st === 'flood' ? 'ewsn' : '').split('').map((d) => `gateoff-${d}@${t}`)]) if (window.SEA_ART[n]) { seaImg(n); _seaArt.first.push(n); }
    }
    if (S && S.ice) for (const name in window.SEA_ART) if (name.startsWith('ice-')) { seaImg(name); _seaArt.first.push(name); } // (Under the Ice)
    if (S && S.reef) coralLand();
    if (S && S.reef) for (const name in window.SEA_ART) if (name.startsWith('reef-')) { seaImg(name); _seaArt.first.push(name); } // (The Sunlit Reef)
    SEA_FIRST.forEach((r, k) => { for (const name in window.SEA_ART) if (r.test(name) && !name.endsWith('-back')) { seaImg(name); if (k < 4) _seaArt.first.push(name); } }); // (the rest as it's wanted)
  };
  if (window.SEA_ART) { go(); return; }
  const s = document.createElement('script');
  s.src = window.SEA_BUNDLE ? 'sea-art.js' : 'art/sea/sea-art.js';
  s.fetchPriority = 'high'; // (on a first visit nearly 3,000 other pictures are waiting: the list that names these goes ahead of them)
  s.onload = go;
  s.onerror = () => { _seaArt.state = 'failed'; }; // (no pictures: the dome's outline)
  document.head.appendChild(s);
}
/** Are the pictures a game starts with all here, or given up on? (The briefing stays till they are: briefingTick.) */
function seaArtIn() { return _seaArt.state === 'failed' || (_seaArt.state === 'in' && _seaArt.first.every((n) => { const e = _seaArt.img.get(n); return !e || e.img || e.lost; })); }
/** Is any of these pictures never coming (its download failed, or the whole list's)? Only then is what it shows drawn in code; while it's on its way there's nothing yet, or a soft shade where it goes (seaSoon). */
function seaPicLost(...names) { return _seaArt.state === 'failed' || (_seaArt.state === 'in' && names.some((n) => { const e = _seaArt.img.get(n); return e ? !!e.lost : !window.SEA_ART[n]; })); }
/** Something at (cx, cy) whose picture is on its way: a soft dark shade, w by h pixels, turned to angle a. */
function seaSoon(ctx, cx, cy, w, h, a = 0) {
  const c = subTex('soon', 64, 64, (g) => { const q = g.createRadialGradient(32, 32, 0, 32, 32, 32); for (const [k, v] of [[0, 0.6], [0.45, 0.48], [0.75, 0.17], [1, 0]]) q.addColorStop(k, `rgba(4,15,19,${v})`); g.fillStyle = q; g.fillRect(0, 0, 64, 64); });
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(a); ctx.drawImage(c, -w * 0.62, -h * 0.62, w * 1.24, h * 1.24); ctx.restore();
}

/** Picture `name` (art/sea/<name>.webp), loading it the first time, ahead of the rest of the game's; null till it's in. */
function seaImg(name) {
  let e = _seaArt.img.get(name);
  if (!e) {
    ensureSeaArt();
    if (_seaArt.state !== 'in' || !window.SEA_ART[name]) return null;
    e = { img: null };
    _seaArt.img.set(name, e);
    const d = window.SEA_ART.data;
    loadImg(d && d[name] ? d[name] : `art/sea/${name}.webp`, (img) => { e.img = img; if (/^(airlock|icon-|dome-whole|glass-whole)/.test(name) && typeof UI !== 'undefined') seaIconsIn(); }, () => { e.lost = true; }, true); // (the Build menu's picture of it is made again: js/ocean-pen-ui.js)
  }
  return e.img;
}

/** The copy of picture `name` to draw `px` wide: one of the size of a robot or a submarine doesn't shimmer when it's drawn small (artMip). */
function seaMip(name, px) { const e = _seaArt.img.get(name); return e.img.width > 512 && !window.SEA_ART[name][4] ? e.img : artMip(e, px * (R.drawScale || 1)); }

/** Draw picture `name` of a dome about (cx, cy), `u` pixels to one of its units; only what's below `from` of its height if given (0 to 1). False: it isn't in yet. */
function seaPic(ctx, name, cx, cy, u, from = 0) {
  const img = seaImg(name);
  if (!img) return false;
  const [l, t, r, b] = window.SEA_ART[name], h = (b - t) * u, pic = seaMip(name, (r - l) * u), y = pic.height * from;
  ctx.drawImage(pic, 0, y, pic.width, pic.height - y, cx + l * u, cy + t * u + h * from, (r - l) * u, h * (1 - from));
  return true;
}

/* ------------------------------------------------------------------ the domes */

/** Are a whole dome's floor and glass of team t in? Till then none of it is drawn, so it comes all at once (or lost, in outline). */
function seaDomeIn(t) { const a = seaImg(`dome-whole@${t}`), b = seaImg('glass-whole'); return !!(a && b) || seaPicLost(`dome-whole@${t}`, 'glass-whole'); }

/** May dome b be shown: not a broken one in a game just loaded, whose picture is still on its way (it would show whole). */
function seaBrokeIn(b) { const n = `dome-flood@${artTeam(b.owner) & 1}`; return b.gl.up || !!seaImg(n) || seaPicLost(n) || !!(R.seaFloors && R.seaFloors.of === S && R.seaFloors.m.has(b.id)); }

/** What dome b looks like: 'whole', 'crack' (half its strength left), 'worse' (a quarter) or 'flood' (broken). */
function domeLook(b) {
  if (!b.gl.up) return 'flood';
  const k = b.gl.hp / seaRing(b).hp;
  return k > 0.5 ? 'whole' : k > 0.25 ? 'crack' : 'worse';
}

/** A dome's middle on screen and its unit there: [cx, cy, u]. */
function seaMid(b, ox, oy, z) { return [ox + (b.x + 0.5) * z, oy + (b.y + 0.5) * z, ((seaRing(b).r + SEA_LOOK.over) / SEA_LOOK.foot) * z]; }

/** The light things are drawn in (the frame's items, one after another; null at the end): warm under whole glass, a flooded factory the sea's. */
function seaLight(e) {
  if (R.seaTod) { TOD.state = R.seaTod; R.seaTod = null; }
  if (!e || !TOD.active || (e.ent !== 'b' && e.ent !== 'u')) return;
  const name = e.sunk ? 'drowned' : (e.ent === 'b' ? seaOver(e) || (e.gl && e.gl.up) : seaIn(e)) || caveAt(e.ent === 'b' ? e.x + 0.5 : e.x, e.ent === 'b' ? e.y + 0.5 : e.y) ? 'dome' : '';
  if (!name) return;
  R.seaTod = TOD.state;
  TOD.state = todMix(name, name, 0);
}

/** The floor of every dome and the ring round it, on the ground: under the roads laid across it, and under what stands there. */
function drawSeaFloor(ctx, ox, oy, z, inView) {
  ensureSeaArt();
  for (const b of S.buildings) {
    if (b.dead || !b.gl || !inView(b.x, b.y, seaRing(b).r + 3)) continue;
    const [cx, cy, u] = seaMid(b, ox, oy, z), st = domeLook(b);
    if (!seaDomeIn(artTeam(b.owner) & 1) || !seaBrokeIn(b)) continue;
    const c = seaFloor(b, st === 'worse' ? 'crack' : st) || seaFloor(b, 'whole'); // (just broken, its new picture not in yet: as it was)
    if (c) { const f = window.SEA_ART['dome-whole@0']; ctx.drawImage(c, cx + f[0] * u, cy + f[1] * u, (f[2] - f[0]) * u, (f[3] - f[1]) * u); seaFloorRes(ctx, b, ox, oy, z); }
    else { ctx.save(); ctx.strokeStyle = PLAYER_COLORS[b.owner] || '#fff'; ctx.globalAlpha = 0.6; ctx.lineWidth = Math.max(2, z * 0.2); ctx.beginPath(); ctx.arc(cx, cy, 34 * u, 0, Math.PI * 2); ctx.stroke(); ctx.restore(); } // (its picture is lost)
    seaGates(ctx, b, cx, cy, u, z, false);
  }
}

/** Every tile whose middle dome b's glass stands over, given to fn(i, j, t). */
function seaUnder(b, fn) {
  const r = seaRing(b).r + SEA_LOOK.over, R0 = Math.ceil(r);
  for (let j = b.y - R0; j <= b.y + R0; j++) for (let i = b.x - R0; i <= b.x + R0; i++) if (inMap(i, j) && dist2(i, j, b.x, b.y) <= r * r) fn(i, j, tIdx(i, j));
}
/** The Stone, Ore and Crystals that lay where dome b was put up, and a field's crops: on its floor, in the light inside, since nothing is built there till they're cleared. (Kelp stands up through it by itself: js/ocean-kelp-ui.js; a field's soil and a pool of oil are in the floor's own picture, seaFloor.) */
function seaFloorRes(ctx, b, ox, oy, z) {
  const tod = TOD.state, name = b.gl.up ? 'dome' : 'drowned', u = (seaRing(b).r + SEA_LOOK.over) / SEA_LOOK.foot, [fx, fy, fr] = SEA_LOOK.floor, mx = b.x + 0.5 + fx * u, my = b.y + 0.5 + fy * u;
  seaUnder(b, (i, j, t) => {
    const type = S.res[t];
    if (!type || type === R_OIL || type === R_STALK || S.road[t] || S.bAt[t]) return;
    // (one by the wall's foot lies a little further in: none stands on the wall)
    const dx = i + 0.5 - mx, dy = j + 0.5 - my, d = Math.hypot(dx, dy), k = Math.min(1, (fr * u - 0.46) / (d || 1)), X = mx + dx * k, Y = my + dy * k, x = ox + X * z, y = oy + Y * z;
    if (TOD.active) TOD.state = todMix(name, name, 0);
    if (!biomeRes(type) || !seaDepositDry(ctx, type, i, j, x, y, z * resArtScale(type, S.amt[t], S.grow[t], i, j), name)) drawResource(ctx, type, S.amt[t], S.grow[t], x, y, z, i, j);
    TOD.state = tod;
    if (z >= 12 && richRes(t)) { ctx.save(); ctx.translate(x - z / 2, y - z / 2); ctx.scale(z / TP, z / TP); drawGlint(ctx, 0, 0, i, j); ctx.restore(); }
  });
}

/** The floor of dome b in state `st` with the roads across it, a field's soil and a pool of oil showing, as one picture: made again when they change. */
function seaFloor(b, st) {
  const name = `dome-${st}@${artTeam(b.owner) & 1}`, img = seaImg(name);
  if (!img) return null;
  const M = R.seaFloors && R.seaFloors.of === S ? R.seaFloors.m : (R.seaFloors = { of: S, m: new Map() }).m;
  let e = M.get(b.id);
  if (e && e.name === name && R.time - e.at < 0.3) return e.c;
  const K = seaRing(b), r = K.r + 1.5, tiles = [], x0 = b.x + 0.5, y0 = b.y + 0.5;
  for (let j = Math.floor(y0 - r); j <= y0 + r; j++) for (let i = Math.floor(x0 - r); i <= x0 + r; i++) if (inMap(i, j) && S.road[tIdx(i, j)] && dist2(i + 0.5, j + 0.5, x0, y0) <= r * r) tiles.push(tIdx(i, j));
  const soil = [], oil = SEEP.list.filter((sp) => sp.ox < x0 + r && sp.ox + sp.W > x0 - r && sp.oy < y0 + r && sp.oy + sp.H > y0 - r);
  if (S.fert) seaUnder(b, (i, j, t) => { if (S.fert[t]) soil.push(t); });
  const sig = name + tiles.map((t) => t + ':' + S.road[t]).join() + '|' + soil.join() + '|' + oil.map((sp) => sp.id + ':' + sp.sig + ':' + (sp.shut || []).join(' ')).join();
  if (e && e.sig === sig) { e.at = R.time; return e.c; }
  if (!e) {
    for (const id of M.keys()) { const o = getE(id); if (!o || o.dead) M.delete(id); } // (a floor is a few MB: none is kept for a dome that is gone)
    M.set(b.id, (e = { c: document.createElement('canvas') }));
  }
  Object.assign(e, { name, sig, at: R.time });
  const c = e.c, f = window.SEA_ART[name]; c.width = img.width; c.height = img.height;
  const g = c.getContext('2d'), q = (c.width / (f[2] - f[0])) * (SEA_LOOK.foot / (K.r + SEA_LOOK.over)), px = R.mapPx, mx = -f[0] / (f[2] - f[0]) * c.width, my = -f[1] / (f[3] - f[1]) * c.height;
  g.drawImage(img, 0, 0);
  if (soil.length || oil.length) { // (in the map's own pixels, on a sheet of its own: it fades out along the foot of the wall)
    const k = c.width / (f[2] - f[0]), [fx, fy, fr] = SEA_LOOK.floor, wet = st === 'flood', T = TOD_TIMES.drowned, C = document.createElement('canvas'), m = C.getContext('2d'); C.width = c.width; C.height = c.height;
    const lay = (fn, how, a) => {
      m.setTransform(1, 0, 0, 1, 0, 0); m.globalCompositeOperation = 'source-over'; m.globalAlpha = 1; m.clearRect(0, 0, C.width, C.height);
      m.save(); m.translate(mx - x0 * q, my - y0 * q); m.scale(q / TP, q / TP); m.hdScale = q / TP; fn(); m.restore();
      const e = m.createRadialGradient(mx + fx * k, my + fy * k, fr * k * 0.93, mx + fx * k, my + fy * k, fr * k); e.addColorStop(0, '#000'); e.addColorStop(1, 'rgba(0,0,0,0)');
      m.globalCompositeOperation = 'destination-in'; m.fillStyle = e; m.fillRect(0, 0, C.width, C.height);
      g.globalCompositeOperation = how; g.globalAlpha = a; g.drawImage(C, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    };
    if (soil.length) lay(() => {
      seaUnder(b, (i, j, t) => paintFertile(m, i, j, i * TP, j * TP, t));
      if (!wet) return;
      m.setTransform(1, 0, 0, 1, 0, 0); const w = document.createElement('canvas'); w.width = C.width; w.height = C.height; w.getContext('2d').drawImage(C, 0, 0); // (under the sea's light, as what else lies there)
      todGrade(m, 0, 0, C.width, C.height, T.mul.map((v) => v * 1.35), T.add, w);
    }, 'source-over', 1);
    if (oil.length) {
      lay(() => { for (const sp of oil) seaSeepPuddle(m, sp); }, 'source-over', 1);
      lay(() => { // (its lip and the colours on it, as they lie still: seaSeepShimmer's)
        const film = seaFilm(), n = 3 * TP;
        for (const sp of oil) {
          if (!(sp.F > 0)) continue;
          m.globalCompositeOperation = 'lighter'; m.drawImage(seaSeepOver(sp), (sp.ox - SEEP_PAD) * TP, (sp.oy - SEEP_PAD) * TP, (sp.W + 2 * SEEP_PAD) * TP, (sp.H + 2 * SEEP_PAD) * TP);
          m.save(); m.clip(sp.wet); m.globalAlpha = 0.75; for (let y = sp.oy * TP; y < (sp.oy + sp.H) * TP; y += n) for (let x = sp.ox * TP; x < (sp.ox + sp.W) * TP; x += n) m.drawImage(film, x, y, n, n); m.restore();
        }
      }, 'lighter', wet ? 0.6 : 1);
    }
  }
  // A road opens the ring where it runs through: up to the glass it's shown as painted, by the dome's own light; outside it, as it lies on the sea bed.
  const within = (r, fn) => { g.save(); g.beginPath(); g.arc(mx, my, (r / (f[2] - f[0])) * c.width, 0, Math.PI * 2); g.clip(); for (const t of tiles) fn(t % S.W, (t / S.W) | 0); g.restore(); };
  // (`shut`: which sides of a road's tile it doesn't go on from, left, up, right, down; running straight, the two beside it. A crossing: none.)
  const on = (a, b) => inMap(a, b) && !!S.road[tIdx(a, b)], shut = (i, j) => { const l = on(i - 1, j), u = on(i, j - 1), r = on(i + 1, j), v = on(i, j + 1); return (u || v) && !l && !r ? [1, 0, 1, 0] : (l || r) && !u && !v ? [0, 1, 0, 1] : [!l, !u, !r, !v].map(Number); };
  // (a road that turns in the wall: the corner of its tile it turns round, and only the curve's own width is opened, not the whole tile)
  const turn = (i, j) => { const [l, u, r, v] = shut(i, j); return l !== r && u !== v ? [mx + (i + (l ? 1 : 0) - x0) * q, my + (j + (u ? 1 : 0) - y0) * q] : null; };
  const curve = (i, j, fn) => { const C = turn(i, j); if (!C) { fn(); return; } g.save(); g.beginPath(); g.rect(mx + (i - x0) * q, my + (j - y0) * q, q + 0.5, q + 0.5); g.clip(); g.beginPath(); g.arc(C[0], C[1], 0.89 * q, 0, Math.PI * 2); g.moveTo(C[0] + 0.11 * q, C[1]); g.arc(C[0], C[1], 0.11 * q, 0, Math.PI * 2); g.clip('evenodd'); fn(C); g.restore(); };
  within(SEA_LOOK.wall, (i, j) => curve(i, j, (C) => { const [l, u, r, v] = shut(i, j).map((k) => (C ? 0 : 0.12 * q * k)); g.clearRect(mx + (i - x0) * q + l, my + (j - y0) * q + u, q + 0.5 - l - r, q + 0.5 - u - v); }));
  g.filter = st === 'flood' ? 'grayscale(1) brightness(0.5) sepia(1) hue-rotate(130deg)' : 'brightness(1.15) sepia(0.25)';
  within(SEA_LOOK.foot, (i, j) => curve(i, j, () => g.drawImage(R.map, i * px, j * px, px, px, mx + (i - x0) * q, my + (j - y0) * q, q + 0.5, q + 0.5)));
  // The way through the wall is a doorway: its cheeks in their own shade, a lit strip along the foot of each.
  g.filter = 'none'; g.save(); g.beginPath(); for (const R0 of [SEA_LOOK.wall, SEA_LOOK.foot]) { const R1 = (R0 / (f[2] - f[0])) * c.width; g.moveTo(mx + R1, my); g.arc(mx, my, R1, 0, Math.PI * 2); } g.clip('evenodd');
  const lamp = st === 'flood' ? '#1d2c33' : '#8fe9f4';
  for (const t of tiles) curve(t % S.W, (t / S.W) | 0, (C) => {
    const i = t % S.W, j = (t / S.W) | 0;
    if (C) { for (const [col, r0, w] of [['rgba(3,8,11,0.26)', 0.3, 0.2], ['rgba(3,8,11,0.32)', 0.335, 0.13], ['rgba(3,8,11,0.4)', 0.36, 0.08], ['#5d6b73', 0.3875, 0.035], [lamp, 0.361, 0.014]]) for (const e of [-1, 1]) { g.strokeStyle = col; g.lineWidth = w * q; g.beginPath(); g.arc(C[0], C[1], (0.5 + e * r0) * q, 0, Math.PI * 2); g.stroke(); } return; }
    shut(i, j).forEach((k, n) => {
      if (!k) return;
      g.save(); g.translate(mx + (i + 0.5 - x0) * q, my + (j + 0.5 - y0) * q); g.rotate(n * Math.PI / 2); const s = g.createLinearGradient(-0.38 * q, 0, -0.16 * q, 0); s.addColorStop(0, 'rgba(3,8,11,0.85)'); s.addColorStop(1, 'rgba(3,8,11,0)');
      g.fillStyle = s; g.fillRect(-0.385 * q, -q * 0.52, 0.23 * q, q * 1.04); g.fillStyle = '#5d6b73'; g.fillRect(-0.405 * q, -q * 0.52, 0.035 * q, q * 1.04); g.fillStyle = lamp; g.fillRect(-0.368 * q, -q * 0.52, 0.014 * q, q * 1.04); g.restore();
    });
  });
  g.restore();
  return c;
}

/** What hides a colony's border, for every dome in view, in tiles: [its middle x, y, how far its wall reaches, the boxes of its locks]. Asked each frame, so the border follows as a dome goes up or is lost. */
function seaBorderDomes(inView) {
  const out = [];
  for (const b of S.buildings) {
    if (b.dead || !b.gl || !inView(b.x, b.y, seaRing(b).r + 3)) continue;
    const k = (seaRing(b).r + SEA_LOOK.over) / SEA_LOOK.foot, x = b.x + 0.5, y = b.y + 0.5;
    out.push([x, y, (SEA_LOOK.wall + 0.6) * k, ['n', 'w', 'e', 's'].filter((d) => seaGateFree(b, d)).map((d) => SEA_GATE.box[d].map((v, q) => (q & 1 ? y : x) + v * k))]);
  }
  return out;
}
/** What shows of edge g of a border ([whose, x, y, x, y] in tiles) past the domes D: as much of it as lies outside their walls and locks, or null. */
function seaBorder(g, D) {
  const flat = g[2] === g[4], at = flat ? g[2] : g[1];
  let a = flat ? g[1] : g[2], b = flat ? g[3] : g[4];
  const cut = (lo, hi) => { if (hi <= a || lo >= b) return; if (lo - a > b - hi) b = lo; else a = hi; }; // (the longer end of it)
  for (const [x, y, r, locks] of D) {
    const h = r * r - (at - (flat ? y : x)) ** 2, m = flat ? x : y;
    if (h > 0) cut(m - Math.sqrt(h), m + Math.sqrt(h));
    for (const [x0, y0, x1, y1] of locks) if (at > (flat ? y0 : x0) && at < (flat ? y1 : x1)) cut(flat ? x0 : y0, flat ? x1 : y1);
    if (b - a < 0.06) return null;
  }
  return flat ? [g[0], a, at, b, at] : [g[0], at, a, at, b];
}

/** Every dome over what stands under it: its locks, its glass and lattice, whole, cracked or broken; and the shards of one that just broke. */
function drawSeaDomes(ctx, ox, oy, z, inView) {
  for (const b of S.buildings) {
    if (b.dead || !b.gl) continue;
    const K = seaRing(b);
    if (!inView(b.x, b.y, K.r + 3)) continue;
    const [cx, cy, u] = seaMid(b, ox, oy, z), st = domeLook(b), up = b.gl.up, pend = up ? 0 : seaPend(b), full = OCEAN.dome.raise.secs * FIX_RATE;
    if (!seaDomeIn(artTeam(b.owner) & 1) || !seaBrokeIn(b)) continue;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    seaGates(ctx, b, cx, cy, u, z, true);
    if (up && b.gl.hit > 0 && S.time - b.gl.hit < 0.5) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha *= 0.6 * (1 - (S.time - b.gl.hit) / 0.5); seaPic(ctx, 'glass-' + st, cx, cy, u); ctx.restore(); } // (struck: it flashes)
    ctx.globalAlpha = seaThin(b, (cx - ox) / z, (cy - oy) / z); // (thinner under your cursor, to see what stands inside)
    if (!seaPic(ctx, 'glass-' + st, cx, cy, u) && up) seaPic(ctx, 'glass-whole', cx, cy, u);
    ctx.globalAlpha = 1;
    if (b.type === 'pdome') airlockLamp(ctx, cx, cy, z, st);
    if (pend > 0) seaPic(ctx, 'glass-whole', cx, cy, u, clamp(pend / full, 0, 1)); // (raised again: the glass going up from the foot)
    if (R.clean < 2 && (pend > 0 || (up && b.gl.hp < K.hp - 0.5))) { // its strength, or how far it's raised, under its foot
      const w = z * 2.4, h = Math.max(4, z * 0.14), y = cy + 40 * u, k = pend > 0 ? clamp(1 - pend / full, 0, 1) : b.gl.hp / K.hp;
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(cx - w / 2 - 1, y - 1, w + 2, h + 2);
      ctx.fillStyle = `rgb(${(pend > 0 ? seaFoeIn(b) : st !== 'whole') ? SEA_LOOK.warn : SEA_LOOK.glass})`; ctx.fillRect(cx - w / 2, y, w * k, h);
    }
    ctx.restore();
  }
  for (const f of S.fx) if (f.type === 'seabreak' && f.t >= 0) seaBreakFx(ctx, f, ox + f.x * z, oy + f.y * z, z);
}

/** How solid the glass of dome b (its middle x, y) is drawn: 1, and thinner while your cursor is over it or the panel of a building under it is open. */
function seaThin(b, x, y) {
  const T = R.seaThin && R.seaThin.of === S ? R.seaThin.m : (R.seaThin = { of: S, m: new Map() }).m, m = R.mouse, w = m && UI.inGame ? screenToWorld(m.x, m.y) : null;
  const open = R.selected && UI.inGame ? getE(R.selected) : null; // (or while the panel of something under it is open)
  const to = b.gl.up && ((w && dist2(w.x, w.y, x, y) < seaRing(b).r ** 2) || (open && !open.dead && open !== b && open.ent === 'b' && seaOver(open) === b)) ? 0.38 : 1, k = T.has(b.id) ? T.get(b.id) : to, n = k + clamp(to - k, -4 * R.dt, 3 * R.dt);
  T.set(b.id, n);
  return n;
}

/** Is there room for the lock of dome b on side `d`: nothing built where it would stand, and no other dome's wall? */
function seaGateFree(b, d) {
  const [di, dj] = { e: [1, 0], w: [-1, 0], n: [0, -1], s: [0, 1] }[d], r = seaRing(b).r, k = (r + SEA_LOOK.over) / SEA_LOOK.foot;
  for (let q = Math.floor(29 * k + 0.5); q <= Math.floor(43 * k + 0.5); q++) {
    const i = b.x + di * q, j = b.y + dj * q;
    if (!inMap(i, j) || S.bAt[tIdx(i, j)] || !walkable(tIdx(i, j)) || (seaWall(tIdx(i, j)) || b) !== b || (S.res[tIdx(i, j)] && S.res[tIdx(i, j)] !== R_OIL)) return false; // (a deposit lies there: no lock, until it's dug)
  }
  return true;
}

// Which parts of a lock's picture lie over a robot going through it (its roof, the frame of its mouth) and which under it (its
// floor and its ramp, a little wider than they need be, so that no seam shows): pieces in the pictures' units.
const SEA_GATE = {
  over: { n: [[-8, -48.5, 8, -32.9], [-8, -32.9, -3.5, -27], [3.5, -32.9, 8, -27]], e: [[28, -11.5, 40.4, 7.5]], w: [[-40.4, -11.5, -28, 7.5]], s: [[-8, 26, 8, 37.2], [-8, 37.2, -3.5, 40.4], [3.5, 37.2, 8, 40.4]] },
  under: { n: [[-3.8, -33.2, 3.8, -27]], e: [[40.1, -11.5, 45.5, 7.5]], w: [[-45.5, -11.5, -40.1, 7.5]], s: [[-3.8, 36.9, 3.8, 40.4], [-8, 40.1, 8, 47]] },
  way: { n: [0, -1], e: [1, 0], w: [-1, 0], s: [0, 1] },
  box: { n: [-8, -48.5, 8, 0], e: [0, -11.5, 45.5, 7.5], w: [-45.5, -11.5, 0, 7.5], s: [-8, 0, 8, 47] }, // (all of each, from the dome's middle: seaBorderDomes)
};
/** Dome b's locks: what of them lies under the robots (drawn with its floor), or over them. One with a robot in it lights up, and lets out some air. */
function seaGates(ctx, b, cx, cy, u, z, over) {
  const up = b.gl.up, k = u / z;
  for (const d of ['n', 'w', 'e', 's']) {
    if (!seaGateFree(b, d)) continue;
    const name = `${up ? 'gate' : 'gateoff'}-${d}@${artTeam(b.owner) & 1}`, img = seaImg(name), f = img && window.SEA_ART[name];
    if (!img) continue;
    const kx = img.width / (f[2] - f[0]), ky = img.height / (f[3] - f[1]), [wx, wy] = SEA_GATE.way[d], gx = b.x + 0.5 + wx * 37 * k, gy = b.y + 0.5 + wy * 37 * k;
    const put = () => { for (const [l, t, r, m] of SEA_GATE[over ? 'over' : 'under'][d]) ctx.drawImage(img, (l - f[0]) * kx, (t - f[1]) * ky, (r - l) * kx, (m - t) * ky, cx + l * u, cy + t * u, (r - l) * u, (m - t) * u); };
    put();
    if (!up || !S.bots.some((q) => !q.dead && !q.inside && !BOTS[q.type].sub && Math.abs(q.x - gx) < (wx ? 1.05 : 0.45) && Math.abs(q.y - gy) < (wx ? 0.45 : 1.05) && !seaUnseen(q))) continue;
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha *= 0.32 + 0.1 * Math.sin(R.time * 9); put(); ctx.restore();
    if (!over || z < 20) continue;
    // (the air that goes out with it)
    for (let q = 0; q < 8; q++) { const t = (R.time * 0.9 + hash2(q, 7, 4419)) % 1, a = hash2(q, Math.floor(R.time * 0.9 + hash2(q, 7, 4419)), 4420) - 0.5; const s = z * (0.02 + 0.035 * hash2(q, 3, 4421)) * (0.6 + t); ctx.globalAlpha = 1 - t; ctx.drawImage(subBubble(), cx + (wx * 41 + (wx ? 0 : a * 8)) * u + a * t * z * 0.4 - s, cy + (wy * 39 + (wx ? a * 6 : 0)) * u - t * z * 0.55 - s, s * 2, s * 2); }
    ctx.globalAlpha = 1;
  }
}

/** A broken pane of a dome's glass, `v` a shape of it: clear, a little milky toward one side, its broken edges catching the light. */
function seaPane(v) {
  return seaTex('pane' + v, 64, 64, (g) => {
    const n = 4 + (v & 1), P = []; for (let k = 0; k < n; k++) { const a = ((k + 0.7 * hash2(k, v, 4321)) / n) * 6.283, r = 17 + 13 * hash2(k, v, 4322); P.push([32 + Math.cos(a) * r, 32 + Math.sin(a) * r * 0.8]); }
    const q = g.createLinearGradient(12, 8, 50, 54); q.addColorStop(0, 'rgba(226,250,252,0.62)'); q.addColorStop(0.4, 'rgba(150,206,216,0.22)'); q.addColorStop(0.55, 'rgba(236,252,252,0.42)'); q.addColorStop(0.62, 'rgba(140,196,208,0.16)'); q.addColorStop(1, 'rgba(96,150,164,0.30)');
    g.beginPath(); P.forEach((p, k) => g[k ? 'lineTo' : 'moveTo'](p[0], p[1])); g.closePath(); g.fillStyle = q; g.fill();
    g.lineCap = 'round'; for (let k = 0; k < n; k++) { const p = P[k], o = P[(k + 1) % n], up = p[1] + o[1] < 62; g.strokeStyle = up ? 'rgba(240,254,255,0.9)' : 'rgba(120,186,196,0.55)'; g.lineWidth = up ? 1.6 : 2.2; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(o[0], o[1]); g.stroke(); }
  });
}
/** A dome breaking: its glass falling in, and a ring of white water closing over the floor. */
function seaBreakFx(ctx, f, x, y, z) {
  const k = clamp(f.t / f.life, 0, 1), P = (f.r + SEA_LOOK.over) * z;
  ctx.save();
  for (let q = 0; q < 130; q++) { // (shards off the shell, each from its own place on it)
    const n = hash2(q, 7, 4311), a = hash2(q, 8, 4311) * Math.PI * 2, r = Math.sqrt(hash2(q, 9, 4311)), go = clamp((k - 0.5 * n) / 0.5, 0, 1); // (each gone in its own time)
    if (go >= 1) continue;
    const w = Math.max(0, Math.sqrt(1 - r * r) - k * k * 1.3), px = x + Math.cos(a) * r * P, py = y + (Math.sin(a) * r - w * 0.65) * P, s = P * 0.075 * (0.3 + n * n), t = n * 9 + k * (3 + 4 * n), turn = Math.cos(n * 40 + k * (9 + 9 * n));
    ctx.save(); ctx.translate(px, py); ctx.rotate(t); ctx.scale(1, 0.2 + 0.8 * Math.abs(turn)); ctx.globalAlpha = (1 - go) * (0.55 + 0.45 * turn ** 8); // (turning over: a flash as its face comes round)
    ctx.drawImage(seaPane(q & 3), -s, -s, s * 2, s * 2); ctx.restore();
  }
  // The sea coming in: a wall of foam closing on the middle, thrown up in it, and the water behind it.
  const r = P * (1 - 0.95 * Math.min(1, k * 1.25)), w = P * 0.34, fade = Math.min(1, (1 - k) / 0.25, (r / P) * 2.5), g = ctx.createRadialGradient(x, y, Math.max(0, r - w * 0.25), x, y, r + w);
  const foam = seaImg('sea-burst');
  g.addColorStop(0, 'rgba(214,240,240,0)'); g.addColorStop(foam ? 0.34 : 0.2, `rgba(200,232,234,${(foam ? 0.28 : 0.62) * fade})`); g.addColorStop(0.55, `rgba(150,200,204,${(foam ? 0.22 : 0.34) * fade})`); g.addColorStop(1, `rgba(84,140,152,${0.16 * fade})`);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, P, 0, Math.PI * 2); ctx.fill();
  if (foam) for (let q = 0; q < 26; q++) { // (the wall itself: billows of torn froth, a blast's own pictures, tumbling in one over another)
    const n = hash2(q, 6, 911), a = ((q + 0.6 * n) / 26) * 6.283 + 0.25 * k, s = w * (0.62 + 0.5 * hash2(q, 7, 911)) * (0.55 + 0.45 * Math.min(1, r / (P * 0.5))), d = Math.min(P - s * 0.72, r + w * (0.05 + 0.34 * hash2(q, 8, 911))), fr = 6 + Math.floor(n * 3 + k * 5) % 3;
    if (d < 0) continue;
    ctx.save(); ctx.translate(x + Math.cos(a) * d, y + Math.sin(a) * d); ctx.scale(q & 1 ? -1 : 1, 1); ctx.rotate(0.5 * Math.sin(q * 5 + k * 3)); ctx.globalAlpha = Math.min(0.92, 1.1 * fade);
    ctx.drawImage(foam, (fr & 3) * 160, (fr >> 2) * 160, 160, 160, -s * 1.3, -s * 1.3, s * 2.6, s * 2.6); ctx.restore();
  }
  for (let q = 0; q < 170; q++) {
    const a = hash2(q, 3, 911) * Math.PI * 2, n = hash2(q, 4, 911), d = r + (n * n - 0.12) * w * 1.3, s = P * (0.012 + 0.04 * hash2(q, 5, 911)) * (1 + 0.4 * Math.sin(k * 20 + q));
    if (d > P || d < 0) continue;
    const e = s * (q % 4 ? 3.4 : 2); // (white spray, and clusters of bubbles in it: js/ocean-fx-ui.js)
    ctx.globalAlpha = Math.min(1, 1.1 * fade * (1 - n * 0.6)); ctx.drawImage(q % 4 ? seaSpray() : seaBubbles(q >> 2 & 3), x + Math.cos(a) * d - e, y + Math.sin(a) * d - s * 2 * Math.sin(Math.min(1, k * 2) * Math.PI) - e, e * 2, e * 2);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

/** Flooded factory b (drawn dark: seaLight): bubbles rising from it, and a drop where a paused one shows its bars. */
function drawSunk(ctx, b, cx, cy, z) {
  ctx.save();
  for (let q = 0; q < 5; q++) {
    const n = hash2(b.id, q, 4341), k = (R.time * (0.35 + 0.25 * n) + n * 7) % 1, x = cx + (hash2(b.id, q, 4342) - 0.5) * z * 0.7 + Math.sin(R.time * 2 + q) * z * 0.03;
    const s = z * (0.03 + 0.035 * n); ctx.globalAlpha = 1 - k; ctx.drawImage(subBubble(), x - s, cy + z * 0.3 - k * z * 0.95 - s, s * 2, s * 2);
  }
  ctx.globalAlpha = 1;
  if (R.clean >= 2) { ctx.restore(); return; } // (photo mode: no badge)
  const x = cx + z * 0.3, y = cy - z * 0.3, r = z * 0.16;
  ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = b.fixLeft > 0 ? '#7ee08a' : '#8fdcf0'; ctx.beginPath(); ctx.moveTo(x, y - r * 0.68); ctx.quadraticCurveTo(x + r * 0.95, y + r * 0.35, x, y + r * 0.62); ctx.quadraticCurveTo(x - r * 0.95, y + r * 0.35, x, y - r * 0.68); ctx.fill();
  ctx.restore();
}

/**
 * An Airlock, from above (its art: renderer/tools/render_airlock.sh), as its dome is: whole, its lamp green; cracked, amber;
 * flooded, everything on it dark. b: the building, if it's more than a picture of one. A pool of its team's light round it
 * marks it from far off, and its lamp is lit over the glass (drawSeaDomes).
 */
function drawAirlock(ctx, cx, cy, s, owner, b) {
  const st = b && b.gl ? domeLook(b) : 'whole', look = st === 'worse' ? 'crack' : st, name = `airlock-${look}@${artTeam(owner) & 1}`;
  if (seaImg(name)) {
    if (st !== 'flood' && b && b.id) {
      const g = ctx.createRadialGradient(cx, cy, s * 0.4, cx, cy, s * 1.15), c = artTeam(owner) & 1 ? '255,80,100' : '40,200,245';
      g.addColorStop(0, `rgba(${c},0.62)`); g.addColorStop(1, `rgba(${c},0)`); ctx.fillStyle = g; ctx.fillRect(cx - s * 1.15, cy - s * 1.15, s * 2.3, s * 2.3);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.42)'; ctx.beginPath(); ctx.ellipse(cx + s * 0.04, cy + s * 0.1, s * 0.6, s * 0.51, 0, 0, Math.PI * 2); ctx.fill();
    seaPic(ctx, name, cx, cy, s);
    if (!b || !b.id) airlockLamp(ctx, cx, cy, s, st, 0.17);
    return;
  }
  if (!seaPicLost(name)) { seaSoon(ctx, cx, cy, s * 1.1, s); return; }
  ctx.save();
  ctx.fillStyle = '#4b5359'; ctx.beginPath(); ctx.arc(cx, cy, s * 0.44, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = PLAYER_COLORS[owner] || '#fff'; ctx.lineWidth = Math.max(1.5, s * 0.07); ctx.beginPath(); ctx.arc(cx, cy, s * 0.37, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#8b979d'; ctx.beginPath(); ctx.arc(cx, cy, s * 0.25, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#30373b'; ctx.lineWidth = Math.max(1, s * 0.05); ctx.beginPath();
  for (let q = 0; q < 3; q++) { const a = (q / 3) * Math.PI; ctx.moveTo(cx - Math.cos(a) * s * 0.2, cy - Math.sin(a) * s * 0.2); ctx.lineTo(cx + Math.cos(a) * s * 0.2, cy + Math.sin(a) * s * 0.2); }
  ctx.stroke();
  ctx.fillStyle = '#c49a2c'; ctx.beginPath(); ctx.arc(cx, cy, s * 0.07, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/** The lamp of an Airlock at (cx, cy), which shows how its dome is: green while it's whole, amber once it's cracked, blinking near the end; out when it's flooded. */
function airlockLamp(ctx, cx, cy, s, st, wide = 0.26) {
  if (st === 'flood' || (st === 'worse' && (R.time * 1.6) % 1 > 0.55 && !(LESS_MOTION && LESS_MOTION.matches))) return;
  const x = cx + s * SEA_LOOK.lamp[0], y = cy + s * SEA_LOOK.lamp[1], r = Math.max(s * wide, 6.5), q = Math.max(s * 0.055, 1.7), c = st === 'whole' ? '46,226,110' : '255,140,16', g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${c},0.8)`); g.addColorStop(0.4, `rgba(${c},0.32)`); g.addColorStop(1, `rgba(${c},0)`);
  ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.fillStyle = 'rgba(14,22,24,0.75)'; ctx.beginPath(); ctx.arc(x, y, q * 1.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = st === 'whole' ? '#a6ffc6' : '#ffd08a'; ctx.beginPath(); ctx.arc(x, y, q, 0, Math.PI * 2); ctx.fill();
}

/** The ring a dome of `type` puts up about (x, y), where you mean to build it or have picked it (drawRanges). */
function seaRanges(ctx, type, x, y, ox, oy, z) {
  const K = seaRing({ type }), cx = ox + (x + 0.5) * z, cy = oy + (y + 0.5) * z;
  ctx.fillStyle = `rgba(${SEA_LOOK.glass},0.1)`; ctx.strokeStyle = `rgba(${SEA_LOOK.rim},0.85)`; ctx.lineWidth = 2; ctx.setLineDash([z * 0.4, z * 0.25]);
  ctx.beginPath(); ctx.arc(cx, cy, (K.r + SEA_LOOK.over) * z, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
}

/* ------------------------------------------------------------------ panels */

/** Placing a `type` with no spot free: why, on this map ('' if the usual words say it). (enterPlaceMode) */
function seaNoSpot(type) {
  const n = aOrAn(BDEFS[type].name);
  if (BDEFS[type].glass) return canPay(ME, BDEFS[type].cost) ? '' : `A Pressure Dome is paid for when you place it: ${costText(BDEFS[type].cost)}.`;
  if (type === 'viaduct') return 'No trench next to your land or roads can be spanned yet. Claim land or lay a road up to the edge of one, where the far edge is at most 12 tiles straight across.';
  return SEA_DRY.has(type) ? `There is no room for ${n} under whole glass or in one of your sea caves. Raise a broken dome again, or build a Pressure Dome.` : '';
}

/** What a building's card on the build menu adds to its name, held under the mouse: where on the sea floor it can stand. */
function seaCardNote(type) { return SEA_DRY.has(type) ? ': it needs whole glass over it, or a sea cave' : seaNoGlass(type) ? ': in open water, never under a dome' : ''; }
/** Refusals the shared code words for dry land (canPlace, railBlocked and pipeBlocked, js/world.js; viaductBlocked, js/sim.js; Route to, js/ui.js), as they are down here: how each starts, and what's said instead. */
const SEA_WHY = [['A Thermal Plant goes right beside', 'A Thermal Plant goes right beside a hot vent.'], ['The far end needs clear, open ground', 'The far end needs clear, open ground on the other edge of the trench.'],
  ['Too close: there has to be a valley', 'Too close: there has to be a trench between the ends.'], ['The ground between has to be lower', 'A Viaduct only spans a trench: there is open floor or rock between these ends.'], ['There is no valley here', 'There is no trench here to span.'],
  ['Track can only bridge out', 'No track crosses a trench on its own: lay it over a Viaduct.'], ['Pipe can\'t cross open water', 'No pipe crosses a trench.'], ['No way to build a road there', 'No way to build a road there from your network: a trench or a rival\'s land is in the way. A natural bridge or a Viaduct crosses a trench.']];
function seaWhy(s) { const w = SEA_WHY.find(([a]) => s.startsWith(a)); return iceWords(w ? w[1] : s); }
/** The Paths tools with no use down here, and why: the sea bed has no water to bridge, no cliffs and no rock to cut (openPaths, pathsSeg). */
const SEA_NO_PATHS = { ropeway: seaOff('ropeway'), maglev: seaOff('magterm'), bridge: 'Nothing to bridge on The Gray Sound: a Viaduct crosses a trench.', ramp: 'No Ramps on The Gray Sound: the sea bed is flat.' };
/** Why Paths tool v has no use on this ocean map ('' if it has). */
function seaNoPath(v) { return S.ice && v === 'viaduct' ? seaOff(v) : iceWords(SEA_NO_PATHS[v] || ''); }
/** Why a road stops at a trench, or at the rock round a sea cave (the Roads tool, js/ui.js). */
const SEA_NO_ROAD = 'No road crosses a trench, or the rock around a sea cave: take it over a natural bridge, or build a Viaduct.';
// What a building, an upgrade or a refit says of itself down here, where its own words are about the land, the air or ships.
const SEA_DESC = new Map([
  [BDEFS.dropost.desc, 'A small outpost that a Cargo Sub sets up on open floor nobody holds. It claims a little land, holds two warbots, stores goods and charges two bots from the Fuel stored in it. A Cargo Sub keeps it supplied (Supply by sub) until a road reaches it.'],
  [BDEFS.viaduct.desc, 'A level bridge straight across a trench, from one edge to the other, up to 12 tiles away. Tap one end, then the far end. It costs 3 Cement for every tile it spans and 1 Alloy for every two, paid from storage as the goods come in, and a worker builds it out from the near end. Every robot can cross, including trucks and Road Trains. Lay track onto both ends and trains can cross too.'],
  [BDEFS.thermal.desc, 'Makes power without Fuel. Build it right beside a hot vent. Like a Generator, it makes every factory, Refinery, Oil Pump and Bot Foundry within 3 tiles work a third faster while it runs.'],
  [BDEFS.works.desc, BDEFS.works.desc.replace('trucks, trains, aircraft, ships and defenses', 'trucks, trains and defenses')],
  [TECHS.cargo.desc, TECHS.cargo.desc.replace(/; Container Ships.*$/, '.')],
  [TECHS.paving.desc, 'Roads take 40% less time to lay.'],
  [TECHS.motors.desc, 'Ground and rail bots move 15% faster (submarines do not).'],
]);
/** A building's, a good's or an upgrade's own words, as they are down here: with the plant that grows here, and nothing that flies or sails. */
function seaDesc(s) { return iceWords((SEA_DESC.get(s) || s).replace(/new stalk groves/g, 'new Lantern Kelp').replace(/stalk groves/g, 'Lantern Kelp').replace('Mortar Pits and Flak Guns', 'Mortar Pits')); }
/** Is good g of any use down here? (No Missiles.) */
function seaGood(g) { return !(S && S.ocean && g === 'warhead'); }
/** The Paths texts without the cliffs, the water and the tunnels there are none of down here (showRoadBanner). */
const SEA_WAYS = [[', across water and through rock', ''], [/, [^,;()]* across water or rock/, ''], [', up one-level cliffs over a Ramp, and over water or through rock only where that saves a long detour', ''], [', a yellow tile each Ramp it adds', ''],
  [', up one-level cliffs over a Ramp, with few bends', ', with few bends'], [/ It climbs one level at a time over a Ramp .*? over a Viaduct\./, ' It crosses a trench over a Viaduct (never a natural bridge).'],
  [/: around cliffs and through passes, a <b>Ramp<\/b> at each one-level step \(two side by side for a pair\), bridges and tunnels where needed, and one lane/, ': around rock and fields, with one lane'],
  [', up one-level cliffs with a Ramp, over water as a bridge (or through rock as a tunnel) only when that saves a long detour', ', and over the natural bridges'],
  [/ Where the track climbs a one-level cliff, a Ramp is planned for it .*? once workers finish the Ramp\./, ''], [', up cliffs, over water and through rock (those tiles cost more, so a drag goes around a small pond)', '']];
/** Can a Viaduct of player p's run from tile t straight over a trench to somewhere (its far ends: viaductBlocked)? */
function seaSpans(p, t) {
  const i = t % S.W, j = (t / S.W) | 0;
  for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let k = VIA_MIN; k <= VIA_MAX; k++) if (inMap(i + di * k, j + dj * k) && !viaductBlocked(p, i, j, i + di * k, j + dj * k)) return true;
  return false;
}
/** The rival dome whose whole glass stands over tile (i, j), for an order given there: all of it is the dome, not its Airlock alone. Null with an enemy robot nearer that a shot can reach. */
function seaGlassTap(i, j) {
  const b = S.ocean && inMap(i, j) ? seaGlass(tIdx(i, j)) : null, u = b && foes(b.owner, ME) ? enemyBotAtTap(i, j) : null;
  return b && foes(b.owner, ME) && !(u && !seaMiss(u)) ? b : null;
}
function seaWays(s) { for (const [a, b] of SEA_WAYS) s = s.replace(a, b); return iceWords(s); }
/** What lies on tile t of the sea floor, for the hover text (updateMapTip): [key, name, a few words], or null. */
function seaTip(t) {
  const k = seaAt(t), ice = S.ice && !k ? iceTip(t) : null;
  if (S.reef) { const c = coralTip(t); if (c) return c; } // (The Sunlit Reef: js/ocean-reef-ui.js)
  if (ice) return ice; // (Under the Ice: what is overhead, or lies there)
  return k === SEA_HIDE ? S.ice && iceDay(t) ? ['hideday', 'Hiding kelp', 'In daylight it hides nothing'] : ['hide', 'Hiding kelp', 'A robot standing still in it is out of sight']
    : k === SEA_VENT ? ['vent', 'Hot vent', 'A Thermal Plant right beside it speeds up factories, with no Fuel']
    : k === SEA_BRIDGE ? ['bridge', 'Natural bridge', 'Anyone can use its road. It can\'t be broken']
    : S.terrain[t] === T_CHASM ? ['trench', 'Trench', 'Only submarines and Viaducts can cross it']
    : S.cave[t] === 1 ? ['cave', 'Sea cave', 'Factories work in here with no dome']
    : seaCurrent((t % S.W) + 0.5) && !S.res[t] ? ['current', 'Current', 'Carries a submarine with its engines off'] : null;
}
/** The build menu's Terraform tab down here: the Thermal Plant alone is left on it, for the hot vents (openBuildMenu). */
function seaTerraTab() {
  for (const el of $('sheet-body').querySelectorAll('.bcard[data-g="terra"]')) if (el.dataset.t !== 'thermal') el.remove();
  const n = $('build-tabs').querySelector('[data-g="terra"] .n'), note = $('sheet-body').querySelector('.tf-note');
  if (n) n.textContent = '1';
  if (note) note.innerHTML = `No terraforming under the sea. A <b>Thermal Plant</b> beside a hot vent speeds up every factory within ${THERMAL.radius} tiles, with no Fuel.`;
}

/** What a panel says of the glass over building b, and its buttons: { key, html }, for #sh-sea (refreshSea). `mine`: it's yours to order. */
function seaPanel(b, mine) {
  const rows = [], red = (yes) => (yes ? '' : 'disabled');
  if (b.gl) {
    const K = seaRing(b), G = b.gl, left = seaPend(b), w = left > 0 ? getE(b.fixer) : null, at = !!(w && w.task && w.task.phase === 'work');
    rows.push(`<div class="kv"><span>${b.type === 'lander' ? 'Dome' : 'Glass'}</span><span class="${G.up ? (G.hp <= K.hp / 2 ? 'warn' : 'ok') : 'bad'}">${G.up ? `${G.hp <= K.hp / 2 ? 'Cracked' : G.hp < K.hp - 0.5 ? 'Chipped' : 'Whole'}: ${Math.ceil(G.hp)} of ${K.hp}` : 'Broken'}</span></div>`);
    if (mine && G.up) {
      const n = seaMendCost(b);
      if (left > 0) rows.push(`<p class="hint">${at ? 'A Worker is repairing the glass.' : w ? 'A Worker is on the way to repair the glass.' : 'Waiting for a free Worker to repair the glass.'}</p>`);
      const pay = n && canPay(ME, { cement: n });
      if (n) rows.push(`<button class="btn primary big" id="sh-seaglass" ${red(pay)}>Repair glass: ${n} Cement</button><p class="hint">${pay ? 'A free Worker repairs it from inside. If it breaks, you have to raise the dome again.' : `Not enough Cement: the repair takes ${n}.`}</p>`);
      const f = seaFlooded(b), wait = f.filter((e) => !(e.fixLeft > 0)).length;
      if (f.length) rows.push(wait ? `<button class="btn primary big" id="sh-seadry">Repair factories (${wait})</button><p class="hint">Free. A Worker spends about ${OCEAN.dome.dry} seconds on each flooded factory under this dome, then it runs again.</p>` : `<p class="hint">Workers are repairing the ${f.length === 1 ? 'last flooded factory' : `${f.length} flooded factories`} under it.</p>`);
    } else if (mine) {
      const cost = OCEAN.dome.raise.cost, foe = seaFoeIn(b), can = canPay(ME, cost), n = seaFlooded(b).length;
      if (left > 0) rows.push(`<p class="hint">${foe ? 'Enemy robots or buildings stand inside its ring: the glass can\'t go up until they are gone.' : at ? 'A Worker is raising the glass.' : w ? 'A Worker is on the way to raise the glass.' : 'Waiting for a free Worker to raise the glass.'}</p>`);
      else rows.push(`<button class="btn primary big" id="sh-searaise" ${red(can && !foe)}>Raise the dome: ${costText(cost)}</button><p class="hint">${foe ? 'Enemy robots or buildings stand inside its ring: clear them out first.' : can ? `A Worker raises it in ${OCEAN.dome.raise.secs} seconds, as strong as before.` : `Not enough: raising it takes ${costText(cost)}.`}</p>`);
      if (n) rows.push(`<p class="hint">${n === 1 ? 'One factory under it is flooded' : `${n} factories under it are flooded`}. With the dome up again, press <b>Repair factories</b>. Workers do it for free.</p>`);
    }
  } else if (b.sunk) {
    const d = seaDome(tIdx(b.x, b.y)), up = !!seaOver(b), w = b.fixLeft > 0 ? getE(b.fixer) : null;
    rows.push(`<div class="kv"><span>Flooded</span><span class="bad">${!mine ? 'It has stopped' : b.fixLeft > 0 ? (w && w.task && w.task.phase === 'work' ? 'A Worker is repairing it' : w ? 'A Worker is on the way' : 'Waiting for a free Worker') : up ? 'Ready to be repaired' : !d ? 'No dome over it' : d.built ? 'The dome over it is broken' : 'Its new dome is being built'}</span></div>`);
    if (mine && up && !(b.fixLeft > 0)) rows.push(`<button class="btn primary big" id="sh-seafix">Repair factory</button><p class="hint">Free. It gets its armor back and works as before.</p>`);
    if (mine && !up) rows.push(`<p class="hint">The sea came in when the glass broke. ${!d ? 'Build a Pressure Dome over it' : d.built ? 'Raise the dome over it again' : 'Once the new dome over it is up'}${d && !d.built ? '' : ', then'} a Worker repairs it for free. The goods inside it are not lost.</p>`);
  } else if (mine && b.built && SEA_DRY.has(b.type)) {
    const d = seaOver(b);
    if (d && d.gl.hp <= seaRing(d).hp / 2) rows.push('<p class="hint warn">The glass over it is cracked. If it breaks, this factory floods and stops. Repair the dome with Cement.</p>');
  }
  const html = rows.join('');
  return { key: html, html };
}

/** The open panel's part about building b's dome or flood (refreshSheet, ten times a second): made again only when it changed, so no click is lost. */
function refreshSea(b) {
  const el = $('sh-sea');
  if (!el || !S.ocean) return;
  const P = seaPanel(b, b.owner === ME && !UI.watch);
  if (el._k === P.key || pressIn(el)) return;
  el._k = P.key; el.innerHTML = P.html;
  if (typeof markSheetKeys === 'function') markSheetKeys();
  const done = (say) => (why) => { if (typeof why === 'string' && why) { sfx('error'); toast(why, 'warn'); } else { sfx('click'); toast(typeof say === 'function' ? say(why) : say, 'info'); } el._k = null; refreshSheet(); };
  const on = (id, name, args, say) => { if ($(id)) $(id).onclick = () => act(name, args, done(say)); };
  on('sh-seaglass', 'seaGlass', [b.id, false], 'A Worker is coming to repair the glass.');
  on('sh-searaise', 'seaGlass', [b.id, true], 'A Worker is coming to raise the dome again.');
  on('sh-seadry', 'seaMendAll', [b.id], (n) => (n === 1 ? 'A Worker is coming to repair the flooded factory for free.' : `Workers are coming to repair the ${n} flooded factories for free.`));
  on('sh-seafix', 'repair', [b.id], 'A Worker is coming to repair it.');
}

/** What dismantling dome b would do, for its button's second tap ('' for anything else). */
function seaTearSay(b) {
  if (!b.gl || b.type === 'lander') return '';
  const n = b.gl.up ? S.buildings.filter((e) => !e.dead && e.built && !e.sunk && SEA_DRY.has(e.type) && seaOver(e) === b).length : 0;
  return `Tap again: ${n ? `the sea floods ${n === 1 ? 'the factory' : `the ${n} factories`} under it, and ` : ''}you get no goods back`;
}

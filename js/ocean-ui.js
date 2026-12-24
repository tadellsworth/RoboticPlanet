'use strict';
/*
 * The Grey Sound's screen (display and orders only; the rules are in js/ocean.js): the glass of the domes over their
 * buildings (whole, cracked from half its strength, broken), the water standing round a flooded factory, the ring a
 * Pressure Dome would put up while you choose its place, and what a dome's or a flooded factory's panel offers.
 */

const SEA_LOOK = {
  glass: '150,214,226', rim: '206,240,244', warn: '255,176,84',
  over: 0.4,       // the glass stands this much (tiles) outside the last tile it covers
  foot: 32.2,      // that glass in the pictures' own units, the middle of the floor at 0 (art/sea/sea-art.js)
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
const _seaArt = { state: '', img: new Map() };

function ensureSeaArt() {
  if (_seaArt.state || typeof document === 'undefined') return;
  _seaArt.state = 'loading';
  const go = () => {
    if (!window.SEA_ART) { _seaArt.state = 'failed'; return; }
    _seaArt.state = 'in';
    for (const name in window.SEA_ART) if (/^(dome|glass|gate)/.test(name)) seaImg(name); // (the rest as it's wanted)
  };
  if (window.SEA_ART) { go(); return; }
  const s = document.createElement('script');
  s.src = window.SEA_BUNDLE ? 'sea-art.js' : 'art/sea/sea-art.js';
  s.onload = go;
  s.onerror = () => { _seaArt.state = 'failed'; }; // (no pictures: the dome's outline)
  document.head.appendChild(s);
}

/** Picture `name` (art/sea/<name>.webp), loading it the first time; null till it's in. */
function seaImg(name) {
  let e = _seaArt.img.get(name);
  if (!e) {
    ensureSeaArt();
    if (_seaArt.state !== 'in' || !window.SEA_ART[name]) return null;
    e = { img: null };
    _seaArt.img.set(name, e);
    const d = window.SEA_ART.data;
    loadImg(d && d[name] ? d[name] : `art/sea/${name}.webp`, (img) => { e.img = img; });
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
  const name = e.sunk ? 'drowned' : (e.ent === 'b' ? seaOver(e) || (e.gl && e.gl.up) : seaIn(e)) ? 'dome' : '';
  if (!name) return;
  R.seaTod = TOD.state;
  TOD.state = todMix(name, name, 0);
}

/** The floor of every dome and the ring round it, on the ground: under the roads laid across it, and under what stands there. */
function drawSeaFloor(ctx, ox, oy, z, inView) {
  ensureSeaArt();
  for (const b of S.buildings) {
    if (b.dead || !b.gl || !inView(b.x, b.y, seaRing(b).r + 3)) continue;
    const [cx, cy, u] = seaMid(b, ox, oy, z), st = domeLook(b), c = seaFloor(b, st === 'worse' ? 'crack' : st);
    if (c) { const f = window.SEA_ART['dome-whole@0']; ctx.drawImage(c, cx + f[0] * u, cy + f[1] * u, (f[2] - f[0]) * u, (f[3] - f[1]) * u); }
    else { ctx.save(); ctx.strokeStyle = PLAYER_COLORS[b.owner] || '#fff'; ctx.globalAlpha = 0.6; ctx.lineWidth = Math.max(2, z * 0.2); ctx.beginPath(); ctx.arc(cx, cy, 34 * u, 0, Math.PI * 2); ctx.stroke(); ctx.restore(); } // (its picture still on the way)
  }
}

/** The floor of dome b in state `st` with the roads across it showing, as one picture: made again when they change. */
function seaFloor(b, st) {
  const name = `dome-${st}@${artTeam(b.owner) & 1}`, img = seaImg(name);
  if (!img) return null;
  const M = R.seaFloors && R.seaFloors.of === S ? R.seaFloors.m : (R.seaFloors = { of: S, m: new Map() }).m;
  let e = M.get(b.id);
  if (e && e.name === name && R.time - e.at < 0.3) return e.c;
  const K = seaRing(b), r = K.r + 1.5, tiles = [], x0 = b.x + 0.5, y0 = b.y + 0.5;
  for (let j = Math.floor(y0 - r); j <= y0 + r; j++) for (let i = Math.floor(x0 - r); i <= x0 + r; i++) if (inMap(i, j) && S.road[tIdx(i, j)] && dist2(i + 0.5, j + 0.5, x0, y0) <= r * r) tiles.push(tIdx(i, j));
  const sig = name + tiles.map((t) => t + ':' + S.road[t]).join();
  if (e && e.sig === sig) { e.at = R.time; return e.c; }
  if (!e) M.set(b.id, (e = { c: document.createElement('canvas') }));
  Object.assign(e, { name, sig, at: R.time });
  const c = e.c, f = window.SEA_ART[name]; c.width = img.width; c.height = img.height;
  const g = c.getContext('2d'), q = (c.width / (f[2] - f[0])) * (SEA_LOOK.foot / (K.r + SEA_LOOK.over)), px = R.mapPx, mx = -f[0] / (f[2] - f[0]) * c.width, my = -f[1] / (f[3] - f[1]) * c.height;
  g.drawImage(img, 0, 0);
  g.filter = st === 'flood' ? 'brightness(0.5) saturate(0.6)' : 'brightness(1.15) sepia(0.25)';
  for (const t of tiles) { // (the ground as it's painted, by the dome's own light)
    const i = t % S.W, j = (t / S.W) | 0;
    g.drawImage(R.map, i * px, j * px, px, px, mx + (i - x0) * q, my + (j - y0) * q, q + 0.5, q + 0.5);
  }
  return c;
}

/** Every dome over what stands under it: its locks, its glass and lattice, whole, cracked or broken; and the shards of one that just broke. */
function drawSeaDomes(ctx, ox, oy, z, inView) {
  for (const b of S.buildings) {
    if (b.dead || !b.gl) continue;
    const K = seaRing(b);
    if (!inView(b.x, b.y, K.r + 3)) continue;
    const [cx, cy, u] = seaMid(b, ox, oy, z), st = domeLook(b), up = b.gl.up, pend = up ? 0 : seaPend(b), full = OCEAN.dome.raise.secs * FIX_RATE;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    for (const d of ['n', 'w', 'e', 's']) if (seaGateFree(b, d)) seaPic(ctx, `${up ? 'gate' : 'gateoff'}-${d}@${artTeam(b.owner) & 1}`, cx, cy, u);
    if (up && b.gl.hit > 0 && S.time - b.gl.hit < 0.5) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha *= 0.6 * (1 - (S.time - b.gl.hit) / 0.5); seaPic(ctx, 'glass-' + st, cx, cy, u); ctx.restore(); } // (struck: it flashes)
    ctx.globalAlpha = seaThin(b, (cx - ox) / z, (cy - oy) / z); // (thinner under your cursor, to see what stands inside)
    seaPic(ctx, 'glass-' + st, cx, cy, u);
    ctx.globalAlpha = 1;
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

/** How solid the glass of dome b (its middle x, y) is drawn: 1, and thinner while your cursor is over it or you're placing something under it. */
function seaThin(b, x, y) {
  const T = R.seaThin && R.seaThin.of === S ? R.seaThin.m : (R.seaThin = { of: S, m: new Map() }).m, m = R.mouse, w = m && UI.inGame ? screenToWorld(m.x, m.y) : null;
  const to = w && b.gl.up && dist2(w.x, w.y, x, y) < seaRing(b).r ** 2 ? 0.38 : 1, k = T.has(b.id) ? T.get(b.id) : to, n = k + clamp(to - k, -4 * R.dt, 3 * R.dt);
  T.set(b.id, n);
  return n;
}

/** Is there room for the lock of dome b on side `d`: nothing built where it would stand? */
function seaGateFree(b, d) {
  const [di, dj] = { e: [1, 0], w: [-1, 0], n: [0, -1], s: [0, 1] }[d], r = seaRing(b).r, k = (r + SEA_LOOK.over) / SEA_LOOK.foot;
  for (let q = Math.floor(29 * k + 0.5); q <= Math.floor(43 * k + 0.5); q++) {
    const i = b.x + di * q, j = b.y + dj * q;
    if (!inMap(i, j) || S.bAt[tIdx(i, j)] || !walkable(tIdx(i, j))) return false;
  }
  return true;
}

/** A dome breaking: its glass falling in, and a ring of white water closing over the floor. */
function seaBreakFx(ctx, f, x, y, z) {
  const k = clamp(f.t / f.life, 0, 1), P = (f.r + SEA_LOOK.over) * z;
  ctx.save();
  for (let q = 0; q < 130; q++) { // (shards off the shell, each from its own place on it)
    const n = hash2(q, 7, 4311), a = hash2(q, 8, 4311) * Math.PI * 2, r = Math.sqrt(hash2(q, 9, 4311));
    if (n < k * 0.7) continue;
    const w = Math.max(0, Math.sqrt(1 - r * r) - k * k * 1.3), px = x + Math.cos(a) * r * P, py = y + (Math.sin(a) * r - w * 0.65) * P, s = P * 0.06 * (0.4 + n), t = n * 9 + k * 5;
    ctx.fillStyle = `rgba(${n > 0.6 ? '226,248,252' : '150,200,210'},${0.75 * (1 - k)})`;
    ctx.beginPath(); ctx.moveTo(px + Math.cos(t) * s, py + Math.sin(t) * s * 0.7); ctx.lineTo(px + Math.cos(t + 2.2) * s, py + Math.sin(t + 2.2) * s * 0.7); ctx.lineTo(px + Math.cos(t + 4) * s * 0.8, py + Math.sin(t + 4) * s * 0.5); ctx.fill();
  }
  // The sea coming in: a wall of foam closing on the middle, thrown up in it, and the water behind it.
  const r = P * (1 - 0.95 * Math.min(1, k * 1.25)), w = P * 0.34, fade = Math.min(1, (1 - k) / 0.25, (r / P) * 2.5), g = ctx.createRadialGradient(x, y, Math.max(0, r - w * 0.25), x, y, r + w);
  g.addColorStop(0, 'rgba(214,240,240,0)'); g.addColorStop(0.2, `rgba(224,246,246,${0.62 * fade})`); g.addColorStop(0.45, `rgba(150,200,204,${0.34 * fade})`); g.addColorStop(1, `rgba(84,140,152,${0.16 * fade})`);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, P, 0, Math.PI * 2); ctx.fill();
  for (let q = 0; q < 170; q++) {
    const a = hash2(q, 3, 911) * Math.PI * 2, n = hash2(q, 4, 911), d = r + (n * n - 0.12) * w * 1.3, s = P * (0.012 + 0.04 * hash2(q, 5, 911)) * (1 + 0.4 * Math.sin(k * 20 + q));
    if (d > P || d < 0) continue;
    ctx.fillStyle = `rgba(238,252,252,${0.42 * fade * (1 - n * 0.7)})`;
    ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d - s * 2 * Math.sin(Math.min(1, k * 2) * Math.PI), s, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

/** Flooded factory b (drawn dark: seaLight): bubbles rising from it, and a drop where a paused one shows its bars. */
function drawSunk(ctx, b, cx, cy, z) {
  ctx.save();
  ctx.strokeStyle = 'rgba(190,230,238,0.65)'; ctx.lineWidth = Math.max(0.7, z * 0.025);
  for (let q = 0; q < 5; q++) {
    const n = hash2(b.id, q, 4341), k = (R.time * (0.35 + 0.25 * n) + n * 7) % 1, x = cx + (hash2(b.id, q, 4342) - 0.5) * z * 0.7 + Math.sin(R.time * 2 + q) * z * 0.03;
    ctx.globalAlpha = 1 - k; ctx.beginPath(); ctx.arc(x, cy + z * 0.3 - k * z * 0.95, z * (0.03 + 0.035 * n), 0, Math.PI * 2); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  if (R.clean >= 2) { ctx.restore(); return; } // (photo mode: no badge)
  const x = cx + z * 0.3, y = cy - z * 0.3, r = z * 0.16;
  ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = b.fixLeft > 0 ? '#7ee08a' : '#8fdcf0'; ctx.beginPath(); ctx.moveTo(x, y - r * 0.68); ctx.quadraticCurveTo(x + r * 0.95, y + r * 0.35, x, y + r * 0.62); ctx.quadraticCurveTo(x - r * 0.95, y + r * 0.35, x, y - r * 0.68); ctx.fill();
  ctx.restore();
}

/** An Airlock, from above (until its art is in): a round lock with its hatch, in its team's color. */
function drawAirlock(ctx, cx, cy, s, owner) {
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
  return SEA_DRY.has(type) ? `There is no room for ${n} under whole glass or in a sea cave of yours: raise a broken dome again, or build a Pressure Dome.` : '';
}

/** What a building's card on the build menu adds to its name, held under the mouse: where on the sea floor it can stand. */
function seaCardNote(type) { return SEA_DRY.has(type) ? ': it needs whole glass over it, or a sea cave' : seaNoGlass(type) ? ': in open water, never under a dome' : ''; }
/** Refusals the shared code words for dry land (canPlace, railBlocked and pipeBlocked, js/world.js; viaductBlocked, js/sim.js; Route to, js/ui.js), as they are down here: how each starts, and what's said instead. */
const SEA_WHY = [['A Thermal Plant goes right beside', 'A Thermal Plant goes right beside a hot vent.'], ['The far end needs clear, open ground', 'The far end needs clear, open ground on the other edge of the trench.'],
  ['Too close: there has to be a valley', 'Too close: there has to be a trench between the ends.'], ['The ground between has to be lower', 'A Viaduct only spans a trench: there is open floor or rock between these ends.'], ['There is no valley here', 'There is no trench here to span.'],
  ['Track can only bridge out', 'No track crosses a trench on its own: lay it over a Viaduct.'], ['Pipe can\'t cross open water', 'No pipe crosses a trench.'], ['No way to build a road there', 'No way to build a road there from your network: a trench or a rival\'s land is in the way. A natural bridge or a Viaduct crosses a trench.']];
function seaWhy(s) { const w = SEA_WHY.find(([a]) => s.startsWith(a)); return w ? w[1] : s; }
/** The Paths tools with no use down here, and why: the sea bed has no water to bridge, no cliffs and no rock to cut (openPaths, pathsSeg). */
const SEA_NO_PATHS = { ropeway: seaOff('ropeway'), maglev: seaOff('magterm'), bridge: 'Nothing to bridge on The Grey Sound: a Viaduct crosses a trench.', ramp: 'No Ramps on The Grey Sound: the sea bed is flat.' };
/** Why a road stops at a trench, or at the rock round a sea cave (the Roads tool, js/ui.js). */
const SEA_NO_ROAD = 'No road crosses a trench, or the rock round a sea cave: take it over a natural bridge, or build a Viaduct.';
/** A building's or a good's own words, with the plant that grows down here. */
function seaDesc(s) { return s.replace(/new stalk groves/g, 'new Lantern Kelp').replace(/stalk groves/g, 'Lantern Kelp'); }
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
      if (left > 0) rows.push(`<p class="hint">${at ? 'A Worker is mending the glass.' : w ? 'A Worker is on the way to mend the glass.' : 'Waiting for a free Worker to mend the glass.'}</p>`);
      const pay = n && canPay(ME, { cement: n });
      if (n) rows.push(`<button class="btn primary big" id="sh-seaglass" ${red(pay)}>Mend the glass: ${n} Cement</button><p class="hint">${pay ? 'A free Worker mends it from inside. Once it breaks, it has to be raised again.' : `Not enough Cement: mending it takes ${n}.`}</p>`);
      const f = seaFlooded(b), wait = f.filter((e) => !(e.fixLeft > 0)).length;
      if (f.length) rows.push(wait ? `<button class="btn primary big" id="sh-seadry">Mend the factories (${wait})</button><p class="hint">Free. A Worker spends about ${OCEAN.dome.dry} seconds on each flooded factory under this dome, then it runs again.</p>` : `<p class="hint">Workers are mending the ${f.length === 1 ? 'last flooded factory' : `${f.length} flooded factories`} under it.</p>`);
    } else if (mine) {
      const cost = OCEAN.dome.raise.cost, foe = seaFoeIn(b), can = canPay(ME, cost), n = seaFlooded(b).length;
      if (left > 0) rows.push(`<p class="hint">${foe ? 'Enemy robots or buildings stand inside its ring: the glass can\'t go up until they are gone.' : at ? 'A Worker is raising the glass.' : w ? 'A Worker is on the way to raise the glass.' : 'Waiting for a free Worker to raise the glass.'}</p>`);
      else rows.push(`<button class="btn primary big" id="sh-searaise" ${red(can && !foe)}>Raise the dome: ${costText(cost)}</button><p class="hint">${foe ? 'Enemy robots or buildings stand inside its ring: clear them out first.' : can ? `A Worker raises it in ${OCEAN.dome.raise.secs} seconds, as strong as before.` : `Not enough: raising it takes ${costText(cost)}.`}</p>`);
      if (n) rows.push(`<p class="hint">${n === 1 ? 'One factory under it is flooded' : `${n} factories under it are flooded`}. With the dome up again, Workers mend ${n === 1 ? 'it' : 'them'} free.</p>`);
    }
  } else if (b.sunk) {
    const d = seaDome(tIdx(b.x, b.y)), up = !!seaOver(b), w = b.fixLeft > 0 ? getE(b.fixer) : null;
    rows.push(`<div class="kv"><span>Flooded</span><span class="bad">${!mine ? 'It has stopped' : b.fixLeft > 0 ? (w && w.task && w.task.phase === 'work' ? 'A Worker is mending it' : w ? 'A Worker is on the way' : 'Waiting for a free Worker') : up ? 'Ready to be mended' : !d ? 'No dome over it' : d.built ? 'The dome over it is broken' : 'Its new dome is going up'}</span></div>`);
    if (mine && up && !(b.fixLeft > 0)) rows.push(`<button class="btn primary big" id="sh-seafix">Mend this factory</button><p class="hint">Free. It gets its armor back, and runs as it did.</p>`);
    if (mine && !up) rows.push(`<p class="hint">The sea came in when the glass broke. ${!d ? 'Build a Pressure Dome over it' : d.built ? 'Raise the dome over it again' : 'Once the new dome over it is up'}${d && !d.built ? '' : ', then'} a Worker mends it free. What was inside it is still there.</p>`);
  } else if (mine && b.built && SEA_DRY.has(b.type)) {
    const d = seaOver(b);
    if (d && d.gl.hp <= seaRing(d).hp / 2) rows.push('<p class="hint warn">The glass over it is cracked. If it breaks, this factory floods and stops: mend the dome with Cement.</p>');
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
  on('sh-seaglass', 'seaGlass', [b.id, false], 'A Worker is coming to mend the glass.');
  on('sh-searaise', 'seaGlass', [b.id, true], 'A Worker is coming to raise the dome again.');
  on('sh-seadry', 'seaMendAll', [b.id], (n) => (n === 1 ? 'A Worker is coming to mend the flooded factory.' : `Workers are coming to mend the ${n} flooded factories, free.`));
  on('sh-seafix', 'repair', [b.id], 'A Worker is coming to mend it.');
}

/** What dismantling dome b would do, for its button's second tap ('' for anything else). */
function seaTearSay(b) {
  if (!b.gl || b.type === 'lander') return '';
  const n = b.gl.up ? S.buildings.filter((e) => !e.dead && e.built && !e.sunk && SEA_DRY.has(e.type) && seaOver(e) === b).length : 0;
  return `Tap again: ${n ? `the sea floods ${n === 1 ? 'the factory' : `the ${n} factories`} under it, and ` : ''}nothing is given back`;
}

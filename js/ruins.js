'use strict';
/*
 * Ruins, for looks: a building destroyed by force leaves its ruin where it stood (S.bruin, kept by the game: bruinAdd in
 * js/sim.js, BRUIN in js/defs.js), so a wrecked base is left a field of broken walls, fallen roofs, toppled towers and
 * rubble. Nothing here changes the game, S, saves or orders; what it keeps is display-only (R.ruinfx, made afresh for
 * each game), and it reads only S.bruin, the clock and the tiles.
 *
 * - The ruin (ruinItems, drawRuin): drawn among the buildings and robots, by its foot, from its art: the building's own
 *   scene broken and charred (renderer/b/ruin.js), one for each family of buildings (works, plants, forts, towers,
 *   yards and stores, megastructures) and its own for the Command Base, the Keep and the Bot Foundry; the oil buildings'
 *   ruins are their burning-oil art (renderer/b/oilruin.js). Sized to the building it was (a Station's bigger than a
 *   Bunker's, a megastructure's to its square). It comes in as the building sinks (its collapse), and on War scars Off
 *   fades away over its last minute and a half.
 * - The ground round it (drawRuinGround, under everything standing): a soot blot over its footprint and a scatter of
 *   rubble, broken concrete and torn sheet thrown out round it, so ruins side by side run together into one field.
 * - Smoke and embers: thin smoke curls up off its broken tops, thinning out over RUINFX.smoke s; after dark embers
 *   glow in the rubble, dimming over RUINFX.embers s. (The tall smoke column and the fire of the building burning down
 *   are js/warfx.js's, as for any building.)
 *
 * Cost: one image a ruin (and two ground stamps, both from small cached sprites; none zoomed far out), its smoke and
 * embers only while fresh, fewer on Graphics Saver. Only what's in view is touched.
 */

const RUINFX = {
  // The ruin's art by building type: its own, then by family (ruinKey).
  own: { lander: 'ruin-lander', keep: 'ruin-keep', foundry: 'ruin-foundry', pump: 'oilwell-ruin', refinery: 'refinery-ruin', fueltank: 'fueltank-ruin' },
  fam: {
    'ruin-tower': ['turret', 'disruptor', 'flak', 'pdturret', 'mast', 'seedmast'],
    'ruin-fort': ['outpost', 'bunker', 'barracks', 'dropost', 'silo', 'nukesilo', 'coreworks', 'mortar', 'minigun', 'armory', 'munitions', 'works', 'platemill', 'machineshop', 'repair'],
    'ruin-depot': ['depot', 'port', 'airfield', 'station', 'magterm', 'mdriver', 'catcher', 'terminal', 'launchpad', 'lab', 'portal'],
    'ruin-plant': ['fab', 'kiln', 'tarworks', 'roadworks', 'composter', 'nursery', 'wpump', 'farm', 'generator', 'charger', 'grower', 'grovelamp', 'farmlamp'],
  },
  // Where smoke and embers rise in each ruin: tiles from its anchor on screen, at its art's own size (install_ruins.py).
  marks: {"ruin-industry": [[-0.017, -0.063], [-0.007, -0.153], [0.068, -0.049]], "ruin-plant": [[-0.025, -0.032], [0.132, -0.391], [-0.323, -0.478]], "ruin-fort": [[0.007, -0.01], [0.175, -0.024], [0.109, -0.457]], "ruin-tower": [[0.007, -0.056], [0.167, -0.411], [-0.322, -0.014]], "ruin-depot": [[0.0, -0.046], [-0.364, -0.581], [-0.182, -0.464]], "ruin-mega": [[0.0, -0.03], [0.166, -1.091], [-1.159, -2.304], [-1.043, -1.288]], "ruin-lander": [[0.0, -0.025], [0.438, -0.714], [-0.428, -0.806]], "ruin-keep": [[0.0, -0.052], [-0.316, -0.097], [0.331, -0.208]], "ruin-foundry": [[0.011, -0.06], [-0.043, -0.168], [-0.082, -0.12]],
    'oilwell-ruin': [[-0.4, -0.1]], 'refinery-ruin': [[-0.05, 0]], 'fueltank-ruin': [[-0.17, -0.16]] },
  // The megastructure ruin's frame is for a 3 x 3 square; others are framed as the buildings (B3D, 1.4 tiles).
  megaFoot: 3,
  fadeIn: [0.3, 1.4], // (s after it fell: comes in as the building sinks)
  offFade: 90,        // (War scars Off: s it fades out over, before BRUIN.off)
  smoke: 300,         // (s its smoke curls up, thinning)
  smokeMost: { saver: 12, auto: 36, high: 48, ultra: 64 }, // (ruins smoking at once, in view, by the Graphics step)
  embers: 900,        // (s its embers glow after dark, dimming)
  soot: 1.45,         // (the soot blot, times its footprint)
  scatter: 1.7,       // (the rubble thrown out round it, times its footprint)
};

/** The ruin art's key for a building of type ty. */
function ruinKey(ty) {
  if (RUINFX.own[ty]) return RUINFX.own[ty];
  const d = BDEFS[ty];
  if (d && d.mega) return 'ruin-mega';
  for (const k in RUINFX.fam) if (RUINFX.fam[k].includes(ty)) return k;
  return 'ruin-industry';
}

/** This game's display-only state (made afresh for each game and each load). */
function ruinState() {
  let F = R.ruinfx;
  if (!F || F.of !== S) F = R.ruinfx = { of: S, at: null, atKey: '', debris: {} };
  return F;
}

/** The tiles with a ruin on them, for a quick look (bruinAt). */
function ruinIndex() {
  const F = ruinState(), L = S.bruin || [], key = L.length + ':' + (S.bruinVer || 0) + ':' + (L.length ? L[L.length - 1].id : 0);
  if (F.atKey === key && F.at) return F.at;
  const at = new Set();
  for (const r of L) for (const [i, j] of footTiles(r.ty, r.x, r.y)) if (inMap(i, j)) at.add(tIdx(i, j));
  F.at = at; F.atKey = key;
  return at;
}
/** Does a ruin stand on tile (i, j)? (js/warfx.js: a burning well's ruin is then this one, drawn for good.) */
function bruinAt(i, j) { return !!(S && S.bruin && S.bruin.length && inMap(i, j) && ruinIndex().has(tIdx(i, j))); }

/** How far ruin r is in: 0..1, coming in as its building sinks, going on War scars Off. */
function ruinShow(r) {
  const age = S.time - r.t, F = RUINFX.fadeIn;
  let k = clamp((age - F[0]) / (F[1] - F[0]), 0, 1);
  if (typeof scarLevel === 'function' && !scarLevel()) k *= clamp((BRUIN.off - age) / RUINFX.offFade, 0, 1);
  if (S.bAt[tIdx(r.x, r.y)]) k = 0; // (built over: the game lets it go at its next tidy)
  return k;
}

/** Ruin r's middle (tiles) and size: `k` times the art's own, `foot` its footprint (tiles a side). */
function ruinPlace(r) {
  const d = BDEFS[r.ty] || {}, foot = d.foot || 1, key = ruinKey(r.ty);
  let x = r.x + 0.5, y = r.y + 0.5;
  if (d.foot) { x = r.x + foot / 2; y = r.y + foot / 2; } else if (d.long) { if (r.ax) y += 0.5; else x += 0.5; }
  let k = 1;
  if (key === 'ruin-mega') k = foot / RUINFX.megaFoot;
  else if (!RUINFX.own[r.ty]) { const a = artFor(r.ty, r.o); k = clamp(((a && a.scale) || 1.4) / 1.4, 0.85, 1.5) * (d.long ? 1.35 : 1); } // (a family's ruin, the size its building was drawn)
  else if (r.ty === 'lander') { const a = artFor('lander', r.o); k = ((a && a.scale) || 2.4) / 1.4; }
  else if (r.ty === 'keep') { const a = artFor('keep', r.o); k = ((a && a.scale) || 1.65) / 1.4; }
  return { x, y, k, foot: Math.max(foot, d.long ? 1.5 : 1) * (r.ty === 'lander' ? 1.6 : 1), key };
}

/* ------------------------------------------------------------------ the ruin, among the buildings */

/** The ruins in view, as items among the buildings and robots (sorted by their foot, a little up: robots crossing them draw over). */
function ruinItems(items, inView) {
  if (!S || !S.bruin || !S.bruin.length) return;
  for (const r of S.bruin) {
    const d = BDEFS[r.ty], foot = (d && d.foot) || 1;
    if (!inView(r.x + foot / 2, r.y + foot / 2, foot + 2)) continue;
    items.push({ ent: 'bruin', x: r.x, y: r.y + Math.max(0.15, foot * 0.45), r });
  }
}

/** Ruin r (an item: ruinItems): its art, then its smoke and, after dark, its embers. */
function drawRuin(ctx, e, ox, oy, z) {
  const r = e.r, show = ruinShow(r);
  if (show <= 0.01) return;
  const P = ruinPlace(r), art = ART[P.key], x = ox + P.x * z, y = oy + P.y * z, ga = ctx.globalAlpha;
  if (!art) { // (before the art has loaded: a heap)
    ctx.globalAlpha = ga * show; ctx.fillStyle = '#3d3a35';
    ctx.beginPath(); ctx.ellipse(x, y + z * 0.08, z * 0.42 * P.foot, z * 0.24 * P.foot, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = ga;
    return;
  }
  ctx.globalAlpha = ga * show;
  drawArt(ctx, art, x, y, z * P.k);
  ctx.globalAlpha = ga;
  if (z * P.foot < 10) return; // (zoomed far out: the ruin alone)
  const age = S.time - r.t, sd = r.id % 997;
  const marks = RUINFX.marks[P.key] || [[0, -0.1]], q = z * P.k;
  if (age < RUINFX.smoke && !R.inMap && z * P.foot >= 22 && ruinState().smokeN-- > 0) ruinSmoke(ctx, r, x, y, q, z, marks, age, sd, show); // (only so many smoke at once: RUINFX.smokeMost)
  const night = typeof fxNight === 'function' ? fxNight() : 0;
  if (night > 0.05 && age < RUINFX.embers && typeof fxGlow === 'function') {
    const ek = night * show * (1 - age / RUINFX.embers), n = Math.min(14, Math.round(3 + 2.5 * P.foot * P.foot));
    for (let j = 0; j < n; j++) {
      const m = marks[j % marks.length], far = j >= marks.length;
      const px = x + (m[0] + (far ? (hash2(sd, j, 921) - 0.5) * 0.55 : 0)) * q, py = y + (m[1] + (far ? (hash2(sd, j, 922) - 0.5) * 0.3 : 0.04)) * q;
      const fl = 0.6 + 0.4 * Math.sin(R.time * (1.7 + (j % 5) * 0.6) + sd + j * 1.9);
      fxGlow(ctx, px, py, z * (0.07 + 0.05 * fl) * Math.min(2, P.k), j % 3 ? '#ff5a1e' : '#ff8a3a', Math.min(1, ek * fl * 1.1));
    }
  }
}

/** Thin grey smoke curling up off ruin r's broken tops (its marks), leaning with the wind, thinning out. */
function ruinSmoke(ctx, r, x, y, q, z, marks, age, sd, show) {
  const k = Math.min(1, age / 4) * Math.pow(1 - age / RUINFX.smoke, 1.3) * show;
  if (k < 0.02 || typeof fxPuff !== 'function') return;
  const puff = fxPuff(false), wind = typeof wfxWind === 'function' ? wfxWind().x : 0.3, saver = gfxStep() === 'saver';
  const n = Math.min(marks.length, saver || q < z * 1.2 ? 1 : 3), big = Math.min(2.2, q / z);
  for (let j = 0; j < n; j++) {
    const bx = x + marks[j][0] * q, by = y + marks[j][1] * q;
    for (let i = 0; i < (saver ? 3 : 4); i++) {
      const ph = (S.time * 0.16 + i / 4 + hash2(sd, j, 931)) % 1, sz = z * big * (0.16 + 0.6 * ph);
      ctx.globalAlpha = 0.3 * k * Math.sin(ph * Math.PI);
      ctx.drawImage(puff, bx + ph * z * 0.9 * wind + Math.sin(ph * 5 + j + sd) * z * 0.07 - sz / 2, by - ph * z * 1.6 * big - sz / 2, sz, sz);
    }
  }
  ctx.globalAlpha = 1;
}

/* ------------------------------------------------------------------ the ground round it */

/**
 * Under everything standing (after the ground's own marks): each ruin's soot and the rubble thrown out round it, one
 * stamp from one of four small sprites (made once for each time of day), sized by the ruin.
 */
function drawRuinGround(ctx, ox, oy, z, inView) {
  if (!S || !S.bruin || !S.bruin.length) return;
  const F = ruinState(), st = TOD.active ? TOD.state : null, tod = st ? (st.f >= 0.5 ? st.b : st.a) : 'day';
  F.smokeN = RUINFX.smokeMost[gfxStep()] || RUINFX.smokeMost.auto; // (this frame's)
  const ga = ctx.globalAlpha;
  for (const r of S.bruin) {
    const d = BDEFS[r.ty], foot = (d && d.foot) || 1;
    if (!inView(r.x + foot / 2, r.y + foot / 2, foot * 2 + 1)) continue;
    const show = ruinShow(r);
    if (show <= 0.01) continue;
    const P = ruinPlace(r), w = P.foot * z;
    if (w < 4) continue;
    const sp = ruinDebris(F, r.id % 4, tod, w < 12), s = w * RUINFX.scatter;
    ctx.globalAlpha = ga * show;
    ctx.drawImage(sp, ox + P.x * z - s / 2, oy + P.y * z + z * 0.1 - s * 0.36, s, s * 0.72);
  }
  ctx.globalAlpha = ga;
}

/**
 * The ground round a ruin (variant v, in time of day `tod`'s light): soot over its footprint, darkest in the middle, and
 * rubble thrown out round it: chunks of broken concrete with a lit top and a dark side, torn sheet, bent bars, thickest
 * in a ring round the footprint and thinning outward (the ruin's own art is in the middle). `bare`: the soot alone
 * (zoomed far out). Seen at the game's slant (squashed), made once.
 */
function ruinDebris(F, v, tod, bare) {
  const key = v + tod + (bare ? 'b' : '');
  if (F.debris[key]) return F.debris[key];
  const n = 192, c = document.createElement('canvas');
  c.width = n; c.height = Math.round(n * 0.72);
  const g = c.getContext('2d'), col = (hex) => (typeof ambGrade === 'function' ? ambGrade(hex, tod) : hex);
  const blot = typeof wfxSootBlot === 'function' ? wfxSootBlot() : null, sw = n * RUINFX.soot / RUINFX.scatter;
  if (blot) { g.globalAlpha = 0.75; g.drawImage(blot, (n - sw) / 2, c.height / 2 - sw * 0.36, sw, sw * 0.72); g.globalAlpha = 1; }
  if (bare) return (F.debris[key] = c);
  const tones = [['#6f6a62', '#4a4640', '#8c867c'], ['#4f4b46', '#34312d', '#6a655e'], ['#5a4a3c', '#3c3128', '#7a644e'], ['#3a3d41', '#26282b', '#54585d']].map((t) => t.map(col));
  const cx = n / 2, cy = c.height / 2;
  for (let k = 0; k < 150; k++) {
    const a = hash2(v, k, 941) * Math.PI * 2, rr = 0.36 + 0.62 * Math.pow(hash2(k, v, 942), 1.7), d = rr * n * 0.5;
    const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d * 0.72, s = n * (0.008 + 0.022 * Math.pow(hash2(v, k, 943), 2)) * (1.25 - rr * 0.6);
    const tone = tones[Math.floor(hash2(k, v, 944) * tones.length)], rot = hash2(v, k, 945) * Math.PI;
    g.save(); g.translate(x, y); g.rotate(rot);
    if (k % 9 === 0) { g.strokeStyle = col('#3b2e25'); g.lineWidth = Math.max(1, s * 0.25); g.beginPath(); g.moveTo(-s * 2, 0); g.quadraticCurveTo(0, s * 0.8, s * 2, -s * 0.3); g.stroke(); } // (a bent bar)
    else {
      g.fillStyle = 'rgba(10,8,6,0.35)'; g.beginPath(); g.ellipse(s * 0.25, s * 0.35, s * 1.2, s * 0.7, 0, 0, Math.PI * 2); g.fill(); // (its shadow)
      g.fillStyle = tone[1]; g.beginPath(); g.moveTo(-s, -s * 0.2); g.lineTo(s * 0.7, -s * 0.5); g.lineTo(s, s * 0.45); g.lineTo(-s * 0.5, s * 0.6); g.closePath(); g.fill();
      g.fillStyle = tone[0]; g.beginPath(); g.moveTo(-s, -s * 0.2); g.lineTo(s * 0.7, -s * 0.5); g.lineTo(s * 0.75, s * 0.05); g.lineTo(-s * 0.7, s * 0.15); g.closePath(); g.fill();
      if (k % 4 === 0) { g.fillStyle = tone[2]; g.fillRect(-s * 0.5, -s * 0.35, s * 0.6, s * 0.18); }
    }
    g.restore();
  }
  return (F.debris[key] = c);
}

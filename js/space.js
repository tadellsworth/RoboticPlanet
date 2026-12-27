'use strict';
/*
 * Terrafall — space expansion phase 1: its look (the rules in js/sim.js: SPACE, GUNSHIP, PDT, DRIFT, DERELICT in js/defs.js).
 * Looks only: nothing here reads or changes anything the game decides, so it may use Math.random and the real clock.
 *
 *   - The spacecraft (art: renderer/b/ships.js, terrain/space_things.py, straight down, nose east; lit as they turn by
 *     js/space-lit.js): the Shuttle (Frame Tug), the Dropship (Clamshell) and the Gunship (Lancet). Flying, a slow hover
 *     bob, a small glow under each lift thruster, a flame at the main engines, longer the faster it goes; parked or landed,
 *     the gear-down picture; the Dropship's stern ramp in two steps as it lowers. Each throws a shadow down-sun on the
 *     plates and rock under it, further off the higher it flies. Parked craft are drawn on
 *     their Launch Pad with it (spaceDrawBuilding); the rest over everything (spaceDrawAir), as aircraft are.
 *   - The Launch Pad (Cradle Ring, accent pad lilac) and the Point-Defence Turret (Twin Rotary, accent orchid: its guns in
 *     8 headings, the nearest to its aim).
 *   - Drifting asteroids, slowly tumbling (plain, Ore- and Crystal-bearing; a towed one in its harness, the cable drawn in
 *     code to the Shuttle's claw) and the derelict modules adrift off the decks (Accord white and Trade Post amber while
 *     no one holds them, lit in the holder's colour once held), bobbing a little.
 *   - In code: the Gunship's purple laser (a white-violet core and an indigo-violet glow, a short bolt, a flare where it
 *     hits: kept apart from the Murmur's violet and Point-Defence's orchid) and Point-Defence's tracers (orchid-white
 *     dashes). With no art installed (or not loaded yet: ensureSpaceArt) everything is drawn plainly in code.
 */

/*
 * The space art (the craft, the Launch Pad, Point-Defence, the drifting rocks, the derelict modules and the Graveyard's
 * salvage, shards and Arbiter relay, and the two buildings'
 * re-lit sets for the time of day: SPACE_TOD_KEYS) loads only on a space map (ensureSpaceArt, from applyBiome), as the
 * landmarks' and the Murmur's do. In a single-file copy it's a bundle beside the page (space-art.js: the day art and
 * each time's set). Until it's in, everything here is drawn plainly in code.
 */
const SPACE_ART = /^(flagship|flagship-launch|line|line-fire[LR])@\d$|^(shuttle|dropship|gunship)(-park|-ramp[12])?@\d$|^launchpad@\d$|^pdturret(-\d)?@\d$|^rock-(plain|ore|crystal)(-tow)?$|^mod-(solar|dock|hulk)(@\d)?$|^grave-(salvage-\d(-tow)?|junk|arb)(@\d)?$|^flagship-gun@\d$|^(flagship|line|shuttle|dropship|gunship|mod|grave|rock)(-[a-zA-Z\d-]+)?-(paint|form)$|^obox(-up)?(@\d)?$|^orb-(seg|hinge|truss|soil|tray|plate|wear|rim|cap|rubble)$|^hull-orb-(face|lamps)$|^grave-(hulk|arbdeck|rim|skirt|heap)$|^hull-grave-(face|lamps)$|^rock-(plain|ore|crystal)(-[23])?-turn$/;
// (of these, the ones the map is baked from: the station deck, the drawbridge's deck, the hull under a south edge, the
// Graveyard's wreckage piles. bakedArt takes them, so their arriving bakes the map again: ART_GUIDE Batch 68.)
const SPACE_BAKED = /^(orb-(seg|soil|tray|plate|wear|rim|cap|rubble)$|grave-(hulk|arbdeck|rim|skirt|heap)$|hull-(orb|grave)-face$)/;
const _spaceArt = { state: '' };
function spaceArtKey(key) { return SPACE_ART.test(key); }
function spaceBakedKey(key) { return SPACE_BAKED.test(key); }
function ensureSpaceArt() {
  if (_spaceArt.state || typeof ART_MANIFEST !== 'object') return;
  _spaceArt.state = 'loading';
  const keys = Object.keys(ART_MANIFEST).filter(spaceArtKey);
  const entryOf = (k) => (typeof ART_MANIFEST[k] === 'string' ? { src: ART_MANIFEST[k] } : ART_MANIFEST[k]);
  keys.sort((a, b) => spaceBakedKey(b) - spaceBakedKey(a)); // (the decks first: a start waits for them)
  const done = () => { _spaceArt.state = 'in'; if (typeof todSpaceIn === 'function') todSpaceIn(); };
  if (typeof window !== 'undefined' && window.SPACE_BUNDLE) {
    const go = () => { const d = window.SPACE_DATA && window.SPACE_DATA.day; if (d) for (const k of keys) if (d[k]) loadArtKey(k, { ...entryOf(k), src: d[k] }); ART_WAIT.delete('bundle:space'); done(); };
    if (window.SPACE_DATA) { go(); return; }
    const sc = document.createElement('script');
    sc.src = 'space-art.js'; ART_WAIT.add('bundle:space'); // (so a start waits for it: js/land-ready.js)
    sc.onload = go;
    sc.onerror = () => { ART_WAIT.delete('bundle:space'); _spaceArt.state = 'failed'; }; // (no bundle: drawn in code)
    document.head.appendChild(sc);
    return;
  }
  for (const k of keys) loadArtKey(k, entryOf(k));
  done();
}

/** The art's frames in tiles across (the top views' W in renderer units / 10), and the look's colours. */
const SPACE_LOOK = {
  frame: { shuttle: 1.8, dropship: 1.8, gunship: 1.5 },
  rockFrame: 12 / 7, towFrame: 16 / 7, // (the rock's frame over its width: s=7 in a W=12 frame, W=16 in harness)
  towAt: 0.775, // (how far ahead of a towed rock's middle its harness's eye is, in rock widths)
  modFrame: 2.6,
  laser: { core: '#f3eeff', glow: '#7d5cff', flare: '#b8a4ff' },
  tracer: { core: '#fff3fd', glow: '#ffb8ff' },
  plume: '#ffc47a',
  bob: 0.035, // (tiles of hover bob)
  // where each craft's lift thrusters are, as fractions of its frame from its middle (nose east), for their glow in code
  pods: {
    shuttle: [[0.233, -0.186], [0.233, 0.186], [-0.3, -0.186], [-0.3, 0.186]],
    dropship: [[0.144, -0.186], [0.144, 0.186], [-0.167, -0.186], [-0.167, 0.186]],
    gunship: [[-0.01, -0.183], [-0.01, 0.183], [-0.2, -0.137], [-0.2, 0.137]],
  },
  // and its main engines' nozzles, for the flames behind it: [along, across, how wide]
  jets: { shuttle: [[-0.405, -0.036, 0.05], [-0.405, 0.036, 0.05]], dropship: [[-0.335, -0.048, 0.06], [-0.335, 0.048, 0.06]], gunship: [[-0.215, 0, 0.05]] },
};

/** The picture for craft u now, by name: flying, parked (gear down), or the Dropship's ramp coming down. */
function craftKey(u) {
  const air = (u.alt || 0) > 0.05;
  if (u.type === 'dropship' && !air && (u.ramp || 0) > 0.05) return u.ramp > 0.7 ? 'dropship-ramp2' : 'dropship-ramp1';
  return air ? u.type : u.type + '-park';
}
/** The same as a finished sprite, by day, nose east (where js/space-lit.js can't light its own). */
function craftArt(u) { return artFor(craftKey(u), u.owner) || artFor(u.type, u.owner); }

/** Craft u at (sx, sy) on screen (the ground under it), tile size s. */
function drawCraft(ctx, u, sx, sy, s) {
  const alt = u.alt || 0, f = u.rface ?? u.face ?? 0, F = s * (SPACE_LOOK.frame[u.type] || 1.6) * (1 + 0.08 * alt);
  const bob = alt > 0.05 ? Math.sin(spaceTime() * 2.2 + u.id) * SPACE_LOOK.bob * s * alt : 0, y = sy - alt * s * 0.35 + bob;
  // its shadow, down-sun, further off the higher it is
  const off = s * (0.08 + 0.75 * alt), art = craftArt(u);
  const key = craftKey(u), space = !!R.void && SPACE_NEW.rock;
  if (space) spaceCast(ctx, key, art, u.x, u.y, 0.06 + 0.6 * alt, sx - u.x * s, sy - u.y * s, s, F, f, 0.52 - 0.12 * alt);
  else {
    ctx.save();
    ctx.globalAlpha *= (0.38 - 0.16 * alt) * (TOD.active ? 1 - 0.45 * (TOD.state.pools || 0) : 1);
    ctx.translate(sx + off * 0.7, sy + off); ctx.rotate(f);
    const sil = typeof artShadow === 'function' ? artShadow(art) : null; // (its own silhouette, as an aircraft's)
    if (sil) drawArtRaw(ctx, sil, 0, 0, F, 0);
    else {
      ctx.fillStyle = 'rgba(4,8,14,1)';
      ctx.beginPath(); ctx.ellipse(0, 0, F * 0.36, F * (u.type === 'gunship' ? 0.24 : 0.2), 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  // while it is up: a tight glow under each lift thruster, its main engines' flames behind it, longer the faster it goes
  if (alt > 0.05 && SPACE_LOOK.pods[u.type]) {
    const c = Math.cos(f), sn = Math.sin(f), at = (px, py) => [sx + (px * c - py * sn) * F, y + (px * sn + py * c) * F], go = clamp((u.vel || 0) / (BOTS[u.type].speed || 1), 0, 1), r = F * 0.105, G = spPool([255, 190, 120]);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha *= 0.85 * alt;
    for (const [px, py] of SPACE_LOOK.pods[u.type]) { const [x, yy] = at(px, py); ctx.drawImage(G, x - r, yy - r, 2 * r, 2 * r); }
    ctx.restore();
    SPACE_LOOK.jets[u.type].forEach(([px, py, w], n) => { const [x, yy] = at(px, py); spaceFlame(ctx, x, yy, f, F * (0.07 + 0.22 * go) * alt, F * w, 0.6 + 0.4 * go, u.id + n); });
  }
  if (drawLit(ctx, key, u.owner, sx, y, F, f)); else if (art) drawArt(ctx, art, sx, y, F, f);
  else {
    ctx.save(); ctx.translate(sx, y); ctx.rotate(f);
    ctx.fillStyle = '#4a5158'; ctx.strokeStyle = PLAYER_COLORS[u.owner] || '#fff'; ctx.lineWidth = Math.max(1, F * 0.02);
    ctx.beginPath(); ctx.moveTo(F * 0.4, 0); ctx.lineTo(-F * 0.3, -F * 0.2); ctx.lineTo(-F * 0.3, F * 0.2); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  // at night its team lights pool on the ground under it
  if (TOD.active && TOD.state.pools > 0.05 && typeof drawLightPool === 'function' && alt > 0.05 && !spOverVoid(u)) drawLightPool(ctx, sx, sy, s * 0.7, PLAYER_COLORS[u.owner] || '#ffffff');
  if (R.clean) return;
  const bh = Math.max(2, s * 0.05), ext = F * 0.32;
  if (u.hp < u.maxHp) hpBar(ctx, u.id, u.hp / u.maxHp, sx - s * 0.4, y - ext - bh - 2, s * 0.8, bh);
  if (u.owner === ME && u.bat !== undefined && alt > 0.05) { // (its tank, yours only, as a plane's)
    const w = s * 0.8, gy = y + ext + 2, k = clamp(u.bat, 0, 100) / 100;
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(sx - w / 2 - 1, gy - 1, w + 2, bh + 2);
    ctx.fillStyle = k < 0.3 ? '#ff8a3c' : GOOD.fuel.color; ctx.fillRect(sx - w / 2, gy, w * k, bh);
  }
  if (typeof UI !== 'undefined' && (UI.sel && UI.sel.includes(u.id) || UI.selBot === u.id)) {
    ctx.strokeStyle = PLAYER_COLORS[u.owner] || '#fff'; ctx.lineWidth = Math.max(1.5, s * 0.04);
    ctx.beginPath(); ctx.ellipse(sx, y, F * 0.42, F * 0.3, 0, 0, Math.PI * 2); ctx.stroke();
  }
}

/** A Launch Pad (with the craft parked on it) or a Point-Defence Turret (its guns at the heading nearest its aim). False: drawn the usual way. */
function spaceDrawBuilding(ctx, type, cx, cy, s, owner, b) {
  if (type === 'pdturret') {
    const aim = b && b.aim !== undefined ? b.aim : -Math.PI / 4, k = ((Math.round(aim / (Math.PI / 4)) % 8) + 8) % 8;
    const art = artFor('pdturret-' + k, owner);
    if (!art) return false;
    drawArt(ctx, art, cx, cy, s);
    if (b && b.flash !== undefined && (R.time !== undefined) && S.time - b.flash < 0.12 && TOD.active && typeof drawLightPool === 'function') drawLightPool(ctx, cx, cy, s * 0.9, SPACE_LOOK.tracer.glow);
    return true;
  }
  if (type !== 'launchpad') return false;
  const art = artFor('launchpad', owner);
  if (art) drawArt(ctx, art, cx, cy, s * 2);
  else {
    ctx.fillStyle = '#5a5d60'; ctx.beginPath(); ctx.arc(cx, cy, s * 0.85, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#d9c8ff'; ctx.lineWidth = Math.max(1, s * 0.05); ctx.stroke();
  }
  // its craft parked on it (inside the pad: the bot pass leaves them out)
  if (b && b.id && b.built) {
    const z = s, ox = cx - (b.x + 1) * z, oy = cy - (b.y + 1) * z;
    for (const u of S.bots) if (!u.dead && u.inside === b.id && BOTS[u.type].craft) drawCraft(ctx, u, ox + u.x * z, oy + u.y * z, z);
  }
  return true;
}

/** Where drifting asteroid r is on screen this frame (rockPos, smoothed between steps by nothing more than the sim's own). */
function drawRock(ctx, r, ox, oy, z) {
  if (typeof drawGraveRock === 'function' && drawGraveRock(ctx, r, ox, oy, z)) return; // (The Graveyard's salvage and debris: js/grave.js)
  const shape = r.id % 3 + 1, kind = r.k + (shape > 1 ? '-' + shape : ''), net = 'rock-tow-' + shape; // (three shapes of each: looks only)
  const p = rockPos(r), x = ox + p.x * z, y = oy + p.y * z, d = 2 * DRIFT.r[r.k] * z;
  if (r.tow) {
    const u = getE(r.tow), art = ART['rock-' + r.k + '-tow'];
    const a = u ? Math.atan2(u.y - p.y, u.x - p.x) + Math.PI : 0;
    // the cable, from the harness to the Shuttle's claw
    if (u) {
      const cx = ox + (u.x - Math.cos(u.face || 0) * 0.75) * z, cy = oy + (u.y - Math.sin(u.face || 0) * 0.75) * z - (u.alt || 0) * z * 0.35;
      ctx.strokeStyle = 'rgba(20,22,26,0.9)'; ctx.lineWidth = Math.max(1, z * 0.04);
      ctx.beginPath(); ctx.moveTo(x - Math.cos(a) * d * SPACE_LOOK.towAt, y - Math.sin(a) * d * SPACE_LOOK.towAt); ctx.lineTo(cx, cy); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,166,50,0.55)'; ctx.lineWidth = Math.max(0.5, z * 0.012); ctx.stroke();
    }
    if (SPACE_NEW.rock && ART[net + '-paint'] && ART['rock-' + kind + '-turn']) { spaceCast(ctx, null, art, p.x, p.y, 0.5, ox, oy, z, d * SPACE_LOOK.towFrame, a, 0.4); spaceRock(ctx, kind, x, y, d * SPACE_LOOK.rockFrame, a); drawLit(ctx, net, -1, x, y, d * SPACE_LOOK.towFrame, a); return; } // (the same rock as before it was caught, the harness round it)
    if (art) { spaceShadow(ctx, art, x, y, d * SPACE_LOOK.towFrame, a, d * 0.25, d * 0.36, 0.3); drawArt(ctx, art, x, y, d * SPACE_LOOK.towFrame, a); return; }
  }
  const art = ART['rock-' + r.k];
  const spin = spaceTime() * 0.05 * (r.id % 2 ? 1 : -1) + r.id * 1.7;
  if (spaceRock(ctx, kind, x, y, d * SPACE_LOOK.rockFrame, spin)) return; // (no shadow: there is nothing under it to fall on)
  // its shadow on the void below, faint: its own shape
  spaceShadow(ctx, art, x, y, d * SPACE_LOOK.rockFrame, spin, d * 0.25, d * 0.36, 0.3);
  if (art) drawArt(ctx, art, x, y, d * SPACE_LOOK.rockFrame, spin);
  else { ctx.fillStyle = r.k === 'ore' ? '#8a6a52' : r.k === 'crystal' ? '#7d74a0' : '#7d756e'; ctx.beginPath(); ctx.arc(x, y, d / 2, 0, Math.PI * 2); ctx.fill(); }
}

/**
 * The shadow of something adrift (a rock, a wreck, a derelict module) or standing on a deck (the Arbiter's relay): its own
 * silhouette (artShadow, as the spacecraft's), turned with it, offset (dx, dy) down-sun, faint, fainter at night. Nothing
 * while its art is missing (a dark oval on open space read as a hole). Looks only.
 */
function spaceShadow(ctx, art, x, y, size, angle, dx, dy, alpha) {
  const sil = art && typeof artShadow === 'function' ? artShadow(art) : null;
  if (!sil) return;
  ctx.save();
  ctx.globalAlpha *= alpha * (TOD.active ? 1 - 0.45 * (TOD.state.pools || 0) : 1);
  drawArtRaw(ctx, sil, x + dx, y + dy, size, angle);
  ctx.restore();
}

/** A derelict module adrift off a deck: as it was left (no one holds it) or lit in its holder's colour, a slow bob; jammed, its lights flicker. */
function drawSpaceMod(ctx, m, ox, oy, z) {
  const held = modHolder(m), bob = Math.sin(spaceTime() * 0.6 + m.id) * 0.04 * z;
  const x = ox + (m.x + 1) * z, y = oy + (m.y + 1) * z + bob, F = SPACE_LOOK.modFrame * z;
  const art = held >= 0 ? artFor('mod-' + m.k, held) : ART['mod-' + m.k];
  const key = 'mod-' + m.k + (held >= 0 ? '-held' : ''), turn = 0; // (mended and lit once someone holds it; seen at a lean, as the buildings are, so it never turns)
  if (drawLit(ctx, key, held, x, y, F, turn)); else if (art) drawArt(ctx, art, x, y, F, turn);
  else { ctx.fillStyle = '#b9b6ad'; ctx.fillRect(x - F * 0.35, y - F * 0.15, F * 0.7, F * 0.3); }
  if (m.k === 'hulk' && m.done) { ctx.save(); ctx.globalAlpha *= 0.5; litShadow(ctx, key, x, y, F, turn); ctx.restore(); } // (cut up: nothing left in it, dark)
  if (R.clean) return;
  // its holder's ring, and a jammed one's warning
  const col = held >= 0 ? PLAYER_COLORS[held] : m.jam ? '#ff5a6e' : '#ffcf7a';
  ctx.strokeStyle = col; ctx.globalAlpha = held >= 0 ? 0.55 : m.jam && Math.sin(spaceTime() * 10) > 0 ? 0.9 : 0.35;
  ctx.lineWidth = Math.max(1, z * 0.03); ctx.setLineDash([z * 0.18, z * 0.12]);
  ctx.beginPath(); ctx.ellipse(x, y, F * 0.48, F * 0.32, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]); ctx.globalAlpha = 1;
}

/** The Gunship's laser bolt (fx 'laser'): a short white-violet bolt flies to the target, then a violet flare where it hits. */
function drawLaserFx(ctx, f, ox, oy, z) {
  const k = f.t / f.life, x0 = ox + f.x * z, y0 = oy + f.y * z - z * 0.35, x1 = ox + f.x2 * z, y1 = oy + f.y2 * z - z * 0.1;
  const L = SPACE_LOOK.laser, fly = 0.42;
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  if (k < fly) {
    const q = k / fly, hx = x0 + (x1 - x0) * q, hy = y0 + (y1 - y0) * q, len = Math.hypot(x1 - x0, y1 - y0) || 1, bl = Math.min(len * q, z * 0.8);
    const tx = hx - ((x1 - x0) / len) * bl, ty = hy - ((y1 - y0) / len) * bl;
    ctx.strokeStyle = L.glow; ctx.globalAlpha = 0.3; ctx.lineWidth = Math.max(2.5, z * 0.12); ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.globalAlpha = 0.9; ctx.lineWidth = Math.max(1.5, z * 0.055); ctx.stroke();
    ctx.strokeStyle = L.core; ctx.globalAlpha = 1; ctx.lineWidth = Math.max(1, z * 0.03); ctx.stroke();
    // the muzzle's flash, a moment
    if (q < 0.4) { const e = z * 0.24; ctx.globalAlpha = 1 - q / 0.4; ctx.drawImage(spPool([190, 170, 255]), x0 - e, y0 - e, 2 * e, 2 * e); }
  } else {
    const q = (k - fly) / (1 - fly), r = z * (0.22 + 0.28 * q), h = r * 0.45;
    ctx.globalAlpha = 1 - q; ctx.drawImage(spPool([150, 122, 255]), x1 - r, y1 - r, 2 * r, 2 * r); ctx.globalAlpha = (1 - q) ** 2; ctx.drawImage(spPool([243, 238, 255]), x1 - h, y1 - h, 2 * h, 2 * h);
    ctx.strokeStyle = L.flare; ctx.globalAlpha = 0.8 * (1 - q); ctx.lineWidth = Math.max(1, z * 0.025);
    for (let n = 0; n < 4; n++) { const a = n * Math.PI / 2 + (f.side || 1) * 0.4, rr = r * (0.9 + 0.5 * q); ctx.beginPath(); ctx.moveTo(x1 + Math.cos(a) * rr * 0.3, y1 + Math.sin(a) * rr * 0.3); ctx.lineTo(x1 + Math.cos(a) * rr, y1 + Math.sin(a) * rr); ctx.stroke(); }
  }
  ctx.restore();
}

/** Point-Defence's tracers (fx 'pdtracer'): orchid-white dashes racing along the line of fire. */
function drawPdTracerFx(ctx, f, ox, oy, z) {
  const k = f.t / f.life, x0 = ox + f.x * z, y0 = oy + f.y * z, x1 = ox + f.x2 * z, y1 = oy + f.y2 * z, T = SPACE_LOOK.tracer;
  const len = Math.hypot(x1 - x0, y1 - y0) || 1, ux = (x1 - x0) / len, uy = (y1 - y0) / len, dl = Math.min(len * 0.35, z * 0.55), p = len * k;
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  ctx.strokeStyle = T.glow; ctx.globalAlpha = 0.6; ctx.lineWidth = Math.max(2, z * 0.06);
  ctx.beginPath(); ctx.moveTo(x0 + ux * Math.max(0, p - dl), y0 + uy * Math.max(0, p - dl)); ctx.lineTo(x0 + ux * p, y0 + uy * p); ctx.stroke();
  ctx.strokeStyle = T.core; ctx.globalAlpha = 1; ctx.lineWidth = Math.max(1, z * 0.022); ctx.stroke();
  ctx.restore();
}

/** Over everything on a space map (from drawAirLayer, after the aircraft): the modules and rocks out in the void, the craft not parked, their lasers and the tracers. */
function spaceDrawAir(ctx, ox, oy, z, inView) {
  if (!S.space) return;
  litFrame();
  for (const m of S.space.mods) if (inView(m.x + 1, m.y + 1, 3)) drawSpaceMod(ctx, m, ox, oy, z);
  for (const r of S.space.rocks) { if (r.gone) continue; const p = rockPos(r); if (inView(p.x, p.y, 3)) drawRock(ctx, r, ox, oy, z); }
  if (typeof fleetDrawAir === 'function') fleetDrawAir(ctx, ox, oy, z, inView); // (capital ships, under the small craft: js/fleet.js)
  for (const u of S.bots) {
    if (u.dead || !BOTS[u.type].craft || BOTS[u.type].capital || u.inside || !inView(u.x, u.y, 3)) continue;
    const want = u.face || 0, turn = 6 * Math.min(0.1, R.dt || 0) * ((typeof UI !== 'undefined' && UI.speed) || 1);
    u.rface = u.rface === undefined ? want : u.rface + clamp(wrapAngle(want - u.rface), -turn, turn);
    drawCraft(ctx, u, ox + u.x * z, oy + u.y * z, z);
  }
  for (const f of S.fx) {
    if (f.t < 0 || !inView(f.x, f.y, 6)) continue;
    if (f.type === 'laser') drawLaserFx(ctx, f, ox, oy, z);
    else if (f.type === 'capshell') drawCapShell(ctx, f, ox, oy, z); // (a Line Ship's broadside: js/fleet.js)
    else if (f.type === 'pdtracer') drawPdTracerFx(ctx, f, ox, oy, z);
  }
}

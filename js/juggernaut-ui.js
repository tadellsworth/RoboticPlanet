'use strict';
/*
 * The Ironback on the screen (its rules: js/juggernaut.js; its art: renderer/blend/juggernaut_game.py, ART_GUIDE "The
 * Ironback"). drawJugg draws one: its hull at its own slow heading, walking (eight frames a step of all six legs), the turret
 * on top where its gun points, kicking back as it fires; or the whole of it nose up (or down) a cliff. jugGround draws a fallen
 * one's hull, and what a selected one reaches. Everything here only reads the game.
 */
const JUG_LOOK = { wide: 2.88, turret: 2.4, at: -0.16, fwd: 0.44, step: 0.61, muzzle: 1.44, kick: 0.09, wreck: 45 }; // (tiles: the hull's picture, the turret's, its pivot from the hull's middle, that picture's middle ahead of the pivot; ground covered in one full step; the muzzle ahead of the pivot)
const _jugShade = new WeakMap();

/** Picture `key` of player p's, in their skin. */
function jugArt(key, p, n) { const a = ART[key]; return a && typeof skinArt === 'function' ? skinArt(a, p, n || 1) : a; }

/** The soft black shape of picture a, for its shadow. */
function jugShade(a) {
  let c = _jugShade.get(a);
  if (c || !a.img || !a.img.width) return c;
  c = document.createElement('canvas'); c.width = c.height = 72; // (small, so it is soft when it is drawn large)
  const g = c.getContext('2d'); g.drawImage(a.img, 4, 4, 64, 64); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#0c0806'; g.fillRect(0, 0, 72, 72);
  _jugShade.set(a, c); return c;
}
function jugShadow(ctx, a, x, y, size, ang, off, alpha) {
  const c = a && jugShade(a); if (!c) return;
  const sh = todShadow(), w = size * 72 / 64;
  ctx.save(); ctx.translate(x + off * sh.kx, y + off * sh.ky); ctx.rotate(ang); ctx.globalAlpha *= Math.min(0.8, sh.alpha * alpha); ctx.drawImage(c, -w / 2, -w / 2, w, w); ctx.restore();
}

function drawJugg(ctx, u, x, y, z) {
  if (BOTS[u.type].shaker && typeof drawShaker === 'function') { drawShaker(ctx, u, x, y, z); return; } // (js/shaker-ui.js)
  const K = JUG_LOOK, j = u.j || { h: u.face || 0, a: u.face || 0, c1: -1 }, T = artTeam(u.owner), size = z * K.wide;
  if (j.c1 >= 0) {
    // up (or down) a cliff: from the tile it left to the one it's bound for, its legs working slowly
    const W = S.W, up = S.elev[j.c1] > S.elev[j.c0], f = Math.floor(R.time * 1.1 + (u.id % 7)) % 4, a = jugArt(`juggernaut-${up ? 'up' : 'down'}@${T}-f${f}`, u.owner, 4);
    const ang = Math.atan2(((j.c1 / W) | 0) - ((j.c0 / W) | 0), (j.c1 % W) - (j.c0 % W));
    if (a) { jugShadow(ctx, a, x, y, size, ang, z * 0.3, 1.3); drawArt(ctx, a, x, y, size, ang); } else jugPlain(ctx, u, x, y, z, ang, ang);
    jugBars(ctx, u, x, y, z); return;
  }
  const f = Math.floor((((u.odo || 0) / K.step) % 1) * 8), hull = jugArt(`juggernaut-hull@${T}-f${f}`, u.owner, 8), tur = jugArt(`juggernaut-turret@${T}`, u.owner);
  if (!hull || !tur) { jugPlain(ctx, u, x, y, z, j.h, j.a); jugBars(ctx, u, x, y, z); return; }
  const night = TOD.active ? TOD.state.headlights : 0, ch = Math.cos(j.h), sh = Math.sin(j.h);
  jugShadow(ctx, hull, x, y, size, j.h, z * 0.34, 1.25);
  if (night > 0.02 && typeof spLamps === 'function') spLamps(ctx, x, y, size, j.h, { front: 0.36, wide: 0.085 }, night);
  drawArt(ctx, hull, x, y, size, j.h); botWorkLights(ctx, u, hull, x, y, size, j.h);
  // the turret: back a little for a moment after each shot, its shadow on the hull
  const since = S.time - j.gt, ago = since >= JUGG.gun.gap ? since - JUGG.gun.gap : since, kick = ago >= 0 && ago < 0.7 ? K.kick * (ago < 0.06 ? ago / 0.06 : 1 - (ago - 0.06) / 0.64) : 0, ca = Math.cos(j.a), sa = Math.sin(j.a);
  const px = x + ch * z * K.at, py = y + sh * z * K.at, tx = px + ca * z * (K.fwd - kick), ty = py + sa * z * (K.fwd - kick);
  jugShadow(ctx, tur, tx, ty, z * K.turret, j.a, z * 0.09, 1.3);
  drawArt(ctx, tur, tx, ty, z * K.turret, j.a); botWorkLights(ctx, u, tur, tx, ty, z * K.turret, j.a);
  jugBars(ctx, u, x, y, z);
}
/** While its art loads: a dark hull with its team's strips, and the gun. */
function jugPlain(ctx, u, x, y, z, h, a) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(h);
  ctx.fillStyle = '#17191d'; for (const s of [-1, 1]) for (const k of [-0.7, 0, 0.6]) ctx.fillRect(k * z - z * 0.15, s * z * 0.62 - z * 0.13, z * 0.3, z * 0.26);
  ctx.fillStyle = '#34383b'; ctx.fillRect(-z * 1.05, -z * 0.5, z * 2.1, z);
  ctx.fillStyle = PLAYER_COLORS[u.owner]; for (const s of [-1, 1]) ctx.fillRect(-z * 0.7, s * z * 0.47 - z * 0.02, z * 1.2, z * 0.04);
  ctx.translate(JUG_LOOK.at * z, 0); ctx.rotate(a - h);
  ctx.fillStyle = '#26292c'; ctx.fillRect(-z * 0.6, -z * 0.35, z * 0.95, z * 0.7); ctx.fillRect(0, -z * 0.06, z * JUG_LOOK.muzzle, z * 0.12);
  ctx.restore();
}
/** Its health, the Plate it wears and carries, its rank. */
function jugBars(ctx, u, x, y, z) {
  const w = z * 1.2, top = y - z * 1.02;
  hpBar(ctx, u.id, u.hp / u.maxHp, x - w / 2, top, w, Math.max(3, z * 0.06));
  if (u.vet) vetChevrons(ctx, u.vet, x - w / 2 - 2, top + 1.5, z);
}

/** Under the robots: hulls of the fallen, and the reach of a selected one's heavy gun. */
function jugGround(ctx, ox, oy, z, inView) {
  if (typeof shkGround === 'function') shkGround(ctx, ox, oy, z, inView); // (js/shaker-ui.js)
  for (const f of S.fx) {
    if (f.type !== 'jugwreck' || f.t < 0 || !inView(f.x, f.y, 3)) continue;
    const a = ART['juggernaut-wreck'], x = ox + f.x * z, y = oy + f.y * z, size = z * JUG_LOOK.wide;
    if (!a) continue;
    ctx.save(); ctx.globalAlpha *= clamp((f.life - f.t) / 8, 0, 1); jugShadow(ctx, a, x, y, size, f.a || 0, z * 0.16, 1.2); drawArt(ctx, a, x, y, size, f.a || 0);
    if (f.t < 25) { const b = (1 - f.t / 25) * (0.8 + 0.2 * Math.sin(R.time * 9 + f.x)); fxGround(ctx, x, y, z * 1.6, '#ff8a3a', 0.5 * b); fxGlow(ctx, x - Math.cos(f.a || 0) * z * 0.3, y - Math.sin(f.a || 0) * z * 0.3, z * 0.4, '#ff9a4a', 0.6 * b); }
    ctx.restore();
  }
  if (R.clean) return;
  for (const u of S.bots) {
    if (u.type !== 'juggernaut' || u.dead || !(UI.selSet && UI.selSet.has(u.id)) || !inView(u.x, u.y, 6)) continue;
    ctx.save(); ctx.globalAlpha = 0.5; ctx.strokeStyle = PLAYER_COLORS[u.owner]; ctx.lineWidth = Math.max(1, z * 0.03); ctx.setLineDash([z * 0.22, z * 0.16]);
    ctx.beginPath(); ctx.arc(ox + u.x * z, oy + u.y * z, JUGG.gun.range * z, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  }
}

/** Its main gun's salvo: big red shells, a pair from the two barrels and then another, each with a glowing trail, a red flash at the muzzle and where it lands. */
function drawJugSalvo(ctx, f, ox, oy, z) {
  const G = JUGG.gun, c = Math.cos(f.a), s = Math.sin(f.a);
  ctx.save(); ctx.lineCap = 'round';
  for (let q = 0; q < G.shells; q++) {
    const t = f.t - jugShellAt(q); if (t < 0) continue;
    const side = (q % 2 ? 1 : -1) * 0.075, x0 = f.x - s * side, y0 = f.y + c * side, [dx, dy] = jugSpread(f.seed, q), x1 = f.x2 + dx, y1 = f.y2 + dy;
    if (t < 0.22) { // (the blast at the muzzle, thrown out ahead of it)
      const m = 1 - t / 0.22, X = ox + (x0 + c * 0.3) * z, Y = oy + (y0 + s * 0.3) * z;
      fxGlow(ctx, X, Y, z * (0.6 + 0.7 * m), '#ff3a18', 0.85 * m); fxGlow(ctx, X + c * z * 0.25, Y + s * z * 0.25, z * 0.45, '#ff8a4a', 0.9 * m); fxGlow(ctx, ox + x0 * z, oy + y0 * z, z * 0.3, '#fff0e0', m);
    }
    if (t < f.fly) {
      const k = t / f.fly, b = Math.max(0, k - 1.0 / Math.max(0.8, Math.hypot(x1 - x0, y1 - y0))), at = (v) => [ox + (x0 + (x1 - x0) * v) * z, oy + (y0 + (y1 - y0) * v) * z], [X, Y] = at(k), [U, V] = at(b);
      const g = ctx.createLinearGradient(U, V, X, Y); g.addColorStop(0, 'rgba(255,30,20,0)'); g.addColorStop(1, 'rgba(255,50,30,0.95)');
      ctx.strokeStyle = g; ctx.lineWidth = Math.max(2, z * 0.2); ctx.beginPath(); ctx.moveTo(U, V); ctx.lineTo(X, Y); ctx.stroke();
      fxGlow(ctx, X, Y, z * 0.5, '#ff2010', 0.95);
      ctx.strokeStyle = '#ffe2d8'; ctx.lineWidth = Math.max(1, z * 0.085); ctx.beginPath(); ctx.moveTo(X - (X - U) * 0.3, Y - (Y - V) * 0.3); ctx.lineTo(X, Y); ctx.stroke();
    } else if (t < f.fly + 0.4) { const m = 1 - (t - f.fly) / 0.4; fxGlow(ctx, ox + x1 * z, oy + y1 * z, z * (q === G.shells - 1 ? 1.2 : 0.85), '#ff2a14', 0.8 * m); }
  }
  ctx.restore();
}

/** What it's doing, for its panel; '' where the common words will do. */
function jugDoing(u) {
  if (BOTS[u.type].shaker) return typeof shkDoing === 'function' ? shkDoing(u) : '';
  const j = u.j; if (!j) return '';
  if (j.c1 >= 0) return `Climbing ${S.elev[j.c1] > S.elev[j.c0] ? 'up' : 'down'} a cliff (${Math.max(1, Math.ceil(JUGG.climb.secs - j.ct))} s): it can't shoot, and takes ${Math.round((JUGG.climb.takes - 1) * 100)}% more damage`;
  if (j.m) return 'Being repaired at the Repair Station';
  if (j.f) { const e = getE(j.f); if (e && !e.dead) return `Shooting at ${e.ent === 'u' ? `a ${BOTS[e.type].name}` : `the rival ${BDEFS[e.type].name}`}`; }
  if (!u.task && !u.fight) return 'Standing guard at the Command Base';
  return '';
}

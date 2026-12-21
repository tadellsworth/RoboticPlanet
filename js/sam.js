/*
 * The SAM Launcher's look (the sim is in js/sim.js: updateSam loads and fires, updateSams flies the missiles, S.sams).
 *
 * Its art (the owner's pick C, "Twin Rail", Dec 21 2026: renderer/b/sam.js, installed by renderer/tools/install_sam.py):
 *   sam@T                 the round sandbagged pit with its pedestal and reload trolley, turntable empty (B3D, 1.3)
 *   sam-down@T            the same battle-damaged, drawn below SAM_LOOK.down of its armor
 *   sam-head-D-K          the launcher, two rails either side of a tracking dish, turned way D of 16 (0 east, then
 *                         clockwise, turretHead's rounding) with K of its 2 rounds still on the rails; no team colour
 *   sam-missile@T         a missile seen from above, nose +x, drawn SAM_LOOK.missile tiles across turned along its path,
 *                         sam-missile-flame added over it; its smoke trail and shadow are drawn here in code
 *   sam-muzzle, sam-backblast   6 frames of 256 px in a row pointing +x: the flash at the mouth of the tube that fired,
 *                         turned along it, and the back-blast at its breech turned backwards, over SAM_LOOK.flash s
 *   SAM_MUZZLES           (art/emitters.js) per heading, per tube: its mouth, a point one unit further along it, its
 *                         breech, in fractions of the 512 frame. Tubes fire in order: with K loaded, tubes 2-K..1 hold
 *                         rounds, so the one that fired last is tube 1-K.
 * Night versions of the pit and heads are installed (tod/night); morning and evening are graded in code (TOD_NIGHT_ONLY).
 * With no art loaded (or not yet), plain placeholder shapes stand in (samPlainBase, samPlainHead, samPlainMissile,
 * samPlainFlash).
 */
const SAM_LOOK = { flash: 0.6, flashSize: 0.91, climb: 0.45, trail: 14, missile: 0.75, down: 0.3 };
const _samTrail = new Map(); // (render only: each missile's last places on screen, for its smoke trail)

/** Where point p ([x, y] in fractions of the 512 frame) of a SAM's art falls on screen, the tile's anchor at (cx, cy). */
function samPt(cx, cy, s, p) { const sz = s * (SAM_MUZZLES.scale || 1.3), a = SAM_MUZZLES.anchor || [0.5, 0.615]; return [cx + (p[0] - a[0]) * sz, cy + (p[1] - a[1]) * sz]; }

/** Draw SAM Launcher b (or a build card's, with no b): the art if installed, else the placeholder. Always true. */
function samDrawBuilding(ctx, cx, cy, s, owner, b) {
  const A = BDEFS.sam.sam, aim = b && b.aim !== undefined ? b.aim : -Math.PI / 4;
  const rack = b && b.id ? clamp(b.rack || 0, 0, A.rack) : A.rack, flashT = b && b.flash !== undefined ? S.time - b.flash : 9;
  const hurt = b && b.id && b.built && b.armor < BDEFS.sam.armor * SAM_LOOK.down;
  const base = (hurt && artFor('sam-down', owner)) || artFor('sam', owner);
  if (base) {
    drawArt(ctx, base, cx, cy, s);
    if (!ART['sam@' + artTeam(owner)]) { // (shared art: the team bar along the front, as any building's)
      const w = s * 0.56, h = Math.max(2.5, s * 0.07), y = cy + s * 0.43;
      ctx.fillStyle = 'rgba(10,10,14,0.7)'; ctx.fillRect(cx - w / 2 - 1, y - 1, w + 2, h + 2);
      ctx.fillStyle = PLAYER_COLORS[owner]; ctx.fillRect(cx - w / 2, y, w, h);
    }
  } else samPlainBase(ctx, cx, cy, s, owner);
  const d = ((Math.round(aim / (Math.PI / 8)) % 16) + 16) % 16, head = artFor(`sam-head-${d}-${rack}`, owner);
  if (head) { drawArt(ctx, head, cx, cy, s); if (b && shorted(b)) drawHeadDark(ctx, head, cx, cy, s); }
  else samPlainHead(ctx, cx, cy, s, owner, aim, rack);
  if (flashT >= 0 && flashT < SAM_LOOK.flash) {
    const tube = clamp(A.rack - 1 - rack, 0, A.rack - 1), M = typeof SAM_MUZZLES !== 'undefined' && SAM_MUZZLES[d] && SAM_MUZZLES[d][tube];
    const mz = ART['sam-muzzle'], bb = ART['sam-backblast'];
    if (M && mz && mz.img && bb && bb.img) {
      const f = Math.min(5, Math.floor(flashT / SAM_LOOK.flash * 6)), sz = s * SAM_LOOK.flashSize;
      const [mx, my] = samPt(cx, cy, s, [M[0], M[1]]), [fx, fy] = samPt(cx, cy, s, [M[2], M[3]]), [bx, by] = samPt(cx, cy, s, [M[4], M[5]]);
      const along = Math.atan2(fy - my, fx - mx);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (const [img, x, y, a] of [[bb.img, bx, by, along + Math.PI], [mz.img, mx, my, along]]) {
        ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.drawImage(img, f * 256, 0, 256, 256, -sz / 2, -sz / 2, sz, sz); ctx.restore();
      }
      ctx.restore();
    } else samPlainFlash(ctx, cx, cy, s, aim, flashT / SAM_LOOK.flash);
  }
  if (b && shorted(b) && typeof drawShortArcs === 'function') drawShortArcs(ctx, b, cx, cy, s);
  return true;
}

/** Placeholder base (no art loaded): a dark octagonal concrete pad with a team-coloured ring and a slewing ring in the middle. */
function samPlainBase(ctx, cx, cy, s, owner) {
  const r = s * 0.42;
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(cx + s * 0.05, cy + s * 0.1, r * 1.02, r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#6c6f72';
  ctx.beginPath();
  for (let k = 0; k < 8; k++) { const a = Math.PI / 8 + k * Math.PI / 4; ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.82); }
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = PLAYER_COLORS[owner]; ctx.lineWidth = Math.max(1.5, s * 0.06); ctx.stroke();
  ctx.fillStyle = '#4a4d50';
  ctx.beginPath(); ctx.ellipse(cx, cy - s * 0.04, r * 0.55, r * 0.45, 0, 0, Math.PI * 2); ctx.fill();
}

/** Placeholder head: a box launcher of four rails turned to `aim` (squashed for the 3/4 view), a missile on each loaded rail. */
function samPlainHead(ctx, cx, cy, s, owner, aim, rack) {
  ctx.save();
  ctx.translate(cx, cy - s * 0.12);
  ctx.scale(1, 0.8);
  ctx.rotate(aim);
  const L = s * 0.5, W = s * 0.34;
  ctx.fillStyle = '#3b3f44';
  ctx.fillRect(-L * 0.45, -W / 2, L, W);
  ctx.strokeStyle = '#1d2024'; ctx.lineWidth = Math.max(1, s * 0.025); ctx.strokeRect(-L * 0.45, -W / 2, L, W);
  for (let k = 0; k < BDEFS.sam.sam.rack; k++) {
    const y = -W / 2 + W * (k + 0.5) / BDEFS.sam.sam.rack;
    if (k < rack) {
      ctx.fillStyle = '#e8e6df'; ctx.fillRect(-L * 0.4, y - W * 0.08, L * 0.82, W * 0.16);
      ctx.fillStyle = PLAYER_COLORS[owner]; ctx.fillRect(L * 0.32, y - W * 0.08, L * 0.1, W * 0.16);
    } else { ctx.fillStyle = '#25282c'; ctx.fillRect(-L * 0.4, y - W * 0.05, L * 0.82, W * 0.1); }
  }
  ctx.restore();
}

/** Placeholder launch flash: an orange bloom at the rails' mouth, fading over `q` (0..1). */
function samPlainFlash(ctx, cx, cy, s, aim, q) {
  const x = cx + Math.cos(aim) * s * 0.3, y = cy - s * 0.12 + Math.sin(aim) * s * 0.24, r = s * (0.25 + 0.3 * q);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(255,236,190,${0.9 * (1 - q)})`); g.addColorStop(1, 'rgba(255,120,30,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/** SAM missiles in flight (S.sams), over everything on the ground: the smoke trail, its shadow, the missile, its flame. */
function samDrawMissiles(ctx, ox, oy, z, inView) {
  const live = new Set();
  for (const m of S.sams || []) {
    live.add(m.id);
    // (it climbs off the rails over SAM_LOOK.climb s: drawn lifted that much higher, its shadow further off)
    const up = clamp((S.time - m.t0) / SAM_LOOK.climb, 0, 1), lift = z * 0.4 * (1 - up), x = ox + m.x * z, y = oy + m.y * z - lift;
    const tr = _samTrail.get(m.id) || [];
    if (!tr.length || Math.hypot(tr[tr.length - 1][0] - m.x, tr[tr.length - 1][1] - m.y) > 0.12) { tr.push([m.x, m.y, lift / z]); if (tr.length > SAM_LOOK.trail) tr.shift(); }
    _samTrail.set(m.id, tr);
    if (!inView(m.x, m.y, 3)) continue;
    ctx.save();
    for (let k = 1; k < tr.length; k++) {
      const a = k / tr.length;
      ctx.strokeStyle = `rgba(225,225,222,${0.5 * a})`; ctx.lineWidth = Math.max(1, z * (0.06 + 0.1 * (1 - a)));
      ctx.beginPath(); ctx.moveTo(ox + tr[k - 1][0] * z, oy + tr[k - 1][1] * z - tr[k - 1][2] * z); ctx.lineTo(ox + tr[k][0] * z, oy + tr[k][1] * z - tr[k][2] * z); ctx.stroke();
    }
    const off = z * (0.07 + 1.1 * up) * 0.6;
    ctx.fillStyle = 'rgba(4,10,16,0.22)';
    ctx.beginPath(); ctx.ellipse(x + off * 0.7, y + lift + off, z * 0.16, z * 0.05, m.a, 0, Math.PI * 2); ctx.fill();
    const art = artFor('sam-missile', m.owner), fl = ART['sam-missile-flame'], L = z * SAM_LOOK.missile;
    if (art) {
      drawArt(ctx, art, x, y, L, m.a);
      if (fl) { ctx.globalCompositeOperation = 'lighter'; drawArtRaw(ctx, fl, x, y, L * (0.92 + 0.16 * hash2(m.id, Math.floor(S.time * 20), 5)), m.a); ctx.globalCompositeOperation = 'source-over'; }
    } else {
      ctx.globalCompositeOperation = 'lighter';
      const L0 = z * 0.42, fx = x - Math.cos(m.a) * L0 * 0.55, fy = y - Math.sin(m.a) * L0 * 0.55, g = ctx.createRadialGradient(fx, fy, 0, fx, fy, L0 * 0.45);
      g.addColorStop(0, 'rgba(255,240,200,0.95)'); g.addColorStop(1, 'rgba(255,120,30,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(fx, fy, L0 * 0.45, 0, Math.PI * 2); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      samPlainMissile(ctx, x, y, L0, m.a, m.owner);
    }
    ctx.restore();
  }
  for (const id of _samTrail.keys()) if (!live.has(id)) _samTrail.delete(id);
}

/** Placeholder missile: a slim white body `L` long along `a`, a team-coloured band and fins. */
function samPlainMissile(ctx, x, y, L, a, owner) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a);
  ctx.fillStyle = '#f2f0ea'; ctx.fillRect(-L / 2, -L * 0.07, L, L * 0.14);
  ctx.fillStyle = '#c33'; ctx.beginPath(); ctx.moveTo(L / 2, -L * 0.07); ctx.lineTo(L * 0.62, 0); ctx.lineTo(L / 2, L * 0.07); ctx.fill();
  ctx.fillStyle = PLAYER_COLORS[owner] || '#888'; ctx.fillRect(-L * 0.1, -L * 0.07, L * 0.12, L * 0.14);
  ctx.fillStyle = '#9aa0a6'; ctx.beginPath(); ctx.moveTo(-L / 2, -L * 0.18); ctx.lineTo(-L * 0.32, -L * 0.07); ctx.lineTo(-L * 0.32, L * 0.07); ctx.lineTo(-L / 2, L * 0.18); ctx.fill();
  ctx.restore();
}

/*
 * The planet events of Dec 12 2026, drawn (looks only: the rules are in sim.js): the Carrier drop (CARRIER_DROP), the
 * edge of the Ring eclipse's shadow (ECLIPSE; the dark itself is todNow's, js/daynight.js) and Flood season's water (FLOOD).
 * Code-drawn in the ART_GUIDE style (gunmetal hulls, one warm accent, glows that matter at night): no images.
 */

/** The planet events on the map: `sky` false with the ground (graded with it, under robots and buildings), true over everything (what falls from the sky). */
function pevDraw(ctx, ox, oy, z, sky) {
  if (S.cd && S.cd.pod) pevPod(ctx, ox, oy, z, S.cd.pod, sky);
  if (sky && S.ecl) pevEclipse(ctx);
  if (!sky && S.fs && S.fs.t0 > 0) pevFlood(ctx, ox, oy, z);
}

/**
 * The Carrier pod: before it lands, a pulsing amber marker on its spot with the seconds left; in its last
 * CARRIER_DROP.fall s, the pod streaking down out of the sky with a burning trail; down, a squat gunmetal drop
 * capsule on a scorched patch, its beacon blinking, fins splayed, an amber band round its middle.
 */
function pevPod(ctx, ox, oy, z, p, sky) {
  const x = ox + (p.x + 0.5) * z, y = oy + (p.y + 0.5) * z, now = S.time, left = p.at - now, F = CARRIER_DROP.fall, amber = CARRIER_DROP.color;
  if (x < -z * 12 || y < -z * 12 || x > R.w + z * 12 || y > R.h + z * 12) return;
  if (sky && (p.down || left > F || left <= 0)) return;
  ctx.save();
  if (sky) {
    // Falling: from high up to the north-west, a burning streak with the pod at its head.
    const q = left / F, hx = x - q * z * 6, hy = y - q * z * 11, tx = hx - z * 2.2 * (0.4 + q), ty = hy - z * 4 * (0.4 + q);
    const g = ctx.createLinearGradient(hx, hy, tx, ty);
    g.addColorStop(0, 'rgba(255,240,200,0.95)'); g.addColorStop(0.35, 'rgba(255,160,70,0.6)'); g.addColorStop(1, 'rgba(120,110,110,0)');
    ctx.strokeStyle = g; ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(3, z * 0.34); ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(tx, ty); ctx.stroke();
    ctx.lineWidth = Math.max(1, z * 0.1); ctx.strokeStyle = 'rgba(255,250,235,0.9)'; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo((hx + tx) / 2, (hy + ty) / 2); ctx.stroke();
    ctx.lineCap = 'butt';
    fxGlow(ctx, hx, hy, z * 0.9, '#ffb060', 0.9);
    pevCapsule(ctx, hx, hy, z * 0.8, Math.atan2(y - ty, x - tx) - Math.PI / 2, 1);
  } else if (!p.down && left > 0) {
    // The landing marker: a ring closing in, four ticks and the countdown.
    const f = (R.time * 0.9) % 1, r = z * (0.55 + 0.5 * (1 - f));
    ctx.strokeStyle = amber; ctx.lineWidth = Math.max(1.5, z * 0.06);
    ctx.globalAlpha = 0.35 + 0.5 * f;
    ctx.setLineDash([z * 0.18, z * 0.12]);
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.85;
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2 + Math.PI / 4, c = Math.cos(a), s = Math.sin(a);
      ctx.beginPath(); ctx.moveTo(x + c * z * 0.75, y + s * z * 0.75); ctx.lineTo(x + c * z * 1.05, y + s * z * 1.05); ctx.stroke();
    }
    if (z >= 10) {
      ctx.font = `600 ${Math.round(clamp(z * 0.42, 10, 18))}px system-ui, sans-serif`; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(10,12,16,0.7)'; ctx.fillText(Math.ceil(left) + 's', x + 1, y - z * 1.15 + 1);
      ctx.fillStyle = amber; ctx.fillText(Math.ceil(left) + 's', x, y - z * 1.15);
    }
  } else if (p.down) {
    const age = now - p.at;
    // The scorch it left, and for a few seconds the heat and dust of the impact.
    const sg = ctx.createRadialGradient(x, y + z * 0.1, 0, x, y + z * 0.1, z * 0.95);
    sg.addColorStop(0, 'rgba(24,18,14,0.55)'); sg.addColorStop(1, 'rgba(24,18,14,0)');
    ctx.fillStyle = sg; ctx.beginPath(); ctx.ellipse(x, y + z * 0.1, z * 0.95, z * 0.7, 0, 0, Math.PI * 2); ctx.fill();
    if (age < 4) fxGlow(ctx, x, y, z * (0.6 + age * 0.2), '#ff9a40', 0.7 * (1 - age / 4));
    pevCapsule(ctx, x, y, z * 0.8, 0, Math.max(0, 1 - age / 6));
    // The beacon: a blink a second, and a soft amber ring so it's found zoomed out.
    const on = (R.time % 1) < 0.18;
    if (on) fxGlow(ctx, x, y - z * 0.42, z * 0.55, amber, 0.9);
    ctx.globalAlpha = 0.5; ctx.strokeStyle = amber; ctx.lineWidth = Math.max(1, z * 0.04);
    const f = (R.time * 0.6) % 1;
    ctx.globalAlpha = 0.5 * (1 - f); ctx.beginPath(); ctx.arc(x, y, z * (0.7 + f * 0.8), 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

/** The drop capsule at (x, y), `s` px tall, turned by `rot`; `hot` (0..1): the glow of re-entry on its heat shield. */
function pevCapsule(ctx, x, y, s, rot, hot) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot);
  const w = s * 0.62, h = s;
  // Shadow.
  ctx.globalAlpha = 0.35; ctx.fillStyle = '#000';
  ctx.beginPath(); ctx.ellipse(s * 0.08, h * 0.42, w * 0.62, h * 0.16, 0, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
  // Fins.
  ctx.fillStyle = '#2a2f38';
  for (const d of [-1, 1]) { ctx.beginPath(); ctx.moveTo(d * w * 0.42, h * 0.05); ctx.lineTo(d * w * 0.78, h * 0.42); ctx.lineTo(d * w * 0.34, h * 0.36); ctx.closePath(); ctx.fill(); }
  // Hull: a rounded cone, lit from the upper left.
  const g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
  g.addColorStop(0, '#8a93a0'); g.addColorStop(0.45, '#4c5462'); g.addColorStop(1, '#262b33');
  ctx.fillStyle = g; ctx.strokeStyle = '#14171c'; ctx.lineWidth = Math.max(1, s * 0.04);
  ctx.beginPath();
  ctx.moveTo(-w * 0.5, h * 0.38); ctx.lineTo(-w * 0.38, -h * 0.22);
  ctx.quadraticCurveTo(0, -h * 0.62, w * 0.38, -h * 0.22);
  ctx.lineTo(w * 0.5, h * 0.38); ctx.closePath(); ctx.fill(); ctx.stroke();
  // Heat shield at its base, glowing while hot.
  ctx.fillStyle = '#1c1f24'; ctx.fillRect(-w * 0.52, h * 0.32, w * 1.04, h * 0.1);
  if (hot > 0) { ctx.globalAlpha = hot; ctx.fillStyle = '#ff8a3d'; ctx.fillRect(-w * 0.52, h * 0.32, w * 1.04, h * 0.1); ctx.globalAlpha = 1; }
  // The amber cargo band and its hatch.
  ctx.fillStyle = CARRIER_DROP.color; ctx.fillRect(-w * 0.45, h * 0.02, w * 0.9, h * 0.09);
  ctx.fillStyle = '#1a1d22'; ctx.fillRect(-w * 0.14, -h * 0.16, w * 0.28, h * 0.14);
  ctx.restore();
}

/** The Carrier pod on the minimap: an amber ring pulsing on its spot from the warning on, a dot once it is down. */
function pevMinimap(ctx, sx, sy) {
  const F = S.fs;
  if (F && F.t0 > 0 && F.tiles.length) {
    // Flood season: the ground the water will cover (faint, while it's coming), then covers (blue).
    ctx.save(); ctx.fillStyle = F.on ? 'rgba(70,150,215,0.85)' : `rgba(90,168,216,${0.25 + 0.2 * Math.sin(R.time * 4)})`;
    for (const t of F.tiles) ctx.fillRect((t % S.W) * sx, ((t / S.W) | 0) * sy, Math.max(1, sx), Math.max(1, sy));
    ctx.restore();
  }
  const p = S.cd && S.cd.pod;
  if (!p) return;
  const x = (p.x + 0.5) * sx, y = (p.y + 0.5) * sy, f = (R.time * 1.2) % 1, r = Math.max(3, sx * 1.6);
  ctx.save();
  ctx.fillStyle = CARRIER_DROP.color; ctx.strokeStyle = '#2a1a08'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(x, y, p.down ? r : r * 0.7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = CARRIER_DROP.color; ctx.lineWidth = 1.5; ctx.globalAlpha = 1 - f;
  ctx.beginPath(); ctx.arc(x, y, r + 1 + f * 8, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

/**
 * The Ring eclipse (ECLIPSE): the dark itself is the time of day's (todNow mixes toward night by eclDepth); here, as it
 * comes and goes, the edge of the Ring's shadow sweeping across the land, west to east, a soft cold band.
 */
function pevEclipse(ctx) {
  const E = S.ecl, F = ECLIPSE.fade, now = S.time;
  if (!E || !(E.t1 > 0)) return;
  const into = now >= E.t0 && now < E.t0 + F, out = now >= E.t1 - F && now < E.t1;
  if (!into && !out) return;
  const p = into ? (now - E.t0) / F : (now - (E.t1 - F)) / F, W = R.w, H = R.h, x = -W * 0.4 + p * W * 1.8;
  const g = ctx.createLinearGradient(x - W * 0.35, -H * 0.1, x + W * 0.35, H * 0.25);
  const dark = 'rgba(8,12,30,0.42)', clear = 'rgba(8,12,30,0)';
  g.addColorStop(0, into ? dark : clear); g.addColorStop(0.5, 'rgba(8,12,30,0.22)'); g.addColorStop(1, into ? clear : dark);
  ctx.save(); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore();
}

/**
 * Flood season (FLOOD): while it's coming, a faint dashed blue edge round the ground the water will take; while it's up,
 * shallow brown-blue water over it, rising in over the first few seconds and draining back over the last, with
 * ripples and a pale wash line at its edge (graded with the ground, so it darkens at night).
 */
function pevFlood(ctx, ox, oy, z) {
  const F = S.fs, now = S.time, W = S.W;
  const i0 = Math.max(0, Math.floor(-ox / z) - 1), j0 = Math.max(0, Math.floor(-oy / z) - 1), i1 = Math.min(W - 1, Math.ceil((R.w - ox) / z) + 1), j1 = Math.min(S.H - 1, Math.ceil((R.h - oy) / z) + 1);
  const seen = (t) => { const i = t % W, j = (t / W) | 0; return i >= i0 && i <= i1 && j >= j0 && j <= j1; };
  ctx.save();
  if (!F.on) {
    if (now < F.t0 - FLOOD.warn) { ctx.restore(); return; }
    ctx.fillStyle = `rgba(90,168,216,${0.12 + 0.08 * Math.sin(R.time * 3)})`;
    for (const t of F.tiles) if (seen(t)) ctx.fillRect(ox + (t % W) * z, oy + ((t / W) | 0) * z, z, z);
    ctx.restore();
    return;
  }
  const k = clamp(Math.min((now - F.t0) / 5, (F.t1 - now) / 8), 0, 1);
  ctx.globalAlpha = 0.72 * k;
  ctx.fillStyle = '#4f7f96';
  for (const t of F.tiles) if (seen(t)) ctx.fillRect(ox + (t % W) * z - 0.5, oy + ((t / W) | 0) * z - 0.5, z + 1, z + 1);
  // Ripples and silt: a few soft streaks a tile, drifting.
  if (z >= 8) {
    ctx.globalAlpha = 0.35 * k; ctx.strokeStyle = '#b9d9e6'; ctx.lineWidth = Math.max(1, z * 0.04);
    ctx.beginPath();
    for (const t of F.tiles) {
      if (!seen(t)) continue;
      const x = ox + (t % W) * z, y = oy + ((t / W) | 0) * z, h = hash2(t, 7, 41), d = ((R.time * 0.25 + h) % 1) * z;
      ctx.moveTo(x + d * 0.6, y + z * (0.3 + 0.4 * h)); ctx.lineTo(x + d * 0.6 + z * 0.3, y + z * (0.3 + 0.4 * h));
    }
    ctx.stroke();
  }
  ctx.restore();
}

/*
 * The planet events of Dec 12 2026, drawn (looks only: the rules are in sim.js): the Carrier drop (CARRIER_DROP), the
 * edge of the Ring eclipse's shadow (ECLIPSE; the dark itself is todNow's, js/daynight.js) and Flood season's water (FLOOD);
 * and The Hard Crossing's seasons (FROST): the frost coming, the cracks before the thaw and the change itself.
 * Code-drawn in the ART_GUIDE style (gunmetal hulls, one warm accent, glows that matter at night): no images.
 */

/** The planet events on the map: `sky` false with the ground (graded with it, under robots and buildings), true over everything (what falls from the sky). */
function pevDraw(ctx, ox, oy, z, sky) {
  if (S.cd && S.cd.pod) pevPod(ctx, ox, oy, z, S.cd.pod, sky);
  if (sky && S.ecl) pevEclipse(ctx);
  if (!sky && S.fs && S.fs.t0 > 0) pevFlood(ctx, ox, oy, z); else if (!sky && R.spate) R.spate = null; // (the natural land's pictures of it: js/land-water.js)
  if (!sky && S.sn && S.tidal) pevSeason(ctx, ox, oy, z);
}

/**
 * The Carrier pod: before it lands, a pulsing amber marker on its spot with the seconds left; in its last
 * CARRIER_DROP.fall s, the pod streaking down out of the sky with a burning trail; down, a squat gunmetal drop
 * capsule on a scorched patch, its beacon blinking, fins splayed, an amber band round its middle.
 */
function pevPod(ctx, ox, oy, z, p, sky, lit) {
  const sea = S.ocean && typeof seaPod === 'function';
  if (sea && !sky && !lit) return; // (The Gray Sound: over the dark ground, not graded with it: seaLitter, js/ocean-robots-ui.js)
  const x = ox + (p.x + 0.5) * z, y = oy + (p.y + 0.5) * z, now = S.time, left = p.at - now, F = CARRIER_DROP.fall, amber = CARRIER_DROP.color;
  if (x < -z * 12 || y < -z * 12 || x > R.w + z * 12 || y > R.h + z * 12) return;
  if (sky && (p.down || left > F || left <= 0)) return;
  if (sea && (sky || p.down) && seaPod(ctx, p, x, y, z, sky ? left / F : -1)) return;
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
 * ripples and a pale wash line at its edge (graded with the ground, so it darkens at night). On the natural land look: lakeSpate, js/land-water.js.
 */
function pevFlood(ctx, ox, oy, z) {
  const F = S.fs, now = S.time, W = S.W;
  if (R.land) { const up = F.on ? clamp(Math.min((now - F.t0) / 5, (F.t1 - now) / 8), 0, 1) : 0; if (F.on ? up > 0 : now >= F.t0 - FLOOD.warn) lakeSpate(ctx, ox, oy, z, F, up); else if (!F.on) R.spate = null; return; } // (window.NEWLAND: along the land's own outlines)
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

/**
 * The Hard Crossing: after a change of season the river and the tiles round it are repainted in the ground bakes (repaintTile)
 * a few milliseconds a frame, nearest the middle of the view first (all at once held a frame up 30 to 230 ms), while the
 * rime or the floes (pevSeason) cover the change. A game first seen (new, loaded) is baked as it stands. From flushTiles.
 */
function seasonRepaint() {
  const F = S && S.sn;
  if (!F || !S.tidal || !R.mapCtx) return;
  let Q = R.snQ;
  if (!Q || Q.of !== S) { R.snQ = { of: S, w: F.w, list: null, k: 0 }; return; }
  if (Q.w !== F.w && R.land) { Q.w = F.w; Q.list = null; landTurnAll(); return; } // (window.NEWLAND: a block at a time, js/land-look.js)
  if (Q.w !== F.w) {
    Q.w = F.w; Q.k = 0;
    const W = S.W, H = S.H, on = new Uint8Array(W * H), list = [];
    for (let t = 0; t < W * H; t++) {
      if (!S.tidal[t]) continue;
      const i = t % W, j = (t / W) | 0;
      for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) { if (a < 0 || b < 0 || a >= W || b >= H) continue; const u = b * W + a; if (!on[u]) { on[u] = 1; list.push(u); } }
    }
    const cx = R.cam ? R.cam.x : W / 2, cy = R.cam ? R.cam.y : H / 2, d = (t) => dist2(t % W, (t / W) | 0, cx, cy);
    Q.list = list.sort((a, b) => d(a) - d(b) || a - b);
  }
  if (!Q.list) return;
  const t0 = performance.now();
  while (Q.k < Q.list.length && performance.now() - t0 < 2) repaintTile(Q.list[Q.k++]);
  if (Q.k >= Q.list.length) Q.list = null;
  if (typeof MM !== 'undefined') MM.dirty = true;
}

/**
 * The Hard Crossing (FROST; the ice itself is baked with the ground, drawIce in js/render.js). Before the freeze, frost
 * creeping out from the banks and a skim of ice over the river, thicker as it nears; the freeze, a white rime over the
 * new ice fading in 4 s. Before the thaw, cracks spreading over the ice, and in its last FROST.closing s dark water
 * welling up through them; the thaw, floes of ice breaking up and melting away over 6 s. Looks only: the device notes
 * the change when it sees it (R.snT), so a game loaded mid-winter shows no flash.
 */
function pevSeason(ctx, ox, oy, z) {
  const F = S.sn, now = S.time, W = S.W;
  let C = R.snT;
  if (!C || C.of !== S) {
    const list = [], bank = new Uint8Array(W * S.H);
    for (let t = 0; t < W * S.H; t++) {
      if (!S.tidal[t]) continue;
      list.push(t);
      const i = t % W, j = (t / W) | 0;
      [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach(([dx, dy], k) => { const a = i + dx, b = j + dy; if (inMap(a, b) && !S.tidal[tIdx(a, b)] && S.terrain[tIdx(a, b)] !== T_WATER) bank[t] |= 1 << k; });
    }
    C = R.snT = { of: S, list, bank, w: F.w, at: -99 };
  }
  if (C.w !== F.w) { C.w = F.w; C.at = now; }
  const since = now - C.at, left = F.next - now, warn = left < FROST.warn;
  if (since > 6 && !warn) return;
  const i0 = Math.max(0, Math.floor(-ox / z) - 1), j0 = Math.max(0, Math.floor(-oy / z) - 1), i1 = Math.min(W - 1, Math.ceil((R.w - ox) / z) + 1), j1 = Math.min(S.H - 1, Math.ceil((R.h - oy) / z) + 1);
  const vis = [];
  for (const t of C.list) { const i = t % W, j = (t / W) | 0; if (i >= i0 && i <= i1 && j >= j0 && j <= j1) vis.push(t); }
  if (!vis.length) return;
  const X = (t) => ox + (t % W) * z, Y = (t) => oy + ((t / W) | 0) * z;
  ctx.save();
  // (window.NEWLAND: all of it lies within the river's drawn outline, which runs a little way onto the banks' tiles: js/land-look.js)
  let shore = null, river = null;
  if (R.land) {
    shore = new Path2D(); shore.addPath(landFirmPath(i0, j0, i1, j1), new DOMMatrix([z, 0, 0, z, ox, oy])); river = new Path2D();
    const on = new Set(), wet = vis.slice(); if (S.ford) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (S.ford[j * W + i]) wet.push(j * W + i); // (the fords are skinned over with the rest: their drawn edges wander into the river's tiles and back)
    for (const t of wet) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const u = t + b * W + a, i = t % W + a; if (i >= 0 && i < W && u >= 0 && u < W * S.H && (S.tidal[u] || (S.ford && S.ford[u]) || S.terrain[u] !== T_WATER)) on.add(u); }
    for (const t of on) river.rect(X(t), Y(t), z, z);
    const open = new Path2D(); open.rect(-9, -9, R.w + 18, R.h + 18); open.addPath(shore); ctx.clip(open, 'evenodd');
  }
  const cover = () => { if (river) ctx.fill(river); else for (const t of vis) ctx.fillRect(X(t) - 0.5, Y(t) - 0.5, z + 1, z + 1); };
  if (F.w) {
    if (since < 4) { // the freeze: rime over the new ice
      ctx.fillStyle = `rgba(240,248,255,${0.55 * (1 - since / 4)})`;
      cover();
    }
    if (warn) { // before the thaw: cracks spreading, water welling up at the last
      const k = 1 - left / FROST.warn, late = clamp(1 - left / FROST.closing, 0, 1);
      if (late > 0) { ctx.fillStyle = `rgba(30,70,96,${0.35 * late})`; cover(); }
      // (a crack runs into a tile where one ran out of the tile above, so they join up into long ones down the river)
      ctx.strokeStyle = `rgba(22,44,60,${0.4 + 0.3 * k})`; ctx.lineWidth = Math.max(1, z * (0.02 + 0.025 * k)); ctx.lineJoin = 'round';
      ctx.beginPath();
      for (const t of vis) {
        if (hash2(t, 1, 61) > 0.15 + 0.6 * k) continue;
        const x = X(t), y = Y(t), a = 0.2 + 0.6 * hash2(t % W, 0, 62), b = 0.2 + 0.6 * hash2(t % W, 1, 62);
        ctx.moveTo(x + a * z, y);
        for (let s = 1; s <= 3; s++) ctx.lineTo(x + (a + (b - a) * s / 3 + (hash2(t, s, 63) - 0.5) * 0.25) * z, y + (s / 3) * z);
        if (late > 0.3 && hash2(t, 2, 64) < late) { const m = 0.4 + 0.2 * hash2(t, 3, 64); ctx.moveTo(x + (a + (b - a) * m) * z, y + m * z); ctx.lineTo(x + (hash2(t, 4, 64) < 0.5 ? 0 : z), y + (0.3 + 0.5 * hash2(t, 5, 64)) * z); }
      }
      ctx.stroke();
    }
  } else {
    if (since < 6) { // the thaw: floes breaking up and melting
      const q = since / 6;
      ctx.fillStyle = `rgba(226,238,246,${0.75 * (1 - q)})`;
      for (const t of vis) {
        for (let c = 0; c < 2; c++) {
          const h = hash2(t, c, 71), r = z * (0.32 - 0.22 * q) * (0.6 + 0.6 * hash2(t, c, 72)), d = since * z * 0.05 * (hash2(t, c, 73) - 0.3);
          ctx.beginPath(); ctx.ellipse(X(t) + z * (0.25 + 0.5 * h) + d, Y(t) + z * (0.25 + 0.5 * hash2(t, c, 74)) + d * 0.5, r, r * 0.7, h * 3, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
    if (warn) { // before the freeze: a skim of ice, and frost creeping out from the banks
      const k = 1 - left / FROST.warn;
      ctx.fillStyle = `rgba(214,232,244,${0.28 * k})`;
      cover();
      if (river) { ctx.clip(river); ctx.lineJoin = 'round'; ctx.strokeStyle = `rgba(242,250,255,${(0.25 + 0.3 * k) * 0.14})`; for (let q = 1; q <= 14; q++) { ctx.lineWidth = 2 * z * (0.06 + 0.2 * k) * 3 * (q / 14) ** 1.4; ctx.stroke(shore); } ctx.restore(); return; } // (thick at the bank, thinning out)
      // (three bands, fainter out from the bank)
      for (let band = 0; band < 3; band++) {
        ctx.fillStyle = `rgba(242,250,255,${(0.25 + 0.3 * k) * (1 - band * 0.3)})`;
        const w = z * (0.06 + 0.2 * k) * (band + 1);
        for (const t of vis) {
          const m = C.bank[t];
          if (!m) continue;
          const x = X(t), y = Y(t);
          if (m & 1) ctx.fillRect(x, y, z, w);
          if (m & 2) ctx.fillRect(x + z - w, y, w, z);
          if (m & 4) ctx.fillRect(x, y + z - w, z, w);
          if (m & 8) ctx.fillRect(x, y, w, z);
        }
      }
    }
  }
  ctx.restore();
}

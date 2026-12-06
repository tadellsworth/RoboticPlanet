/*
 * Rail styles (the owner, Dec 2026: "as nice as possible", three looks to choose from). The electrified track can be
 * drawn four ways, picked by RAIL_STYLE (js/render.js; a hidden setting: setRailStyle(n) in the console, kept in
 * localStorage 'botfall.railStyle'):
 *   0  Power rail (shipped): a centre power rail on insulators (render.js: drawPowerRail, railGlowTile, drawRailPower).
 *   1  Overhead catenary: gantry masts every third tile, a contact wire with droppers over the track, their soft
 *      shadows baked on the ground; at night the wire glows thin and bright, and a passing train's pantograph arcs.
 *   2  Energy channel: a sleek dark guideway in place of the sleepers, an inset light strip in the owner's colour; at
 *      night it glows, and ahead of a train the strip brightens and chevrons of light run the way it goes.
 *   3  Third rail: a heavy shrouded conductor rail beside the running rails, hazard-striped, ramped at its ends, a
 *      cable duct with junction boxes on the other side; at night amber and cyan indicator lamps blink along it and
 *      hot sparks fly from the shoes at the rail joints under a train.
 * Same rules as the power rail: static parts baked with the ground per tile (rsBake) and into the night glow map
 * (rsGlowTile); per frame only the track in view, chunk by chunk, from paths made once (rsChunkTile, rsGround,
 * rsOverhead). Drawing only: nothing here touches the simulation.
 */

const RS_SHADOW = [0.13, 0.21]; // (where an overhead wire's shadow falls, in tiles: light from the top-left)

/** A segment moved sideways by o tiles (a line along its normal, an arc by its radius). */
function rsShift(s, o) {
  if (s[0] === 'a') return ['a', s[1], s[2], s[3] + o, s[4], s[5]];
  const dx = s[3] - s[1], dy = s[4] - s[2], L = Math.hypot(dx, dy) || 1, nx = (-dy / L) * o, ny = (dx / L) * o;
  return ['l', s[1] + nx, s[2] + ny, s[3] + nx, s[4] + ny];
}

/** A line moved o tiles to its south (or east) side, whichever way it runs. */
function rsSide(s, o) {
  const dx = s[3] - s[1], dy = s[4] - s[2], L = Math.hypot(dx, dy) || 1;
  let nx = -dy / L, ny = dx / L;
  if (ny < -0.01 || (Math.abs(ny) <= 0.01 && nx < 0)) { nx = -nx; ny = -ny; }
  return ['l', s[1] + nx * o, s[2] + ny * o, s[3] + nx * o, s[4] + ny * o];
}

/** The unit direction of a segment at f (0..1). */
function rsDir(s, f) {
  if (s[0] === 'l') { const dx = s[3] - s[1], dy = s[4] - s[2], L = Math.hypot(dx, dy) || 1; return [dx / L, dy / L]; }
  const a = s[4] + (s[5] - s[4]) * f, sg = Math.sign(s[5] - s[4]) || 1;
  return [-Math.sin(a) * sg, Math.cos(a) * sg];
}

/** A track tile's centre line (railPowerSegs); `through`: a level crossing as a plain straight (the wire runs over the road). */
function rsCentre(t, pc, through) {
  if (through && pc && pc.key === 'rail-level-crossing') pc = { key: 'rail-straight', q: pc.q };
  return railPowerSegs(pc, false, t >= 0 && railStair(t, pc));
}

/**
 * Catenary masts on a track tile, in tile units: [{ px, py (a mast), qx, qy (the far mast of a portal gantry over a
 * straight, or null for a curve's single cantilever), ax, ay (where the wire hangs from it) }].
 */
function rsMasts(t, pc) {
  if (t < 0 || !pc || pc.key === 'rail-tee' || pc.key === 'rail-cross') return [];
  const i = t % S.W, j = (t / S.W) | 0, key = pc.key, stair = railStair(t, pc);
  const straight = key === 'rail-straight' || key === 'rail-level-crossing';
  if (straight && ((pc.q & 1) ? j : i) % 3) return [];
  if (stair && (i + j) % 3) return [];
  const s = rsCentre(t, pc, true)[0];
  const [mx, my] = railSegAt(s, 0.5);
  let nx, ny, d;
  if (straight || key === 'rail-end') {
    const [tx, ty] = rsDir(s, 0.5); nx = -ty; ny = tx;
    if (ny > 0.01 || (Math.abs(ny) <= 0.01 && nx > 0)) { nx = -nx; ny = -ny; } // (on the north or west side)
    d = 0.42;
  } else { nx = 0.5 - mx; ny = 0.5 - my; const L = Math.hypot(nx, ny) || 1; nx /= L; ny /= L; d = 0.3; } // (a curve: on its outside)
  const portal = straight; // (a gantry right across a straight; a single mast and arm elsewhere)
  return [{ px: mx + nx * d, py: my + ny * d, qx: portal ? mx - nx * d : null, qy: portal ? my - ny * d : null, ax: mx, ay: my }];
}

/** What kind of conductor rail a tile carries (third rail): 'h' or 'v' on a straight, 'd' on a staircase diagonal, or none. */
function rsKind(t) {
  if (t < 0) return 'h';
  if (!S.rail[t]) return null;
  const pc = railPiece(t);
  if (pc.key === 'rail-straight') return pc.q & 1 ? 'v' : 'h';
  if (pc.key === 'rail-curve' && railStair(t, pc)) return 'd';
  return null;
}

/**
 * The third rail on a tile: its line (beside the running rails, on the south or east side) and whether each end runs
 * on into the next tile's (else it ends in a ramp: at curves, junctions, crossings and buffers, as real third rail does).
 */
function rsCond(t, pc) {
  const kind = t < 0 ? 'h' : rsKind(t);
  if (!kind) return null;
  const c = rsCentre(t, pc || (t >= 0 ? railPiece(t) : null), false)[0];
  const s = rsSide(c, kind === 'd' ? 0.2 : 0.3);
  const on = [0, 1].map((e) => {
    if (t < 0) return true;
    const x = e ? c[3] : c[1], y = e ? c[4] : c[2], W = S.W, i = t % W, j = (t / W) | 0;
    const di = x < 0.01 ? -1 : x > 0.99 ? 1 : 0, dj = y < 0.01 ? -1 : y > 0.99 ? 1 : 0;
    return inMap(i + di, j + dj) && rsKind(tIdx(i + di, j + dj)) === kind;
  });
  return { s, c, kind, on };
}

/** The ground a style bakes for one track tile (in place of drawPowerRail), clipped to the tile. */
function rsBake(ctx, x, y, u, pc, t, ends) {
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, u, u); ctx.clip();
  ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
  if (RAIL_STYLE === 1) rsBakeCatenary(ctx, x, y, u, pc, t);
  else if (RAIL_STYLE === 2) rsBakeChannel(ctx, x, y, u, pc, t);
  else rsBakeThird(ctx, x, y, u, pc, t);
  ctx.restore();
}

/** Catenary: only shadows on the ground (the wire's, the masts' and their arms'), and each mast's concrete footing. */
function rsBakeCatenary(ctx, x, y, u, pc, t) {
  const k = u / TP, segs = rsCentre(t, pc, true), [sx, sy] = RS_SHADOW;
  ctx.beginPath(); railSegsPath(ctx, segs, x + sx * u, y + sy * u, u);
  ctx.strokeStyle = 'rgba(12,14,18,0.16)'; ctx.lineWidth = 2.2 * k; ctx.stroke();
  ctx.strokeStyle = 'rgba(12,14,18,0.3)'; ctx.lineWidth = 0.8 * k; ctx.stroke();
  for (const m of rsMasts(t, pc)) {
    const feet = m.qx === null ? [[m.px, m.py]] : [[m.px, m.py], [m.qx, m.qy]];
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(12,14,18,0.26)'; ctx.lineWidth = 2.8 * k;
    ctx.beginPath();
    for (const [fx, fy] of feet) { ctx.moveTo(x + fx * u, y + fy * u); ctx.lineTo(x + (fx + sx) * u, y + (fy + sy) * u); }
    ctx.moveTo(x + (m.px + sx) * u, y + (m.py + sy) * u); ctx.lineTo(x + ((m.qx === null ? m.ax : m.qx) + sx) * u, y + ((m.qy === null ? m.ay : m.qy) + sy) * u);
    ctx.stroke();
    ctx.lineCap = 'butt';
    for (const [fx, fy] of feet) {
      ctx.fillStyle = '#6f6c64'; ctx.fillRect(x + fx * u - 2.8 * k, y + fy * u - 2.8 * k, 5.6 * k, 5.6 * k);
      ctx.fillStyle = '#aaa69a'; ctx.fillRect(x + fx * u - 2.8 * k, y + fy * u - 2.8 * k, 4.8 * k, 4.8 * k);
    }
  }
}

/** Channel: a dark guideway over the sleepers, polished running rails, panel joints, a recessed glass strip down the middle. */
function rsBakeChannel(ctx, x, y, u, pc, t) {
  const k = u / TP, segs = rsCentre(t, pc, false);
  const path = (o, dx = 0, dy = 0) => { ctx.beginPath(); railSegsPath(ctx, o ? segs.map((s) => rsShift(s, o)) : segs, x + dx, y + dy, u); };
  path(0, 1.2 * k, 1.8 * k); ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = 0.7 * u; ctx.stroke(); // (its shadow)
  path(0); ctx.strokeStyle = '#191d22'; ctx.lineWidth = 0.66 * u; ctx.stroke();
  ctx.strokeStyle = '#272e36'; ctx.lineWidth = 0.58 * u; ctx.stroke();
  ctx.strokeStyle = 'rgba(150,170,186,0.4)'; ctx.lineWidth = 0.6 * k;
  for (const o of [-0.29, 0.29]) { path(o); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(6,8,10,0.75)'; ctx.lineWidth = 0.7 * k;
  ctx.beginPath();
  for (const s of segs) for (const f of [0.25, 0.75]) {
    const [px, py] = railSegAt(s, f), [tx, ty] = rsDir(s, f);
    ctx.moveTo(x + (px - ty * 0.28) * u, y + (py + tx * 0.28) * u); ctx.lineTo(x + (px + ty * 0.28) * u, y + (py - tx * 0.28) * u);
  }
  ctx.stroke();
  for (const o of [-0.18, 0.18]) {
    path(o); ctx.strokeStyle = '#0b0d10'; ctx.lineWidth = 2.4 * k; ctx.stroke();
    ctx.strokeStyle = '#b9c4cc'; ctx.lineWidth = 1.1 * k; ctx.stroke();
  }
  path(0); ctx.strokeStyle = '#080a0d'; ctx.lineWidth = 0.13 * u; ctx.stroke();
  ctx.strokeStyle = '#1d3a46'; ctx.lineWidth = 0.06 * u; ctx.stroke();
  ctx.strokeStyle = railPowerColor(t >= 0 ? wayOwner(t) : -1); ctx.globalAlpha = 0.8; ctx.lineWidth = 0.042 * u; ctx.stroke(); // (the strip, in the owner's colour: repainted when the owner changes, drawRailPower)
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.globalAlpha = 1; ctx.lineWidth = 0.012 * u; ctx.stroke();
  // Free ends (a buffer, a level crossing's road): a chrome end block with a light in it.
  for (const s of segs) for (const f of [0, 1]) {
    const [px, py] = railSegAt(s, f);
    if (px < 0.01 || px > 0.99 || py < 0.01 || py > 0.99) continue;
    const [tx, ty] = rsDir(s, f);
    ctx.strokeStyle = '#3d4650'; ctx.lineWidth = 2.2 * k;
    ctx.beginPath(); ctx.moveTo(x + (px - ty * 0.31) * u, y + (py + tx * 0.31) * u); ctx.lineTo(x + (px + ty * 0.31) * u, y + (py - tx * 0.31) * u); ctx.stroke();
    ctx.fillStyle = '#9fefff'; ctx.fillRect(x + px * u - 1.2 * k, y + py * u - 1.2 * k, 2.4 * k, 2.4 * k);
  }
}

/** Third rail: the cable duct and its junction boxes, the conductor's brackets, its shroud and hazard stripe, ramped ends. */
function rsBakeThird(ctx, x, y, u, pc, t) {
  const k = u / TP, C = rsCond(t, pc), i = t >= 0 ? t % S.W : 0, j = t >= 0 ? (t / S.W) | 0 : 0;
  if (!C) return;
  const seg = (s, dx = 0, dy = 0) => { ctx.beginPath(); railSegsPath(ctx, [s], x + dx, y + dy, u); };
  if (C.kind !== 'd') {
    const d = rsSide(C.c, -0.37);
    seg(d); ctx.strokeStyle = '#4f4c46'; ctx.lineWidth = 0.13 * u; ctx.stroke();
    ctx.setLineDash([0.22 * u, 0.03 * u]); ctx.lineDashOffset = -0.015 * u;
    ctx.strokeStyle = '#a29d91'; ctx.lineWidth = 0.1 * u; ctx.stroke();
    ctx.setLineDash(NO_DASH); ctx.lineDashOffset = 0;
    if ((i + j) % 4 === 0) {
      const [bx, by] = railSegAt(d, 0.5);
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x + bx * u - 3.4 * k, y + by * u - 2.2 * k, 7.6 * k, 5.4 * k);
      ctx.fillStyle = '#58616a'; ctx.fillRect(x + bx * u - 4 * k, y + by * u - 3 * k, 7.6 * k, 5.4 * k);
      ctx.fillStyle = '#7d8890'; ctx.fillRect(x + bx * u - 4 * k, y + by * u - 3 * k, 7.6 * k, 1 * k);
      ctx.fillStyle = '#e8b52a'; ctx.fillRect(x + bx * u - 3.4 * k, y + by * u + 1.4 * k, 6.4 * k, 0.6 * k);
      ctx.fillStyle = '#16181b'; ctx.fillRect(x + bx * u + 1.2 * k, y + by * u - 1.4 * k, 1.8 * k, 1.8 * k);
    }
  }
  // Brackets out to the sleeper ends, the shroud's shadow, the shroud, its sheen, the hazard stripe on its outer edge.
  const [nx, ny] = [C.s[1] - C.c[1], C.s[2] - C.c[2]];
  ctx.strokeStyle = '#25272b'; ctx.lineWidth = 1.5 * k;
  ctx.beginPath();
  for (const f of [0.125, 0.375, 0.625, 0.875]) { const [px, py] = railSegAt(C.s, f); ctx.moveTo(x + (px - nx * 0.35) * u, y + (py - ny * 0.35) * u); ctx.lineTo(x + (px + nx * 0.12) * u, y + (py + ny * 0.12) * u); }
  ctx.stroke();
  seg(C.s, 0.9 * k, 1.4 * k); ctx.strokeStyle = 'rgba(0,0,0,0.42)'; ctx.lineWidth = 3.6 * k; ctx.stroke();
  seg(C.s); ctx.strokeStyle = '#3e434a'; ctx.lineWidth = 3.2 * k; ctx.stroke();
  seg(C.s, -0.5 * k, -0.5 * k); ctx.strokeStyle = '#8b939b'; ctx.lineWidth = 0.9 * k; ctx.stroke();
  const L = Math.hypot(nx, ny) || 1, h = rsShift(C.s, 0);
  ctx.beginPath(); railSegsPath(ctx, [h], x + (nx / L) * 1.5 * k, y + (ny / L) * 1.5 * k, u);
  ctx.strokeStyle = '#141414'; ctx.lineWidth = 1.1 * k; ctx.stroke();
  ctx.setLineDash([1.6 * k, 1.6 * k]); ctx.strokeStyle = '#e8b52a'; ctx.stroke(); ctx.setLineDash(NO_DASH);
  // The indicator lamps' housings (lit at night: rsGround).
  const [lx, ly] = railSegAt(C.s, 0.5);
  ctx.fillStyle = '#15171a'; ctx.fillRect(x + lx * u - 1.3 * k, y + ly * u - 1.3 * k, 2.6 * k, 2.6 * k);
  // Ramped ends: the shroud sloping down, striped.
  for (const e of [0, 1]) {
    if (C.on[e]) continue;
    const a = e ? 0.84 : 0, b = e ? 1 : 0.16, [x0, y0] = railSegAt(C.s, a), [x1, y1] = railSegAt(C.s, b);
    ctx.beginPath(); ctx.moveTo(x + x0 * u, y + y0 * u); ctx.lineTo(x + x1 * u, y + y1 * u);
    ctx.strokeStyle = '#141414'; ctx.lineWidth = 3.4 * k; ctx.stroke();
    ctx.setLineDash([1.2 * k, 1.2 * k]); ctx.strokeStyle = '#f0bd2c'; ctx.stroke(); ctx.setLineDash(NO_DASH);
  }
}

/** A track tile's night glow for a style (in place of railGlowTile's body); kept within the tile. */
function rsGlowTile(ctx, i, j, t) {
  const pc = railPiece(t), o = wayOwner(t), x = i * TP, y = j * TP, col = railPowerColor(o);
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, TP, TP); ctx.clip();
  ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'butt';
  const stroke = (segs, c, a, w) => { ctx.beginPath(); railSegsPath(ctx, segs, x, y, TP); ctx.strokeStyle = c; ctx.globalAlpha = a; ctx.lineWidth = TP * w; ctx.stroke(); };
  if (RAIL_STYLE === 1) {
    const segs = rsCentre(t, pc, true);
    stroke(segs, col, 0.12, 0.3); stroke(segs, col, 0.22, 0.1); stroke(segs, '#e6f6ff', 0.6, 0.035);
    for (const m of rsMasts(t, pc)) { ctx.globalAlpha = 0.5; ctx.drawImage(lightPool('#ffd8a0'), x + (m.px - 0.25) * TP, y + (m.py - 0.25) * TP, TP * 0.5, TP * 0.5); }
  } else if (RAIL_STYLE === 2) {
    const segs = rsCentre(t, pc, false);
    stroke(segs, col, 0.1, 0.66); stroke(segs, col, 0.22, 0.12); stroke(segs, '#eaffff', 0.4, 0.04);
    stroke(segs.map((s) => rsShift(s, -0.29)), col, 0.35, 0.06); stroke(segs.map((s) => rsShift(s, 0.29)), col, 0.35, 0.06);
  } else {
    stroke(rsCentre(t, pc, false), col, 0.07, 0.5); // (faint, so the network still reads at night where the third rail has gaps)
    const C = rsCond(t, pc);
    if (C) {
      stroke([C.s], col, 0.2, 0.22); stroke([C.s], '#bff3ff', 0.45, 0.04);
      const [lx, ly] = railSegAt(C.s, 0.5);
      ctx.globalAlpha = 0.6; ctx.drawImage(lightPool((i + j) % 2 ? '#ffb347' : '#7fe3ff'), x + (lx - 0.22) * TP, y + (ly - 0.22) * TP, TP * 0.44, TP * 0.44);
    }
  }
  if (typeof railBlocks === 'function' && railBlocks().plat[t]) { ctx.globalAlpha = 0.55; ctx.drawImage(lightPool(col), x, y, TP, TP); }
  ctx.restore();
}

/** A track tile's part of its chunk's paths for the style (railPowerChunk), in tile units. */
function rsChunkTile(X, i, j, t, pc, o) {
  if (RAIL_STYLE === 1) {
    if (!X.wire) Object.assign(X, { wire: new Path2D(), drop: new Path2D(), arm: new Path2D(), post: new Path2D(), cap: new Path2D(), ins: new Path2D(), owners: new Map(), masts: [] });
    const segs = rsCentre(t, pc, true);
    railSegsPath(X.wire, segs, i, j, 1);
    if (!X.owners.has(o)) X.owners.set(o, new Path2D());
    railSegsPath(X.owners.get(o), segs, i, j, 1);
    for (const s of segs) for (const f of [0.1, 0.3, 0.5, 0.7, 0.9]) {
      const [px, py] = railSegAt(s, f), [tx, ty] = rsDir(s, f);
      X.drop.moveTo(i + px - ty * 0.04, j + py + tx * 0.04); X.drop.lineTo(i + px + ty * 0.04, j + py - tx * 0.04);
    }
    for (const m of rsMasts(t, pc)) {
      X.arm.moveTo(i + m.px, j + m.py); X.arm.lineTo(i + (m.qx === null ? m.ax : m.qx), j + (m.qy === null ? m.ay : m.qy));
      for (const [fx, fy] of m.qx === null ? [[m.px, m.py]] : [[m.px, m.py], [m.qx, m.qy]]) {
        X.post.rect(i + fx - 0.06, j + fy - 0.06, 0.12, 0.12);
        X.cap.rect(i + fx - 0.06, j + fy - 0.06, 0.08, 0.08);
        X.masts.push(i + fx, j + fy);
      }
      X.ins.rect(i + m.ax - 0.03, j + m.ay - 0.03, 0.06, 0.06);
    }
  } else if (RAIL_STYLE === 2) {
    if (!X.edges) X.edges = new Map();
    if (!X.edges.has(o)) X.edges.set(o, new Path2D());
    const segs = rsCentre(t, pc, false);
    railSegsPath(X.edges.get(o), segs.map((sg) => rsShift(sg, -0.29)).concat(segs.map((sg) => rsShift(sg, 0.29))), i, j, 1);
  } else if (RAIL_STYLE === 3) {
    if (!X.cond) Object.assign(X, { cond: new Path2D(), amber: new Path2D(), cyan: new Path2D(), box: new Path2D() });
    const C = rsCond(t, pc);
    if (!C) return;
    railSegsPath(X.cond, [C.s], i, j, 1);
    const [lx, ly] = railSegAt(C.s, 0.5);
    ((i + j) % 2 ? X.amber : X.cyan).rect(i + lx - 0.028, j + ly - 0.028, 0.056, 0.056);
    if (C.kind !== 'd' && (i + j) % 4 === 0) { const [bx, by] = railSegAt(rsSide(C.c, -0.37), 0.5); X.box.rect(i + bx + 0.035, j + by - 0.045, 0.06, 0.06); }
  }
}

/** Torn-up track's live ends arcing (as drawRailPower's), in a style's colours. */
function rsCuts(ctx, cut, v0, v1, on, px, glow, core) {
  const W = S.W;
  for (const c of cut.list) {
    const ci = c.t % W, cj = (c.t / W) | 0, f = 1 - (R.time - c.at) / 40;
    if (f <= 0 || ci < v0.x - 2 || ci > v1.x + 2 || cj < v0.y - 2 || cj > v1.y + 2) continue;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (!railAt(ci + di, cj + dj)) continue;
      const x = ci + 0.5 + di * 0.5, y = cj + 0.5 + dj * 0.5, fr = Math.floor(R.time * 12);
      if (hash2(c.t * 4 + di + 2 * dj, fr, 53) > 0.35 + 0.5 * f) continue;
      ctx.globalAlpha = f * (0.25 + 0.45 * on); ctx.drawImage(lightPool(glow), x - 0.5, y - 0.5, 1, 1);
      ctx.strokeStyle = core; ctx.globalAlpha = f * 0.9; ctx.lineWidth = Math.max(px, 0.03);
      railArc(ctx, x, y, 0.22, c.t * 17 + fr + di * 3 + dj);
      railArc(ctx, x, y, 0.15, c.t * 19 + fr * 3 + di - dj);
    }
  }
}

/** The trains in view (rail robots, not inside, near the view), with how hard each is running (0..1). */
function rsTrains(v0, v1) {
  const out = [];
  for (const u of S.bots) {
    if (u.dead || u.inside || !BOTS[u.type] || !BOTS[u.type].rail) continue;
    if (u.x < v0.x - 3 || u.x > v1.x + 3 || u.y < v0.y - 3 || u.y > v1.y + 3) continue;
    const sp = clamp(Math.abs(u.vel || 0) / (BOTS[u.type].speed || 1), 0, 1);
    out.push([u, u.moved ? 0.35 + 0.65 * sp : 0]);
  }
  return out;
}

/** A style's every-frame drawing on the ground (in place of drawRailPower's), for the chunks in view (`list`). */
function rsGround(ctx, ox, oy, z, v0, v1, list, cut, on) {
  ctx.save();
  ctx.translate(ox, oy); ctx.scale(z, z);
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const px = 1 / z, close = z >= 14;
  // At dusk and night the running rails catch the light (all three styles).
  if (close && on > 0.02) {
    ctx.strokeStyle = RAIL_STYLE === 3 ? '#ffd9a6' : '#8fd8ff'; ctx.globalAlpha = on * 0.28; ctx.lineWidth = Math.max(px, 0.025);
    for (const ch of list) ctx.stroke(ch.rails);
  }
  if (RAIL_STYLE === 1) {
    // The pantograph's light on the ground under it at night.
    for (const [u, run] of rsTrains(v0, v1)) {
      if (on < 0.02 || !run) continue;
      const p = railGlide(u, -0.25);
      ctx.globalAlpha = on * 0.45 * (0.6 + 0.4 * hash2(u.id, Math.floor(R.time * 20), 5)); ctx.drawImage(lightPool('#cfe8ff'), p.x - 0.9, p.y - 0.9, 1.8, 1.8);
    }
    rsCuts(ctx, cut, v0, v1, on, px, '#9fd8ff', '#eef8ff');
  } else if (RAIL_STYLE === 2) rsGroundChannel(ctx, z, v0, v1, list, cut, on, px, close);
  else rsGroundThird(ctx, z, v0, v1, list, cut, on, px, close);
  ctx.restore();
}

/** Channel, every frame: the strip lit in the owner's colour (a clean owner's line far out), flowing light in it, trains. */
function rsGroundChannel(ctx, z, v0, v1, list, cut, on, px, close) {
  // (the strip itself is baked; lit brighter at dusk and night, and kept a clean owner's line far out)
  const fine = z >= 28;
  if (on > 0.02 && close) for (const ch of list) for (const [o, P] of ch.power) {
    ctx.strokeStyle = railPowerColor(o);
    ctx.globalAlpha = 0.3 + 0.4 * on; ctx.lineWidth = Math.max(px * 1.6, 0.05); ctx.stroke(P);
  }
  // At dusk and night the guideway's edges light up in the owner's colour too: a lit channel, not just a line.
  if (on > 0.02 && fine) for (const ch of list) for (const [o, P] of ch.x.edges || []) { ctx.strokeStyle = railPowerColor(o); ctx.globalAlpha = on * 0.6; ctx.lineWidth = Math.max(px, 0.018); ctx.stroke(P); }
  if (on > 0.02 && fine) { ctx.strokeStyle = '#eaffff'; ctx.globalAlpha = on * 0.45; ctx.lineWidth = Math.max(px * 0.8, 0.012); for (const ch of list) ctx.stroke(ch.all); }
  if (close) {
    // Light flowing in the strip: a short dash a tile (RP_PHASES steps of a cycle, each one path made once per chunk).
    const ph = Math.floor(((R.time * 0.6) % 1) * RP_PHASES);
    ctx.strokeStyle = '#ffffff'; ctx.globalAlpha = 0.18 + 0.6 * on; ctx.lineWidth = 0.045;
    for (const ch of list) {
      let P = ch.pulses[ph];
      if (!P) {
        P = ch.pulses[ph] = new Path2D();
        for (let k = 0; k < ch.pulse.length; k += 3) {
          const s = ch.pulse[k], f0 = ph / RP_PHASES, f1 = Math.min(1, f0 + 0.16), [a, b] = railSegAt(s, f0), [c, d] = railSegAt(s, (f0 + f1) / 2), [e, f] = railSegAt(s, f1);
          P.moveTo(ch.pulse[k + 1] + a, ch.pulse[k + 2] + b); P.lineTo(ch.pulse[k + 1] + c, ch.pulse[k + 2] + d); P.lineTo(ch.pulse[k + 1] + e, ch.pulse[k + 2] + f);
        }
      }
      ctx.stroke(P);
    }
  }
  // Trains ride on light: a glow under the body, the strip brightening ahead, chevrons running the way it goes.
  for (const [u, run] of rsTrains(v0, v1)) {
    const col = railPowerColor(u.owner), pool = lightPool(col);
    ctx.globalAlpha = 0.14 + 0.4 * on;
    for (const d of [0.1, -0.7, -1.4, -2.1]) { const p = railGlide(u, d); ctx.drawImage(pool, p.x - 0.6, p.y - 0.6, 1.2, 1.2); }
    const lit = 0.3 + 0.7 * run, A = 2.4;
    ctx.lineWidth = Math.max(px * 1.5, 0.07); ctx.strokeStyle = col;
    let q = railGlide(u, 0.3);
    for (let d = 0.55; d <= A + 0.01; d += 0.25) {
      const p = railGlide(u, d);
      ctx.globalAlpha = lit * (1 - d / A) * (0.55 + 0.45 * on);
      ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(p.x, p.y); ctx.stroke();
      q = p;
    }
    if (!close) continue;
    const step = 0.45, off = (R.time * (0.6 + 2.2 * run)) % step;
    ctx.lineWidth = Math.max(px, 0.03);
    for (let d = 0.45 + off; d < A; d += step) {
      const p = railGlide(u, d), n = railGlide(u, d + 0.06), L = Math.hypot(n.x - p.x, n.y - p.y) || 1, tx = (n.x - p.x) / L, ty = (n.y - p.y) / L;
      ctx.beginPath();
      ctx.moveTo(p.x - tx * 0.07 - ty * 0.09, p.y - ty * 0.07 + tx * 0.09); ctx.lineTo(p.x + tx * 0.05, p.y + ty * 0.05); ctx.lineTo(p.x - tx * 0.07 + ty * 0.09, p.y - ty * 0.07 - tx * 0.09);
      ctx.globalAlpha = lit * (1 - (d - 0.45) / (A - 0.45)) * (0.5 + 0.5 * on);
      ctx.strokeStyle = '#ffffff'; ctx.stroke();
    }
  }
  rsCuts(ctx, cut, v0, v1, on, px, '#7fe3ff', '#e8fbff');
}

/** Third rail, every frame: its indicator lamps (cyan steady, amber blinking), the conductor live at night, sparks. */
function rsGroundThird(ctx, z, v0, v1, list, cut, on, px, close) {
  if (on > 0.02) { ctx.strokeStyle = '#bff3ff'; ctx.globalAlpha = on * 0.45; ctx.lineWidth = Math.max(px, 0.02); for (const ch of list) if (ch.x.cond) ctx.stroke(ch.x.cond); }
  if (close) {
    const blink = (R.time * 0.9) % 1 < 0.5, breathe = 0.8 + 0.2 * Math.sin(R.time * 2.4);
    const lamp = (key, col, a) => {
      if (a <= 0.01) return;
      ctx.fillStyle = col; ctx.strokeStyle = col;
      if (on > 0.02) { ctx.globalAlpha = a * on * 0.35; ctx.lineWidth = 0.1; for (const ch of list) if (ch.x[key]) ctx.stroke(ch.x[key]); }
      ctx.globalAlpha = a; for (const ch of list) if (ch.x[key]) ctx.fill(ch.x[key]);
    };
    lamp('cyan', '#8ff0ff', (0.3 + 0.65 * on) * breathe);
    lamp('amber', '#ffb347', blink ? 0.4 + 0.6 * on : 0.06);
    lamp('box', '#ffb347', !blink ? 0.35 + 0.6 * on : 0.08);
  }
  // Hot sparks where the shoes cross a joint in the conductor rail, more the faster the train runs.
  const fr = Math.floor(R.time * 24);
  for (const [u, run] of rsTrains(v0, v1)) {
    if (!run) continue;
    for (const [d, k] of [[0.45, 1], [-0.45, 2], [-1.25, 3], [-2.05, 4]]) {
      const p = railGlide(u, d), n = railGlide(u, d + 0.08), ti = Math.floor(p.x), tj = Math.floor(p.y);
      if (!inMap(ti, tj)) continue;
      const t = tIdx(ti, tj), C = S.rail[t] && rsCond(t);
      if (!C) continue;
      const fx = p.x - ti, fy = p.y - tj, joint = Math.min(fx, 1 - fx, fy, 1 - fy) < 0.14 || !C.on[0] || !C.on[1];
      const odds = joint ? 0.25 + 0.6 * run : 0.06 * run;
      if (hash2(u.id * 9 + k, fr, 61) > odds) continue;
      const nx = C.s[1] - C.c[1], ny = C.s[2] - C.c[2], ox = p.x + nx, oy = p.y + ny;
      const L = Math.hypot(n.x - p.x, n.y - p.y) || 1, bx = -(n.x - p.x) / L, by = -(n.y - p.y) / L;
      ctx.globalAlpha = (0.35 + 0.5 * on) * (joint ? 1 : 0.5); ctx.drawImage(lightPool('#ffb347'), ox - 0.35, oy - 0.35, 0.7, 0.7);
      ctx.lineWidth = Math.max(px, 0.018);
      const m = joint ? 6 : 3;
      for (let s = 0; s < m; s++) {
        const h = hash2(u.id * 13 + k * 7 + s, fr, 67), a = Math.atan2(by + ny * 2, bx + nx * 2) + (h - 0.5) * 2.4, len = 0.1 + 0.28 * hash2(s, fr, 69) * (0.5 + run);
        const ca = Math.cos(a), sa = Math.sin(a);
        ctx.strokeStyle = h > 0.66 ? '#fff6d8' : h > 0.33 ? '#ffd27a' : '#ff9a3c'; ctx.globalAlpha = 0.6 + 0.4 * on;
        ctx.beginPath(); ctx.moveTo(ox + ca * len * 0.35, oy + sa * len * 0.35); ctx.lineTo(ox + ca * len, oy + sa * len); ctx.stroke();
      }
      ctx.fillStyle = '#fffbe8'; ctx.globalAlpha = 0.9; ctx.fillRect(ox - 0.025, oy - 0.025, 0.05, 0.05);
    }
  }
  rsCuts(ctx, cut, v0, v1, on, px, '#ffb347', '#fff1cf');
}

/**
 * Catenary, every frame, over the buildings and robots (it hangs above the trains): the masts and their arms, the
 * contact wire and its droppers; at night the wire glowing thin and bright, a lamp on each mast, and blue-white arcs
 * at a running train's pantograph. Far out, the wire alone as a fine line.
 */
function rsOverhead(ctx, ox, oy, z, v0, v1) {
  const list = R.rpowList;
  if (RAIL_STYLE !== 1 || !list || !list.length || z < 5) return;
  const on = TOD.active ? TOD.state.lights || 0 : 0, px = 1 / z, close = z >= 12, fine = z >= 28; // (fine: the droppers, insulators and mast lamps)
  ctx.save();
  ctx.translate(ox, oy); ctx.scale(z, z);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const X = list.filter((ch) => ch.x && ch.x.wire).map((ch) => ch.x);
  if (!close) {
    ctx.strokeStyle = '#2b2722'; ctx.globalAlpha = 0.55; ctx.lineWidth = px;
    for (const x of X) ctx.stroke(x.wire);
  } else {
    if (fine) { ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 0.1; for (const x of X) ctx.stroke(x.arm); }
    ctx.strokeStyle = '#3d454d'; ctx.lineWidth = 0.07; for (const x of X) ctx.stroke(x.arm);
    if (fine) { ctx.strokeStyle = '#a2adb5'; ctx.lineWidth = 0.022; for (const x of X) ctx.stroke(x.arm); }
    if (fine) { ctx.strokeStyle = '#25221e'; ctx.lineWidth = Math.max(px, 0.009); for (const x of X) ctx.stroke(x.drop); }
    ctx.strokeStyle = '#2a2520'; ctx.lineWidth = Math.max(px * 1.4, 0.036); for (const x of X) ctx.stroke(x.wire);
    if (fine) { ctx.strokeStyle = '#d0a468'; ctx.lineWidth = Math.max(px * 0.7, 0.013); for (const x of X) ctx.stroke(x.wire); }
    ctx.fillStyle = '#353b41'; for (const x of X) ctx.fill(x.post);
    if (fine) { ctx.fillStyle = '#9aa5ad'; for (const x of X) ctx.fill(x.cap); }
    if (fine) { ctx.fillStyle = '#e9eef2'; for (const x of X) ctx.fill(x.ins); }
  }
  ctx.globalCompositeOperation = 'lighter';
  if (on > 0.02) {
    if (fine) for (const x of X) for (const [o, P] of x.owners) { ctx.strokeStyle = railPowerColor(o); ctx.globalAlpha = on * 0.28; ctx.lineWidth = 0.09; ctx.stroke(P); }
    ctx.strokeStyle = '#e6f6ff'; ctx.globalAlpha = on * 0.9; ctx.lineWidth = Math.max(px * (close ? 1.1 : 0.8), 0.018);
    for (const x of X) ctx.stroke(x.wire);
    if (fine) {
      const pool = lightPool('#ffd8a0');
      ctx.globalAlpha = on * 0.5;
      for (const x of X) for (let k = 0; k < x.masts.length; k += 2) ctx.drawImage(pool, x.masts[k] - 0.12, x.masts[k + 1] - 0.12, 0.24, 0.24);
    }
  }
  // Trains: the wire lit along the train, arcs at the pantograph.
  const fr = Math.floor(R.time * 18);
  for (const [u, run] of rsTrains(v0, v1)) {
    ctx.strokeStyle = '#dff2ff'; ctx.lineWidth = Math.max(px, 0.022); ctx.globalAlpha = 0.25 + 0.5 * on;
    ctx.beginPath();
    for (let d = -2.3; d <= 0.61; d += 0.3) { const p = railGlide(u, d); if (d === -2.3) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); }
    ctx.stroke();
    if (!run) continue;
    const p = railGlide(u, -0.25), fl = hash2(u.id, fr, 41);
    ctx.globalAlpha = (0.35 + 0.55 * on) * (0.55 + 0.45 * fl); ctx.drawImage(lightPool('#bfe0ff'), p.x - 0.4, p.y - 0.4, 0.8, 0.8);
    if (fl > 0.75 - 0.4 * run) {
      ctx.lineWidth = Math.max(px, 0.02);
      for (let s = 0; s < 3; s++) { ctx.strokeStyle = s ? '#9fd8ff' : '#ffffff'; ctx.globalAlpha = 0.7 + 0.3 * on; railArc(ctx, p.x, p.y, 0.14 + 0.14 * hash2(s, fr, 43), u.id * 131 + fr * 7 + s); }
    }
  }
  ctx.restore();
}

/** How a signal is fed in a style (in place of drawRailSignals' cable): the post at (cx, cy), its foot at (fx, fy). */
function rsSignalFeed(ctx, cx, cy, r, tx, ty, fx, fy, dj, t) {
  if (RAIL_STYLE === 1) {
    const hy = cy - r * 3.4; // (from the head, up to the wire overhead)
    ctx.strokeStyle = 'rgba(20,22,28,0.8)'; ctx.lineWidth = Math.max(1, r * 0.22);
    ctx.beginPath(); ctx.moveTo(cx, hy); ctx.lineTo(dj ? tx : cx, dj ? hy : ty); ctx.stroke();
    ctx.fillStyle = '#e9eef2'; ctx.fillRect((dj ? tx : cx) - r * 0.3, (dj ? hy : ty) - r * 0.3, r * 0.6, r * 0.6);
  } else if (RAIL_STYLE === 2) {
    const col = railPowerColor(wayOwner(t));
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = col; ctx.globalAlpha = 0.75; ctx.lineWidth = Math.max(1, r * 0.3);
    ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(dj ? tx : fx, dj ? fy : ty); ctx.stroke(); ctx.restore();
    signalLamp(ctx, fx, fy, r * 0.45, col, true);
  } else {
    ctx.strokeStyle = 'rgba(16,17,20,0.9)'; ctx.lineWidth = Math.max(1.2, r * 0.45);
    ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(dj ? tx : fx, dj ? fy : ty); ctx.stroke();
    ctx.fillStyle = '#58616a'; ctx.fillRect(fx - r * 0.8, fy - r * 0.6, r * 1.6, r * 1.2);
    ctx.fillStyle = '#e8b52a'; ctx.fillRect(fx - r * 0.8, fy + r * 0.4, r * 1.6, r * 0.2);
    signalLamp(ctx, fx, fy - r * 0.1, r * 0.35, '#ffb347', (R.time * 0.9) % 1 < 0.5);
  }
}

/** Planned track's power in a style, dead until laid (in place of drawPlans' dashed power rail). */
function rsPlanLine(ctx, x, y, z, horiz, mine) {
  const a = mine ? 0.85 : 0.4;
  const line = (o) => { ctx.beginPath(); if (horiz) { ctx.moveTo(x + z * 0.16, y + z * (0.5 + o)); ctx.lineTo(x + z * 0.84, y + z * (0.5 + o)); } else { ctx.moveTo(x + z * (0.5 + o), y + z * 0.16); ctx.lineTo(x + z * (0.5 + o), y + z * 0.84); } ctx.stroke(); };
  ctx.setLineDash([z * 0.08, z * 0.07]);
  if (RAIL_STYLE === 1) { ctx.strokeStyle = `rgba(240,214,160,${a})`; line(0); ctx.setLineDash(NO_DASH); ctx.strokeRect(x + z * (horiz ? 0.45 : 0.06), y + z * (horiz ? 0.06 : 0.45), z * 0.1, z * 0.1); }
  else if (RAIL_STYLE === 2) { ctx.strokeStyle = `rgba(150,225,255,${a})`; line(-0.29); line(0.29); }
  else { ctx.strokeStyle = `rgba(240,190,50,${a})`; line(0.3); }
  ctx.setLineDash(NO_DASH);
}

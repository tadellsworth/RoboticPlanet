'use strict';
/*
 * What the player sees of Territories (js/territories.js has the rules): the borders, names and relay masts on the map, the
 * minimap and the command view, the card at the top (who holds how many, the winning clock), a mast's panel, and the word
 * at the start. Display only: nothing here changes the game but through act().
 */

/** A holder's colour (no one: a pale grey). */
const ttyCol = (o) => (o >= 0 ? PLAYER_COLORS[o] : '#dfe9f2');

let TTY_LINES = { of: null, l: null }, TTY_TINT = { key: '', c: null, of: null };
/** The borders between territories, as straight runs: [x0, y0, x1, y1, one side's mast (index), the other's] in tiles. */
function ttyLines() {
  if (TTY_LINES.of === S.terr.map) return TTY_LINES.l;
  const W = S.W, H = S.H, l = [], a = S.region ? Int16Array.from(ttyMap(), (v, t) => (S.region[t] & WORLD_SEA ? -1 : v)) : ttyMap(); // (Ithaca I: the borders are the land's; the sea is nobody's)
  for (let j = 1; j < H; j++) for (let i = 0; i < W;) {
    const p = a[(j - 1) * W + i], q = a[j * W + i];
    if (p === q || p < 0 || q < 0) { i++; continue; }
    let e = i + 1;
    while (e < W && a[(j - 1) * W + e] === p && a[j * W + e] === q) e++;
    l.push([i, j, e, j, p, q]); i = e;
  }
  for (let i = 1; i < W; i++) for (let j = 0; j < H;) {
    const p = a[j * W + i - 1], q = a[j * W + i];
    if (p === q || p < 0 || q < 0) { j++; continue; }
    let e = j + 1;
    while (e < H && a[e * W + i - 1] === p && a[e * W + i] === q) e++;
    l.push([i, j, i, e, p, q]); j = e;
  }
  TTY_LINES = { of: S.terr.map, l };
  return l;
}
/** Each held territory's land in its holder's colour, a pixel a tile (drawn stretched over the map and the minimap). */
function ttyTint() {
  const key = S.terr.m.map((m) => m.o + (supState(m) > 1 ? 'x' : '')).join(',') + S.W; // (out of supply: striped instead, supGround)
  if (TTY_TINT.key === key && TTY_TINT.of === S.terr.map) return TTY_TINT.c;
  const c = document.createElement('canvas'), a = ttyMap(), rgb = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
  c.width = S.W; c.height = S.H;
  const g = c.getContext('2d'), im = g.createImageData(S.W, S.H), cols = S.terr.m.map((m) => (m.o >= 0 && supState(m) < 2 ? rgb(PLAYER_COLORS[m.o]) : null));
  for (let t = 0; t < a.length; t++) { const k = cols[a[t]]; if (k && !(S.region && S.region[t] & WORLD_SEA)) { im.data[t * 4] = k[0]; im.data[t * 4 + 1] = k[1]; im.data[t * 4 + 2] = k[2]; im.data[t * 4 + 3] = 255; } }
  g.putImageData(im, 0, 0);
  TTY_TINT = { key, of: S.terr.map, c };
  return c;
}

/** Zoomed out, or in the command view: the names are written large and each territory is tinted. */
function ttyWide() { return typeof UI !== 'undefined' && UI.inGame && !R.clean && (R.cam.z < 24 || !!UI.cmdView); }

/** On the ground, under everything that stands on it: the borders (a survey line, with each holder's colour along its side), and the ring round a mast being taken. */
function drawTerrGround(ctx, ox, oy, z, v0, v1) {
  if (!S.terr || R.terrOff) return;
  ctx.save();
  if (ttyWide()) { ctx.globalAlpha = 0.13; ctx.imageSmoothingEnabled = false; ctx.drawImage(ttyTint(), ox, oy, S.W * z, S.H * z); ctx.imageSmoothingEnabled = true; }
  supGround(ctx, ox, oy, z);
  const x0 = v0.x - 1, x1 = v1.x + 2, y0 = v0.y - 1, y1 = v1.y + 2, L = ttyLines().filter((s) => s[2] >= x0 && s[0] <= x1 && s[3] >= y0 && s[1] <= y1), M = S.terr.m;
  const w = Math.max(2, z * 0.13);
  ctx.lineWidth = w; ctx.globalAlpha = 0.34; ctx.lineCap = 'butt';
  for (let o = 0; o < S.players.length; o++) {
    ctx.strokeStyle = PLAYER_COLORS[o]; ctx.beginPath();
    for (const s of L) for (const k of [4, 5]) {
      if (M[s[k]].o !== o || M[s[9 - k]].o === o) continue;
      const d = (k === 4 ? -1 : 1) * w * 0.5, h = s[1] === s[3];
      ctx.moveTo(ox + s[0] * z + (h ? 0 : d), oy + s[1] * z + (h ? d : 0)); ctx.lineTo(ox + s[2] * z + (h ? 0 : d), oy + s[3] * z + (h ? d : 0));
    }
    ctx.stroke();
  }
  // (survey pegs: a dot every third of a tile, dark-rimmed, so the line isn't taken for a cliff's edge or a colony's border)
  ctx.lineCap = 'round'; ctx.setLineDash([0.01, z / 3]);
  ctx.beginPath();
  for (const s of L) { ctx.moveTo(ox + s[0] * z, oy + s[1] * z); ctx.lineTo(ox + s[2] * z, oy + s[3] * z); }
  ctx.globalAlpha = 0.5; ctx.strokeStyle = '#10151c'; ctx.lineWidth = Math.max(2.6, z * 0.1); ctx.stroke();
  ctx.globalAlpha = 0.95; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.5, z * 0.055); ctx.stroke();
  ctx.setLineDash([]); ctx.lineCap = 'butt';
  // Round a mast: how far its ground reaches, while its panel is open, robots stand by it, or it is being taken.
  for (const m of M) {
    const open = typeof UI !== 'undefined' && UI.sheetKind === 'terr' && UI.sheetFor === m.id;
    if (!open && !(m.c > 0) && !m.w) continue;
    const cx = ox + (m.x + 0.5) * z, cy = oy + (m.y + 0.5) * z, r = TERR.reach * z;
    if (cx < -r || cy < -r || cx > R.w + r || cy > R.h + r) continue;
    ctx.globalAlpha = 0.1; ctx.fillStyle = m.w ? '#ff5a3c' : m.by >= 0 ? ttyCol(m.by) : ttyCol(m.o); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.75; ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = Math.max(1.5, z * 0.05); ctx.setLineDash([z * 0.22, z * 0.16]); ctx.stroke(); ctx.setLineDash([]);
    if (m.c > 0 && m.by >= 0) { ctx.globalAlpha = 0.95; ctx.strokeStyle = ttyCol(m.by); ctx.lineWidth = Math.max(3, z * 0.12); ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + (m.c / TERR.take) * Math.PI * 2); ctx.stroke(); }
  }
  // Placing an Outpost: how far from each mast your side holds one may stand (ttyPost), as a ring, bigger than a tile from afar too; red with an enemy there.
  if (S.terr.post && R.mode === 'place' && UI.placeType === 'outpost') for (const m of M) {
    if (m.o < 0 || foes(m.o, ME)) continue;
    const cx = ox + (m.x + 0.5) * z, cy = oy + (m.y + 0.5) * z, r = (TERR.post + 0.5) * z, bad = ttyFoeAt(ME, m);
    if (cx < -r || cy < -r || cx > R.w + r || cy > R.h + r) continue;
    ctx.globalAlpha = 0.85; ctx.strokeStyle = bad ? '#ff5a3c' : '#a0ffbe'; ctx.lineWidth = Math.max(2, z * 0.07); ctx.setLineDash([Math.max(5, z * 0.3), Math.max(3, z * 0.18)]);
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.restore();
}

/** A relay mast: the Pathfinder's relay (the Uplink's art, a size smaller), its lights and the ring at its foot in the holder's colour. */
function drawTerrMast(ctx, cx, cy, z, m) {
  const col = ttyCol(m.o), t = R.time, k = z * 0.82, s = k * 1.9;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(cx + z * 0.05, cy + z * 0.12, z * 0.6, z * 0.48, 0, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 0.85; ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.5, z * 0.06);
  ctx.beginPath(); ctx.ellipse(cx, cy + z * 0.08, z * 0.72, z * 0.56, 0, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
  if (ART.uplink) drawArt(ctx, ART.uplink, cx, cy, k);
  else { ctx.strokeStyle = '#c9ced4'; ctx.lineWidth = Math.max(1.5, z * 0.05); ctx.beginPath(); ctx.moveTo(cx - z * 0.2, cy + z * 0.1); ctx.lineTo(cx, cy - z * 0.7); ctx.lineTo(cx + z * 0.2, cy + z * 0.1); ctx.stroke(); }
  const bad = m.w || (m.by >= 0 && m.c > 0), glow = bad && Math.floor(t * 4) % 2 ? (m.w ? '#ff4030' : ttyCol(m.by)) : col, bx = cx + 0.032 * s, by = cy - 0.389 * s, pulse = 0.75 + 0.25 * Math.sin(t * 2.4 + m.id);
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = (m.o >= 0 || bad ? 0.95 : 0.5) * pulse;
  const ring = uplinkRing(glow, s), rw = ring.w * ring.k * s, rh = ring.h * ring.k * s;
  ctx.drawImage(ring.c, cx - rw / 2, cy - 0.1645 * s - rh / 2, rw, rh);
  const g = ctx.createRadialGradient(bx, by, 0, bx, by, s * 0.07);
  g.addColorStop(0, glow); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(bx, by, s * 0.07, 0, Math.PI * 2); ctx.fill();
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  if (z >= 24 && !ttyWide()) {
    const px = Math.round(clamp(z * 0.22, 10, 16)), st = m.o >= 0 ? supState(m) : 0;
    ttyLabel(ctx, ttyName(m).toUpperCase(), cx, cy + z * 0.72, px);
    if (st) { ttyLabel(ctx, st === 1 ? `Out of supply in ${fmtSecs(SUP.warn - m.s)}` : 'Out of supply', cx, cy + z * 0.72 + px * 1.25, Math.max(10, px - 2), '#ffc56b'); supMark(ctx, cx + z * 0.62, cy - z * 0.5, clamp(z * 0.2, 7, 13), 'cut', st === 1); }
  }
  ctx.restore();
}
/** A name on the map: white on a dark outline whoever holds it (its colour, on tinted ground, can't be read): the ring says whose. */
function ttyLabel(ctx, text, x, y, px, col) {
  ctx.font = `700 ${px}px 'Chakra Petch', system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(3.5, px * 0.34); ctx.strokeStyle = 'rgba(6,10,16,0.92)'; ctx.strokeText(text, x, y);
  ctx.fillStyle = col || '#f6fafd'; ctx.fillText(text, x, y);
}

/** Zoomed out or in the command view: each territory's name at its mast, under the groups' banners. */
function drawTerrNames(ctx, z) { // (over the planet view's tilt: worldToScreen)
  if (!S.terr) return;
  if (!ttyWide()) { // (zoomed in: only the ship in a lane, beside it)
    if (supOn() && S.terr.sup.b.length && typeof UI !== 'undefined' && UI.inGame && !R.clean) for (const b of supLinesNow().blk) {
      const q = worldToScreen(b.x, b.y), px = Math.round(clamp(z * 0.22, 10, 16));
      supMark(ctx, q.x + z * 0.75, q.y - z * 0.6, clamp(z * 0.24, 8, 15), 'block', !b.on);
      if (b.on) ttyLabel(ctx, 'Blocks the sea lane', q.x, q.y + z * 0.7, px, '#ff9c86');
    }
    return;
  }
  const flat = z < 14, sup = supOn(); // (too small to make out the masts: a diamond each)
  ctx.save();
  if (sup) supDraw(ctx, (p) => { const q = worldToScreen(p[0], p[1]); return [q.x, q.y]; }, clamp(z * 0.24, 2, 4.5));
  for (const m of S.terr.m) {
    const at = worldToScreen(m.x + 0.5, m.y + 0.5), cx = at.x, cy = at.y, r = flat ? Math.max(5, z * 0.42) : z * 0.62;
    if (cx < -80 || cy < -20 || cx > R.w + 80 || cy > R.h + 20) continue;
    ctx.fillStyle = ttyCol(m.o); ctx.strokeStyle = 'rgba(6,10,16,0.9)'; ctx.lineWidth = 2;
    if (flat) { ctx.beginPath(); ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r, cy); ctx.lineTo(cx, cy + r); ctx.lineTo(cx - r, cy); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    if (m.w || m.c > 0) { ctx.strokeStyle = m.w ? '#ff5a3c' : ttyCol(m.by); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, r + 4, -Math.PI / 2, -Math.PI / 2 + Math.max(0.15, m.c / TERR.take) * Math.PI * 2); ctx.stroke(); }
    const px = z < 8 ? 10 : 12, st = sup && m.o >= 0 ? supState(m) : 0, n = sup && !st && m.o >= 0 && foes(m.o, ME) && !S.watch ? supView().loss(m).length : 0;
    ttyLabel(ctx, ttyName(m), cx, cy + r + 3, px);
    if (st) { supMark(ctx, cx + r + 7, cy - r - 2, clamp(z * 0.45, 6.5, 10), 'cut', st === 1); ttyLabel(ctx, st === 1 ? `out of supply in ${fmtSecs(SUP.warn - m.s)}` : st === 2 ? 'out of supply' : 'doesn\'t count', cx, cy + r + 4 + px * 1.2, px - 1, '#ffc56b'); }
    else if (n) ttyLabel(ctx, `supplies ${n} more`, cx, cy + r + 4 + px * 1.2, px - 1, '#ffe08a'); // (an enemy's link: taking it puts that many out)
  }
  ctx.restore();
}

/** On the minimap: each held territory tinted, the borders, a diamond at each mast (flashing while it is being taken). */
function drawTerrMinimap(ctx, sx, sy) {
  if (!S.terr) return;
  ctx.save();
  ctx.imageSmoothingEnabled = false; ctx.globalAlpha = 0.2; ctx.drawImage(ttyTint(), 0, 0, S.W * sx, S.H * sy);
  ctx.globalAlpha = 0.6; ctx.strokeStyle = '#f4efe2'; ctx.lineWidth = 0.8; ctx.beginPath();
  for (const s of ttyLines()) { ctx.moveTo(s[0] * sx, s[1] * sy); ctx.lineTo(s[2] * sx, s[3] * sy); }
  ctx.stroke(); ctx.restore();
  if (supOn()) for (const m of S.terr.m) if (m.o >= 0 && supState(m) > 1) supHatch(ctx, m, 0, 0, sx, sy, ttyCol(m.o), 0.55, 3.2 / sx, 1.1 / sx);
}
function drawTerrMinimapMasts(ctx, sx, sy) {
  if (!S.terr) return;
  if (supOn()) supDraw(ctx, (p) => [p[0] * sx, p[1] * sy], 1.3, true);
  for (const m of S.terr.m) {
    const x = (m.x + 0.5) * sx, y = (m.y + 0.5) * sy, hot = m.w || m.c > 0, r = hot ? 4.6 : 3.6;
    ctx.fillStyle = hot && (R.time * 4) % 2 < 1 ? (m.by >= 0 ? ttyCol(m.by) : '#ff4030') : ttyCol(m.o); ctx.strokeStyle = hot ? '#ffffff' : '#0b1420'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
}

/* ------------------------------------------------------------------ supply lines (SUP, js/territories.js), as the player sees them */

let SUP_VIEW = { of: null, key: '', L: null, G: null, loss: null }, SUP_PATH = { of: null, l: null };
/** Every side's supply as it stands, for the screen: { get(s) the graph, loss(m) what taking mast m puts out of supply of its holder's (masts), gain(m) what it would do for this device's side }. Worked out at most twice a second. */
function supView() {
  const key = `${Math.floor(S.tick / 15)}|${S.terr.m.map((m) => m.o).join()}`;
  if (SUP_VIEW.of !== S || SUP_VIEW.key !== key) {
    const L = supLand(), G = new Map(), loss = new Map(), gain = new Map(), get = (s) => { if (!G.has(s)) G.set(s, supGraph(s, L)); return G.get(s); };
    SUP_VIEW = { of: S, key, get, loss: (m) => { if (m.o < 0) return []; if (!loss.has(m.id)) loss.set(m.id, supLoss(get(teamOf(m.o)), m.id - 1).map((i) => S.terr.m[i])); return loss.get(m.id); },
      gain: (m) => { if (!gain.has(m.id)) gain.set(m.id, supGain(get(teamOf(ME)), m.id - 1)); return gain.get(m.id); } };
  }
  return SUP_VIEW;
}
/** The territories' land as paths, in tiles (to hatch one). */
function supPath(k) {
  if (SUP_PATH.of !== S.terr.map) {
    const a = ttyMap(), W = S.W, l = S.terr.m.map(() => new Path2D());
    const at = (t) => (S.region && S.region[t] & WORLD_SEA ? -1 : a[t]); // (Ithaca I: the land's only)
    for (let j = 0; j < S.H; j++) for (let i = 0; i < W;) { const q = at(j * W + i); let e = i; while (e < W && at(j * W + e) === q) e++; if (q >= 0) l[q].rect(i, j, e - i, 1.02); i = e; }
    SUP_PATH = { of: S.terr.map, l };
  }
  return SUP_PATH.l[k];
}
/** Slanted stripes over territory m, the map's tiles sx by sy pixels from (ox, oy). */
function supHatch(ctx, m, ox, oy, sx, sy, col, alpha, gap, wide) {
  ctx.save();
  ctx.translate(ox, oy); ctx.scale(sx, sy); ctx.clip(supPath(m.id - 1));
  ctx.globalAlpha = alpha; ctx.strokeStyle = col; ctx.lineWidth = wide; ctx.beginPath();
  for (let d = 0; d < S.W + S.H; d += gap) { ctx.moveTo(d, 0); ctx.lineTo(d - S.H, S.H); }
  ctx.stroke(); ctx.restore();
}
/** What is marked on the ground: the land out of supply striped; with an enemy mast's panel open, what taking it would put out. */
function supGround(ctx, ox, oy, z) {
  if (!supOn()) return;
  const gap = Math.max(1.2, 13 / z), w = gap * 0.36;
  if (ttyWide()) for (const m of S.terr.m) if (m.o >= 0 && supState(m) > 1) { supHatch(ctx, m, ox, oy, z, z, '#0a0f16', 0.4, gap, w); supHatch(ctx, m, ox, oy, z, z, ttyCol(m.o), 0.4, gap, w * 0.5); }
  const o = supOpen();
  if (o) for (const m of supView().loss(o)) supHatch(ctx, m, ox, oy, z, z, '#ffd75e', 0.2 + 0.1 * Math.sin(R.time * 3), gap, w);
}
/** A supply way through the caves (supCaves: the ends of its tunnels, in order) as every tile of it: along each tunnel, straight across a cave's floor. */
function supCaveLine(way) {
  const out = [], end = (T) => T.p[T.p.length - 1];
  way.forEach((t, k) => {
    const T = k ? S.tunnels.find((q) => (q.p[0] === t && end(q) === way[k - 1]) || (end(q) === t && q.p[0] === way[k - 1])) : null;
    if (T) out.push(...(T.p[0] === t ? T.p.slice().reverse() : T.p).slice(1)); else out.push(t);
  });
  return out;
}
/** The mast whose panel is open, or null. */
function supOpen() { return typeof UI !== 'undefined' && UI.sheetKind === 'terr' ? S.terr.m[UI.sheetFor - 1] || null : null; }

/**
 * The lines of supply to draw (the main routes only: each territory's own way to its Command Base): { m, q (its next mast on the way), how,
 * ok, brk (the break is here), pts (tiles, over the sea lane's water) }, and the blocked lanes { x, y, on (cut now), pts, o }.
 */
function supLinesNow() {
  const M = S.terr.m, V = supView(), out = [], blk = [], xy = (t) => [(t % S.W) + 0.5, ((t / S.W) | 0) + 0.5], at = (m) => [m.x + 0.5, m.y + 0.5];
  for (const m of M) {
    if (m.o < 0 || !(m.up > 0)) continue;
    const q = M[m.up - 1], ok = !(m.s > 0), brk = !ok && !!m.wy && m.wy[1] === q.id;
    let pts = [at(m), at(q)];
    if (m.uk === 2) {
      const l = V.get(teamOf(m.o)).lanes.filter((e) => (e.i === m.id - 1 && e.j === q.id - 1) || (e.j === m.id - 1 && e.i === q.id - 1)).sort((a, b) => (supCut(a) ? 1 : 0) - (supCut(b) ? 1 : 0) || a.r.length - b.r.length)[0];
      if (l) { const r = l.r.map(xy); pts = l.i === m.id - 1 ? [at(m), [l.a.x + 0.5, l.a.y + 0.5], ...r, [l.b.x + 0.5, l.b.y + 0.5], at(q)] : [at(m), [l.b.x + 0.5, l.b.y + 0.5], ...r.reverse(), [l.a.x + 0.5, l.a.y + 0.5], at(q)]; }
    }
    if (m.uk === 4) { // (through the caves: by the ways down and up it takes, as they lie on the plan)
      const e = V.get(teamOf(m.o)).ug.find((e) => (e.i === m.id - 1 && e.j === q.id - 1) || (e.j === m.id - 1 && e.i === q.id - 1));
      if (e) { const r = supCaveLine(e.way).map((t) => xy(ugFold(t))); pts = e.i === m.id - 1 ? [at(m), ...r, at(q)] : [at(m), ...r.reverse(), at(q)]; }
    }
    out.push({ m, q, how: m.uk, ok, brk, pts });
  }
  for (const e of S.terr.sup.b) {
    const u = getE(e[3]), a = getE(e[0]);
    if (u && !u.dead && a && !blk.some((b) => b.u === u && b.o === a.owner)) blk.push({ x: u.x, y: u.y, on: e[2] >= SUP.sit, u, o: a.owner });
  }
  return { out, blk };
}
/** Draw them: `P` a tile place to the screen, `w` the lines' width. Land a plain line, a sea lane dashes that run toward the far end, an Airship line dots, a way through caves short dashes; broken, grey-amber dashes with a gap. */
function supDraw(ctx, P, w, mini, how) { // (`how`: only the lines of that kind: 4 below ground, js/hubs-ui.js)
  const all = supLinesNow(), out = how ? all.out.filter((l) => l.how === how) : all.out, blk = how ? [] : all.blk;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const l of out) {
    const c = l.ok ? ttyCol(l.m.o) : '#ffb347', p = l.pts.map(P), path = () => { ctx.beginPath(); p.forEach((q, k) => (k ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); };
    ctx.setLineDash(l.how === 2 ? [w * 2.6, w * 2.2] : l.how === 3 ? [0.01, w * 2.2] : l.how === 4 && l.ok ? [w * 0.9, w * 1.7] : l.ok ? [] : [w * 1.6, w * 2.4]);
    ctx.lineDashOffset = l.how === 2 && l.ok ? R.time * w * 3 : 0;
    ctx.globalAlpha = l.ok ? 0.8 : 0.5; ctx.strokeStyle = 'rgba(6,10,16,0.9)'; ctx.lineWidth = w + (mini ? 1 : 2.4); path(); ctx.stroke();
    ctx.globalAlpha = l.ok ? 1 : 0.75; ctx.strokeStyle = c; ctx.lineWidth = w; ctx.stroke();
  }
  ctx.setLineDash([]); ctx.globalAlpha = 1;
  if (!mini) for (const l of out) if (l.brk && l.how !== 2) { const k = Math.floor((l.pts.length - 1) / 2), a = P(l.pts[k]), b = P(l.pts[k + 1]); supMark(ctx, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, w * 2.6, 'cut'); }
  for (const b of blk) { const q = P([b.x, b.y]); supMark(ctx, q[0], q[1], mini ? 4.2 : w * 3.4, 'block', !b.on); }
  ctx.restore();
}
/** A mark on a dark disc: 'cut' a broken link (amber), 'block' a lane barred (red); `faint` blinks: about to be. */
function supMark(ctx, x, y, r, kind, faint) {
  const c = kind === 'block' ? '#ff5a3c' : '#ffb347';
  ctx.save(); ctx.globalAlpha = faint ? 0.45 + 0.4 * Math.sin(R.time * 6) : 1; ctx.lineCap = 'round';
  ctx.fillStyle = 'rgba(8,12,18,0.92)'; ctx.strokeStyle = c; ctx.lineWidth = Math.max(1.2, r * 0.2);
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  if (kind === 'block') { ctx.lineWidth = Math.max(1.6, r * 0.34); ctx.beginPath(); ctx.moveTo(x - r * 0.52, y); ctx.lineTo(x + r * 0.52, y); ctx.stroke(); }
  else {
    // (two half links pulled apart on a slant)
    ctx.translate(x, y); ctx.rotate(-0.7); ctx.lineWidth = Math.max(1.1, r * 0.19);
    ctx.beginPath(); ctx.arc(-r * 0.36, 0, r * 0.26, Math.PI * 0.42, Math.PI * 1.58); ctx.lineTo(-r * 0.18, -r * 0.26); ctx.moveTo(-r * 0.28, r * 0.25); ctx.lineTo(-r * 0.18, r * 0.26);
    ctx.moveTo(r * 0.18, -r * 0.26); ctx.lineTo(r * 0.36, -r * 0.26); ctx.arc(r * 0.36, 0, r * 0.26, -Math.PI * 0.5, Math.PI * 0.5); ctx.lineTo(r * 0.18, r * 0.26); ctx.stroke();
  }
  ctx.restore();
}
/** How much is supplied: a holder's word for state s of mast m. */
function supWord(m) {
  const s = supState(m);
  return s === 0 ? 'Supplied' : s === 1 ? `Goes out of supply in ${fmtSecs(SUP.warn - m.s)}` : s === 2 ? `Out of supply for ${fmtSecs(m.s)}; stops counting in ${fmtSecs(SUP.count - m.s)}` : `Out of supply for ${fmtSecs(m.s)}: no longer counts toward winning`;
}
/** What brings mast m back in supply, in words. */
function supCure(m) {
  const w = m.wy, q = ttyName(S.terr.m[w[1] - 1]);
  return w[0] === 1 ? `Take ${q} back, or link it another way.` : w[0] === 2 ? 'Sink or drive off the Destroyer, or bring one of your own beside it. A Coastal Battery on the shore will do it too.' : w[0] === 3 ? 'Build the Port again.' : w[0] === 4 ? 'Get its Airship flying again, or link it another way.'
    : w[0] === 5 ? 'Build the crossing again.' : w[0] === 8 ? 'Build the lost Tunnel Portal again, have a Tunneler bore out the cave-in (Bore, then click its portal), or hold the ground below the natural opening.' : 'Take the territories between it and your own, build a Port here to match one of yours on the same water, or run an Airship line.';
}
/** The supply part of a mast's panel: [the rows, with their running times; the boxes, written again only when their words change, so a click on Go is never lost]. */
function supRowsHtml(m, mine, kv) {
  if (!supOn()) return ['', ''];
  const st = supState(m), V = supView(), loss = V.loss(m), n = loss.length, names = esc(supNames(loss));
  let h = '', box = '';
  if (m.o >= 0) {
    const by = m.up > 0 ? ` through ${esc(ttyName(S.terr.m[m.up - 1]))}${m.uk === 2 ? ', by sea lane' : m.uk === 3 ? ', by Airship line' : m.uk === 4 ? ', through your caves' : ''}` : m.up < 0 ? ': the Command Base stands here' : '';
    h += kv('Supply', st ? `<span class="err">${supWord(m)}</span>` : m.up ? `Supplied${by}` : 'Working it out');
    if (st && m.wy) box += `<div class="sup-why"><span><b>${esc(cap1(supBecause(m.wy)))}.</b>${mine ? ` ${esc(supCure(m))}` : ''}${st > 1 ? ` No pay, and ${mine ? 'your' : 'its holder\'s'} warbots here reload at half speed.` : ''}</span><button class="btn small" data-supgo="${m.wy[3]},${m.wy[4]}">Go</button></div>`;
  }
  if (S.watch) return [h, box];
  const g = mine ? null : V.gain(m);
  if (m.o >= 0 && !mine && n) box += `<div class="sup-take">Taking this puts <b>${n} of theirs</b> out of supply: ${names}.</div>`;
  if (g && g.back) box += `<div class="sup-take">Taking this links <b>${g.back} of yours</b> again.</div>`;
  if (g && !g.on) box += '<div class="sup-why"><span>You have no supply line to it yet: taken now, it goes out of supply after 30 seconds and stops counting 2 minutes later.</span></div>';
  if (mine && n) h += kv('If it falls', `${n} more ${n > 1 ? 'go' : 'goes'} out of supply: ${names}`);
  return [h, box];
}
/** A robot's panel: its weapons slowed, out of supply. */
function supBotRow(u) {
  if (!S.terr || !supOn() || !isArmy(u) || supRate(u) === 1) return '';
  const m = ttyOf(tIdx(Math.floor(u.x), Math.floor(u.y)));
  return `<div class="kv"><span>Reload</span><span class="err">half speed: ${esc(ttyName(m))} is out of supply</span></div>`;
}

/* ------------------------------------------------------------------ the card at the top, the panel, the words */

/** The sides still in it, each as { s (team number), me, name, col, held, cnt (that count toward winning), sup (in supply), clk }: yours first. */
function ttySides() {
  const held = ttyHeld(), cnt = ttyCounts(), seen = [];
  for (const P of S.players) {
    if (P.absent || isWild(P.id)) continue;
    const s = teamOf(P.id), e = seen.find((q) => q.s === s);
    if (e) { if (!P.out) e.out = false; continue; }
    seen.push({ s, me: s === teamOf(ME) && !S.watch, name: ttySide(s), col: PLAYER_COLORS[P.id === ME || s !== teamOf(ME) ? P.id : ME], held: held[s], cnt: cnt[s], sup: held[s] - S.terr.m.filter((m) => m.o >= 0 && teamOf(m.o) === s && supState(m) > 1).length, clk: S.terr.clk[s] || 0, out: !!P.out });
  }
  return seen.filter((q) => !q.out).sort((a, b) => (b.me ? 1 : 0) - (a.me ? 1 : 0));
}

/** The card at the top: how many each side holds against what wins, and the winning clock. Tap it to look at each mast in turn. */
function updateTerrCard() {
  const el = $('win-card'), T = S.terr;
  if (S.winner >= 0) { el.hidden = true; return; }
  if (el.dataset.key !== 'terr') {
    el.dataset.key = 'terr';
    el.innerHTML = '<div class="ev-head"><span class="ev-dot"></span><b class="wc-head"></b><span class="ev-time"></span></div><div class="win-rows"></div><div class="win-note"></div>';
    el.title = 'Click to look at each territory in turn';
    el.onclick = () => {
      // (Whatever wants looking at first: one of yours being taken, then the rest round.)
      const M = S.terr.m, hot = M.find((m) => (m.c > 0 || supState(m) > 0) && m.o >= 0 && teamOf(m.o) === teamOf(ME) && UI.ttyCyc !== m.id && !(UI.ttyHot && UI.ttyHot[m.id] > R.time - 20)), i = M.findIndex((m) => m.id === UI.ttyCyc), m = hot || M[(i + 1) % M.length];
      if (m === hot) (UI.ttyHot = UI.ttyHot || {})[m.id] = R.time; // (each once: a click later, the next)
      UI.ttyCyc = m.id; sfx('click'); centerOn(m.x + 0.5, m.y + 0.5); openTerrSheet(m);
    };
  }
  const sides = ttySides(), need = ttyNeed(), n = T.m.length, pre = S.time < TERR.online, L = sides.find((q) => q.s === T.lead), left = L ? TERR.hold - L.clk : 0;
  el.classList.toggle('mine', !!L && L.me); el.classList.toggle('theirs', !!L && !L.me); el.classList.toggle('last', !!L && !L.me && left <= 120);
  const dot = el.querySelector('.ev-dot'), col = L ? L.col : '#dfefff';
  dot.style.background = col; dot.style.color = col;
  el.querySelector('.wc-head').textContent = L ? (L.me ? `${L.name} win${L.name === 'Your team' ? 's' : ''} in` : `${L.name} ${S.teams ? 'win' : 'wins'} in`) : `Territories: hold ${need} of ${n}`;
  el.querySelector('.ev-time').textContent = L ? fmtClock(left) : '';
  const rows = sides.map((q) => `<span class="wn">${esc(q.name)}</span><span class="win-bar terr-bar" style="--c:${q.col};--n:${n}">${q.cnt < q.held ? `<i class="cut" style="width:${((q.held / n) * 100).toFixed(1)}%"></i>` : ''}<i style="width:${((q.cnt / n) * 100).toFixed(1)}%"></i><b style="left:${((need / n) * 100).toFixed(1)}%"></b></span><span class="wp">${q.held}${q.clk > 0 && !(L && L.s === q.s) ? ` <small>${fmtClock(TERR.hold - q.clk)}</small>` : ''}</span>${q.sup < q.held ? `<span class="ws">${q.held} held, ${q.sup} supplied${q.cnt < q.held ? `, ${q.cnt} count${q.cnt === 1 ? 's' : ''}` : ''}</span>` : ''}`).join('');
  liveHtml(el.querySelector('.win-rows'), rows);
  const mine = T.m.filter((m) => m.c > 0 && m.o >= 0 && teamOf(m.o) === teamOf(ME) && !S.watch);
  const cut = S.watch ? [] : T.m.filter((m) => m.o >= 0 && teamOf(m.o) === teamOf(ME) && supState(m) > 1 && m.wy);
  el.querySelector('.win-note').textContent = mine.length ? `${ttyName(mine[0])} is being taken: ${fmtSecs(TERR.take - mine[0].c)} left.`
    : cut.length ? `${cut.length > 1 ? `${cut.length} out of supply` : `${ttyName(cut[0])} is out of supply`}: ${supBecause(cut[0].wy)}.`
    : S.ug && R.ug && !S.watch ? 'Only the surface counts: nothing down here does.'
    : L ? (L.me ? `Keep ${need} or more.` : `Take one back to stop the clock.`) : pre ? `The winning clock can start in ${fmtClock(TERR.online - S.time)}.` : `Hold ${need} for ${TERR.hold / 60} minutes to win.`;
  UI.winMini = ` <span class="win-mini">${sides.map((q) => `<i style="background:${q.col}"></i>${q.cnt < q.held ? `${q.cnt}/${q.held}` : q.held}`).join(' ')}${L ? ` ${fmtClock(left)}` : ''}</span>`;
  el.hidden = !!UI.objCollapsed;
}

/** A relay mast's panel (a click on it): whose territory, who is taking it and how long is left, what it pays, and warbots to send. */
function openTerrSheet(m) {
  R.selected = 0; R.selTile = tIdx(m.x, m.y); UI.selBot = 0;
  openSheet('terr', m.id, `<div class="sheet-title"><div><h3>${esc(ttyName(m))}</h3><div class="sub">A territory and its relay mast</div></div></div>
    <p class="desc">Army robots within ${TERR.reach} tiles of the mast for ${TERR.take} seconds, with no enemy army robot there, take the territory. It stays yours when they leave. The mast can't be destroyed.</p>
    <div id="sh-sup"></div>
    <div id="sh-dyn"></div>
    <div class="btn-row terr-row"><button class="btn primary" id="sh-terr-send" data-info="Send warbots from the nearest garrisons to stand by the mast: they take the territory, or guard it."></button></div>
    <div id="sh-terr-postbox" hidden><div class="btn-row terr-row"><button class="btn" id="sh-terr-post" data-info="Put up an Outpost of yours by this mast: it claims the ground round it and garrisons 10 warbots. Anything else you build there needs its goods brought by road, or over the water through a Port.">Build an Outpost here</button></div><p class="hint" id="sh-terr-postnote"></p></div>
    <div class="btn-row terr-row"><button class="btn small" id="sh-terr-prev">Previous</button><button class="btn small" id="sh-terr-next">Next territory</button></div>${flavorLine('terr')}`);
  const go = (d) => { const M = S.terr.m, q = M[(m.id - 1 + d + M.length) % M.length]; sfx('click'); UI.ttyCyc = q.id; centerOn(q.x + 0.5, q.y + 0.5); openTerrSheet(q); };
  $('sh-terr-prev').onclick = () => go(-1); $('sh-terr-next').onclick = () => go(1);
  $('sh-terr-send').onclick = () => {
    const L = getE(S.players[ME].lander), s = L ? ttySpot(ME, m, L.x, L.y) : -1, n = Math.min(4, s >= 0 ? rallyAvailable(ME, s % S.W, (s / S.W) | 0) : 0);
    if (n < 1) { sfx('error'); toast('No warbots to spare that can walk there: build more, or select some and right-click by the mast.', 'warn'); return; }
    act('rally', [s % S.W, (s / S.W) | 0, n], (r) => { sfx(r && r.sent ? 'order' : 'error'); if (r && r.sent) toast(`${r.sent} warbot${r.sent > 1 ? 's' : ''} on the way to ${ttyName(m)}.`, 'good'); refreshSheet(); });
  };
  $('sh-terr-post').onclick = () => {
    const t = ttyPostSpot(ME, m), bad = t < 0 ? ttyPostNo(m) : '';
    if (t < 0) { sfx('error'); toast(bad, 'warn'); return; }
    act('place', ['outpost', t % S.W, (t / S.W) | 0], (r) => {
      sfx(r && r.ok ? 'order' : 'error');
      toast(r && r.ok ? `An Outpost at ${ttyName(m, true)}: ${ttyPostHow(t, true)}` : (r && r.reason) || 'No Outpost can go there now.', r && r.ok ? 'good' : 'warn');
      TTY_POSTAT.k = ''; refreshSheet();
    });
  };
  refreshSheet();
}

let TTY_POSTAT = { k: '', t: -1 };
/** Why no Outpost can go up by mast m right now. */
function ttyPostNo(m) {
  if (ttyFoeAt(ME, m)) return 'Enemy robots stand at this mast: drive them off first.';
  if (siteCount(ME) >= MAX_SITES) return `You have ${MAX_SITES} construction sites already: finish or cancel one.`;
  return `No open ground for an Outpost within ${TERR.post} tiles of this mast.`;
}
/** How an Outpost on tile t would be built: who comes, and how. */
function ttyPostHow(t, short) {
  const F = S.bots.filter((u) => !u.dead && u.owner === ME && BOTS[u.type].ferry).length, sea = navalMap() && ttyOversea(ME, t);
  // (too far to walk there and back on a charge: walkPick only finds that out once the site stands)
  if (!sea) return short ? 'a free Worker sets out to build it.' : F && navalMap() ? 'Workers walk out and build it, or cross on a Ferry where that is too far.' : 'Workers walk out and build it. If that is too far on one charge, a Fuel Station on the way helps.';
  return F ? `a Ferry at one of your Ports takes ${TERR.crew} Workers over${short ? '.' : ' by itself, as soon as it is free.'}` : short ? 'it waits for a Ferry to bring its Workers. Build a Ferry at a Port of yours.' : 'its Workers wait for a Ferry: build one at a Port of yours first.';
}
/** Build an Outpost here: the button, and what is under it (a mast your side holds, in a game with the rule: S.terr.post). */
function refreshTerrPost(m) {
  const box = $('sh-terr-postbox'), B = $('sh-terr-post'), N = $('sh-terr-postnote'), show = !!S.terr.post && !S.watch && m.o >= 0 && !foes(m.o, ME);
  box.hidden = !show;
  if (!show) return;
  const o = ttyPostOf(ME, m);
  B.parentElement.hidden = !!o;
  if (o) { N.textContent = o.built ? 'Your Outpost stands here.' : `Your Outpost here: ${o.status ? o.status.charAt(0).toLowerCase() + o.status.slice(1) : 'a building site'}.`; return; }
  // (the search for a spot: once a second)
  const k = `${m.id}:${Math.floor(S.time)}:${S.buildings.length}`;
  if (TTY_POSTAT.k !== k) TTY_POSTAT = { k, t: ttyFoeAt(ME, m) || siteCount(ME) >= MAX_SITES ? -1 : ttyPostSpot(ME, m) };
  const t = TTY_POSTAT.t, h = t < 0 ? '' : ttyPostHow(t);
  B.disabled = t < 0;
  N.textContent = t < 0 ? ttyPostNo(m) : `${costText(BDEFS.outpost.cost)}, straight from storage, and no road needed: ${h} Or pick the spot yourself: Build, Outpost, anywhere in the green ring.`;
}
/** The panel's live part (refreshSheet). */
function refreshTerrSheet() {
  const m = S.terr && S.terr.m[UI.sheetFor - 1];
  if (!m) { closeSheet(); return; }
  const L = getE(S.players[ME].lander), who = (o) => (o < 0 ? 'No one' : o === ME && !S.watch ? 'You' : esc(playerName(o))), mine = m.o >= 0 && !foes(m.o, ME), kv = (a, b) => `<div class="kv"><span>${a}</span><span>${b}</span></div>`;
  let us = 0, them = 0;
  for (const u of S.bots) if (!u.dead && !u.inside && u.owner >= 0 && isArmy(u) && !aloft(u) && ttyReach(m, u)) { if (foes(u.owner, ME)) them++; else us++; }
  const [rows, box] = supRowsHtml(m, mine, kv), Q = $('sh-sup');
  if (liveHtml(Q, box)) { for (const e of Q.querySelectorAll('[data-supgo]')) e.onclick = () => { const [x, y] = e.dataset.supgo.split(',').map(Number); sfx('click'); centerOn(x + 0.5, y + 0.5); }; }
  $('sh-dyn').innerHTML = kv('Held by', `<b style="color:${ttyCol(m.o)}">${who(m.o)}</b>`) +
    (m.w ? kv('Contested', '<span class="err">both sides are at the mast: the clock is stopped</span>') : '') +
    rows +
    (m.by >= 0 && m.c > 0 ? kv('Being taken by', `${who(m.by)}: ${fmtSecs(TERR.take - m.c)} left`) + `<div class="post-cap"><i style="width:${Math.round((m.c / TERR.take) * 100)}%;background:${ttyCol(m.by)}"></i></div>` : '') +
    kv('Pays its holder', `${TERR.pay.say} every ${TERR.pay.every / 60} minutes`) +
    (S.watch ? '' : kv('At the mast', `${us ? `${us} of ${S.teams ? 'your side\'s' : 'yours'}` : 'none of yours'}${them ? `, ${them} enemy` : ''}`)) +
    (L && !S.watch ? kv('From your Command Base', dirText(L, m)) : '');
  const b = $('sh-terr-send'), s = L ? ttySpot(ME, m, L.x, L.y) : -1, n = Math.min(4, s >= 0 ? rallyAvailable(ME, s % S.W, (s / S.W) | 0) : 0);
  b.textContent = n < 1 ? 'No warbots to send' : us ? `Send ${n} more warbot${n > 1 ? 's' : ''}` : `${mine ? 'Guard it with' : 'Take it with'} ${n} warbot${n > 1 ? 's' : ''}`;
  b.disabled = n < 1;
  refreshTerrPost(m);
}

/** The word at the start of a game (startNewGame), or why this one has no territories. */
function terrBriefing(asked) {
  if (!S.terr) { if (asked === 'territories' && S.mode !== 'colony') postMsg(ME, `${noTerrWhy(S.settings.shape) || 'This planet has no room for territories.'} This game is won by Capture.`, 0, 0, 'info'); return; }
  const L = getE(S.players[ME].lander), near = S.terr.m.filter((m) => m.o < 0).sort((a, b) => (L ? dist2(a.x, a.y, L.x, L.y) - dist2(b.x, b.y, L.x, L.y) : 0))[0];
  postMsg(ME, `Territories: the planet is in ${S.terr.m.length} named territories, each with a relay mast (diamonds on the minimap). Stand warbots beside a mast for ${TERR.take} seconds to take its territory. From ${TERR.online / 60} minutes in, hold ${ttyNeed()} of them for ${TERR.hold / 60} minutes to win${supOn() ? '. Keep them joined to your Command Base: out of supply, one stops paying, then counting' : ''}${near ? `. The nearest free one is ${ttyName(near)}, ${dirText(L, near)}` : ''}.`, near ? near.x : 0, near ? near.y : 0, 'info');
}
/** (Observer mode) A colony of the side whose winning clock runs, or -1. */
function terrLeader() { const P = S.terr.lead >= 0 && S.players.find((q) => !q.absent && !q.out && teamOf(q.id) === S.terr.lead); return P ? P.id : -1; }

/* ------------------------------------------------------------------ the commander goal: picking territories, its words, its picture */

/** The banner while picking territories for a commander (cmdPickBanner). */
function cmdTerrBanner(P, note) {
  const l = P.pts.map((p) => ttyMastAt(tIdx(p[0], p[1]))).filter(Boolean), n = l.length;
  showBanner((note ? `<span class="err">${note}</span> ` : '') + (n ? `<b>${l.map((m) => esc(ttyName(m))).join(', ')}</b>. Click more to add them, one again to leave it out, or <b>Done</b>.` : 'Click the territories the commander should take and keep: anywhere on their ground.'), 'Done', 'Cancel');
  $('banner-ok').disabled = !n;
}
/** A click on the map while picking them: the territory there in, or out again. */
function cmdTerrTap(P, i, j) {
  const m = inMap(i, j) ? ttyOf(tIdx(i, j)) : null;
  if (!m) { sfx('error'); cmdPickBanner('Pick a territory on the map.'); return; }
  const k = P.pts.findIndex((p) => p[0] === m.x && p[1] === m.y);
  if (k >= 0) P.pts.splice(k, 1); else P.pts.push([m.x, m.y]);
  sfx('click'); cmdPickBanner();
}
/** The goal in words (cmdPanelHtml). */
function cmdTerrGoal(o) {
  const l = cmdTerrMasts(o).sort((a, b) => a.id - b.id), h = l.filter((m) => m.o >= 0 && !foes(m.o, ME)).length;
  const cut = l.filter((m) => m.o >= 0 && !foes(m.o, ME) && supState(m) > 1).length;
  return `Take and keep ${l.length <= 3 ? l.map((m) => esc(ttyName(m))).join(', ') : `${l.length} territories`} (${h} of ${l.length} held${cut ? `, <span class="err">${cut} out of supply</span>` : ''})`;
}
/** Its picture on the map: a ring at each mast picked, filled once it is ours (while picking: the whole territory shaded). */
function drawCmdTerr(ctx, pts, c, P, z, pick) {
  for (const p of pts) {
    const m = ttyMastAt(tIdx(p[0], p[1])), q = P(p), r = Math.max(5, z * 0.72);
    if (!m) continue;
    if (pick) {
      const a = ttyMap(), W = S.W, x0 = q[0] - (m.x + 0.5) * z, y0 = q[1] - (m.y + 0.5) * z;
      ctx.save(); ctx.globalAlpha = 0.22; ctx.fillStyle = c;
      for (let j = 0; j < S.H; j++) for (let i = 0; i < W;) { if (a[j * W + i] !== m.id - 1) { i++; continue; } let e = i; while (e < W && a[j * W + e] === m.id - 1) e++; ctx.fillRect(x0 + i * z, y0 + j * z, (e - i) * z, z); i = e; }
      ctx.restore();
    }
    ctx.beginPath(); ctx.arc(q[0], q[1], r, 0, Math.PI * 2);
    if (m.o >= 0 && !foes(m.o, ME)) { ctx.save(); ctx.globalAlpha *= 0.3; ctx.fillStyle = c; ctx.fill(); ctx.restore(); }
    cmdStroke(ctx, c, z < 6 ? 1.2 : 2.5);
  }
}

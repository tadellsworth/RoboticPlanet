'use strict';
/*
 * Fog of war on the screen (its rules are FOG's in js/sim.js): black over ground this player has never seen, dim over ground
 * out of sight now, soft at the edges; on the minimap too. Enemy robots out of sight, enemy buildings never seen, and what goes
 * on out of sight are left out of the picture, the sound and the clicks. It only reads the game: each device hides its own view.
 */
const FOGX = {
  rgb: [7, 10, 16], black: 1, dim: 0.52, cave: 0.72, // how dark: never seen, seen before, never seen in the caves (their shape is known once they're found)
  under: 0.6, deep: 0.9, // Blackrock's dark (brockDark): seen before, never seen
  big: 6, // the softened picture's pixels a block (fogBig)
  look: 0.25, hz: 15, fade: 5, // s between two looks, times a second the picture is made, how fast it clears and closes
};
const FOGV = { of: null, w: 0, h: 0, goal: null, cur: null, c: null, img: null, lookAt: -9, at: -9 };

/** Is the fog on this screen? (Not for someone watching, in a replay, once the game is over, or for a colony that is out.) */
function fogShown() { return !!(S && S.fog && S.winner < 0 && typeof UI !== 'undefined' && UI.inGame && !UI.watch && !(typeof RP !== 'undefined' && RP.on) && !(S.players[ME] && S.players[ME].out)); }
/** Is robot or building e hidden from this player by the fog? */
function fogUnseen(e) { return !!(S && S.fog) && !fogKnows(ME, e) && fogShown(); }
/** Has this player never seen the ground at tile t? */
function fogDark(t) { return fogShown() && !fogSeen(ME, t); }

/** How dark each block should be, its edges softened (the caves' rows apart from the surface's). */
function fogGoal() {
  const G = fogGrid(), n = G.w * G.h, V = FOGV, top = Math.ceil(S.H / fogBlock()), l = S.fog.seen[ME] || [], raw = new Float32Array(n);
  const dark = S.brock && S.brock.dk, was = dark ? FOGX.under : FOGX.dim, not = dark ? FOGX.deep : FOGX.cave;
  for (let k = 0; k < n; k++) raw[k] = (l[k >> 5] || 0) & (1 << (k & 31)) ? was : k >= top * G.w ? not : FOGX.black;
  fogLook(ME, (a, m) => raw.fill(0, a, a + m));
  const fresh = V.of !== S || V.w !== G.w || V.h !== G.h;
  if (fresh) {
    const c = document.createElement('canvas'); c.width = G.w; c.height = G.h;
    Object.assign(V, { of: S, w: G.w, h: G.h, c, img: new ImageData(G.w, G.h), at: -9 });
  }
  const pass = (from, dx, dy) => {
    const out = new Float32Array(n);
    for (let j = 0, k = 0; j < G.h; j++) for (let i = 0; i < G.w; i++, k++) {
      const a = dx ? i > 0 : j > 0 && j !== top, b = dx ? i < G.w - 1 : j < G.h - 1 && j !== top - 1, d = dx ? 1 : G.w;
      out[k] = (from[a ? k - d : k] + 2 * from[k] + from[b ? k + d : k]) / 4;
    }
    return out;
  };
  V.goal = pass(pass(raw, 1, 0), 0, 1);
  if (fresh) V.cur = V.goal.slice();
}
/** The dark as a small picture, a pixel a block, or null without fog. */
function fogPicture() {
  if (!fogShown()) return null;
  const V = FOGV, T = R.time;
  if (V.of !== S || T - V.lookAt >= FOGX.look || T < V.lookAt || V.h !== fogGrid().h) { V.lookAt = T; fogGoal(); }
  if (T - V.at >= 1 / FOGX.hz || T < V.at) {
    const q = V.at < 0 ? 1 : Math.min(1, Math.max(0, T - V.at) * FOGX.fade), D = V.img.data, [r, g, b] = FOGX.rgb; V.at = T;
    for (let k = 0, o = 0; k < V.goal.length; k++, o += 4) { const v = (V.cur[k] += (V.goal[k] - V.cur[k]) * q); D[o] = r; D[o + 1] = g; D[o + 2] = b; D[o + 3] = v * 255; }
    V.c.getContext('2d').putImageData(V.img, 0, 0); V.made = (V.made || 0) + 1;
  }
  return V.c;
}
/**
 * The same picture FOGX.big times as large, its edges rounded, made again only when it changes: laid over the screen it then needs just
 * the plain stretching. (Stretched straight from a pixel a block with the best smoothing, every frame, the fog took up to half of a frame's painting.)
 */
function fogBig(c) {
  const V = FOGV, n = FOGX.big; let B = V.big;
  if (!B || B.width !== c.width * n || B.height !== c.height * n) { B = V.big = document.createElement('canvas'); B.width = c.width * n; B.height = c.height * n; V.bigOf = -1; }
  if (V.bigOf !== V.made) {
    V.bigOf = V.made; const x = B.getContext('2d'), top = Math.ceil(S.H / fogBlock()); x.globalCompositeOperation = 'copy'; x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    for (const [y, h] of [[0, top], [top, c.height - top]]) if (h > 0) { x.save(); x.beginPath(); x.rect(0, y * n, B.width, h * n); x.clip(); x.drawImage(c, 0, y, c.width, h, 0, y * n, B.width, h * n); x.restore(); } // (the surface's rows and the caves' apart)
  }
  return B;
}
/** The dark over the map, on the level in view; then what is drawn on the map for this player alone, over it. */
function drawFog(ctx, ox, oy, z, v0, v1) {
  const c = fogPicture(); if (!c) return;
  const b = fogBlock(), top = Math.ceil(S.H / b), below = typeof ugOn === 'function' && ugOn(), y0 = below ? top : 0, rows = (below ? c.height : top) - y0;
  if (rows > 0) {
    ctx.save(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.beginPath(); ctx.rect(ox, oy + (below ? S.H : 0) * z, S.W * z, ((below ? mapRows() : S.H) - (below ? S.H : 0)) * z); ctx.clip();
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'low'; const B = fogBig(c), n = FOGX.big;
    ctx.drawImage(B, 0, y0 * n, B.width, rows * n, ox, oy + y0 * b * z, c.width * b * z, rows * b * z);
    ctx.restore();
  }
  if (S.brock && S.brock.dk && below) { ctx.fillStyle = `rgba(${FOGX.rgb.join(',')},${FOGX.deep})`; const end = dlTop() ? oy + dlTop() * z : 1e9; for (const [x, y, w, h] of ugPast(ox, oy, z, 0)) if (y < end) ctx.fillRect(x, y, w, Math.min(h, end - y)); } // (Blackrock: the rock past the caves is as dark; not the Underway's rows below them, which have the fog's own dark)
  if (typeof warmapGround === 'function') warmapGround(ctx, ox, oy, z);
  if (R.mode === 'aim') drawAim(ctx, ox, oy, z);
}
/** ...and over the minimap: with every Command Base, which everyone knows, on top. */
function fogMini(ctx, sx, sy) {
  const c = fogPicture(); if (!c) return;
  const top = Math.ceil(S.H / fogBlock());
  ctx.save(); ctx.globalAlpha = 1; ctx.imageSmoothingEnabled = true;
  ctx.beginPath(); ctx.rect(0, 0, MM.w, MM.h); ctx.clip();
  ctx.drawImage(c, 0, 0, c.width, top, 0, 0, c.width * fogBlock() * sx, top * fogBlock() * sy);
  for (const P of S.players) {
    const b = P.lander ? getE(P.lander) : null; if (!b || b.dead || b.y >= S.H) continue;
    const w = Math.max(5, sx * 2.2), x = (b.x + 0.5) * sx - w / 2, y = (b.y + 0.5) * sy - w / 2;
    ctx.fillStyle = PLAYER_COLORS[b.owner]; ctx.fillRect(x, y, w, w); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1; ctx.strokeRect(x - 0.5, y - 0.5, w + 1, w + 1);
  }
  ctx.restore();
}
/** Blackrock's small map (ugMinimap, its transform in tiles): the dark over the caves' floor, under what is marked on it. */
function fogMiniDark(ctx) {
  const c = fogPicture(); if (!c) return;
  ctx.save(); ctx.imageSmoothingEnabled = true; ctx.globalAlpha = 0.8; ctx.drawImage(c, 0, S.ug.k, c.width, S.H, 0, S.ug.k, c.width, S.H); ctx.restore();
}
/** Draw or sound a frame (`f`) with what this player can't see left out of the game's lists. */
function fogVeil(f) {
  if (!fogShown()) return f();
  const G = S, keep = [], now = FOGV.of === S ? FOGV.goal : null, w = FOGV.w, z = fogBlock();
  const dark = (x, y) => !!now && (now[Math.floor(y / z) * w + Math.floor(x / z)] || 0) > 0.4;
  const hide = (k, ok) => { const all = G[k]; if (!all) return; const l = all.filter(ok); if (l.length < all.length) { keep.push([k, all, l, l.length]); G[k] = l; } };
  hide('bots', (u) => fogKnows(ME, u)); hide('buildings', (b) => fogKnows(ME, b));
  hide('fx', (e) => !dark(e.x, e.y) || (e.x2 !== undefined && !dark(e.x2, e.y2)));
  try { return f(); } finally { for (const [k, all, l, n] of keep) { G[k] = all; if (l.length > n) all.push(...l.slice(n)); } fogLetGo(); }
}
/** An enemy's robot that goes out of sight takes its panel, and the camera following it, with it. */
function fogLetGo() {
  const f = typeof FOLLOW !== 'undefined' && FOLLOW.id ? getE(FOLLOW.id) : null, u = UI.selBot ? getE(UI.selBot) : null;
  if (f && fogUnseen(f)) followStop();
  if (u && fogUnseen(u)) { if (UI.sheetKind === 'bot') closeSheet(); UI.selBot = 0; }
}

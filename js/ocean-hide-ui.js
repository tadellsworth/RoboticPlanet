'use strict';
/*
 * The Gray Sound's hiding kelp on screen (its rules: js/ocean-hide.js): the dark patches, the lanterns that flicker when
 * something moves in them, and who is shown there. Looks only: nothing here is part of the simulation. It is Lantern Kelp
 * (js/ocean-kelp-ui.js: its pictures, and how they sway), taller, thicker and nearly black, its lanterns out: two clumps a
 * tile, one behind the robots there and one in front. The lit lanterns are pictures of their own laid over the dark ones,
 * in two halves that flicker apart.
 */

const HIDE_LOOK = {
  at: [-0.4, 0.36],  // a clump's foot from the middle of where it grows: its top leans off up and to the right, and should cover the patch
  back: -0.24, front: 0.26, // (how far down the tile the one behind and the one in front stand, from its middle)
  rim: 0.74,          // how big the ones along its upper and right edges are, so that their tops don't stream far past the patch
  over: 0.96, own: 0.42, show: 0.15, // how solid the ones in front are: as they stand, before a hidden robot of yours, and before one everyone may see
};

/** Is robot u kept off this screen: hidden in the kelp from the side that looks? (Not in a game being watched or over, where everything shows.) */
function seaUnseen(u) { return (S.fog && typeof fogUnseen === 'function' && fogUnseen(u)) || (u.kh === 1 && foes(u.owner, ME) && !(typeof UI !== 'undefined' && UI.watch) && S.winner < 0); }

/** How much of your own hidden robot u is drawn (1: all of it, as of every other robot). */
function hideAlpha(u) { return u.kh === 1 ? (S.forest || S.cald ? 0.7 : 0.55) : 1; }

/** What robot u is doing there, for its panel and the mouse's card ('' if it isn't in a patch). */
function hideStatus(u) {
  if (u.khT === undefined) return '';
  if (S.cald) return u.kh === 1 ? 'Hidden in the mist' : 'In the mist: an enemy can see it';
  if (S.forest) return u.kh === 1 ? 'Hidden under the trees' : 'Under the trees: an enemy can see it';
  if (u.kh === 1) return `Hidden in the ${S.reef ? 'seagrass' : 'kelp'}${isArmy(u) ? ': it holds its fire until an enemy is right beside it' : ''}`;
  return '';
}

/** The tiles of the patches where something moves now, and how strongly their lanterns flicker (0..1): kept a moment, so they go out slowly. */
function hideStir() {
  const H = R.hideStir && R.hideStir.of === S ? R.hideStir : (R.hideStir = { of: S, m: new Map(), at: R.time });
  const dt = clamp(R.time - H.at, 0, 0.2); H.at = R.time;
  for (const [t, v] of H.m) { const n = v - dt * 0.9; if (n > 0) H.m.set(t, n); else H.m.delete(t); }
  if (!(typeof UI !== 'undefined' && UI.paused)) for (const u of S.bots) {
    if (u.khT === undefined || u.dead || !(u.moved || (u.vel || 0) > 0.02)) continue;
    const t = tIdx(Math.floor(u.x), Math.floor(u.y));
    if (!H.m.has(t) && sfxReady()) at(u, 'lantern', 1);
    H.m.set(t, 1);
  }
  return H.m;
}

/** The clumps of every patch, back to front: { t (its tile), x, y (where it stands), v (which of the three), over (in front of the robots), rim (at its upper or right edge, where its shadow shows), k (how big), a (how solid it is now) }. */
function hideClumps() {
  if (R.hideClumps && R.hideClumps.of === S) return R.hideClumps.list;
  const list = [], L = HIDE_LOOK;
  for (const l of S.ocean.hide) for (const t of l) for (const over of [false, true]) {
    const k = over ? 1 : 0, i = t % S.W, j = (t / S.W) | 0;
    if (S.reef) { // (The Sunlit Reef's seagrass: low, upright, thinner in front, and drawn in at a patch's edges and corners, so that it isn't square)
      const has = (d) => (l.includes(t + d) ? 1 : 0), ex = has(1) - has(-1), ey = has(S.W) - has(-S.W), rim = Math.abs(ex) + Math.abs(ey);
      if (over && hash2(t, 9, 5506) < (rim ? 0.7 : 0.45)) continue;
      list.push({ t, over, rim: false, k: (over ? 0.62 : 0.88 - 0.13 * rim) + hash2(t, k, 5504) * 0.2, x: i + 0.5 + ex * (rim > 1 ? 0.3 : 0.1) + (hash2(t, k, 5501) - 0.5) * 0.5, y: j + 0.5 + ey * (rim > 1 ? 0.3 : 0.1) + (over ? 0.24 : -0.08) + (hash2(t, k, 5502) - 0.5) * 0.4, v: Math.floor(hash2(t, k, 5503) * 4), a: L.over }); continue;
    }
    const rim = !l.includes(t - S.W) || (i + 1 < S.W && !l.includes(t + 1));
    list.push({ t, over, rim, k: (rim ? L.rim : 0.94) + hash2(t, k, 5504) * 0.12, x: i + 0.5 + L.at[0] + (hash2(t, k, 5501) - 0.5) * 0.5, y: j + 0.5 + L.at[1] + (over ? L.front : L.back) + (hash2(t, k, 5502) - 0.5) * 0.24, v: Math.floor(hash2(t, k, 5503) * 3), a: L.over });
  }
  list.sort((p, q) => p.y - q.y || p.x - q.x);
  R.hideClumps = { of: S, list };
  return list;
}

/** The dark floor under a patch: a soft spot a tile, running together. */
function hideSpot() {
  if (!HIDE_LOOK.spot) {
    const c = HIDE_LOOK.spot = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 96;
    const r = g.createRadialGradient(48, 48, 0, 48, 48, 48); r.addColorStop(0, 'rgba(4,14,15,0.86)'); r.addColorStop(0.5, 'rgba(4,14,15,0.7)'); r.addColorStop(1, 'rgba(4,14,15,0)');
    g.fillStyle = r; g.fillRect(0, 0, 96, 96);
  }
  return HIDE_LOOK.spot;
}

/** The patches: `over` false what stands behind the robots (and the dark floor), true the fronds in front of them. v0, v1: the tiles in view. */
function drawHideKelp(ctx, ox, oy, z, v0, v1, over) {
  if (!S.ocean || z < 4) return;
  const L = HIDE_LOOK, T = R.time || 0, stir = over ? hideStir() : R.hideStir && R.hideStir.of === S ? R.hideStir.m : null, still = kelpStill();
  const see = (x, y) => x > v0.x - 2.6 && x < v1.x + 0.8 && y > v0.y - 0.8 && y < v1.y + 2.8, list = hideClumps();
  kelpTick();
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  if (!over) {
    for (const l of S.ocean.hide) for (const t of l) { const i = t % S.W + 0.5, j = ((t / S.W) | 0) + 0.5; if (S.reef) ctx.globalAlpha = 0.3; if (see(i, j)) ctx.drawImage(hideSpot(), ox + (i - 1.05) * z, oy + (j - 0.95) * z, z * 2.1, z * 2); }
    ctx.globalAlpha = 0.6;
    if (z >= 12) for (const c of list) if (c.rim && !c.over && see(c.x, c.y)) kelpPut(ctx, `kelp-h${c.v}-shade`, ox + c.x * z, oy + c.y * z, z, kelpSwell(c.x, c.y), true, c.k);
  }
  // A robot in it or behind it that shows (it moves, or fights): the fronds before it thin out, over a moment; for one of
  // yours that is hidden a little, on your own screen. Never for an enemy's that is out of sight: nothing gives it away.
  const bots = over && z >= 12 ? S.bots.filter((u) => !u.dead && !u.inside && !u.dropping && !u.under && see(u.x, u.y) && !BOTS[u.type].air && !BOTS[u.type].craft && !BOTS[u.type].sea && !seaUnseen(u)) : [];
  for (const c of list) {
    if (c.over !== over || !see(c.x, c.y)) continue;
    const x = ox + c.x * z, y = oy + c.y * z, sw = kelpSwell(c.x, c.y), g = stir && stir.get(c.t) || 0, name = S.reef ? 'reef-grass-' + (c.v + 1) : 'kelp-h' + c.v;
    if (over) {
      let to = L.over;
      for (const u of bots) if (S.reef ? Math.abs(u.x - c.x) < 1 && Math.abs(u.y - c.y) < 1 : u.x > c.x - 0.5 && u.x < c.x + 1.9 && u.y > c.y - 1.8 && u.y < c.y + 0.2) to = Math.min(to, u.kh === 1 ? L.own : L.show);
      c.a += clamp(to - c.a, -2.2 * R.dt, 1.4 * R.dt);
    }
    if (g && !still) sw[0] += g * 0.035 * Math.sin(T * 5.2 + c.x * 7); // (shaken by what moves in it)
    ctx.globalAlpha = c.a;
    if (!kelpPut(ctx, name, x, y, z, sw, false, c.k)) { if (!seaPicLost(name)) continue; ctx.fillStyle = '#12302a'; ctx.beginPath(); ctx.ellipse(x + 0.6 * z, y - 0.5 * z, z * 0.5, z * 0.6, 0.5, 0, Math.PI * 2); ctx.fill(); continue; } // (its picture is lost: a dark shape)
    if (!g || S.reef) continue; // (seagrass has no lanterns: it shakes)
    ctx.globalCompositeOperation = 'screen'; // its lanterns, each half of them coming and going by itself
    for (let h = 0; h < 2; h++) {
      const n = Math.floor(T * 7), on = (k) => (hash2(c.t, c.v * 2 + h + (over ? 5 : 0) + k * 13, 5505) < 0.55 ? 1 : 0.12);
      ctx.globalAlpha = g * (over ? 0.3 + 0.7 * c.a : 1) * (still ? 0.55 : lerp(on(n), on(n + 1), T * 7 - n)); // (thinner too before a robot that shows; no flicker with reduced motion: a steady light)
      kelpPut(ctx, `${name}-lit${h}`, x, y, z, sw, false, c.k);
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  if (over && z >= 20 && !R.clean) { // (your own hidden robots say so; in a game being watched, everyone's)
    ctx.textAlign = 'center'; ctx.font = `600 ${Math.max(9, Math.round(z * 0.2))}px ${typeof FONT === 'string' ? FONT : 'sans-serif'}`;
    for (const u of S.bots) {
      if (u.kh !== 1 || u.dead || seaUnseen(u) || u.x < v0.x - 1 || u.x > v1.x + 1 || u.y < v0.y - 1 || u.y > v1.y + 1) continue;
      ctx.globalAlpha = 0.85; ctx.fillStyle = 'rgba(8,16,20,0.6)'; const w = ctx.measureText('hidden').width;
      ctx.fillRect(ox + u.x * z - w / 2 - 3, oy + (u.y + 0.34) * z, w + 6, Math.max(11, z * 0.25));
      ctx.fillStyle = '#a9e4d2'; ctx.fillText('hidden', ox + u.x * z, oy + (u.y + 0.34) * z + Math.max(9, z * 0.2));
    }
  }
  ctx.restore();
  if (over) hideLetGo();
}

/** An enemy's robot that goes out of sight takes its panel, and the camera following it, with it. */
function hideLetGo() {
  if (typeof UI === 'undefined' || !UI.inGame) return;
  const u = UI.selBot ? getE(UI.selBot) : null, b = UI.sheetKind === 'bld' ? getE(UI.sheetFor) : null, f = typeof FOLLOW !== 'undefined' && FOLLOW.id ? getE(FOLLOW.id) : null;
  if (f && f.ent !== 'b' && seaUnseen(f)) followStop();
  if (u && seaUnseen(u)) { if (UI.sheetKind === 'bot') closeSheet(); UI.selBot = 0; }
  if (b && seaUnseen(b)) closeSheet();
}
